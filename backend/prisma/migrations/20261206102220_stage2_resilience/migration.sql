-- AlterTable
ALTER TABLE "EmergencyCall" ADD COLUMN "countdownExpiresAt" DATETIME;

-- CreateTable
CREATE TABLE "WatchPairingCode" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "watchDeviceId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "claimedAt" DATETIME,
    "claimedByProfileId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "OfflineSyncReceipt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientEventId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "eventType" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL,
    "syncedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resultJson" TEXT
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PatientProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "gender" TEXT NOT NULL,
    "bloodType" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "address" TEXT,
    "gpsLat" REAL,
    "gpsLng" REAL,
    "gpsConsent" BOOLEAN NOT NULL DEFAULT false,
    "hasDisability" BOOLEAN NOT NULL DEFAULT false,
    "disabilityLevel" TEXT NOT NULL DEFAULT 'NONE',
    "visionLevel" TEXT NOT NULL DEFAULT 'GOOD',
    "allergies" TEXT,
    "chronicDiseases" TEXT,
    "isRegisteredInAladaEmergency" BOOLEAN NOT NULL DEFAULT false,
    "watchDeviceId" TEXT,
    "bpThresholdSys" INTEGER NOT NULL DEFAULT 155,
    "bpThresholdDia" INTEGER NOT NULL DEFAULT 95,
    "personalDoctorId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PatientProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PatientProfile_personalDoctorId_fkey" FOREIGN KEY ("personalDoctorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PatientProfile" ("address", "age", "allergies", "bloodType", "chronicDiseases", "createdAt", "disabilityLevel", "firstName", "gender", "gpsConsent", "gpsLat", "gpsLng", "hasDisability", "id", "isRegisteredInAladaEmergency", "lastName", "personalDoctorId", "region", "updatedAt", "userId", "visionLevel") SELECT "address", "age", "allergies", "bloodType", "chronicDiseases", "createdAt", "disabilityLevel", "firstName", "gender", "gpsConsent", "gpsLat", "gpsLng", "hasDisability", "id", "isRegisteredInAladaEmergency", "lastName", "personalDoctorId", "region", "updatedAt", "userId", "visionLevel" FROM "PatientProfile";
DROP TABLE "PatientProfile";
ALTER TABLE "new_PatientProfile" RENAME TO "PatientProfile";
CREATE UNIQUE INDEX "PatientProfile_userId_key" ON "PatientProfile"("userId");
CREATE UNIQUE INDEX "PatientProfile_watchDeviceId_key" ON "PatientProfile"("watchDeviceId");
CREATE INDEX "PatientProfile_region_idx" ON "PatientProfile"("region");
CREATE INDEX "PatientProfile_personalDoctorId_idx" ON "PatientProfile"("personalDoctorId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "WatchPairingCode_code_key" ON "WatchPairingCode"("code");

-- CreateIndex
CREATE INDEX "WatchPairingCode_watchDeviceId_idx" ON "WatchPairingCode"("watchDeviceId");

-- CreateIndex
CREATE INDEX "WatchPairingCode_expiresAt_idx" ON "WatchPairingCode"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "OfflineSyncReceipt_clientEventId_key" ON "OfflineSyncReceipt"("clientEventId");

-- CreateIndex
CREATE INDEX "OfflineSyncReceipt_actorUserId_syncedAt_idx" ON "OfflineSyncReceipt"("actorUserId", "syncedAt");
