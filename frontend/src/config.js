// Hidden admin portal base path (overridable at Docker build time via VITE_ADMIN_PATH).
const rawAdminPath = (import.meta.env.VITE_ADMIN_PATH || "/kpm-soc-9f4a").trim();
const normalized = rawAdminPath.startsWith("/") ? rawAdminPath : `/${rawAdminPath}`;

export const ADMIN_BASE = normalized.replace(/\/+$/, "") || "/kpm-soc-9f4a";

export function adminPath(sub = "") {
  if (!sub) return ADMIN_BASE;
  const clean = sub.startsWith("/") ? sub : `/${sub}`;
  return `${ADMIN_BASE}${clean}`;
}
