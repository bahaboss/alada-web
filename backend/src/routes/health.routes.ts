import { Router } from 'express';
import { BRAND, type ApiResponse } from '@alada/shared';
import { checkDatabaseConnection } from '../lib/prisma.js';

interface HealthStatus {
  service: string;
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
  uptimeSeconds: number;
  timestamp: string;
}

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const dbUp = await checkDatabaseConnection();
  const body: ApiResponse<HealthStatus> = {
    success: true,
    data: {
      service: `${BRAND.name} backend`,
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'up' : 'down',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  };
  res.status(dbUp ? 200 : 503).json(body);
});
