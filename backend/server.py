from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import uuid
import bcrypt
import jwt as pyjwt
import logging
import requests
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Any, Dict

from fastapi import (
    FastAPI, APIRouter, Depends, HTTPException, UploadFile, File, Form,
    Request, Response, Query, Header
)
from fastapi.responses import StreamingResponse, JSONResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# --- MongoDB ---
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# --- Storage ---
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")
APP_NAME = os.environ.get("APP_NAME", "tmi-rh-elearning")
_storage_key: Optional[str] = None

def init_storage(force: bool = False) -> str:
    global _storage_key
    if _storage_key and not force:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    r = requests.put(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key, "Content-Type": content_type},
                     data=data, timeout=120)
    if r.status_code == 404:
        key = init_storage(force=True)
        r = requests.put(f"{STORAGE_URL}/objects/{path}",
                         headers={"X-Storage-Key": key, "Content-Type": content_type},
                         data=data, timeout=120)
    r.raise_for_status()
    return r.json()

def get_object(path: str):
    key = init_storage()
    r = requests.get(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key}, timeout=60)
    if r.status_code == 404:
        try:
            key = init_storage(force=True)
            r = requests.get(f"{STORAGE_URL}/objects/{path}",
                             headers={"X-Storage-Key": key}, timeout=60)
        except Exception:
            pass
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")

# --- Auth helpers ---
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def create_token(user_id: str, session_id: str) -> str:
    payload = {
        "sub": user_id,
        "sid": session_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=1),
        "iat": datetime.now(timezone.utc),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def new_id() -> str:
    return str(uuid.uuid4())

async def audit(actor: dict, action: str, target: str = "", detail: Optional[dict] = None):
    await db.audit_log.insert_one({
        "id": new_id(),
        "actor_id": actor.get("id"),
        "actor_name": actor.get("name"),
        "actor_role": actor.get("role"),
        "action": action,
        "target": target,
        "detail": detail or {},
        "at": now_iso(),
    })

async def notify(user_id: str, title: str, body: str, kind: str = "info", link: str = ""):
    await db.notifications.insert_one({
        "id": new_id(),
        "user_id": user_id,
        "title": title,
        "body": body,
        "kind": kind,
        "link": link,
        "read": False,
        "at": now_iso(),
    })

# --- App ---
app = FastAPI(title="TMI Riyadhul Huda E-Learning")
api = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("tmi")

# --- Auth dependency ---
async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Belum login")
    token = authorization[7:]
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(401, "Sesi telah berakhir")
    except pyjwt.InvalidTokenError:
        raise HTTPException(401, "Token tidak valid")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(401, "User tidak ditemukan")
    if user.get("active_session_id") != payload.get("sid"):
        raise HTTPException(401, "Sesi telah digantikan login lain")
    user.pop("password_hash", None)
    return user

def require_role(*roles: str):
    async def _dep(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(403, "Akses ditolak")
        return user
    return _dep

def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(403, "Khusus Admin")
    return user

# ========== AUTH ==========
class LoginIn(BaseModel):
    email: EmailStr
    password: str

@api.post("/auth/login")
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Email atau kata sandi salah")
    session_id = new_id()
    await db.users.update_one({"id": user["id"]}, {"$set": {"active_session_id": session_id, "last_login": now_iso()}})
    token = create_token(user["id"], session_id)
    user.pop("_id", None); user.pop("password_hash", None); user["active_session_id"] = session_id
    return {"token": token, "user": user}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

@api.post("/auth/logout")
async def logout(user: dict = Depends(get_current_user)):
    await db.users.update_one({"id": user["id"]}, {"$set": {"active_session_id": None}})
    return {"ok": True}

# ========== USERS ==========
class UserIn(BaseModel):
    name: str
    email: EmailStr
    password: Optional[str] = None
    role: str  # admin | guru
    is_wali_kelas: bool = False
    wali_kelas_id: Optional[str] = None
    active: bool = True

@api.get("/users")
async def list_users(user: dict = Depends(require_admin)):
    docs = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return docs

@api.post("/users")
async def create_user(body: UserIn, user: dict = Depends(require_admin)):
    if not body.password:
        raise HTTPException(400, "Password wajib")
    if await db.users.find_one({"email": body.email.lower()}):
        raise HTTPException(400, "Email sudah digunakan")
    doc = body.model_dump()
    doc["email"] = doc["email"].lower()
    doc["id"] = new_id()
    doc["password_hash"] = hash_password(doc.pop("password"))
    doc["created_at"] = now_iso()
    doc["active_session_id"] = None
    await db.users.insert_one(doc)
    await audit(user, "user.create", doc["id"], {"email": doc["email"]})
    doc.pop("_id", None); doc.pop("password_hash", None)
    return doc

@api.put("/users/{uid}")
async def update_user(uid: str, body: UserIn, user: dict = Depends(require_admin)):
    update = body.model_dump()
    update["email"] = update["email"].lower()
    if update.get("password"):
        update["password_hash"] = hash_password(update["password"])
    update.pop("password", None)
    await db.users.update_one({"id": uid}, {"$set": update})
    await audit(user, "user.update", uid)
    doc = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    return doc

@api.delete("/users/{uid}")
async def delete_user(uid: str, user: dict = Depends(require_admin)):
    if uid == user["id"]:
        raise HTTPException(400, "Tidak bisa hapus akun sendiri")
    await db.users.delete_one({"id": uid})
    await audit(user, "user.delete", uid)
    return {"ok": True}

# ========== MASTER DATA: Tahun Ajaran, Kelas, Mapel ==========
class TahunAjaranIn(BaseModel):
    nama: str  # e.g., "2025/2026"
    semester: str  # "Ganjil" | "Genap"
    tanggal_mulai: str
    tanggal_selesai: str
    active: bool = False
    bobot_tugas: float = 30
    bobot_uts: float = 30
    bobot_uas: float = 40
    deadline_setor_uts: Optional[str] = None
    deadline_setor_uas: Optional[str] = None

class KelasIn(BaseModel):
    nama: str
    tingkat: str  # e.g., "1", "2", ...
    tahun_ajaran_id: str
    wali_kelas_id: Optional[str] = None

class MapelIn(BaseModel):
    nama: str
    kode: str
    tahun_ajaran_id: str

class SantriIn(BaseModel):
    nama: str
    nis: str
    kelas_id: str

class JadwalIn(BaseModel):
    tahun_ajaran_id: str
    kelas_id: str
    mapel_id: str
    guru_id: str
    hari: str  # Senin..Sabtu
    jam_mulai: str  # HH:MM
    jam_selesai: str

class KalenderIn(BaseModel):
    tanggal: str  # YYYY-MM-DD
    keterangan: str
    jenis: str = "libur"  # libur | penting

def crud_endpoints(name: str, model, admin_only_write: bool = True):
    coll = getattr(db, name)

    @api.get(f"/{name}")
    async def _list(user: dict = Depends(get_current_user)):
        docs = await coll.find({}, {"_id": 0}).to_list(2000)
        return docs

    @api.post(f"/{name}")
    async def _create(body: model, user: dict = Depends(require_admin if admin_only_write else get_current_user)):
        doc = body.model_dump()
        doc["id"] = new_id()
        doc["created_at"] = now_iso()
        await coll.insert_one(doc)
        await audit(user, f"{name}.create", doc["id"], {"nama": doc.get("nama") or doc.get("keterangan")})
        doc.pop("_id", None)
        return doc

    @api.put(f"/{name}/{{iid}}")
    async def _update(iid: str, body: model, user: dict = Depends(require_admin if admin_only_write else get_current_user)):
        await coll.update_one({"id": iid}, {"$set": body.model_dump()})
        await audit(user, f"{name}.update", iid)
        return await coll.find_one({"id": iid}, {"_id": 0})

    @api.delete(f"/{name}/{{iid}}")
    async def _delete(iid: str, user: dict = Depends(require_admin if admin_only_write else get_current_user)):
        await coll.delete_one({"id": iid})
        await audit(user, f"{name}.delete", iid)
        return {"ok": True}

crud_endpoints("tahun_ajaran", TahunAjaranIn)
crud_endpoints("kelas", KelasIn)
crud_endpoints("mapel", MapelIn)
crud_endpoints("santri", SantriIn)
crud_endpoints("jadwal", JadwalIn)
crud_endpoints("kalender", KalenderIn)

# ========== FILE UPLOAD ==========
MIME = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "pdf": "application/pdf"}
def ext_from(name: str) -> str:
    return (name.rsplit(".", 1)[-1] if "." in name else "bin").lower()

async def save_upload(file: UploadFile, category: str, user_id: str, allowed_ext: List[str], max_mb: int = 10) -> dict:
    ext = ext_from(file.filename or "")
    if ext not in allowed_ext:
        raise HTTPException(400, f"Format {ext} tidak diizinkan. Gunakan: {', '.join(allowed_ext)}")
    data = await file.read()
    if len(data) > max_mb * 1024 * 1024:
        raise HTTPException(400, f"File terlalu besar (maks {max_mb} MB)")
    path = f"{APP_NAME}/{category}/{user_id}/{new_id()}.{ext}"
    ct = MIME.get(ext, file.content_type or "application/octet-stream")
    result = put_object(path, data, ct)
    return {
        "id": new_id(),
        "path": result["path"],
        "original_filename": file.filename,
        "content_type": ct,
        "size": result.get("size", len(data)),
        "created_at": now_iso(),
    }

@api.get("/files")
async def get_file(path: str, user: dict = Depends(get_current_user)):
    data, ct = get_object(path)
    return Response(content=data, media_type=ct)

# ========== ABSENSI GURU (selfie) ==========
class AbsensiGuruIn(BaseModel):
    tanggal: str
    jadwal_id: str
    selfie_path: str
    keterangan: Optional[str] = None

@api.post("/absensi-guru/selfie")
async def upload_selfie(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    f = await save_upload(file, "selfie", user["id"], ["jpg", "jpeg", "png"], 10)
    await db.files.insert_one({**f, "category": "selfie", "owner_id": user["id"], "is_deleted": False})
    return {"path": f["path"]}

@api.post("/absensi-guru")
async def absen_guru(body: AbsensiGuruIn, user: dict = Depends(get_current_user)):
    doc = body.model_dump()
    doc["id"] = new_id()
    doc["guru_id"] = user["id"]
    doc["guru_nama"] = user["name"]
    doc["created_at"] = now_iso()
    await db.absensi_guru.insert_one(doc)
    await audit(user, "absensi_guru.create", doc["id"], {"tanggal": body.tanggal, "jadwal_id": body.jadwal_id})
    doc.pop("_id", None)
    return doc

@api.get("/absensi-guru")
async def list_absensi_guru(tanggal: Optional[str] = None, guru_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {}
    if tanggal: q["tanggal"] = tanggal
    if guru_id: q["guru_id"] = guru_id
    return await db.absensi_guru.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)

# ========== ABSENSI SANTRI ==========
class AbsensiSantriItem(BaseModel):
    santri_id: str
    status: str  # Hadir | Izin | Sakit | Alpa | Terlambat

class AbsensiSantriIn(BaseModel):
    tanggal: str
    jadwal_id: str
    kelas_id: str
    items: List[AbsensiSantriItem]
    shortcut_semua_hadir: bool = False

@api.post("/absensi-santri")
async def absen_santri(body: AbsensiSantriIn, user: dict = Depends(get_current_user)):
    # is it a holiday?
    holiday = await db.kalender.find_one({"tanggal": body.tanggal, "jenis": "libur"})
    if holiday:
        raise HTTPException(400, f"Tanggal {body.tanggal} ditandai libur: {holiday.get('keterangan')}")
    doc = body.model_dump()
    doc["id"] = new_id()
    doc["guru_id"] = user["id"]
    doc["created_at"] = now_iso()
    await db.absensi_santri.insert_one(doc)
    if body.shortcut_semua_hadir:
        await audit(user, "absensi.shortcut_semua_hadir", doc["id"], {"kelas_id": body.kelas_id, "tanggal": body.tanggal, "jumlah": len(body.items)})
    await audit(user, "absensi_santri.create", doc["id"], {"tanggal": body.tanggal, "kelas_id": body.kelas_id})
    doc.pop("_id", None)
    return doc

@api.get("/absensi-santri")
async def list_absensi_santri(kelas_id: Optional[str] = None, tanggal: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {}
    if kelas_id: q["kelas_id"] = kelas_id
    if tanggal: q["tanggal"] = tanggal
    return await db.absensi_santri.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)

# ========== MATERI ==========
@api.post("/materi")
async def upload_materi(
    jadwal_id: str = Form(...),
    judul: str = Form(...),
    deskripsi: str = Form(""),
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    f = await save_upload(file, "materi", user["id"], ["pdf", "jpg", "jpeg", "png"], 10)
    doc = {
        "id": new_id(), "jadwal_id": jadwal_id, "judul": judul, "deskripsi": deskripsi,
        "file_path": f["path"], "file_name": f["original_filename"], "content_type": f["content_type"],
        "guru_id": user["id"], "created_at": now_iso(),
    }
    await db.materi.insert_one(doc)
    await audit(user, "materi.create", doc["id"], {"judul": judul})
    doc.pop("_id", None)
    return doc

@api.get("/materi")
async def list_materi(jadwal_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {} if not jadwal_id else {"jadwal_id": jadwal_id}
    return await db.materi.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)

# ========== TUGAS HARIAN ==========
@api.post("/tugas")
async def upload_tugas(
    jadwal_id: str = Form(...),
    judul: str = Form(...),
    deadline: str = Form(""),
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    f = await save_upload(file, "tugas", user["id"], ["pdf", "jpg", "jpeg", "png"], 10)
    doc = {
        "id": new_id(), "jadwal_id": jadwal_id, "judul": judul, "deadline": deadline,
        "file_path": f["path"], "file_name": f["original_filename"], "content_type": f["content_type"],
        "guru_id": user["id"], "created_at": now_iso(),
    }
    await db.tugas.insert_one(doc)
    await audit(user, "tugas.create", doc["id"], {"judul": judul})
    doc.pop("_id", None)
    return doc

@api.get("/tugas")
async def list_tugas(jadwal_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {} if not jadwal_id else {"jadwal_id": jadwal_id}
    return await db.tugas.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)

class NilaiIn(BaseModel):
    santri_id: str
    nilai: float
    catatan: Optional[str] = None

@api.post("/tugas/{tid}/nilai")
async def input_nilai_tugas(tid: str, body: List[NilaiIn], user: dict = Depends(get_current_user)):
    tugas = await db.tugas.find_one({"id": tid})
    if not tugas:
        raise HTTPException(404, "Tugas tidak ditemukan")
    jd = await db.jadwal.find_one({"id": tugas.get("jadwal_id")})
    kelas_id_ = jd["kelas_id"] if jd else None
    mapel_id_ = jd["mapel_id"] if jd else None
    for n in body:
        await db.nilai.update_one(
            {"kind": "tugas", "ref_id": tid, "santri_id": n.santri_id},
            {"$set": {"kind": "tugas", "ref_id": tid, "santri_id": n.santri_id,
                      "nilai": n.nilai, "catatan": n.catatan, "guru_id": user["id"],
                      "updated_at": now_iso(), "jadwal_id": tugas.get("jadwal_id"),
                      "kelas_id": kelas_id_, "mapel_id": mapel_id_}},
            upsert=True,
        )
    await audit(user, "nilai.tugas", tid, {"count": len(body)})
    return {"ok": True, "count": len(body)}

@api.get("/nilai")
async def list_nilai(kind: Optional[str] = None, ref_id: Optional[str] = None, jadwal_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {}
    if kind: q["kind"] = kind
    if ref_id: q["ref_id"] = ref_id
    if jadwal_id: q["jadwal_id"] = jadwal_id
    return await db.nilai.find(q, {"_id": 0}).to_list(2000)

# ========== UJIAN UTS/UAS ==========
@api.post("/ujian")
async def upload_soal_ujian(
    tahun_ajaran_id: str = Form(...),
    kelas_id: str = Form(...),
    mapel_id: str = Form(...),
    periode: str = Form(...),  # UTS | UAS
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    ext = ext_from(file.filename or "")
    if ext == "docx":
        raise HTTPException(400, "DOCX ditolak. Gunakan PDF (utama) atau JPG/PNG (opsional)")
    f = await save_upload(file, "soal", user["id"], ["pdf", "jpg", "jpeg", "png"], 10)
    # check existing (overwrite)
    existing = await db.ujian.find_one({"tahun_ajaran_id": tahun_ajaran_id, "kelas_id": kelas_id,
                                        "mapel_id": mapel_id, "periode": periode, "guru_id": user["id"]})
    doc = {
        "id": existing["id"] if existing else new_id(),
        "tahun_ajaran_id": tahun_ajaran_id, "kelas_id": kelas_id, "mapel_id": mapel_id,
        "periode": periode, "guru_id": user["id"], "guru_nama": user["name"],
        "file_path": f["path"], "file_name": f["original_filename"], "content_type": f["content_type"],
        "status": "menunggu_review", "review_note": None, "reviewed_by": None, "reviewed_at": None,
        "updated_at": now_iso(),
    }
    if existing:
        doc["created_at"] = existing.get("created_at", now_iso())
        await db.ujian.update_one({"id": existing["id"]}, {"$set": doc})
        await audit(user, "ujian.reupload", doc["id"], {"periode": periode})
    else:
        doc["created_at"] = now_iso()
        await db.ujian.insert_one(doc)
        await audit(user, "ujian.upload", doc["id"], {"periode": periode})

    # notify all admins
    admins = await db.users.find({"role": "admin"}, {"_id": 0}).to_list(50)
    for a in admins:
        await notify(a["id"], "Soal Ujian Perlu Direview", f"{user['name']} mengirim soal {periode}", "info", "/rekap-soal")
    doc.pop("_id", None)
    return doc

@api.get("/ujian")
async def list_ujian(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"guru_id": user["id"]}
    if user["role"] == "admin":
        return await db.ujian.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return await db.ujian.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)

class ReviewIn(BaseModel):
    action: str  # approve | reject
    note: Optional[str] = None

@api.put("/ujian/{uid}/review")
async def review_ujian(uid: str, body: ReviewIn, user: dict = Depends(require_admin)):
    u = await db.ujian.find_one({"id": uid})
    if not u: raise HTTPException(404, "Ujian tidak ditemukan")
    if body.action == "reject" and not (body.note and body.note.strip()):
        raise HTTPException(400, "Catatan revisi wajib diisi untuk menolak soal")
    new_status = "approved" if body.action == "approve" else "rejected"
    await db.ujian.update_one({"id": uid}, {"$set": {
        "status": new_status, "review_note": body.note,
        "reviewed_by": user["id"], "reviewed_at": now_iso()
    }})
    await audit(user, f"ujian.{body.action}", uid, {"note": body.note})
    title = "Soal Ujian Disetujui" if new_status == "approved" else "Soal Ujian Perlu Revisi"
    await notify(u["guru_id"], title, body.note or "", "success" if new_status == "approved" else "warning", "/ujian")
    return {"ok": True, "status": new_status}

@api.get("/ujian/{uid}/download")
async def download_ujian(uid: str, user: dict = Depends(get_current_user)):
    u = await db.ujian.find_one({"id": uid})
    if not u: raise HTTPException(404, "Ujian tidak ditemukan")
    if user["role"] != "admin" and u["guru_id"] != user["id"]:
        raise HTTPException(403, "Akses ditolak")
    data, ct = get_object(u["file_path"])
    if user["role"] == "admin":
        await audit(user, "ujian.download", uid)
    return Response(content=data, media_type=ct,
                    headers={"Content-Disposition": f"inline; filename=\"{u['file_name']}\""})

class NilaiUjianIn(BaseModel):
    ujian_id: str
    entries: List[NilaiIn]

@api.post("/ujian/nilai")
async def input_nilai_ujian(body: NilaiUjianIn, user: dict = Depends(get_current_user)):
    u = await db.ujian.find_one({"id": body.ujian_id})
    if not u: raise HTTPException(404, "Ujian tidak ditemukan")
    for n in body.entries:
        await db.nilai.update_one(
            {"kind": u["periode"].lower(), "ref_id": body.ujian_id, "santri_id": n.santri_id},
            {"$set": {"kind": u["periode"].lower(), "ref_id": body.ujian_id, "santri_id": n.santri_id,
                      "nilai": n.nilai, "catatan": n.catatan, "guru_id": user["id"],
                      "kelas_id": u["kelas_id"], "mapel_id": u["mapel_id"],
                      "updated_at": now_iso()}},
            upsert=True,
        )
    await audit(user, f"nilai.{u['periode'].lower()}", body.ujian_id, {"count": len(body.entries)})
    return {"ok": True, "count": len(body.entries)}

# ========== REKAP SOAL (Admin) ==========
@api.get("/rekap-soal")
async def rekap_soal(
    tahun_ajaran_id: str,
    periode: str,
    user: dict = Depends(require_admin),
):
    ta = await db.tahun_ajaran.find_one({"id": tahun_ajaran_id})
    if not ta: raise HTTPException(404, "Tahun ajaran tidak ditemukan")
    deadline_iso = ta.get("deadline_setor_uts") if periode == "UTS" else ta.get("deadline_setor_uas")
    today = datetime.now(timezone.utc).date().isoformat()

    jadwals = await db.jadwal.find({"tahun_ajaran_id": tahun_ajaran_id}, {"_id": 0}).to_list(2000)
    kelas_map = {k["id"]: k async for k in db.kelas.find({}, {"_id": 0})}
    mapel_map = {m["id"]: m async for m in db.mapel.find({}, {"_id": 0})}
    guru_map = {u["id"]: u async for u in db.users.find({"role": "guru"}, {"_id": 0, "password_hash": 0})}

    rows = []
    seen = set()
    for j in jadwals:
        key = (j["guru_id"], j["mapel_id"], j["kelas_id"])
        if key in seen: continue
        seen.add(key)
        u = await db.ujian.find_one({"tahun_ajaran_id": tahun_ajaran_id, "kelas_id": j["kelas_id"],
                                     "mapel_id": j["mapel_id"], "periode": periode, "guru_id": j["guru_id"]})
        if u:
            status = u["status"]
        elif deadline_iso and today > deadline_iso:
            status = "terlambat"
        else:
            status = "belum"
        rows.append({
            "guru_id": j["guru_id"],
            "guru_nama": guru_map.get(j["guru_id"], {}).get("name", "-"),
            "mapel_id": j["mapel_id"],
            "mapel_nama": mapel_map.get(j["mapel_id"], {}).get("nama", "-"),
            "kelas_id": j["kelas_id"],
            "kelas_nama": kelas_map.get(j["kelas_id"], {}).get("nama", "-"),
            "status": status,
            "ujian_id": u["id"] if u else None,
            "file_path": u["file_path"] if u else None,
            "reviewed_at": u.get("reviewed_at") if u else None,
        })
    total = len(rows)
    approved = len([r for r in rows if r["status"] == "approved"])
    return {"rows": rows, "total": total, "approved": approved, "deadline": deadline_iso}

class ReminderIn(BaseModel):
    guru_ids: List[str]
    periode: str
    tahun_ajaran_id: str

@api.post("/rekap-soal/reminder")
async def kirim_reminder(body: ReminderIn, user: dict = Depends(require_admin)):
    for gid in body.guru_ids:
        await notify(gid, "Pengingat Setor Soal",
                     f"Mohon segera setor soal {body.periode} tahun ajaran ini.", "warning", "/ujian")
    await audit(user, "rekap.reminder", "", {"count": len(body.guru_ids), "periode": body.periode})
    return {"ok": True, "count": len(body.guru_ids)}

# ========== IZIN GURU ==========
class IzinIn(BaseModel):
    tanggal_mulai: str
    tanggal_selesai: str
    alasan: str
    lampiran_path: Optional[str] = None

@api.post("/izin/upload")
async def upload_izin_file(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    f = await save_upload(file, "izin", user["id"], ["pdf", "jpg", "jpeg", "png"], 10)
    return {"path": f["path"]}

@api.post("/izin")
async def ajukan_izin(body: IzinIn, user: dict = Depends(get_current_user)):
    doc = body.model_dump()
    doc["id"] = new_id()
    doc["guru_id"] = user["id"]
    doc["guru_nama"] = user["name"]
    doc["status"] = "menunggu"  # menunggu | approved | rejected
    doc["pengganti_id"] = None
    doc["review_note"] = None
    doc["created_at"] = now_iso()
    await db.izin.insert_one(doc)
    await audit(user, "izin.create", doc["id"])
    for a in await db.users.find({"role": "admin"}, {"_id": 0}).to_list(50):
        await notify(a["id"], "Ajuan Izin Baru", f"{user['name']} mengajukan izin", "info", "/izin")
    doc.pop("_id", None)
    return doc

@api.get("/izin")
async def list_izin(user: dict = Depends(get_current_user)):
    q = {} if user["role"] == "admin" else {"guru_id": user["id"]}
    return await db.izin.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)

class IzinReviewIn(BaseModel):
    action: str  # approve | reject
    pengganti_id: Optional[str] = None
    note: Optional[str] = None

@api.put("/izin/{iid}/review")
async def review_izin(iid: str, body: IzinReviewIn, user: dict = Depends(require_admin)):
    izin = await db.izin.find_one({"id": iid})
    if not izin: raise HTTPException(404, "Izin tidak ditemukan")
    new_status = "approved" if body.action == "approve" else "rejected"
    await db.izin.update_one({"id": iid}, {"$set": {
        "status": new_status, "pengganti_id": body.pengganti_id,
        "review_note": body.note, "reviewed_at": now_iso(), "reviewed_by": user["id"]
    }})
    await audit(user, f"izin.{body.action}", iid, {"pengganti_id": body.pengganti_id})
    await notify(izin["guru_id"], f"Izin {'Disetujui' if new_status == 'approved' else 'Ditolak'}", body.note or "", "success" if new_status == "approved" else "warning", "/izin")
    if body.pengganti_id:
        await notify(body.pengganti_id, "Anda Ditunjuk Guru Pengganti",
                     f"Menggantikan {izin['guru_nama']} pada {izin['tanggal_mulai']}", "info", "/jadwal")
    return {"ok": True, "status": new_status}

# ========== NOTIFICATIONS ==========
@api.get("/notifications")
async def get_notifs(user: dict = Depends(get_current_user)):
    return await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("at", -1).to_list(100)

@api.put("/notifications/{nid}/read")
async def read_notif(nid: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": nid, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}

@api.put("/notifications/read-all")
async def read_all_notifs(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}

# ========== AUDIT LOG ==========
@api.get("/audit-log")
async def audit_log(user: dict = Depends(require_admin), limit: int = 200):
    return await db.audit_log.find({}, {"_id": 0}).sort("at", -1).to_list(limit)

# ========== DASHBOARD STATS ==========
@api.get("/dashboard/stats")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()
    stats: Dict[str, Any] = {}
    if user["role"] == "admin":
        stats["total_guru"] = await db.users.count_documents({"role": "guru"})
        stats["total_kelas"] = await db.kelas.count_documents({})
        stats["total_mapel"] = await db.mapel.count_documents({})
        stats["ujian_menunggu"] = await db.ujian.count_documents({"status": "menunggu_review"})
        stats["izin_menunggu"] = await db.izin.count_documents({"status": "menunggu"})
        stats["absensi_guru_hari_ini"] = await db.absensi_guru.count_documents({"tanggal": today})
    else:
        stats["jadwal_hari_ini"] = await db.jadwal.count_documents({"guru_id": user["id"]})
        stats["ujian_saya"] = await db.ujian.count_documents({"guru_id": user["id"]})
        stats["ujian_approved"] = await db.ujian.count_documents({"guru_id": user["id"], "status": "approved"})
        stats["notif_belum_dibaca"] = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return stats

# ========== EXPORT PDF (rekap absensi & soal) ==========
def build_pdf_table(title: str, headers: List[str], rows: List[List[str]]) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=28, rightMargin=28, topMargin=32, bottomMargin=28)
    styles = getSampleStyleSheet()
    elems = [Paragraph(f"<b>{title}</b>", styles["Title"]),
             Paragraph(f"TMI Riyadhul Huda — dicetak {datetime.now().strftime('%d %b %Y %H:%M')}", styles["Normal"]),
             Spacer(1, 12)]
    data = [headers] + rows
    tbl = Table(data, repeatRows=1)
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2B5238")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#C5BCA5")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5F3EC")]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    elems.append(tbl)
    doc.build(elems)
    return buf.getvalue()

@api.get("/export/rekap-soal.pdf")
async def export_rekap_soal(tahun_ajaran_id: str, periode: str, user: dict = Depends(require_admin)):
    data = await rekap_soal(tahun_ajaran_id, periode, user)
    ta = await db.tahun_ajaran.find_one({"id": tahun_ajaran_id})
    rows = [[r["guru_nama"], r["mapel_nama"], r["kelas_nama"], r["status"].upper()] for r in data["rows"]]
    pdf = build_pdf_table(f"Rekap Setor Soal {periode} — {ta.get('nama','')}",
                          ["Guru", "Mapel", "Kelas", "Status"], rows)
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=\"rekap-soal-{periode}.pdf\""})

@api.get("/export/rekap-absensi.pdf")
async def export_rekap_absensi(kelas_id: str, user: dict = Depends(get_current_user)):
    kelas = await db.kelas.find_one({"id": kelas_id})
    absens = await db.absensi_santri.find({"kelas_id": kelas_id}, {"_id": 0}).sort("tanggal", 1).to_list(500)
    santri_map = {s["id"]: s async for s in db.santri.find({"kelas_id": kelas_id}, {"_id": 0})}
    rows = []
    for a in absens:
        for it in a.get("items", []):
            rows.append([a["tanggal"], santri_map.get(it["santri_id"], {}).get("nama", "-"), it["status"]])
    pdf = build_pdf_table(f"Rekap Absensi — {kelas.get('nama','')}",
                          ["Tanggal", "Santri", "Status"], rows or [["-", "-", "-"]])
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=\"rekap-absensi.pdf\""})

@api.get("/export/rekap-nilai.pdf")
async def export_rekap_nilai(kelas_id: str, user: dict = Depends(get_current_user)):
    kelas = await db.kelas.find_one({"id": kelas_id})
    santris = await db.santri.find({"kelas_id": kelas_id}, {"_id": 0}).to_list(500)
    nilais = await db.nilai.find({"kelas_id": kelas_id}, {"_id": 0}).to_list(2000) if kelas else []
    # aggregate
    agg = {}
    for s in santris:
        agg[s["id"]] = {"nama": s["nama"], "tugas": [], "uts": [], "uas": []}
    for n in nilais:
        if n["santri_id"] in agg and n["kind"] in ("tugas", "uts", "uas"):
            agg[n["santri_id"]][n["kind"]].append(n["nilai"])
    def avg(xs): return round(sum(xs)/len(xs), 1) if xs else 0
    rows = [[v["nama"], str(avg(v["tugas"])), str(avg(v["uts"])), str(avg(v["uas"]))] for v in agg.values()]
    pdf = build_pdf_table(f"Rekap Nilai — {kelas.get('nama','')}",
                          ["Santri", "Rata Tugas", "Rata UTS", "Rata UAS"], rows or [["-", "-", "-", "-"]])
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=\"rekap-nilai.pdf\""})

# ========== REKAP PERIODE (Absensi Guru & Santri) ==========
HARI_ID = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]

def _dates_in_range(start_iso: str, end_iso: str):
    from datetime import date as _date, timedelta as _td
    s = _date.fromisoformat(start_iso)
    e = _date.fromisoformat(end_iso)
    d = s
    while d <= e:
        yield d
        d = d + _td(days=1)

@api.get("/rekap-absensi-guru")
async def rekap_absensi_guru(
    from_: str = Query(..., alias="from"),
    to: str = Query(...),
    guru_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    q_guru: Dict[str, Any] = {"role": "guru"}
    if user["role"] != "admin":
        q_guru["id"] = user["id"]
    elif guru_id:
        q_guru["id"] = guru_id
    gurus = await db.users.find(q_guru, {"_id": 0, "password_hash": 0}).to_list(500)
    jadwals = await db.jadwal.find({}, {"_id": 0}).to_list(2000)
    holidays = {k["tanggal"] async for k in db.kalender.find({"jenis": "libur"}, {"_id": 0})}
    absensis = await db.absensi_guru.find(
        {"tanggal": {"$gte": from_, "$lte": to}}, {"_id": 0}
    ).to_list(5000)
    rows = []
    for g in gurus:
        my_jadwal = [j for j in jadwals if j["guru_id"] == g["id"]]
        total_sesi = 0
        for d in _dates_in_range(from_, to):
            iso = d.isoformat()
            if iso in holidays:
                continue
            hari = HARI_ID[d.weekday()]
            total_sesi += sum(1 for j in my_jadwal if j["hari"] == hari)
        sudah = len([a for a in absensis if a["guru_id"] == g["id"]])
        on_time = 0
        late = 0
        for a in absensis:
            if a["guru_id"] != g["id"]:
                continue
            jd = next((x for x in jadwals if x["id"] == a.get("jadwal_id")), None)
            if not jd:
                continue
            st, _mins = _compute_absen_status(a["tanggal"], jd["jam_mulai"], a["created_at"])
            if st == "on_time":
                on_time += 1
            else:
                late += 1
        belum = max(0, total_sesi - sudah)
        persen = round((sudah / total_sesi) * 100, 1) if total_sesi else 0.0
        rows.append({
            "guru_id": g["id"], "guru_nama": g.get("name", "-"),
            "total_sesi": total_sesi, "sudah_absen": sudah,
            "belum_absen": belum, "persen": persen,
            "on_time": on_time, "late": late,
        })
    rows.sort(key=lambda r: r["guru_nama"].lower())
    return {"rows": rows, "from": from_, "to": to}

@api.get("/rekap-absensi-santri")
async def rekap_absensi_santri(
    from_: str = Query(..., alias="from"),
    to: str = Query(...),
    kelas_id: str = Query(...),
    user: dict = Depends(get_current_user),
):
    santris = await db.santri.find({"kelas_id": kelas_id}, {"_id": 0}).to_list(500)
    absensis = await db.absensi_santri.find(
        {"kelas_id": kelas_id, "tanggal": {"$gte": from_, "$lte": to}}, {"_id": 0}
    ).to_list(5000)
    per: Dict[str, Any] = {
        s["id"]: {"santri_id": s["id"], "nama": s["nama"], "nis": s["nis"],
                  "Hadir": 0, "Izin": 0, "Sakit": 0, "Alpa": 0, "Terlambat": 0}
        for s in santris
    }
    for a in absensis:
        for it in a.get("items", []):
            sid = it.get("santri_id"); st = it.get("status")
            if sid in per and st in per[sid]:
                per[sid][st] += 1
    rows = []
    for v in per.values():
        total = v["Hadir"] + v["Izin"] + v["Sakit"] + v["Alpa"] + v["Terlambat"]
        persen = round((v["Hadir"] / total) * 100, 1) if total else 0.0
        rows.append({**v, "total_sesi": total, "persen_hadir": persen})
    rows.sort(key=lambda r: r["nama"].lower())
    return {"rows": rows, "from": from_, "to": to}

@api.get("/export/rekap-absensi-guru.pdf")
async def export_rekap_absensi_guru(
    from_: str = Query(..., alias="from"),
    to: str = Query(...),
    guru_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    d = await rekap_absensi_guru(from_, to, guru_id, user)
    rows = [[r["guru_nama"], str(r["total_sesi"]), str(r["sudah_absen"]),
             str(r["belum_absen"]), f"{r['persen']}%"] for r in d["rows"]]
    pdf = build_pdf_table(
        f"Rekap Absensi Guru — {from_} s.d. {to}",
        ["Guru", "Total Sesi", "Sudah Absen", "Belum", "% Hadir"],
        rows or [["-", "-", "-", "-", "-"]],
    )
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=\"rekap-absensi-guru-{from_}_{to}.pdf\""})

@api.get("/export/rekap-absensi-santri.pdf")
async def export_rekap_absensi_santri(
    from_: str = Query(..., alias="from"),
    to: str = Query(...),
    kelas_id: str = Query(...),
    user: dict = Depends(get_current_user),
):
    d = await rekap_absensi_santri(from_, to, kelas_id, user)
    kelas = await db.kelas.find_one({"id": kelas_id})
    rows = [[r["nama"], r["nis"], str(r["Hadir"]), str(r["Izin"]),
             str(r["Sakit"]), str(r["Alpa"]), str(r["Terlambat"]),
             f"{r['persen_hadir']}%"] for r in d["rows"]]
    pdf = build_pdf_table(
        f"Rekap Absensi Santri — {kelas.get('nama','-') if kelas else '-'} · {from_} s.d. {to}",
        ["Nama", "NIS", "Hadir", "Izin", "Sakit", "Alpa", "Telat", "% Hadir"],
        rows or [["-"] * 8],
    )
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"inline; filename=\"rekap-absensi-santri-{from_}_{to}.pdf\""})

# ========== REKAP NILAI ==========
@api.get("/rekap-nilai")
async def rekap_nilai(
    kelas_id: Optional[str] = None,
    mapel_id: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    jadwal_map = {j["id"]: j for j in await db.jadwal.find({}, {"_id": 0}).to_list(2000)}
    my_kelas: set = set()
    my_mapel: set = set()
    wk_kelas = user.get("wali_kelas_id") if user.get("is_wali_kelas") else None
    if user["role"] == "guru":
        for j in jadwal_map.values():
            if j["guru_id"] == user["id"]:
                my_kelas.add(j["kelas_id"])
                my_mapel.add(j["mapel_id"])
        if wk_kelas:
            my_kelas.add(wk_kelas)
        if kelas_id and kelas_id not in my_kelas:
            raise HTTPException(403, "Akses kelas ditolak")
        is_own_wk = (kelas_id and kelas_id == wk_kelas)
        if mapel_id and mapel_id not in my_mapel and not is_own_wk:
            raise HTTPException(403, "Akses mapel ditolak")
    nilais = await db.nilai.find({}, {"_id": 0}).to_list(20000)
    for n in nilais:
        if (not n.get("kelas_id") or not n.get("mapel_id")) and n.get("jadwal_id"):
            j = jadwal_map.get(n["jadwal_id"])
            if j:
                n["kelas_id"] = j["kelas_id"]
                n["mapel_id"] = j["mapel_id"]
    if kelas_id:
        nilais = [n for n in nilais if n.get("kelas_id") == kelas_id]
    if mapel_id:
        nilais = [n for n in nilais if n.get("mapel_id") == mapel_id]
    if user["role"] == "guru":
        def allowed(n):
            k = n.get("kelas_id"); m = n.get("mapel_id")
            if not k or k not in my_kelas:
                return False
            if wk_kelas and k == wk_kelas:
                return True
            return m in my_mapel
        nilais = [n for n in nilais if allowed(n)]
    santris = await db.santri.find({}, {"_id": 0}).to_list(2000)
    santri_map = {s["id"]: s for s in santris}
    mapels = await db.mapel.find({}, {"_id": 0}).to_list(500)
    mapel_map_ = {m["id"]: m for m in mapels}
    kelases = await db.kelas.find({}, {"_id": 0}).to_list(500)
    kelas_map_ = {k["id"]: k for k in kelases}
    rows = []
    for n in nilais:
        s = santri_map.get(n["santri_id"])
        if not s:
            continue
        rows.append({
            "santri_id": s["id"],
            "santri_nama": s["nama"],
            "santri_nis": s["nis"],
            "kelas_id": n.get("kelas_id"),
            "kelas_nama": kelas_map_.get(n.get("kelas_id"), {}).get("nama", "-"),
            "mapel_id": n.get("mapel_id"),
            "mapel_nama": mapel_map_.get(n.get("mapel_id"), {}).get("nama", "-"),
            "kind": n["kind"],
            "nilai": n["nilai"],
            "catatan": n.get("catatan"),
            "updated_at": n.get("updated_at"),
        })
    rows.sort(key=lambda r: (r["santri_nama"].lower(), r["mapel_nama"].lower(), r["kind"]))
    return {"rows": rows, "count": len(rows)}

# ========== MONITORING KBM (Admin only) ==========
LATE_THRESHOLD_MIN = int(os.environ.get("LATE_THRESHOLD_MINUTES", "10"))
WIB_OFFSET_H = int(os.environ.get("TZ_OFFSET_HOURS", "7"))

def _compute_absen_status(tanggal: str, jam_mulai: str, created_at: str, threshold: int = None):
    from datetime import datetime as _dt, timezone as _tz, timedelta as _td
    thr = threshold if threshold is not None else LATE_THRESHOLD_MIN
    tz = _tz(_td(hours=WIB_OFFSET_H))
    try:
        sched = _dt.fromisoformat(f"{tanggal}T{jam_mulai}:00").replace(tzinfo=tz)
        dt = _dt.fromisoformat(str(created_at).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=_tz.utc)
        dt = dt.astimezone(tz)
    except Exception:
        return ("on_time", 0)
    diff_min = int(round((dt - sched).total_seconds() / 60))
    if diff_min <= thr:
        return ("on_time", max(0, diff_min))
    return ("late", diff_min)

@api.get("/monitoring-kbm")
async def monitoring_kbm(tanggal: Optional[str] = None, user: dict = Depends(require_admin)):
    from datetime import datetime as _dt, timezone as _tz, timedelta as _td, date as _date, time as _time
    tz = _tz(_td(hours=WIB_OFFSET_H))
    now_local = _dt.now(tz)
    tgl = tanggal or now_local.date().isoformat()
    hari = HARI_ID[_date.fromisoformat(tgl).weekday()]
    holiday = await db.kalender.find_one({"tanggal": tgl, "jenis": "libur"})
    jadwals = await db.jadwal.find({"hari": hari}, {"_id": 0}).to_list(500)
    absensis = await db.absensi_guru.find({"tanggal": tgl}, {"_id": 0}).to_list(500)
    users_ = await db.users.find({"role": "guru"}, {"_id": 0, "password_hash": 0}).to_list(500)
    mapel_map = {m["id"]: m async for m in db.mapel.find({}, {"_id": 0})}
    kelas_map = {k["id"]: k async for k in db.kelas.find({}, {"_id": 0})}
    user_map = {u["id"]: u for u in users_}
    rows = []
    for j in sorted(jadwals, key=lambda x: x["jam_mulai"]):
        a = next((x for x in absensis if x["jadwal_id"] == j["id"] and x["guru_id"] == j["guru_id"]), None)
        row = {
            "jadwal_id": j["id"], "hari": j["hari"],
            "jam_mulai": j["jam_mulai"], "jam_selesai": j["jam_selesai"],
            "guru_id": j["guru_id"],
            "guru_nama": user_map.get(j["guru_id"], {}).get("name", "-"),
            "mapel_nama": mapel_map.get(j["mapel_id"], {}).get("nama", "-"),
            "kelas_nama": kelas_map.get(j["kelas_id"], {}).get("nama", "-"),
            "absen_at": a["created_at"] if a else None,
            "selfie_path": a["selfie_path"] if a else None,
            "minutes_late": 0,
        }
        if a:
            st, mins = _compute_absen_status(tgl, j["jam_mulai"], a["created_at"])
            row["status"] = st
            row["minutes_late"] = mins
        else:
            try:
                jm_h, jm_m = map(int, j["jam_mulai"].split(":"))
                sched_time = _time(jm_h, jm_m)
                sched_dt = _dt.combine(_date.fromisoformat(tgl), sched_time, tzinfo=tz)
            except Exception:
                sched_dt = now_local
            if tgl < now_local.date().isoformat():
                row["status"] = "missed"
            elif tgl == now_local.date().isoformat() and now_local >= sched_dt:
                row["status"] = "belum_absen"
                row["minutes_late"] = int((now_local - sched_dt).total_seconds() / 60)
            else:
                row["status"] = "belum_mulai"
        rows.append(row)
    summary = {
        "on_time": sum(1 for r in rows if r["status"] == "on_time"),
        "late": sum(1 for r in rows if r["status"] == "late"),
        "belum_absen": sum(1 for r in rows if r["status"] == "belum_absen"),
        "missed": sum(1 for r in rows if r["status"] == "missed"),
        "belum_mulai": sum(1 for r in rows if r["status"] == "belum_mulai"),
        "total": len(rows),
    }
    return {
        "tanggal": tgl, "hari": hari, "libur": bool(holiday),
        "libur_keterangan": holiday.get("keterangan") if holiday else None,
        "rows": rows, "summary": summary,
        "threshold_min": LATE_THRESHOLD_MIN,
        "now": now_local.isoformat(),
    }

# ========== STARTUP: seed admin & indexes ==========
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.audit_log.create_index([("at", -1)])
    await db.notifications.create_index([("user_id", 1), ("at", -1)])
    admin_email = os.environ.get("ADMIN_EMAIL", "").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": new_id(), "name": "Admin", "email": admin_email,
            "password_hash": hash_password(admin_password),
            "role": "admin", "is_wali_kelas": False, "wali_kelas_id": None,
            "active": True, "created_at": now_iso(), "active_session_id": None,
        })
        logger.info(f"Admin seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info(f"Admin password refreshed from .env: {admin_email}")
    try:
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

@api.get("/")
async def root():
    return {"app": "TMI Riyadhul Huda E-Learning", "ok": True}

app.include_router(api)

@app.on_event("shutdown")
async def shutdown():
    client.close()
