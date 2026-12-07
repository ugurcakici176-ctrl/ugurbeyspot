import "server-only";

// Admin API'leri için ortak yetki kontrolü: Authorization: Bearer <Firebase ID token> →
// admins/{uid} kaydı (status "active" + rol). "okuma" editörü de kabul eder; "yazma"
// yalnız super_admin ve admin içindir.
import { NextResponse } from "next/server";

import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

export type AdminRole = "super_admin" | "admin" | "editor";
export type AdminAccess = "read" | "write";

export interface VerifiedAdmin {
  uid: string;
  email: string | null;
  role: AdminRole;
  /** super_admin ya da admin */
  canWrite: boolean;
}

const READ_ROLES: readonly AdminRole[] = ["super_admin", "admin", "editor"];
const WRITE_ROLES: readonly AdminRole[] = ["super_admin", "admin"];

/** Kullanıcıya gösterilebilir mesajlı HTTP hatası */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Bearer jetonu doğrular; yetki yoksa null döner (hata fırlatmaz). */
export async function verifyAdminRequest(
  request: Request,
  access: AdminAccess = "read",
): Promise<VerifiedAdmin | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;

  try {
    const token = await getAdminAuth().verifyIdToken(authorization.slice(7));
    const snapshot = await getAdminDb().collection("admins").doc(token.uid).get();
    const data = snapshot.data();
    const role = data?.role as AdminRole | undefined;

    if (!snapshot.exists || data?.status !== "active" || !role || !READ_ROLES.includes(role)) {
      return null;
    }

    const canWrite = WRITE_ROLES.includes(role);
    if (access === "write" && !canWrite) return null;

    return { uid: token.uid, email: token.email ?? null, role, canWrite };
  } catch {
    return null;
  }
}

/** verifyAdminRequest + yetkisizse HttpError (401/403) */
export async function requireAdmin(
  request: Request,
  access: AdminAccess = "read",
): Promise<VerifiedAdmin> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    throw new HttpError(401, "Oturum bulunamadı; yeniden giriş yap.");
  }

  const admin = await verifyAdminRequest(request, "read");
  if (!admin) throw new HttpError(401, "Yetkisiz erişim.");
  if (access === "write" && !admin.canWrite) {
    throw new HttpError(403, "Bu işlem için yönetici yetkisi gerekir.");
  }
  return admin;
}

/**
 * Route handler sarmalayıcısı: dönen nesneyi JSON yapar; HttpError → { ok: false, msg }
 * ve ilgili durum kodu, beklenmeyen hata → 500.
 */
export function jsonHandler<C = unknown>(
  fn: (request: Request, context: C) => Promise<Record<string, unknown>>,
) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      return NextResponse.json(await fn(request, context), {
        headers: { "cache-control": "no-store" },
      });
    } catch (error) {
      if (error instanceof HttpError) {
        return NextResponse.json({ ok: false, msg: error.message }, { status: error.status });
      }
      console.error("[admin-api]", error);
      return NextResponse.json({ ok: false, msg: "Beklenmeyen bir hata oluştu." }, { status: 500 });
    }
  };
}

/** JSON gövdeyi boyut sınırıyla okur (bozuksa boş nesne) */
export async function readJsonBody(request: Request, maxBytes = 40_000): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "İstek çok büyük.");
  if (!text) return {};
  try {
    const value = JSON.parse(text) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    throw new HttpError(400, "Geçersiz istek gövdesi.");
  }
}
