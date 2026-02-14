import { describe, it, expect, vi } from 'vitest';
import { handleResult } from '../src/middleware/handle-result.js';
import { ok, err } from '../src/types/index.js';

function mockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as unknown as { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
}

describe('handle-result', () => {
  it('retourne 200 + value si Result ok', () => {
    const res = mockRes();
    const next = vi.fn();
    handleResult(res as never, next, ok({ id: 1, name: 'T-shirt' }));
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ id: 1, name: 'T-shirt' });
    expect(next).not.toHaveBeenCalled();
  });

  it('retourne le status custom si spécifié (201 pour création)', () => {
    const res = mockRes();
    const next = vi.fn();
    handleResult(res as never, next, ok({ id: 1 }), 201);
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it('passe AppError au next si Result err', () => {
    const res = mockRes();
    const next = vi.fn();
    handleResult(res as never, next, err({
      code: 'NOT_FOUND' as const,
      message: 'Pas trouvé',
      details: { id: 99 },
    }));
    expect(next).toHaveBeenCalledTimes(1);
    const passedError = next.mock.calls[0][0];
    expect(passedError.code).toBe('NOT_FOUND');
    expect(passedError.message).toBe('Pas trouvé');
    expect(res.status).not.toHaveBeenCalled();
  });
});
