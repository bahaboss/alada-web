import { Router } from 'express';
import { z } from 'zod';
import { optionalAuthenticateJWT } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { calculateSmartRoute } from '../services/brigadeSimulator.js';

export const routingRouter = Router();

const CalculateRouteSchema = z.object({
  fromLat: z.coerce
    .number({ message: 'Başlangyç giňişlik (fromLat) san bolmaly' })
    .min(-90, 'fromLat -90 bilen 90 aralygynda bolmaly')
    .max(90, 'fromLat -90 bilen 90 aralygynda bolmaly'),
  fromLng: z.coerce
    .number({ message: 'Başlangyç uzaklyk (fromLng) san bolmaly' })
    .min(-180, 'fromLng -180 bilen 180 aralygynda bolmaly')
    .max(180, 'fromLng -180 bilen 180 aralygynda bolmaly'),
  toLat: z.coerce
    .number({ message: 'Barmaly giňişlik (toLat) san bolmaly' })
    .min(-90, 'toLat -90 bilen 90 aralygynda bolmaly')
    .max(90, 'toLat -90 bilen 90 aralygynda bolmaly'),
  toLng: z.coerce
    .number({ message: 'Barmaly uzaklyk (toLng) san bolmaly' })
    .min(-180, 'toLng -180 bilen 180 aralygynda bolmaly')
    .max(180, 'toLng -180 bilen 180 aralygynda bolmaly'),
  forceOffline: z.boolean().optional().default(false),
});

// ---------------------------------------------------------------------------
// POST /api/routing/calculate — Optimal OSRM road polyline + instant offline fallback
// ---------------------------------------------------------------------------
routingRouter.post(
  '/calculate',
  optionalAuthenticateJWT,
  validate(CalculateRouteSchema),
  async (req, res, next) => {
    try {
      const body = req.validated!.body as z.infer<typeof CalculateRouteSchema>;
      const route = await calculateSmartRoute(body);

      res.json({
        success: true,
        data: {
          route: {
            source: route.source,
            from: route.from,
            to: route.to,
            distanceKm: route.distanceKm,
            etaMinutes: route.etaMinutes,
            pointsCount: route.polyline.length,
            polyline: route.polyline,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
