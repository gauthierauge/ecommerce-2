/**
 * Types partagés — Workflow Commande E-commerce
 *
 * CONVENTION I13 : tous les montants sont en CENTIMES (entiers).
 * 2500 = 25,00€. Pourcentages en entier : 15 = 15%.
 * Arrondi : Math.round(montant * pourcentage / 100).
 * Aucun flottant dans le stockage ni la chaîne de calcul.
 */

// --- Result<T, E> --- //

export type Result<T, E> =
  | { success: true; value: T }
  | { success: false; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { success: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { success: false, error };
}

// --- Order Status --- //

export const ORDER_STATUSES = [
  'created',
  'paid',
  'prepared',
  'shipped',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// --- Promotion Type --- //

export const PROMOTION_TYPES = ['PERCENTAGE', 'FIXED'] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];

// --- Error Codes (contrat d'erreur P13) --- //

export const ErrorCode = {
  CART_EMPTY: 'CART_EMPTY',
  INVALID_QUANTITY: 'INVALID_QUANTITY',
  INVALID_PRICE: 'INVALID_PRICE',
  STOCK_INSUFFICIENT: 'STOCK_INSUFFICIENT',
  PROMOTIONS_INCOMPATIBLE: 'PROMOTIONS_INCOMPATIBLE',
  PROMOTION_INVALID: 'PROMOTION_INVALID',
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  CANCELLATION_TOO_LATE: 'CANCELLATION_TOO_LATE',
  ORDER_ALREADY_EXISTS: 'ORDER_ALREADY_EXISTS',
  RESERVATION_EXPIRED: 'RESERVATION_EXPIRED',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

// --- App Error (pour le middleware error-handler) --- //

const ERROR_CODE_TO_HTTP: Record<ErrorCode, number> = {
  [ErrorCode.CART_EMPTY]: 400,
  [ErrorCode.INVALID_QUANTITY]: 400,
  [ErrorCode.INVALID_PRICE]: 400,
  [ErrorCode.PROMOTION_INVALID]: 400,
  [ErrorCode.VALIDATION_ERROR]: 400,
  [ErrorCode.PAYMENT_FAILED]: 402,
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.STOCK_INSUFFICIENT]: 409,
  [ErrorCode.PROMOTIONS_INCOMPATIBLE]: 409,
  [ErrorCode.INVALID_TRANSITION]: 409,
  [ErrorCode.CANCELLATION_TOO_LATE]: 409,
  [ErrorCode.ORDER_ALREADY_EXISTS]: 409,
  [ErrorCode.RESERVATION_EXPIRED]: 410,
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly httpStatus: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.code = code;
    this.httpStatus = ERROR_CODE_TO_HTTP[code];
    this.details = details;
  }
}

// --- Business Error (pour les Result des services) --- //

export interface BusinessError {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

// --- Types métier partagés (D1 — extraits de promotion-engine et total-calculator) --- //

export interface LineItem {
  quantity: number;
  unitPrice: number; // centimes
}

export interface Reduction {
  promoId: number;
  amount: number; // centimes
}