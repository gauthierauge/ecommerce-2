/**
 * Middleware Express de gestion d'erreurs.
 * Mappe AppError → HTTP response (contrat P13).
 * Mappe Prisma P2002 → ORDER_ALREADY_EXISTS (S2).
 * Erreurs inconnues → 500.
 */

import type { Request, Response, NextFunction } from 'express';
import { AppError, ErrorCode } from '../types/index.js';

interface PrismaKnownError {
  code: string;
  meta?: Record<string, unknown>;
}

function isPrismaError(error: unknown): error is PrismaKnownError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as PrismaKnownError).code === 'string'
  );
}

export function errorHandler(
  error: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (error instanceof AppError) {
    res.status(error.httpStatus).json({
      error: error.code,
      message: error.message,
      details: error.details,
    });
    return;
  }

  if (isPrismaError(error) && error.code === 'P2002') {
    res.status(409).json({
      error: ErrorCode.ORDER_ALREADY_EXISTS,
      message: 'Une commande existe déjà pour ce panier',
      details: error.meta,
    });
    return;
  }

  if (isPrismaError(error) && error.code === 'P2025') {
    res.status(404).json({
      error: ErrorCode.NOT_FOUND,
      message: 'Ressource non trouvée',
      details: error.meta,
    });
    return;
  }

  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: 'Erreur interne du serveur',
  });
}
