import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";

// Load .env.local and .env if present
for (const fileName of [".env.local", ".env"]) {
  const envPath = path.resolve(process.cwd(), fileName);
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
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

const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error("ERROR: MONGODB_URI is not set in environment or .env.local");
  process.exit(1);
}

const QR_SECRET = process.env.QR_TOKEN_SECRET || "vdl-qr-default-secret-change-me-32ch";

function hashQrToken(rawToken) {
  return crypto.createHmac("sha256", QR_SECRET).update(rawToken.trim()).digest("hex");
}

function encryptQrToken(rawToken) {
  const key = crypto.createHash("sha256").update(QR_SECRET).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(rawToken, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

async function seed() {
  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB.");

  const db = mongoose.connection.db;

  // 1. Seed Admin User
  const adminEmail = "admin@fleetlog.lk";
  const existingAdmin = await db.collection("adminusers").findOne({ email: adminEmail });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash("Admin@12345", 12);
    await db.collection("adminusers").insertOne({
      fullName: "System Administrator",
      email: adminEmail,
      passwordHash,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log("Created Admin: admin@fleetlog.lk / Admin@12345");
  } else {
    console.log("Admin user already exists.");
  }

  // 2. Seed Global Settings
  await db.collection("settings").updateOne(
    { key: "GLOBAL" },
    {
      $setOnInsert: {
        key: "GLOBAL",
        vehicleTypes: ["Prime Mover", "Car", "Van", "Bus", "Truck", "Other"],
        requireOdometerPhoto: false,
        maxImageSizeMb: 10,
        companyName: "FleetLog QR",
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  // 3. Seed Drivers
  const drivers = [
    { fullName: "Kasun Perera", employeeId: "DRV-001", phone: "0771234567", department: "Logistics", status: "ACTIVE" },
    { fullName: "Nimal Silva", employeeId: "DRV-002", phone: "0772345678", department: "Logistics", status: "ACTIVE" },
    { fullName: "Ruwan Fernando", employeeId: "DRV-003", phone: "0773456789", department: "Operations", status: "ACTIVE" },
  ];

  for (const d of drivers) {
    await db.collection("drivers").updateOne(
      { employeeId: d.employeeId },
      { $setOnInsert: { ...d, createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true }
    );
  }
  console.log("Seeded drivers: Kasun Perera, Nimal Silva, Ruwan Fernando.");

  // 4. Seed Vehicle WP ABC-1234
  const existingVehicle = await db.collection("vehicles").findOne({ vehicleNumber: "WP ABC-1234" });
  if (!existingVehicle) {
    const rawToken = crypto.randomBytes(24).toString("base64url");
    await db.collection("vehicles").insertOne({
      vehicleNumber: "WP ABC-1234",
      vehicleType: "Truck",
      brand: "Isuzu",
      model: "NPR",
      fuelType: "Diesel",
      tankCapacity: 100,
      description: "Primary cargo delivery truck",
      notes: "",
      qrTokenHash: hashQrToken(rawToken),
      qrTokenEncrypted: encryptQrToken(rawToken),
      qrTokenLastRotatedAt: new Date(),
      status: "AVAILABLE",
      activeTripId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log(`Created Vehicle WP ABC-1234. Test QR URL: /vehicle/${rawToken}`);
  } else {
    console.log("Vehicle WP ABC-1234 already exists.");
  }

  await mongoose.disconnect();
  console.log("Seed completed successfully.");
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});

