# ALADA — Emergency & Healthcare Digital Ecosystem

Monorepo (npm workspaces) for the TDLU Hackathon. **Stage 1: Foundation & Data Architecture.**

| Workspace | Package | Purpose | Dev port |
|---|---|---|---|
| `shared/` | `@alada/shared` | Enums, Turkmen labels, constants, DTO types, Socket.IO event contracts | – |
| `backend/` | `@alada/backend` | Express 5 + TypeScript + Prisma (SQLite) + Socket.IO + JWT + bcryptjs + Zod | 4000 |
| `web-platform/` | `@alada/web-platform` | Landing + Citizen Portal + CRM panels (placeholder) | 5173 |
| `mobile-app/` | `@alada/mobile-app` | Alada Mobile PWA (placeholder) | 5174 |
| `watch-app/` | `@alada/watch-app` | Alada Watch, circular UI (placeholder) | 5175 |

## Quick start

```bash
npm install                 # installs all workspaces + generates Prisma client
cp backend/.env.example backend/.env   # (a dev .env is already provided)
npm run build:shared
npm run db:migrate          # applies prisma/migrations to backend/prisma/dev.db
npm run dev:backend         # http://localhost:4000/api/health
npm run typecheck           # all workspaces
```

## Key conventions

- Code / schema / API in English; all user-facing strings in Turkmen (Latin).
- Prisma enums ↔ `@alada/shared` enums are checked at compile time (`backend/src/types/enum-parity.ts`).
- Blood types are stored as `A+`, `A-`, … in the DB (Prisma `@map`), exposed as `A_POS`, `A_NEG`, … in code; display via `BLOOD_TYPE_LABELS`.
- GPS data is only collected when `PatientProfile.gpsConsent = true`.
- Emergency status changes must follow `EMERGENCY_STATUS_TRANSITIONS` (shared).
- Synthetic demo data only — never real patient data.
