import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { validate } from '../src/middleware/validate.js';

// --- Mock Express objects --- //

function mockReq(body: unknown) {
  return { body } as { body: unknown };
}

const RES = {} as Parameters<ReturnType<typeof validate>>[1];

const testSchema = z.object({
  name: z.string().min(1),
  price: z.number().int().positive(),
});

describe('validate', () => {
  it('appelle next() sans argument si le body est valide', () => {
    const next = vi.fn();
    const req = mockReq({ name: 'T-shirt', price: 2500 });
    validate(testSchema)(req as never, RES, next);
    expect(next).toHaveBeenCalledWith();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('passe une AppError VALIDATION_ERROR au next si le body est invalide', () => {
    const next = vi.fn();
    const req = mockReq({ name: '', price: -1 });
    validate(testSchema)(req as never, RES, next);
    expect(next).toHaveBeenCalledTimes(1);
    const passedError = next.mock.calls[0][0];
    expect(passedError.code).toBe('VALIDATION_ERROR');
    expect(passedError.httpStatus).toBe(400);
    expect(passedError.details).toHaveProperty('issues');
  });

  it('écrase req.body avec les données parsées (supprime les champs extra)', () => {
    const next = vi.fn();
    const req = mockReq({ name: 'T-shirt', price: 2500, extra: 'ignored' });
    validate(testSchema)(req as never, RES, next);
    expect(req.body).toEqual({ name: 'T-shirt', price: 2500 });
  });

  it('rejette un body absent (undefined)', () => {
    const next = vi.fn();
    const req = mockReq(undefined);
    validate(testSchema)(req as never, RES, next);
    const passedError = next.mock.calls[0][0];
    expect(passedError.code).toBe('VALIDATION_ERROR');
  });
});
