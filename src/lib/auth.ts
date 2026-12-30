import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const ADMIN_SESSION_COOKIE = "vdl_admin_session";
export const DRIVER_SESSION_COOKIE = "vdl_driver_session";

export interface AdminSessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: "SUPER_ADMIN" | "ADMIN" | "VIEWER";
}

export interface DriverSessionPayload {
  driverId: string;
  username: string;
  fullName: string;
  employeeId: string;
  phone: string;
  department: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.ADMIN_JWT_SECRET || "vdl-admin-jwt-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signAdminToken(payload: AdminSessionPayload): Promise<string> {
  return new SignJWT({ ...payload, kind: "ADMIN" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getJwtSecret());
}

export async function verifyAdminToken(token: string): Promise<AdminSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.kind && payload.kind !== "ADMIN") return null;
    if (!payload.userId || !payload.email) return null;
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      fullName: String(payload.fullName || "Admin"),
      role: (payload.role as AdminSessionPayload["role"]) || "ADMIN",
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function signDriverToken(payload: DriverSessionPayload): Promise<string> {
  return new SignJWT({ ...payload, kind: "DRIVER" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(getJwtSecret());
}

export async function verifyDriverToken(token: string): Promise<DriverSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (payload.kind !== "DRIVER") return null;
    if (!payload.driverId || !payload.username) return null;
    return {
      driverId: String(payload.driverId),
      username: String(payload.username),
      fullName: String(payload.fullName || "Driver"),
      employeeId: String(payload.employeeId || ""),
      phone: String(payload.phone || ""),
      department: String(payload.department || "Operations"),
    };
  } catch {
    return null;
  }
}

export async function getDriverSession(): Promise<DriverSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DRIVER_SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifyDriverToken(token);
}
