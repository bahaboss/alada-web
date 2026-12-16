-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CITIZEN',
    "adminPinHash" TEXT,
    "specialization" TEXT,
    "region" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PatientProfile" (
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
    "personalDoctorId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PatientProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PatientProfile_personalDoctorId_fkey" FOREIGN KEY ("personalDoctorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WardDependent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "guardianUserId" TEXT NOT NULL,
    "wardProfileId" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "isElderlyPriority" BOOLEAN NOT NULL DEFAULT false,
    "watchDeviceId" TEXT,
    "bpThresholdSys" INTEGER NOT NULL DEFAULT 155,
    "bpThresholdDia" INTEGER NOT NULL DEFAULT 95,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WardDependent_guardianUserId_fkey" FOREIGN KEY ("guardianUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WardDependent_wardProfileId_fkey" FOREIGN KEY ("wardProfileId") REFERENCES "PatientProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HealthTelemetry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "systolicBp" INTEGER,
    "diastolicBp" INTEGER,
    "heartRate" INTEGER,
    "spo2" INTEGER,
    "gpsLat" REAL,
    "gpsLng" REAL,
    "isAnomaly" BOOLEAN NOT NULL DEFAULT false,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HealthTelemetry_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PatientProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmergencyCall" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COUNTDOWN',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "gpsLat" REAL,
    "gpsLng" REAL,
    "region" TEXT NOT NULL,
    "symptoms" TEXT,
    "latestBp" TEXT,
    "latestHr" INTEGER,
    "dispatcherCalledPatient" BOOLEAN NOT NULL DEFAULT false,
    "assignedBrigadeId" TEXT,
    "targetHospitalId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EmergencyCall_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PatientProfile" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EmergencyCall_assignedBrigadeId_fkey" FOREIGN KEY ("assignedBrigadeId") REFERENCES "Brigade" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EmergencyCall_targetHospitalId_fkey" FOREIGN KEY ("targetHospitalId") REFERENCES "Facility" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Facility" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "gpsLat" REAL NOT NULL,
    "gpsLng" REAL NOT NULL,
    "is24x7" BOOLEAN NOT NULL DEFAULT false,
    "phone" TEXT,
    "departmentsJson" TEXT NOT NULL DEFAULT '[]',
    "availableMedicinesJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Brigade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "currentLat" REAL,
    "currentLng" REAL,
    "status" TEXT NOT NULL DEFAULT 'OFFLINE',
    "facilityId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Brigade_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ShiftSchedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "brigadeId" TEXT,
    "staffUserId" TEXT NOT NULL,
    "shiftDate" DATETIME NOT NULL,
    "shiftStart" DATETIME NOT NULL,
    "shiftEnd" DATETIME NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "createdByAdminId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ShiftSchedule_brigadeId_fkey" FOREIGN KEY ("brigadeId") REFERENCES "Brigade" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ShiftSchedule_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ShiftSchedule_createdByAdminId_fkey" FOREIGN KEY ("createdByAdminId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "patientProfileId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "appointmentDate" DATETIME NOT NULL,
    "timeSlot" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'IN_PERSON',
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Appointment_patientProfileId_fkey" FOREIGN KEY ("patientProfileId") REFERENCES "PatientProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Appointment_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "Facility" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BloodDonation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "donorUserId" TEXT NOT NULL,
    "bloodType" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "lastDonationDate" DATETIME,
    "isAvailableUrgent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BloodDonation_donorUserId_fkey" FOREIGN KEY ("donorUserId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MedicationReminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "medicineName" TEXT NOT NULL,
    "dosage" TEXT NOT NULL,
    "scheduleTimesJson" TEXT NOT NULL DEFAULT '[]',
    "takenLogsJson" TEXT NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MedicationReminder_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "PatientProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ConsultationMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "chatType" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConsultationMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ConsultationMessage_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetEntity" TEXT NOT NULL,
    "targetId" TEXT,
    "details" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_region_idx" ON "User"("role", "region");

-- CreateIndex
CREATE UNIQUE INDEX "PatientProfile_userId_key" ON "PatientProfile"("userId");

-- CreateIndex
CREATE INDEX "PatientProfile_region_idx" ON "PatientProfile"("region");

-- CreateIndex
CREATE INDEX "PatientProfile_personalDoctorId_idx" ON "PatientProfile"("personalDoctorId");

-- CreateIndex
CREATE UNIQUE INDEX "WardDependent_watchDeviceId_key" ON "WardDependent"("watchDeviceId");

-- CreateIndex
CREATE INDEX "WardDependent_wardProfileId_idx" ON "WardDependent"("wardProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "WardDependent_guardianUserId_wardProfileId_key" ON "WardDependent"("guardianUserId", "wardProfileId");

-- CreateIndex
CREATE INDEX "HealthTelemetry_profileId_recordedAt_idx" ON "HealthTelemetry"("profileId", "recordedAt");

-- CreateIndex
CREATE INDEX "HealthTelemetry_isAnomaly_idx" ON "HealthTelemetry"("isAnomaly");

-- CreateIndex
CREATE INDEX "EmergencyCall_status_region_idx" ON "EmergencyCall"("status", "region");

-- CreateIndex
CREATE INDEX "EmergencyCall_profileId_idx" ON "EmergencyCall"("profileId");

-- CreateIndex
CREATE INDEX "EmergencyCall_assignedBrigadeId_idx" ON "EmergencyCall"("assignedBrigadeId");

-- CreateIndex
CREATE INDEX "EmergencyCall_createdAt_idx" ON "EmergencyCall"("createdAt");

-- CreateIndex
CREATE INDEX "Facility_type_region_idx" ON "Facility"("type", "region");

-- CreateIndex
CREATE UNIQUE INDEX "Brigade_code_key" ON "Brigade"("code");

-- CreateIndex
CREATE INDEX "Brigade_region_status_idx" ON "Brigade"("region", "status");

-- CreateIndex
CREATE INDEX "Brigade_facilityId_idx" ON "Brigade"("facilityId");

-- CreateIndex
CREATE INDEX "ShiftSchedule_region_shiftDate_idx" ON "ShiftSchedule"("region", "shiftDate");

-- CreateIndex
CREATE INDEX "ShiftSchedule_staffUserId_shiftDate_idx" ON "ShiftSchedule"("staffUserId", "shiftDate");

-- CreateIndex
CREATE INDEX "ShiftSchedule_brigadeId_idx" ON "ShiftSchedule"("brigadeId");

-- CreateIndex
CREATE INDEX "Appointment_doctorId_appointmentDate_idx" ON "Appointment"("doctorId", "appointmentDate");

-- CreateIndex
CREATE INDEX "Appointment_patientProfileId_idx" ON "Appointment"("patientProfileId");

-- CreateIndex
CREATE INDEX "Appointment_facilityId_appointmentDate_idx" ON "Appointment"("facilityId", "appointmentDate");

-- CreateIndex
CREATE INDEX "BloodDonation_bloodType_region_status_idx" ON "BloodDonation"("bloodType", "region", "status");

-- CreateIndex
CREATE INDEX "BloodDonation_donorUserId_idx" ON "BloodDonation"("donorUserId");

-- CreateIndex
CREATE INDEX "MedicationReminder_profileId_isActive_idx" ON "MedicationReminder"("profileId", "isActive");

-- CreateIndex
CREATE INDEX "ConsultationMessage_senderId_receiverId_createdAt_idx" ON "ConsultationMessage"("senderId", "receiverId", "createdAt");

-- CreateIndex
CREATE INDEX "ConsultationMessage_receiverId_isRead_idx" ON "ConsultationMessage"("receiverId", "isRead");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "AuditLog"("actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetEntity_createdAt_idx" ON "AuditLog"("targetEntity", "createdAt");
