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

async function run() {
  const oauth2 = new google.auth.OAuth2(
    process.env.GOOGLE_DRIVE_CLIENT_ID,
    process.env.GOOGLE_DRIVE_CLIENT_SECRET,
    process.env.GOOGLE_DRIVE_REDIRECT_URI || "https://developers.google.com/oauthplayground"
  );
  oauth2.setCredentials({ refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN });
  const drive = google.drive({ version: "v3", auth: oauth2 });
  const parentId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const appName = process.env.GOOGLE_DRIVE_APP_FOLDER_NAME || "Vehicle-Daily-Log-Images";

  async function ensureFolder(name, pid) {
    const q = `name = '${name}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '${pid}' in parents`;
    const res = await drive.files.list({
      q,
      fields: "files(id,name)",
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    if (res.data.files && res.data.files.length > 0) {
      return res.data.files[0];
    }
    const created = await drive.files.create({
      requestBody: { name, mimeType: "application/vnd.google-apps.folder", parents: [pid] },
      fields: "id,name",
      supportsAllDrives: true,
    });
    return created.data;
  }

  const root = await ensureFolder(appName, parentId);
  console.log(`Created/Found App Folder: ${root.name} (ID: ${root.id})`);

  for (const sub of ["Fuel-Images", "Odometer-Images", "Vehicle-Condition", "Cleaning-Images"]) {
    const f = await ensureFolder(sub, root.id);
    console.log(`  - ${f.name} (ID: ${f.id})`);
  }
}

run().catch((err) => {
  console.error("Google Drive setup failed:", err.message);
  process.exit(1);
});

