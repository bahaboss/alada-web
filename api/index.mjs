import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let appPromise = null;

function ensureRuntimeEnvAndDb() {
  const tmpDbPath = path.join(os.tmpdir(), 'alada-vercel.db');
  const seedDbCandidates = [
    path.resolve(process.cwd(), 'backend', 'prisma', 'vercel-seed.db'),
    path.resolve(process.cwd(), 'prisma', 'vercel-seed.db'),
  ];

  if (!fs.existsSync(tmpDbPath)) {
    const seedPath = seedDbCandidates.find((p) => fs.existsSync(p));
    if (seedPath) {
      fs.copyFileSync(seedPath, tmpDbPath);
    }
  }

  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `file:${tmpDbPath}`;
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    process.env.JWT_SECRET = 'alada-vercel-demo-jwt-secret-key-2026-turkmenistan-secure';
  }
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'production';
  }

  const origins = new Set(
    (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  origins.add('https://alada-web.vercel.app');
  process.env.CORS_ORIGINS = [...origins].join(',');
}

async function getApp() {
  if (!appPromise) {
    ensureRuntimeEnvAndDb();
    appPromise = import('../backend/dist/app.js').then((mod) => mod.createApp());
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
