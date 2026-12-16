/**
 * Typed HTTP error. `message` is user-facing (Turkmen); `code` is a stable
 * English identifier for clients and logs.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  static badRequest(message = 'Maglumatlar nädogry', details?: unknown) {
    return new HttpError(400, 'BAD_REQUEST', message, details);
  }

  static unauthorized(message = 'Ulgama girmek zerur') {
    return new HttpError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Bu amala rugsadyňyz ýok') {
    return new HttpError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Tapylmady') {
    return new HttpError(404, 'NOT_FOUND', message);
  }

  static conflict(message = 'Bu maglumat eýýäm bar') {
    return new HttpError(409, 'CONFLICT', message);
  }
}
