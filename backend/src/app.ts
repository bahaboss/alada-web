import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { authRateLimiter } from './middleware/rate-limit.js';
import { secretAdminRouter } from './routes/admin.routes.js';
import { analyticsRouter } from './routes/analytics.routes.js';
import { assistantRouter } from './routes/assistant.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { citizenRouter } from './routes/citizen.routes.js';
import { consultationsRouter } from './routes/consultations.routes.js';
import { dispatcherRouter } from './routes/dispatcher.routes.js';
import { doctorRouter } from './routes/doctor.routes.js';
import { emergencyRouter } from './routes/emergency.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { integrationsRouter } from './routes/integrations.routes.js';
import { pharmacistRouter, ensureDemoPharmacistAccount } from './routes/pharmacist.routes.js';
import { pharmacyAiRouter } from './routes/pharmacy-ai.routes.js';
import { publicRouter } from './routes/public.routes.js';
import { routingRouter } from './routes/routing.routes.js';
import { syncRouter } from './routes/sync.routes.js';
import { systemRouter } from './routes/system.routes.js';
import { telemetryRouter } from './routes/telemetry.routes.js';
import { wellnessRouter } from './routes/wellness.routes.js';
import { HttpError } from './utils/http-error.js';
import { isAllowedCorsOrigin } from './utils/network.js';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedCorsOrigin(origin, env.CORS_ORIGINS)) {
          callback(null, true);
          return;
        }
        callback(
          HttpError.forbidden(
            `CORS howpsuzlyk çäklendirmesi: "${origin}" çeşmesine rugsat berilmeýär`,
          ),
        );
      },
      credentials: true,
      exposedHeaders: [
        'Content-Disposition',
        'RateLimit-Limit',
        'RateLimit-Remaining',
        'RateLimit-Reset',
        'Retry-After',
      ],
    }),
  );
  app.use(express.json({ limit: '25mb' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  void ensureDemoPharmacistAccount();

  // --- Core System & Public Endpoints ---
  app.use('/api/health', healthRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/system', systemRouter);

  // --- Authentication & RBAC (Rate-Limited) ---
  app.use('/api/auth', authRateLimiter, authRouter);

  // --- Citizen, Routing, AI Pharmacy, Telemetry, Integrations, Sync, Consultations & SOS ---
  app.use('/api/citizen', citizenRouter);
  app.use('/api/routing', routingRouter);
  app.use('/api/pharmacy-ai', pharmacyAiRouter);
  app.use('/api/assistant', assistantRouter);
  app.use('/api/telemetry', telemetryRouter);
  app.use('/api/emergency', emergencyRouter);
  app.use('/api/integrations', integrationsRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/consultations', consultationsRouter);
  app.use('/api/wellness', wellnessRouter);

  // --- Analytics & CSV Export (Dispatcher + Admin) ---
  app.use('/api/analytics', analyticsRouter);

  // --- 3 Role-Protected CRM Panels ---
  app.use('/api/crm/dispatcher', dispatcherRouter);
  app.use('/api/crm/doctor', doctorRouter);
  app.use('/api/crm/pharmacy', pharmacistRouter);
  app.use('/api/alada-core-admin', secretAdminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
