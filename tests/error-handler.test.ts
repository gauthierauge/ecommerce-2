import { describe, it, expect, vi } from 'vitest';
import { errorHandler } from '../src/middleware/error-handler.js';
import { AppError, ErrorCode } from '../src/types/index.js';

// --- Mock Express res --- //

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
}

const REQ = {} as Parameters<typeof errorHandler>[1];
const NEXT = vi.fn();

describe('error-handler', () => {
  it('mappe AppError STOCK_INSUFFICIENT vers 409 + format uniforme (contrat P13)', () => {
    const err = new AppError(ErrorCode.STOCK_INSUFFICIENT, 'Stock insuffisant', { productId: 42 });
    const res = mockRes();
    errorHandler(err, REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'STOCK_INSUFFICIENT',
      message: 'Stock insuffisant',
      details: { productId: 42 },
    });
  });

  it('mappe AppError CART_EMPTY vers 400', () => {
    const err = new AppError(ErrorCode.CART_EMPTY, 'Panier vide');
    const res = mockRes();
    errorHandler(err, REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('mappe AppError NOT_FOUND vers 404', () => {
    const err = new AppError(ErrorCode.NOT_FOUND, 'Pas trouvé', { id: 1 });
    const res = mockRes();
    errorHandler(err, REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ details: { id: 1 } })
    );
  });

  it('mappe erreur Prisma P2002 vers ORDER_ALREADY_EXISTS 409 (S2)', () => {
    const prismaErr = Object.assign(new Error('Unique constraint failed'), {
      code: 'P2002',
      meta: { target: ['cartId'] },
    });
    const res = mockRes();
    errorHandler(prismaErr, REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'ORDER_ALREADY_EXISTS' })
    );
  });

  it('mappe erreur Prisma P2025 vers NOT_FOUND 404 (D7)', () => {
    const prismaErr = Object.assign(new Error('Record not found'), {
      code: 'P2025',
      meta: { cause: 'Record to delete does not exist.' },
    });
    const res = mockRes();
    errorHandler(prismaErr, REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'NOT_FOUND' })
    );
  });

  it('mappe erreur inconnue vers 500 INTERNAL_ERROR', () => {
    const res = mockRes();
    errorHandler(new Error('boom'), REQ, res as never, NEXT);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'INTERNAL_ERROR' })
    );
  });
});
