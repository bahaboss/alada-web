import { Router } from 'express';
import { MEDICAL_DISCLAIMER, ROLE_LABELS, UserRole } from '@alada/shared';
import { env } from '../config/env.js';

export const systemRouter = Router();

// ---------------------------------------------------------------------------
// GET /api/system/security-summary — Public non-sensitive metadata for
// "Howpsuzlyk we Açyk çeşmeler" (Security & Open-Source Attributions) modal
// ---------------------------------------------------------------------------
systemRouter.get('/security-summary', (_req, res) => {
  res.json({
    success: true,
    data: {
      systemName: 'ALADA — Tiz kömek we saglyk sanly ekosistemasy',
      version: '2.0.0',
      titleTk: 'Howpsuzlyk Arhitekturasy we Açyk Çeşmeler',
      privacyAndDemoMode: {
        anonymizedDemoModeActive: true,
        syntheticDataOnly: true,
        explicitGpsConsentEnforced: true,
        medicalDisclaimerTk: MEDICAL_DISCLAIMER,
        summaryTk:
          'Ähli ulanyjy we näsag ýazgylary 100% sintetik demo nusgalardyr. Analitika we nobatçy lukman kanallarynda näsag şahsyýeti anonim kod (HASSA-XXXXXX) bilen goralýar.',
      },
      encryptionAndSecurityStandards: [
        {
          code: 'BCRYPT_HASHING',
          nameTk: 'Bcrypt parol we 6 belgili Admin PIN heşlemesi',
          detailTk: `Parollar we gizlin Admin PIN kodlary duzlanan bcrypt (${env.BCRYPT_ROUNDS} tapgyr) bilen bir taraplaýyn şifrlenýär.`,
        },
        {
          code: 'JWT_RBAC_PIN',
          nameTk: 'JWT (HS256) + Iki basgançakly Gizlin Admin goragy',
          detailTk:
            'Gysga möhletli golly JWT nyşanlary we /alada-core-admin üçin goşmaça 6 belgili PIN tassyklamasy hem-de AuditLog ýazgysy ulanylýar.',
        },
        {
          code: 'HELMET_CORS_RATELIMIT',
          nameTk: 'Helmet HTTP goragy, berk CORS we Brute-Force çäklendirmesi',
          detailTk:
            'HTTP howpsuzlyk sözbaşylary (Helmet), rugsat berlen platforma portlary üçin berk CORS we /api/auth/* ugurlarynda tizlik çäklendirmesi (Rate Limiting) işjeň.',
        },
        {
          code: 'ZOD_VALIDATION',
          nameTk: 'Bitewi Zod maglumat barlagy',
          detailTk:
            'Ähli REST we Socket giriş maglumatlary berk tipli Zod shemalary arkaly barlanýar we türkmen dilinde düşnükli ýalňyşlyk jogaplaryny gaýtarýar.',
        },
      ],
      rbacRoles: [
        {
          role: UserRole.CITIZEN,
          labelTk: ROLE_LABELS[UserRole.CITIZEN],
          permissionsTk:
            'Şahsy lukmançylyk kartasy, SOS we 20s Awto-SOS dolandyryşy, hossarlykdaky ýaşulular, AI Dermanhana we onlaýn lukman maslahaty.',
        },
        {
          role: UserRole.DISPATCHER,
          labelTk: ROLE_LABELS[UserRole.DISPATCHER],
          permissionsTk:
            'Real-wagt Tiz Kömek çagyryşlary, akylly brigada saýlaýjy, OSRM/oflaýn GPS ugur gözegçiligi we sebit analitikasy.',
        },
        {
          role: UserRole.DOCTOR,
          labelTk: ROLE_LABELS[UserRole.DOCTOR],
          permissionsTk:
            'Kabul ediş senenamasy, näsag telemetriýasy (BP/HR/SpO2), şahsy we nobatçy lukman çat kanallary hem-de derman bildirişleri.',
        },
        {
          role: UserRole.ADMIN,
          labelTk: `${ROLE_LABELS[UserRole.ADMIN]} (Gizlin PIN goragly)`,
          permissionsTk:
            '6 belgili PIN bilen goralýan /alada-core-admin paneli: işgärleri, brigadalary, nobatçylyk tertibini we AuditLog howpsuzlyk ýazgylaryny dolandyrmak.',
        },
      ],
      allowedPlatformOrigins: env.CORS_ORIGINS,
      openSourceAttributions: [
        { name: 'Node.js & Express 5', license: 'MIT', purposeTk: 'REST API serwer binýady' },
        { name: 'Prisma ORM & SQLite', license: 'Apache-2.0 / Public Domain', purposeTk: 'Ýerli relýasion maglumat bazasy we migrasiýalar' },
        { name: 'Socket.IO', license: 'MIT', purposeTk: 'Real-wagt SOS, telemetriýa we çat aragatnaşygy' },
        { name: 'Zod', license: 'MIT', purposeTk: 'Giriş maglumatlarynyň berk shema barlagy' },
        { name: 'Helmet & CORS', license: 'MIT', purposeTk: 'HTTP howpsuzlyk sözbaşylary we domen gözegçiligi' },
        { name: 'bcryptjs & jsonwebtoken', license: 'MIT', purposeTk: 'Kriptografik parol/PIN heşlemesi we JWT awtorizasiýasy' },
        { name: 'React 19, Vite & Tailwind CSS', license: 'MIT', purposeTk: 'Web, Mobil we Alada Watch interfeýs ulgamy' },
        { name: 'Leaflet, OpenStreetMap & OSRM', license: 'BSD-2-Clause / ODbL', purposeTk: 'Interaktiw GPS kartalary we tiz kömek ugur hasaplaýjysy' },
        { name: 'Recharts & GSAP', license: 'MIT / Standard No-Charge', purposeTk: 'Kliniki telemetriýa grafikleri we interfeýs animasiýalary' },
      ],
    },
  });
});
