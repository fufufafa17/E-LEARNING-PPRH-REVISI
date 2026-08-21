import React from "react";

export function Card({ children, className = "" }) {
  return <div className={`card-flat p-6 ${className}`}>{children}</div>;
}

export function Pill({ variant = "belum", children }) {
  return <span className={`status-pill pill-${variant}`}>{children}</span>;
}

export function TextInput({ label, testId, ...rest }) {
  return (
    <label className="block">
      {label && (
        <span className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">
          {label}
        </span>
      )}
      <input
        data-testid={testId}
        {...rest}
        className={
          "w-full h-12 px-4 rounded-lg border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] focus:border-transparent " +
          (rest.className || "")
        }
      />
    </label>
  );
}

export function Select({ label, testId, children, ...rest }) {
  return (
    <label className="block">
      {label && (
        <span className="block text-xs font-semibold uppercase tracking-wide text-[#5c5a52] mb-2">
          {label}
        </span>
      )}
      <select
        data-testid={testId}
        {...rest}
        className={
          "w-full h-12 px-3 rounded-lg border border-[#e2dccf] bg-white focus:outline-none focus:ring-2 focus:ring-[#2B5238] " +
          (rest.className || "")
        }
      >
        {children}
      </select>
    </label>
  );
}

export function Btn({ variant = "brand", className = "", ...rest }) {
  const styles =
    variant === "brand"
      ? "btn-brand"
      : variant === "outline"
        ? "border border-[#e2dccf] hover:bg-[#f0ede4]"
        : variant === "danger"
          ? "bg-[#b03434] hover:bg-[#8f2727] text-white"
          : "bg-[#d47b36] hover:bg-[#bd692c] text-white";
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg text-sm font-semibold transition-colors ${styles} ${className}`}
    />
  );
}

export function Section({ title, subtitle, right, children }) {
  return (
    <section className="mb-8">
      <div className="flex items-end justify-between mb-4 gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl">{title}</h2>
          {subtitle && (
            <p className="text-sm text-[#5c5a52] mt-1">{subtitle}</p>
          )}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ title, hint }) {
  return (
    <div className="card-flat p-10 text-center">
      <div className="font-display text-lg mb-1">{title}</div>
      <div className="text-sm text-[#5c5a52]">{hint}</div>
    </div>
  );
}
