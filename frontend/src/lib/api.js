import axios from "axios";

const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("tmi_token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

export function fmtError(e) {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d))
    return d.map((x) => (x && x.msg ? x.msg : JSON.stringify(x))).join(" ");
  if (d && d.msg) return d.msg;
  return e?.message || "Terjadi kesalahan";
}

export function filePreviewUrl(path) {
  const t = localStorage.getItem("tmi_token");
  return `${API}/files?path=${encodeURIComponent(path)}&_t=${encodeURIComponent(t || "")}`;
}
