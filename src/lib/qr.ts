import crypto from "crypto";

export function generateRawQrToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

function getQrSecret(): string {
  return process.env.QR_TOKEN_SECRET || "vdl-qr-default-secret-change-me-32ch";
}

export function hashQrToken(rawToken: string): string {
  return crypto.createHmac("sha256", getQrSecret()).update(rawToken.trim()).digest("hex");
}

export function encryptQrToken(rawToken: string): string {
  const key = crypto.createHash("sha256").update(getQrSecret()).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(rawToken, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptQrToken(payload: string): string | null {
  try {
    const [ivB64, tagB64, dataB64] = payload.split(".");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const key = crypto.createHash("sha256").update(getQrSecret()).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Extracts raw token from either a full URL like https://domain.com/vehicle/<token>
 * or a plain token string.
 */
export function extractQrToken(scannedValue: string): string {
  const trimmed = scannedValue.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const parts = url.pathname.split("/").filter(Boolean);
      const vehicleIdx = parts.indexOf("vehicle");
      if (vehicleIdx !== -1 && parts[vehicleIdx + 1]) {
        return decodeURIComponent(parts[vehicleIdx + 1]);
      }
      return parts[parts.length - 1] || "";
    }
  } catch {
    // Fall through to raw token handling
  }
  if (trimmed.includes("/vehicle/")) {
    const after = trimmed.split("/vehicle/")[1] || "";
    return after.split(/[?#]/)[0].trim();
  }
  return trimmed;
}

export function generateTripId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `TRP-${y}${m}${d}-${rand}`;
}
