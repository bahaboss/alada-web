import type { AuthTokenPayload } from '@alada/shared';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireAuth` after JWT verification. */
      auth?: AuthTokenPayload;
      /** Set by `validate()` with Zod-parsed data. */
      validated?: Partial<Record<'body' | 'query' | 'params', unknown>>;
    }
  }
}

export {};
