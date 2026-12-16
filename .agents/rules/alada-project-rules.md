# Project Rules: "ALADA" Digital Emergency & Healthcare Ecosystem (TDLU Hackathon)

## 1. Language & Brand Identity
- All user-facing UI text, buttons, notifications, errors, and seed data MUST be in **Turkmen (Türkmen dili)** using proper Latin Turkmen characters (`ä, ö, ü, ý, ň, ž, ş, ç`).
- Code, filenames, database schemas, API routes, comments, and logs MUST be in clean English.
- Brand name: **ALADA** (Emergency & Healthcare Digital Ecosystem).
- Geographic coverage: All 5 velayats of Turkmenistan (**Ahal, Balkan, Daşoguz, Lebap, Mary**) plus **Aşgabat** and **Arkadag** cities.

## 2. Hackathon Medical & Data Safety Compliance (MANDATORY)
- NEVER use real patient personal or medical data. Use only realistic, clearly synthetic/anonymized demo profiles.
- AI Pharmacy module MUST NOT issue clinical diagnoses or prescription orders. It acts strictly as an **AI First-Aid & Nearest Facility Guide** (OTC general guidance + severity triage + nearest 24/7 pharmacy/hospital on GPS map) and MUST display a persistent medical disclaimer: *"Bu ulgam lukmançylyk kararlaryna goldaw beriji synag prototipidir; hakyky lukmanyň we kliniki barlagyň ornuny tutmaýar."*
- GPS tracking requires an explicit user consent flag (`gpsConsent: true`).
- Open-source compliance: Use Leaflet + OpenStreetMap for mapping, Socket.IO for real-time sync, and include an "Açyk çeşmeler" attribution screen.

## 3. Architecture & Role-Based Security (RBAC)
- Single unified Backend + Database serving 4 workspaces: `/web-platform` (Landing + Citizen Portal + 3 CRM Panels), `/mobile-app` (Alada Mobile), `/watch-app` (Alada Watch), and `/backend`.
- Strict RBAC roles: `CITIZEN`, `DISPATCHER`, `DOCTOR`, `ADMIN`.
- Secret Admin Panel must live on a non-linked route (`/alada-core-admin`) protected by JWT + `ADMIN` role + secondary 6-digit security PIN + Audit Log recording every staff/shift change.
- Accessibility rule: When a user's `visionLevel` is `LOW` or `BLIND`, or `hasDisability` is true, automatically expose/enable high-contrast, large-font, and simplified accessibility mode across Web and Mobile.

## 4. Engineering Discipline
- Build strictly step-by-step: Structure & Backend logic first, UI/UX & GSAP animations later.
- Do not skip features or leave broken placeholder endpoints. Validate every server startup and Prisma migration before moving forward.
