import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

/**
 * ALADA Comprehensive Turkmen Synthetic Demo Seed
 *
 * SAFETY COMPLIANCE:
 * - 100% synthetic/fictional demo identities and facilities.
 * - Covers all 5 velayats (Ahal, Balkan, Daşoguz, Lebap, Mary) + Aşgabat & Arkadag.
 */

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'Alada2026!';
const DEMO_ADMIN_PIN = '202601';

async function main(): Promise<void> {
  console.log('\n[seed] Arassalanýar we täze Türkmen sintetiki demo maglumatlary ýüklenýär...');

  // Clean existing records in foreign-key-safe order
  await prisma.offlineSyncReceipt.deleteMany();
  await prisma.watchPairingCode.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.consultationMessage.deleteMany();
  await prisma.medicationReminder.deleteMany();
  await prisma.bloodDonation.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.shiftSchedule.deleteMany();
  await prisma.emergencyCall.deleteMany();
  await prisma.healthTelemetry.deleteMany();
  await prisma.wardDependent.deleteMany();
  await prisma.brigade.deleteMany();
  await prisma.facility.deleteMany();
  await prisma.patientProfile.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const adminPinHash = await bcrypt.hash(DEMO_ADMIN_PIN, 10);

  // -------------------------------------------------------------------------
  // 1. Staff Accounts: 1 Secret Admin, 2 Dispatchers, 4 Doctors
  // -------------------------------------------------------------------------
  const admin = await prisma.user.create({
    data: {
      phone: '+99365000001',
      email: 'admin@alada.tm',
      passwordHash,
      role: 'ADMIN',
      adminPinHash,
      specialization: 'Ulgam howpsuzlygy we dolandyryş',
      region: 'ASHGABAT',
    },
  });

  const dispatcherAshgabat = await prisma.user.create({
    data: {
      phone: '+99365100101',
      email: 'dispetcer1@alada.tm',
      passwordHash,
      role: 'DISPATCHER',
      specialization: 'Uly nobatçy dispetçer (Aşgabat)',
      region: 'ASHGABAT',
    },
  });

  const dispatcherArkadag = await prisma.user.create({
    data: {
      phone: '+99365100102',
      email: 'dispetcer2@alada.tm',
      passwordHash,
      role: 'DISPATCHER',
      specialization: 'Sebitleýin nobatçy dispetçer (Arkadag / Ahal)',
      region: 'ARKADAG',
    },
  });

  const docCardiologist = await prisma.user.create({
    data: {
      phone: '+99365200201',
      email: 'kardiolog@alada.tm',
      passwordHash,
      role: 'DOCTOR',
      specialization: 'Kardiolog',
      region: 'ASHGABAT',
    },
  });

  const docTherapist = await prisma.user.create({
    data: {
      phone: '+99365200202',
      email: 'terapewt@alada.tm',
      passwordHash,
      role: 'DOCTOR',
      specialization: 'Terapewt',
      region: 'ARKADAG',
    },
  });

  const docOphthalmologist = await prisma.user.create({
    data: {
      phone: '+99365200203',
      email: 'oftalmolog@alada.tm',
      passwordHash,
      role: 'DOCTOR',
      specialization: 'Oftalmolog',
      region: 'MARY',
    },
  });

  const docDuty = await prisma.user.create({
    data: {
      phone: '+99365200204',
      email: 'nobatcy@alada.tm',
      passwordHash,
      role: 'DOCTOR',
      specialization: 'Nobatçy lukman',
      region: 'LEBAP',
    },
  });

  // -------------------------------------------------------------------------
  // 2. Citizens (3) + Elderly Wards (2) with Alada Watch Devices
  // -------------------------------------------------------------------------
  const citizenMerdan = await prisma.user.create({
    data: {
      phone: '+99365300301',
      email: 'merdan@alada.tm',
      passwordHash,
      role: 'CITIZEN',
      region: 'ASHGABAT',
      patientProfile: {
        create: {
          firstName: 'Merdan',
          lastName: 'Saparow',
          age: 42,
          gender: 'MALE',
          bloodType: 'O_POS',
          region: 'ASHGABAT',
          address: 'Aşgabat ş., Magtymguly şaýoly, jaý 84 (synag salgysy)',
          gpsLat: 37.9512,
          gpsLng: 58.3794,
          gpsConsent: true,
          hasDisability: false,
          disabilityLevel: 'NONE',
          visionLevel: 'GOOD',
          allergies: null,
          chronicDiseases: null,
          isRegisteredInAladaEmergency: true,
          personalDoctorId: docCardiologist.id,
        },
      },
    },
    include: { patientProfile: true },
  });

  const citizenGulsat = await prisma.user.create({
    data: {
      phone: '+99365300302',
      email: 'gulsat@alada.tm',
      passwordHash,
      role: 'CITIZEN',
      region: 'MARY',
      patientProfile: {
        create: {
          firstName: 'Gülşat',
          lastName: 'Ataýewa',
          age: 58,
          gender: 'FEMALE',
          bloodType: 'B_POS',
          region: 'MARY',
          address: 'Mary ş., Mollanepes köçesi, jaý 19 (synag salgysy)',
          gpsLat: 37.5964,
          gpsLng: 61.8328,
          gpsConsent: true,
          hasDisability: true,
          disabilityLevel: 'GROUP_2',
          visionLevel: 'LOW',
          allergies: 'Aspirin (asetilsalisil turşusy)',
          chronicDiseases: 'Glaukoma başlangyç derejesi, arterial gipertoniýa I dereje',
          isRegisteredInAladaEmergency: true,
          personalDoctorId: docOphthalmologist.id,
        },
      },
    },
    include: { patientProfile: true },
  });

  const citizenDowlet = await prisma.user.create({
    data: {
      phone: '+99365300303',
      email: 'dowlet@alada.tm',
      passwordHash,
      role: 'CITIZEN',
      region: 'LEBAP',
      patientProfile: {
        create: {
          firstName: 'Döwletgeldi',
          lastName: 'Nuryýew',
          age: 29,
          gender: 'MALE',
          bloodType: 'O_NEG',
          region: 'LEBAP',
          address: 'Türkmenabat ş., Bitarap Türkmenistan köçesi, jaý 52 (synag salgysy)',
          gpsLat: 39.0765,
          gpsLng: 63.5812,
          gpsConsent: true,
          hasDisability: false,
          disabilityLevel: 'NONE',
          visionLevel: 'GOOD',
          allergies: null,
          chronicDiseases: null,
          isRegisteredInAladaEmergency: true,
          personalDoctorId: docDuty.id,
        },
      },
    },
    include: { patientProfile: true },
  });

  // Elderly Ward 1 — Mother in Ashgabat paired with ALADA-WATCH-001
  const wardProfileMother = await prisma.patientProfile.create({
    data: {
      firstName: 'Ogulnabat',
      lastName: 'Saparowa',
      age: 74,
      gender: 'FEMALE',
      bloodType: 'A_POS',
      region: 'ASHGABAT',
      address: 'Aşgabat ş., Arçabil şaýoly, jaý 31 (synag salgysy)',
      gpsLat: 37.9045,
      gpsLng: 58.3482,
      gpsConsent: true,
      hasDisability: true,
      disabilityLevel: 'GROUP_2',
      visionLevel: 'LOW',
      allergies: 'Penisillin toparyndaky antibiotikler',
      chronicDiseases: 'Arterial gipertoniýa II dereje, ýürek ritminiň bozulmasy',
      isRegisteredInAladaEmergency: true,
      personalDoctorId: docCardiologist.id,
      watchDeviceId: 'ALADA-WATCH-001',
      bpThresholdSys: 155,
      bpThresholdDia: 95,
    },
  });

  await prisma.wardDependent.create({
    data: {
      guardianUserId: citizenMerdan.id,
      wardProfileId: wardProfileMother.id,
      relation: 'Ejesi',
      isElderlyPriority: true,
      watchDeviceId: 'ALADA-WATCH-001',
      bpThresholdSys: 155,
      bpThresholdDia: 95,
    },
  });

  // Elderly Ward 2 — Father in Arkadag paired with ALADA-WATCH-002
  const wardProfileFather = await prisma.patientProfile.create({
    data: {
      firstName: 'Orazmyrat',
      lastName: 'Saparow',
      age: 78,
      gender: 'MALE',
      bloodType: 'O_POS',
      region: 'ARKADAG',
      address: 'Arkadag ş., Aba Annaýew şaýoly, jaý 14 (synag salgysy)',
      gpsLat: 38.0698,
      gpsLng: 58.0785,
      gpsConsent: true,
      hasDisability: false,
      disabilityLevel: 'NONE',
      visionLevel: 'MODERATE',
      allergies: 'Ýod saklaýan serişdeler',
      chronicDiseases: 'Işemiki ýürek keseli, süýjüli diabet (2-nji görnüş)',
      isRegisteredInAladaEmergency: true,
      personalDoctorId: docTherapist.id,
      watchDeviceId: 'ALADA-WATCH-002',
      bpThresholdSys: 150,
      bpThresholdDia: 92,
    },
  });

  await prisma.wardDependent.create({
    data: {
      guardianUserId: citizenMerdan.id,
      wardProfileId: wardProfileFather.id,
      relation: 'Kakasy',
      isElderlyPriority: true,
      watchDeviceId: 'ALADA-WATCH-002',
      bpThresholdSys: 150,
      bpThresholdDia: 92,
    },
  });

  // -------------------------------------------------------------------------
  // 3. Hospitals (8) & 24/7 Pharmacies (7) across all 7 regions
  // -------------------------------------------------------------------------
  const standardDepartments = JSON.stringify([
    'Tiz kömek we reanimasiýa',
    'Kardiologiýa',
    'Terapiýa',
    'Oftalmologiýa',
    'Hirurgiýa',
    'Diagnostika',
  ]);

  const otcStockCore = JSON.stringify([
    'Elektron tonometr (gan basyş ölçeýji)',
    'Oral regidratasiýa duzlary',
    'Steril hasa we ilkinji kömek daňy toplumy',
    'Izotoniki deňiz suwy burun spreýi',
    'Spirtsiz antiseptik ergin',
    'Sanly beden termometri',
    'Çopantelpek we narpyz ösümlik çaýy',
  ]);

  const hospitalAshgabatCardio = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Aşgabat Halkara Kardiologiýa we Gyssagly Lukmançylyk Merkezi (Synag)',
      region: 'ASHGABAT',
      address: 'Aşgabat ş., Görogly köçesi 112',
      gpsLat: 37.9225,
      gpsLng: 58.3612,
      is24x7: true,
      phone: '+99312400103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalAshgabatCentral = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Aşgabat Şäher Merkezi Tiz Kömek Keselhanasy (Synag)',
      region: 'ASHGABAT',
      address: 'Aşgabat ş., Bitarap Türkmenistan şaýoly 68',
      gpsLat: 37.9548,
      gpsLng: 58.3421,
      is24x7: true,
      phone: '+99312400203',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalArkadag = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Arkadag Şäher Köpugurly Sanly Hassahanasy (Synag)',
      region: 'ARKADAG',
      address: 'Arkadag ş., Saglyk şaýoly 7',
      gpsLat: 38.0715,
      gpsLng: 58.0724,
      is24x7: true,
      phone: '+99312570103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalAhal = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Ahal Welaýat Köpugurly Hassahanasy (Änew, Synag)',
      region: 'AHAL',
      address: 'Änew ş., Galkynyş köçesi 24',
      gpsLat: 37.8942,
      gpsLng: 58.5241,
      is24x7: true,
      phone: '+99313730103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalBalkan = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Balkan Welaýat Gyssagly Lukmançylyk Merkezi (Balkanabat, Synag)',
      region: 'BALKAN',
      address: 'Balkanabat ş., Magtymguly şaýoly 41',
      gpsLat: 39.5122,
      gpsLng: 54.3655,
      is24x7: true,
      phone: '+99322260103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalDashoguz = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Daşoguz Welaýat Köpugurly Hassahanasy (Synag)',
      region: 'DASHOGUZ',
      address: 'Daşoguz ş., Görogly beg köçesi 89',
      gpsLat: 41.8381,
      gpsLng: 59.9642,
      is24x7: true,
      phone: '+99332290103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalLebap = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Lebap Welaýat Köpugurly Hassahanasy (Türkmenabat, Synag)',
      region: 'LEBAP',
      address: 'Türkmenabat ş., S.A. Nyýazow şaýoly 105',
      gpsLat: 39.0748,
      gpsLng: 63.5764,
      is24x7: true,
      phone: '+99342230103',
      departmentsJson: standardDepartments,
    },
  });

  const hospitalMary = await prisma.facility.create({
    data: {
      type: 'HOSPITAL',
      name: 'Mary Welaýat Gyssagly Kömek we Diagnostika Hassahanasy (Synag)',
      region: 'MARY',
      address: 'Mary ş., Kemine köçesi 63',
      gpsLat: 37.5951,
      gpsLng: 61.8291,
      is24x7: true,
      phone: '+99352270103',
      departmentsJson: standardDepartments,
    },
  });

  // 7 Regional 24/7 Pharmacies
  await prisma.facility.createMany({
    data: [
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №1 — Aşgabat (24/7)',
        region: 'ASHGABAT',
        address: 'Aşgabat ş., Magtymguly şaýoly 90',
        gpsLat: 37.9488,
        gpsLng: 58.3745,
        is24x7: true,
        phone: '+99312411101',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №2 — Arkadag Akylly Şäher (24/7)',
        region: 'ARKADAG',
        address: 'Arkadag ş., Kärizek şaýoly 12',
        gpsLat: 38.0672,
        gpsLng: 58.0769,
        is24x7: true,
        phone: '+99312571102',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №3 — Ahal / Änew (24/7)',
        region: 'AHAL',
        address: 'Änew ş., Parahatçylyk köçesi 9',
        gpsLat: 37.8911,
        gpsLng: 58.5288,
        is24x7: true,
        phone: '+99313731103',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №4 — Balkanabat (24/7)',
        region: 'BALKAN',
        address: 'Balkanabat ş., Hazar köçesi 18',
        gpsLat: 39.5094,
        gpsLng: 54.3698,
        is24x7: true,
        phone: '+99322261104',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №5 — Daşoguz (24/7)',
        region: 'DASHOGUZ',
        address: 'Daşoguz ş., Şabat şaýoly 33',
        gpsLat: 41.8349,
        gpsLng: 59.9691,
        is24x7: true,
        phone: '+99332291105',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №6 — Türkmenabat (24/7)',
        region: 'LEBAP',
        address: 'Türkmenabat ş., Amyderýa köçesi 47',
        gpsLat: 39.0719,
        gpsLng: 63.5804,
        is24x7: true,
        phone: '+99342231106',
        availableMedicinesJson: otcStockCore,
      },
      {
        type: 'PHARMACY',
        name: 'Alada Dermanhana №7 — Mary (24/7)',
        region: 'MARY',
        address: 'Mary ş., Murgap şaýoly 28',
        gpsLat: 37.5924,
        gpsLng: 61.8339,
        is24x7: true,
        phone: '+99352271107',
        availableMedicinesJson: otcStockCore,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 4. 8 Ambulance Brigades across all 7 regions
  // -------------------------------------------------------------------------
  const brigadeB01 = await prisma.brigade.create({
    data: {
      code: 'B-01',
      specialization: 'CARDIOLOGY',
      region: 'ASHGABAT',
      currentLat: 37.9182,
      currentLng: 58.3549,
      status: 'AVAILABLE',
      facilityId: hospitalAshgabatCardio.id,
    },
  });

  const brigadeB02 = await prisma.brigade.create({
    data: {
      code: 'B-02',
      specialization: 'REANIMATION',
      region: 'ASHGABAT',
      currentLat: 37.9531,
      currentLng: 58.3472,
      status: 'AVAILABLE',
      facilityId: hospitalAshgabatCentral.id,
    },
  });

  const brigadeB03 = await prisma.brigade.create({
    data: {
      code: 'B-03',
      specialization: 'CARDIOLOGY',
      region: 'ARKADAG',
      currentLat: 38.0709,
      currentLng: 58.0741,
      status: 'AVAILABLE',
      facilityId: hospitalArkadag.id,
    },
  });

  await prisma.brigade.createMany({
    data: [
      {
        code: 'B-04',
        specialization: 'GENERAL',
        region: 'AHAL',
        currentLat: 37.8935,
        currentLng: 58.5254,
        status: 'AVAILABLE',
        facilityId: hospitalAhal.id,
      },
      {
        code: 'B-05',
        specialization: 'REANIMATION',
        region: 'BALKAN',
        currentLat: 39.5115,
        currentLng: 54.3662,
        status: 'AVAILABLE',
        facilityId: hospitalBalkan.id,
      },
      {
        code: 'B-06',
        specialization: 'GENERAL',
        region: 'DASHOGUZ',
        currentLat: 41.8371,
        currentLng: 59.9655,
        status: 'AVAILABLE',
        facilityId: hospitalDashoguz.id,
      },
      {
        code: 'B-07',
        specialization: 'REANIMATION',
        region: 'LEBAP',
        currentLat: 39.0742,
        currentLng: 63.5778,
        status: 'AVAILABLE',
        facilityId: hospitalLebap.id,
      },
      {
        code: 'B-08',
        specialization: 'CARDIOLOGY',
        region: 'MARY',
        currentLat: 37.5945,
        currentLng: 61.8309,
        status: 'AVAILABLE',
        facilityId: hospitalMary.id,
      },
    ],
  });

  // -------------------------------------------------------------------------
  // 5. Telemetry History, Completed Emergencies, Shifts, Appointments, Donors
  // -------------------------------------------------------------------------
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000);

  await prisma.healthTelemetry.createMany({
    data: [
      {
        profileId: wardProfileMother.id,
        source: 'WATCH',
        systolicBp: 132,
        diastolicBp: 84,
        heartRate: 74,
        spo2: 97,
        gpsLat: 37.9045,
        gpsLng: 58.3482,
        isAnomaly: false,
        recordedAt: hoursAgo(18),
      },
      {
        profileId: wardProfileMother.id,
        source: 'WATCH',
        systolicBp: 138,
        diastolicBp: 86,
        heartRate: 78,
        spo2: 97,
        gpsLat: 37.9045,
        gpsLng: 58.3482,
        isAnomaly: false,
        recordedAt: hoursAgo(12),
      },
      {
        profileId: wardProfileMother.id,
        source: 'WATCH',
        systolicBp: 146,
        diastolicBp: 90,
        heartRate: 82,
        spo2: 96,
        gpsLat: 37.9045,
        gpsLng: 58.3482,
        isAnomaly: false,
        recordedAt: hoursAgo(4),
      },
      {
        profileId: wardProfileFather.id,
        source: 'WATCH',
        systolicBp: 136,
        diastolicBp: 82,
        heartRate: 71,
        spo2: 98,
        gpsLat: 38.0698,
        gpsLng: 58.0785,
        isAnomaly: false,
        recordedAt: hoursAgo(6),
      },
      {
        profileId: citizenMerdan.patientProfile!.id,
        source: 'HEALTH_CONNECT',
        systolicBp: 122,
        diastolicBp: 78,
        heartRate: 68,
        spo2: 99,
        gpsLat: 37.9512,
        gpsLng: 58.3794,
        isAnomaly: false,
        recordedAt: hoursAgo(3),
      },
      {
        profileId: citizenGulsat.patientProfile!.id,
        source: 'APPLE_HEALTH',
        systolicBp: 134,
        diastolicBp: 85,
        heartRate: 75,
        spo2: 98,
        gpsLat: 37.5964,
        gpsLng: 61.8328,
        isAnomaly: false,
        recordedAt: hoursAgo(5),
      },
    ],
  });

  // Historical completed emergency responses + 1 pending live call for Dispatcher demo
  await prisma.emergencyCall.createMany({
    data: [
      {
        profileId: wardProfileFather.id,
        triggeredBy: 'BP_ANOMALY',
        status: 'COMPLETED',
        priority: 'HIGH',
        gpsLat: 38.0698,
        gpsLng: 58.0785,
        region: 'ARKADAG',
        symptoms: 'Gijeki gan basyşynyň ýokarlanmasy (164/98 mmHg) — brigada ýerinde kömek berdi',
        latestBp: '164/98',
        latestHr: 96,
        dispatcherCalledPatient: true,
        assignedBrigadeId: brigadeB03.id,
        targetHospitalId: hospitalArkadag.id,
        createdAt: hoursAgo(48),
      },
      {
        profileId: citizenGulsat.patientProfile!.id,
        triggeredBy: 'MOBILE_SOS',
        status: 'COMPLETED',
        priority: 'NORMAL',
        gpsLat: 37.5964,
        gpsLng: 61.8328,
        region: 'MARY',
        symptoms: 'Baş aýlanma we gözüň öňüniň garalmasy — barlag geçirildi',
        latestBp: '148/92',
        latestHr: 88,
        dispatcherCalledPatient: true,
        targetHospitalId: hospitalMary.id,
        createdAt: hoursAgo(72),
      },
      {
        profileId: wardProfileFather.id,
        triggeredBy: 'WATCH_SOS',
        status: 'PENDING',
        priority: 'HIGH',
        gpsLat: 38.0698,
        gpsLng: 58.0785,
        region: 'ARKADAG',
        symptoms: 'Alada Watch SOS: Ýürek töwereginde gysylma duýgusy we ysgynsyzlyk',
        latestBp: '158/96',
        latestHr: 104,
        dispatcherCalledPatient: false,
        targetHospitalId: hospitalArkadag.id,
      },
    ],
  });

  // Shift Schedules
  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);
  const shiftStartDay = new Date(todayMidnight.getTime() + 8 * 3600 * 1000);
  const shiftEndDay = new Date(todayMidnight.getTime() + 20 * 3600 * 1000);

  await prisma.shiftSchedule.createMany({
    data: [
      {
        brigadeId: brigadeB01.id,
        staffUserId: docCardiologist.id,
        shiftDate: todayMidnight,
        shiftStart: shiftStartDay,
        shiftEnd: shiftEndDay,
        roleLabel: 'Kardiolog-reanimatolog (Brigada B-01)',
        region: 'ASHGABAT',
        createdByAdminId: admin.id,
      },
      {
        brigadeId: brigadeB02.id,
        staffUserId: dispatcherAshgabat.id,
        shiftDate: todayMidnight,
        shiftStart: shiftStartDay,
        shiftEnd: shiftEndDay,
        roleLabel: 'Merkezi dispetçer utgaşdyryjysy',
        region: 'ASHGABAT',
        createdByAdminId: admin.id,
      },
      {
        brigadeId: brigadeB03.id,
        staffUserId: dispatcherArkadag.id,
        shiftDate: todayMidnight,
        shiftStart: shiftStartDay,
        shiftEnd: shiftEndDay,
        roleLabel: 'Arkadag şäher nobatçy dispetçeri',
        region: 'ARKADAG',
        createdByAdminId: admin.id,
      },
      {
        brigadeId: null,
        staffUserId: docDuty.id,
        shiftDate: todayMidnight,
        shiftStart: shiftStartDay,
        shiftEnd: shiftEndDay,
        roleLabel: '24/7 Onlaýn nobatçy maslahatçy lukman',
        region: 'LEBAP',
        createdByAdminId: admin.id,
      },
    ],
  });

  // Appointments
  const tomorrow = new Date(todayMidnight.getTime() + 24 * 3600 * 1000);
  await prisma.appointment.createMany({
    data: [
      {
        patientProfileId: wardProfileMother.id,
        doctorId: docCardiologist.id,
        facilityId: hospitalAshgabatCardio.id,
        department: 'Kardiologiýa',
        appointmentDate: tomorrow,
        timeSlot: '10:00',
        type: 'IN_PERSON',
        status: 'CONFIRMED',
        notes: 'Gündelik Alada Watch gan basyş görkezijileriniň meýilnamalaýyn barlagy',
      },
      {
        patientProfileId: citizenGulsat.patientProfile!.id,
        doctorId: docOphthalmologist.id,
        facilityId: hospitalMary.id,
        department: 'Oftalmologiýa',
        appointmentDate: tomorrow,
        timeSlot: '11:30',
        type: 'ONLINE',
        status: 'SCHEDULED',
        notes: 'Göz içi basyşy we görüş derejesi boýunça onlaýn maslahat',
      },
    ],
  });

  // Blood Donors
  await prisma.bloodDonation.createMany({
    data: [
      {
        donorUserId: citizenDowlet.id,
        bloodType: 'O_NEG',
        region: 'LEBAP',
        lastDonationDate: new Date(now - 95 * 24 * 3600 * 1000),
        isAvailableUrgent: true,
        status: 'ACTIVE',
      },
      {
        donorUserId: citizenMerdan.id,
        bloodType: 'O_POS',
        region: 'ASHGABAT',
        lastDonationDate: new Date(now - 120 * 24 * 3600 * 1000),
        isAvailableUrgent: true,
        status: 'ACTIVE',
      },
    ],
  });

  // Medication Reminders
  await prisma.medicationReminder.createMany({
    data: [
      {
        profileId: wardProfileMother.id,
        medicineName: 'Amlodipin (lukmanyň bellän meýilnamasy)',
        dosage: '5 mg — 1 gerdejik',
        scheduleTimesJson: JSON.stringify(['08:30', '20:30']),
        takenLogsJson: JSON.stringify([
          { scheduledFor: '08:30', takenAt: hoursAgo(2).toISOString() },
        ]),
        isActive: true,
      },
      {
        profileId: wardProfileFather.id,
        medicineName: 'Metformin (lukmanyň bellän meýilnamasy)',
        dosage: '500 mg — nahardan soň',
        scheduleTimesJson: JSON.stringify(['09:00', '19:00']),
        takenLogsJson: JSON.stringify([]),
        isActive: true,
      },
    ],
  });

  // Sample Consultation Messages
  await prisma.consultationMessage.createMany({
    data: [
      {
        senderId: citizenMerdan.id,
        receiverId: docCardiologist.id,
        chatType: 'PERSONAL_DOCTOR',
        message: 'Salam lukman! Ejem Ogulnabat Saparowanyň ertirki 10:00 barlagyna soňky hepdedäki sagat görkezijilerini hem alyp bararys.',
        isRead: true,
      },
      {
        senderId: docCardiologist.id,
        receiverId: citizenMerdan.id,
        chatType: 'PERSONAL_DOCTOR',
        message: 'Salam Merdan! Bolýar, Alada ulgamynda onuň ähli gan basyşy taryhy eýýäm görünýär. Ertir sag-aman geliň.',
        isRead: false,
      },
    ],
  });

  // Initial Audit Log entry
  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      action: 'SYSTEM_SEED_INITIALIZED',
      targetEntity: 'System',
      targetId: 'alada-demo-v1',
      details: JSON.stringify({
        regions: 7,
        hospitals: 8,
        pharmacies24x7: 7,
        brigades: 8,
      }),
    },
  });

  console.log('\n========================================================================');
  console.log('  ALADA DEMO CREDENTIALS (TDLU HACKATHON — SYNTHETIC ACCOUNTS)');
  console.log('========================================================================');
  console.log(`  Umumy açar söz (ähli hasaplar): ${DEMO_PASSWORD}`);
  console.log('------------------------------------------------------------------------');
  console.log(`  [SECRET ADMIN]   email: admin@alada.tm       | PIN: ${DEMO_ADMIN_PIN}`);
  console.log('                   route: /alada-core-admin');
  console.log('  [DISPATCHER 1]   email: dispetcer1@alada.tm  | Aşgabat');
  console.log('  [DISPATCHER 2]   email: dispetcer2@alada.tm  | Arkadag / Ahal');
  console.log('  [DOCTOR - Kard]  email: kardiolog@alada.tm   | Kardiolog (Aşgabat)');
  console.log('  [DOCTOR - Ter]   email: terapewt@alada.tm    | Terapewt (Arkadag)');
  console.log('  [DOCTOR - Oft]   email: oftalmolog@alada.tm  | Oftalmolog (Mary)');
  console.log('  [DOCTOR - Nob]   email: nobatcy@alada.tm     | Nobatçy lukman (Lebap)');
  console.log('  [CITIZEN 1]      email: merdan@alada.tm      | +2 Ýaşuly hossarlyk + Watch');
  console.log('  [CITIZEN 2 A11y] email: gulsat@alada.tm      | LOW vision (1.25x Awto-A11y)');
  console.log('  [CITIZEN 3 Don]  email: dowlet@alada.tm      | O- Gyssagly gan donory');
  console.log('  [WATCH DEVICES]  ALADA-WATCH-001 (74ý Ejesi) | ALADA-WATCH-002 (78ý Kakasy)');
  console.log('========================================================================\n');
}

main()
  .then(async () => {
    await prisma.$disconnect();
    setImmediate(() => process.exit(0));
  })
  .catch(async (err) => {
    console.error('[seed] Ýalňyşlyk:', err);
    await prisma.$disconnect();
    setImmediate(() => process.exit(1));
  });
