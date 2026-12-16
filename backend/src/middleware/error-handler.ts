import type { NextFunction, Request, Response } from 'express';
import type { ApiFailure } from '@alada/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(HttpError.notFound(`Ýol tapylmady: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  let httpError: HttpError;

  if (err instanceof HttpError) {
    httpError = err;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    httpError = HttpError.conflict();
  } else if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
    httpError = HttpError.notFound();
  } else {
    console.error('[error]', err);
    httpError = new HttpError(500, 'INTERNAL_ERROR', 'Içerki ulgam ýalňyşlygy');
  }

  const body: ApiFailure = {
    success: false,
    error: {
      code: httpError.code,
      message: httpError.message,
      ...(httpError.details !== undefined ? { details: httpError.details } : {}),
    },
  };

  if (env.NODE_ENV !== 'production' && httpError.status === 500 && err instanceof Error) {
    body.error.details = { stack: err.stack };
  }

  res.status(httpError.status).json(body);
}
