import mongoose from "mongoose";
import { google } from "googleapis";
import fs from "fs";
import path from "path";

for (const fileName of [".env.local", ".env"]) {
  const envPath = path.resolve(process.cwd(), fileName);
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      let v = trimmed.slice(eq + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const DO_DELETE = process.argv.includes("--confirm");

async function getDriveClient() {
  const oauth2 = new google.auth.OAuth2(
    process.env.GOOGLE_DRIVE_CLIENT_ID,
    process.env.GOOGLE_DRIVE_CLIENT_SECRET,
    process.env.GOOGLE_DRIVE_REDIRECT_URI || "https://developers.google.com/oauthplayground"
  );
  oauth2.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
  return google.drive({ version: "v3", auth: oauth2 });
}

async function deleteContentsRecursively(drive, folderId, preserveTopFolders = false) {
  let deletedFiles = 0;
  let deletedFolders = 0;

  let pageToken = undefined;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name, mimeType)",
      pageSize: 100,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    for (const item of res.data.files || []) {
      const isFolder = item.mimeType === "application/vnd.google-apps.folder";
      if (isFolder) {
        const sub = await deleteContentsRecursively(drive, item.id, false);
        deletedFiles += sub.deletedFiles;
        deletedFolders += sub.deletedFolders;
        if (!preserveTopFolders) {
          if (DO_DELETE) {
            await drive.files.delete({ fileId: item.id, supportsAllDrives: true });
          }
          deletedFolders += 1;
        }
      } else {
        if (DO_DELETE) {
          await drive.files.delete({ fileId: item.id, supportsAllDrives: true });
        }
        deletedFiles += 1;
      }
    }
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);

  return { deletedFiles, deletedFolders };
}

async function run() {
  console.log(DO_DELETE ? "=== LIVE CLEANUP MODE ===" : "=== DRY RUN (no changes) ===");

  // 1. MongoDB Cleanup
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const collectionsToClear = ["trips", "imagerecords", "auditlogs", "vehicles", "drivers"];

  console.log("\nMongoDB:");
  for (const name of collectionsToClear) {
    const count = await db.collection(name).countDocuments();
    if (DO_DELETE && count > 0) {
      await db.collection(name).deleteMany({});
      console.log(`  Cleared ${name}: ${count} deleted`);
    } else {
      console.log(`  ${name}: ${count} documents`);
    }
  }
  const adminCount = await db.collection("adminusers").countDocuments();
  const settingCount = await db.collection("settings").countDocuments();
  console.log(`  Kept adminusers: ${adminCount}`);
  console.log(`  Kept settings: ${settingCount}`);
  await mongoose.disconnect();

  // 2. Google Drive Cleanup
  console.log("\nGoogle Drive:");
  const drive = await getDriveClient();
  const parentId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const appName = process.env.GOOGLE_DRIVE_APP_FOLDER_NAME || "Vehicle-Daily-Log-Images";

  const rootRes = await drive.files.list({
    q: `name = '${appName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '${parentId}' in parents`,
    fields: "files(id, name)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });

  if (!rootRes.data.files || rootRes.data.files.length === 0) {
    console.log(`  App folder '${appName}' not found.`);
  } else {
    const rootId = rootRes.data.files[0].id;
    const stats = await deleteContentsRecursively(drive, rootId, true);
    console.log(
      `  ${DO_DELETE ? "Deleted" : "Would delete"} ${stats.deletedFiles} files and ${stats.deletedFolders} subfolders inside '${appName}'.`
    );
    console.log("  Kept main folders: Vehicle-Daily-Log-Images/{Fuel-Images, Odometer-Images, Vehicle-Condition, Cleaning-Images}");
  }

  console.log("\nDone.");
}

run().catch((err) => {
  console.error("Cleanup error:", err.message);
  process.exit(1);
});

