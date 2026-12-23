# FleetLog QR — QR-Based Vehicle Daily Log & Fuel Management System

A production-ready, mobile-first web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas (Mongoose)**, and **Google Drive API** for managing daily vehicle trips, fuel meter photo evidence, odometer readings, cleaning status, and maintenance alerts.

---

## Key Features

- **Passwordless Driver Mobile Workflow**: Drivers scan the vehicle QR code (no login/PIN required), select their name from a searchable list, and log trips.
- **Strict Single-Active-Trip Concurrency**: Enforced with a MongoDB partial unique index (`unique_active_trip_per_vehicle`) and atomic reservation.
- **Cross-Driver Unfinished Trip Closure**:
  - If Driver A leaves a trip open and Driver B scans the same vehicle QR code, Driver B is prevented from starting a new trip until completing Driver A's unfinished trip with a mandatory fuel meter photo and odometer reading.
  - Preserves Driver A's identity and start timestamp, records Driver B as `completedBy`, sets `closureMethod = COMPLETED_BY_NEXT_DRIVER`, and stores a separate `closureTimestamp` (never inventing `actualEndTime`).
  - Once closed, Driver B can immediately start a separate independent trip.
- **Google Drive Image Storage**: Organizes all uploaded images server-side under `Vehicle-Management/Fuel-Images/Year/Month/Vehicle-ID/Trip-ID/...`, `Odometer-Images/`, `Vehicle-Condition/`, and `Cleaning-Images/`.
- **Secure Admin Console**: JWT HTTP-only cookie authentication, vehicle & QR code management (download, print labels, regenerate), driver management, trip inspection with side-by-side fuel image comparison, audited manual trip closure/corrections, and PDF/Excel report exports.
- **Timezone**: All displays formatted in `Asia/Colombo` (UTC+05:30) while storing UTC timestamps.
- **PWA Support**: Installable mobile web app with manifest and mobile-optimized viewport.

---

## 1. Environment Variables Setup

Copy `.env.example` to `.env.local` and configure:

```bash
cp .env.example .env.local
```

Required variables:
- `MONGODB_URI`: MongoDB Atlas connection string.
- `ADMIN_JWT_SECRET`: Strong random secret (32+ chars) for signing admin session cookies.
- `QR_TOKEN_SECRET`: Strong random secret (32+ chars) for HMAC-hashing and encrypting vehicle QR tokens.
- `GOOGLE_DRIVE_CLIENT_EMAIL`: Google Cloud Service Account email.
- `GOOGLE_DRIVE_PRIVATE_KEY`: Service Account private key (keep `\n` escaped in `.env.local`).
- `GOOGLE_DRIVE_ROOT_FOLDER_ID`: Optional Google Drive folder ID shared with the Service Account.
- `ENABLE_LOCAL_UPLOAD_FALLBACK`: Keep `false` in production. Set to `true` only if testing locally without Google Drive credentials.

---

## 2. MongoDB Atlas Setup

1. Create a free or dedicated cluster in **MongoDB Atlas**.
2. Create a database user and whitelist your application IP (or `0.0.0.0/0` for cloud deployments).
3. Put the connection string in `MONGODB_URI` in `.env.local`.
4. Mongoose automatically creates the critical partial unique index `unique_active_trip_per_vehicle` on `trips` (`{ vehicleId: 1 }` where `tripStatus: "ACTIVE"`).

---

## 3. Google Drive API Configuration

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create/select a project.
2. Enable the **Google Drive API**.
3. Create a **Service Account** (`IAM & Admin > Service Accounts`) and generate a **JSON Key**.
4. Copy `client_email` into `GOOGLE_DRIVE_CLIENT_EMAIL` and `private_key` into `GOOGLE_DRIVE_PRIVATE_KEY`.
5. In Google Drive, create a root folder (e.g., `FleetLog-Storage`), share it as **Editor** with the Service Account email, and copy its folder ID from the URL into `GOOGLE_DRIVE_ROOT_FOLDER_ID`.

---

## 4. Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Seed initial Admin, Drivers (Kasun Perera, Nimal Silva), and Vehicle (WP ABC-1234)
node scripts/seed.mjs

# 3. Run development server
npm run dev
```

Default seeded Admin login:
- URL: `http://localhost:3000/admin/login`
- Email: `admin@fleetlog.lk`
- Password: `Admin@12345` (change immediately in production)

---

## 5. Production Deployment

1. Build and verify:
   ```bash
   npm run build
   npm start
   ```
2. Deploy to **Vercel**, **Railway**, **Render**, or a VPS behind HTTPS (camera QR scanning on iOS/Android requires HTTPS in production).
3. Set all environment variables from `.env.example` in your hosting provider's dashboard with `ENABLE_LOCAL_UPLOAD_FALLBACK=false`.
