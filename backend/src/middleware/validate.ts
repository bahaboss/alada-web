import type { NextFunction, Request, Response } from 'express';
import type { ZodIssue, ZodType } from 'zod';
import { HttpError } from '../utils/http-error.js';

type RequestPart = 'body' | 'query' | 'params';

/** Translates raw default English Zod messages into clear Turkmen validation feedback. */
function localizeZodIssueTk(issue: ZodIssue): string {
  const field = issue.path.length > 0 ? `"${issue.path.join('.')}"` : 'Meýdança';
  const msg = issue.message;

  // If schema already provided a custom Turkmen message, preserve it directly
  if (/[äöüýňžşçÄÖÜÝŇŽŞÇ]|nädogry|giriziň|bolmaly|saýlaň|görkeziň|tapylmady/i.test(msg)) {
    return msg;
  }

  if (/Invalid input: expected string/i.test(msg) || /Required/i.test(msg)) {
    return `${field} meýdançasy hökmany görkezilmeli`;
  }
  if (/expected number|NaN/i.test(msg)) {
    return `${field} meýdançasy san görnüşinde bolmaly`;
  }
  if (/expected boolean/i.test(msg)) {
    return `${field} meýdançasy hawa/ýok (boolean) görnüşinde bolmaly`;
  }
  if (/Invalid enum value|Invalid option/i.test(msg)) {
    return `${field} üçin rugsat berilmedik baha saýlandy`;
  }
  if (/Invalid email/i.test(msg)) {
    return `${field} e-poçta salgysy nädogry`;
  }
  if (/Invalid datetime/i.test(msg)) {
    return `${field} sene we wagt (ISO-8601) formaty nädogry`;
  }
  if (/Too small/i.test(msg)) {
    return `${field} bahasy rugsat berlen iň pes çäkden kiçi`;
  }
  if (/Too big/i.test(msg)) {
    return `${field} bahasy rugsat berlen iň ýokary çäkden uly`;
  }

  return `${field}: maglumat formaty nädogry (${msg})`;
}

/**
 * Validates a request part with a Zod schema. Parsed (coerced) data is stored on
 * `req.validated[part]` (Express 5 makes `req.query` read-only) and returns clear
 * Turkmen validation error messages on failure.
 */
export function validate<T>(schema: ZodType<T>, part: RequestPart = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const formattedIssues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: localizeZodIssueTk(issue),
      }));
      const primaryMessage =
        formattedIssues[0]?.message ?? 'Iberilen maglumatlaryň dogrulygyny barlaň';

      next(
        HttpError.badRequest(
          `Maglumatlar nädogry: ${primaryMessage}`,
          formattedIssues,
        ),
      );
      return;
    }
    req.validated = { ...req.validated, [part]: result.data };
    next();
  };
}
