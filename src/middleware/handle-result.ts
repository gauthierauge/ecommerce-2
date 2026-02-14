/**
 * Helper pour mapper Result<T, BusinessError> → réponse HTTP.
 * Si ok → status + json(value).
 * Si err → next(AppError) → error-handler.
 * Évite de dupliquer le mapping dans chaque route.
 */

import type { Response, NextFunction } from 'express';
import { type Result, type BusinessError, AppError } from '../types/index.js';

export function handleResult<T>(
  res: Response,
  next: NextFunction,
  result: Result<T, BusinessError>,
  successStatus = 200
): void {
  if (result.success) {
    res.status(successStatus).json(result.value);
  } else {
    next(
      new AppError(
        result.error.code,
        result.error.message,
        result.error.details
      )
    );
  }
}
