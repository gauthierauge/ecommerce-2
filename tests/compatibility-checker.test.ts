import { describe, it, expect } from 'vitest';
import {
  checkCompatibility,
  type CompatibilityDeps,
} from '../src/services/compatibility-checker.js';

// --- Helpers --- //

/**
 * Crée un deps avec une matrice d'incompatibilité configurable.
 * incompatiblePairs: [[1,2], [3,4]] signifie 1↔2 et 3↔4 incompatibles.
 */
function makeDeps(incompatiblePairs: [number, number][] = []): CompatibilityDeps {
  return {
    findIncompatibilities: async (promoIds: number[]) => {
      const found: Array<{ promoAId: number; promoBId: number }> = [];
      for (const [a, b] of incompatiblePairs) {
        if (promoIds.includes(a) && promoIds.includes(b)) {
          found.push({ promoAId: a, promoBId: b });
        }
      }
      return found;
    },
  };
}

describe('compatibility-checker', () => {
  // --- Promos compatibles --- //

  it('accepte deux promos compatibles → ok (I3)', async () => {
    const deps = makeDeps(); // aucune incompatibilité
    const result = await checkCompatibility(deps, [1, 2]);
    expect(result.success).toBe(true);
  });

  // --- Promos incompatibles --- //

  it('rejette deux promos incompatibles → err PROMOTIONS_INCOMPATIBLE (I3)', async () => {
    const deps = makeDeps([[1, 2]]);
    const result = await checkCompatibility(deps, [1, 2]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('PROMOTIONS_INCOMPATIBLE');
    }
  });

  it('inclut les ids en conflit dans les details', async () => {
    const deps = makeDeps([[1, 2]]);
    const result = await checkCompatibility(deps, [1, 2]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.details).toEqual({
        conflicts: [{ promoAId: 1, promoBId: 2 }],
      });
    }
  });

  // --- Vérification bidirectionnelle (H2) --- //

  it('détecte l\'incompatibilité dans les deux sens (H2)', async () => {
    // La matrice stocke (A,B) et (B,A)
    const deps = makeDeps([[2, 1]]);
    const result = await checkCompatibility(deps, [1, 2]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('PROMOTIONS_INCOMPATIBLE');
    }
  });

  // --- Cas limites --- //

  it('accepte une seule promo → toujours ok', async () => {
    const deps = makeDeps([[1, 2]]);
    const result = await checkCompatibility(deps, [1]);
    expect(result.success).toBe(true);
  });

  it('accepte une liste vide → ok', async () => {
    const deps = makeDeps([[1, 2]]);
    const result = await checkCompatibility(deps, []);
    expect(result.success).toBe(true);
  });

  // --- Trois promos, une paire incompatible --- //

  it('détecte une incompatibilité parmi 3 promos', async () => {
    const deps = makeDeps([[2, 3]]); // 2↔3 incompatibles
    const result = await checkCompatibility(deps, [1, 2, 3]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('PROMOTIONS_INCOMPATIBLE');
    }
  });

  it('accepte 3 promos toutes compatibles', async () => {
    const deps = makeDeps(); // aucune incompatibilité
    const result = await checkCompatibility(deps, [1, 2, 3]);
    expect(result.success).toBe(true);
  });
});
