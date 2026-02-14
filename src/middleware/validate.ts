/**
 * Middleware de validation générique — wrapper autour de zod.
 * Parse req.body avec le schema fourni.
 * Si invalide → AppError VALIDATION_ERROR passée à next().
 */

import type { Request, Response, NextFunction } from 'express';
import type { ZodSchema } from 'zod';
import { AppError, ErrorCode } from '../types/index.js';

export function validate(schema: ZodSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(
        new AppError(ErrorCode.VALIDATION_ERROR, 'Données invalides', {
          issues: result.error.issues,
        })
      );
      return;
    }

    req.body = result.data;
    next();
  };
}
