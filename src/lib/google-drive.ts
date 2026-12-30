import { google, drive_v3 } from "googleapis";
import { Readable } from "stream";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import type { ImageType } from "@/models/ImageRecord";
import { formatColomboDate } from "@/lib/time";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

export const MAX_IMAGE_SIZE_BYTES =
  Number(process.env.MAX_IMAGE_SIZE_MB || 10) * 1024 * 1024;

const folderCache = new Map<string, string>();

function isOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID &&
      process.env.GOOGLE_DRIVE_CLIENT_SECRET &&
      process.env.GOOGLE_DRIVE_REFRESH_TOKEN
  );
}

function isServiceAccountConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_EMAIL &&
      process.env.GOOGLE_DRIVE_PRIVATE_KEY
  );
}

function isGoogleDriveConfigured(): boolean {
  return isOAuthConfigured() || isServiceAccountConfigured();
}

function getDriveClient(): drive_v3.Drive {
  if (isOAuthConfigured()) {
    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_DRIVE_CLIENT_ID,
      process.env.GOOGLE_DRIVE_CLIENT_SECRET,
      process.env.GOOGLE_DRIVE_REDIRECT_URI ||
        "https://developers.google.com/oauthplayground"
    );
    oauth2Client.setCredentials({
      refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN,
    });
    return google.drive({ version: "v3", auth: oauth2Client });
  }

  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) {
    throw new Error(
      "Google Drive credentials are not configured (OAuth2 or Service Account required)."
    );
  }

  const auth = new google.auth.JWT({
    email: clientEmail,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/drive"],
  });

  return google.drive({ version: "v3", auth });
}

async function withRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, attempt * 500));
      }
    }
  }
  throw lastError;
}

async function findOrCreateFolder(
  drive: drive_v3.Drive,
  name: string,
  parentId?: string
): Promise<string> {
  const cacheKey = `${parentId || "root"}:${name}`;
  const cached = folderCache.get(cacheKey);
  if (cached) return cached;

  const escapedName = name.replace(/'/g, "\\'");
  const qParts = [
    `name = '${escapedName}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `trashed = false`,
  ];
  if (parentId) {
    qParts.push(`'${parentId}' in parents`);
  }

  const existing = await withRetry(() =>
    drive.files.list({
      q: qParts.join(" and "),
      fields: "files(id, name)",
      spaces: "drive",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    })
  );

  if (existing.data.files && existing.data.files.length > 0 && existing.data.files[0].id) {
    const id = existing.data.files[0].id;
    folderCache.set(cacheKey, id);
    return id;
  }

  const created = await withRetry(() =>
    drive.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: parentId ? [parentId] : undefined,
      },
      fields: "id",
      supportsAllDrives: true,
    })
  );

  const id = created.data.id;
  if (!id) throw new Error(`Failed to create Drive folder: ${name}`);
  folderCache.set(cacheKey, id);
  return id;
}

function getFolderSegments(
  imageType: ImageType,
  vehicleCode: string,
  tripId: string
): string[] {
  const appRoot = process.env.GOOGLE_DRIVE_APP_FOLDER_NAME || "Vehicle-Daily-Log-Images";
  const dateStr = formatColomboDate(new Date());
  const [year, month] = dateStr.split("-");

  if (imageType === "START_FUEL" || imageType === "END_FUEL" || imageType === "FUEL_RECEIPT") {
    const leaf = imageType === "FUEL_RECEIPT" ? "FUEL_RECEIPTS" : imageType;
    return [appRoot, "Fuel-Images", year, month, vehicleCode, tripId, leaf];
  }
  if (
    imageType === "ODOMETER_START" ||
    imageType === "ODOMETER_END" ||
    imageType === "HANDOVER_OUT" ||
    imageType === "HANDOVER_RETURN"
  ) {
    return [appRoot, "Odometer-Images", year, month, vehicleCode, tripId];
  }
  if (
    imageType === "VEHICLE_CONDITION" ||
    imageType === "PRE_TRIP_CONDITION" ||
    imageType === "HANDOVER_DAMAGE"
  ) {
    return [appRoot, "Vehicle-Condition", year, month, vehicleCode, tripId];
  }
  return [appRoot, "Cleaning-Images", year, month, vehicleCode, tripId];
}

export interface UploadImageParams {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  imageType: ImageType;
  vehicleCode: string;
  tripId: string;
}

export interface UploadImageResult {
  fileId: string;
  storageProvider: "GOOGLE_DRIVE" | "LOCAL_FALLBACK";
  fileName: string;
  mimeType: string;
  fileSize: number;
}

export async function uploadImageToStorage(
  params: UploadImageParams
): Promise<UploadImageResult> {
  const { buffer, fileName, mimeType, imageType, vehicleCode, tripId } = params;

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType.toLowerCase())) {
    throw new Error(`Unsupported image type: ${mimeType}. Allowed: JPG, JPEG, PNG, WEBP.`);
  }
  if (buffer.byteLength > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      `File exceeds maximum allowed size of ${Math.round(MAX_IMAGE_SIZE_BYTES / (1024 * 1024))} MB.`
    );
  }

  const segments = getFolderSegments(imageType, vehicleCode, tripId);

  if (isGoogleDriveConfigured()) {
    const drive = getDriveClient();
    let parentId =
      process.env.GOOGLE_DRIVE_FOLDER_ID ||
      process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID ||
      undefined;
    for (const seg of segments) {
      parentId = await findOrCreateFolder(drive, seg, parentId);
    }

    const safeName = `${imageType}_${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const uploaded = await withRetry(() =>
      drive.files.create({
        requestBody: {
          name: safeName,
          parents: parentId ? [parentId] : undefined,
        },
        media: {
          mimeType,
          body: Readable.from(buffer),
        },
        fields: "id, name",
        supportsAllDrives: true,
      })
    );

    if (!uploaded.data.id) {
      throw new Error("Google Drive upload succeeded without returning a file ID.");
    }

    return {
      fileId: uploaded.data.id,
      storageProvider: "GOOGLE_DRIVE",
      fileName: safeName,
      mimeType,
      fileSize: buffer.byteLength,
    };
  }

  // Local fallback ONLY when explicitly enabled for local development without Google credentials
  if (process.env.ENABLE_LOCAL_UPLOAD_FALLBACK === "true") {
    const relDir = path.join(...segments);
    const baseDir = path.join(process.cwd(), ".local-uploads", relDir);
    await fs.mkdir(baseDir, { recursive: true });
    const safeName = `${imageType}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}_${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const fullPath = path.join(baseDir, safeName);
    await fs.writeFile(fullPath, buffer);
    const fileId = `local:${path.join(relDir, safeName).replace(/\\/g, "/")}`;
    return {
      fileId,
      storageProvider: "LOCAL_FALLBACK",
      fileName: safeName,
      mimeType,
      fileSize: buffer.byteLength,
    };
  }

  throw new Error(
    "Google Drive API is not configured. Set GOOGLE_DRIVE_CLIENT_EMAIL and GOOGLE_DRIVE_PRIVATE_KEY."
  );
}

export async function getImageStream(
  fileId: string,
  storageProvider: "GOOGLE_DRIVE" | "LOCAL_FALLBACK"
): Promise<{ buffer: Buffer; mimeType?: string }> {
  if (storageProvider === "LOCAL_FALLBACK" || fileId.startsWith("local:")) {
    const rel = fileId.replace(/^local:/, "");
    const safeBase = path.resolve(process.cwd(), ".local-uploads");
    const target = path.resolve(safeBase, rel);
    if (!target.startsWith(safeBase)) {
      throw new Error("Invalid file path");
    }
    const buffer = await fs.readFile(target);
    return { buffer };
  }

  const drive = getDriveClient();
  const res = await withRetry(() =>
    drive.files.get(
      { fileId, alt: "media", supportsAllDrives: true },
      { responseType: "arraybuffer" }
    )
  );
  return {
    buffer: Buffer.from(res.data as ArrayBuffer),
  };
}

