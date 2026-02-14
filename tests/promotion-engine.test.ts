import { describe, it, expect } from 'vitest';
import { applyPromotions, type PromotionData } from '../src/services/promotion-engine.js';

const BASE_ITEMS = [
  { quantity: 1, unitPrice: 10000 }, // 100€
];

function promo(overrides: Partial<PromotionData> & { id: number }): PromotionData {
  return {
    code: `PROMO_${overrides.id}`,
    type: 'PERCENTAGE',
    value: 20,
    validFrom: new Date('2024-01-01'),
    validUntil: new Date('2024-12-31'),
    isActive: true,
    ...overrides,
  };
}

const NOW = new Date('2024-06-15');

describe('promotion-engine', () => {
  // --- Promo PERCENTAGE --- //

  it('applique une promo PERCENTAGE 20% sur 10000 → réduction 2000 (I13)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, type: 'PERCENTAGE', value: 20 })],
      NOW
    );
    expect(result.reductions).toEqual([{ promoId: 1, amount: 2000 }]);
    expect(result.totalReduction).toBe(2000);
  });

  // --- Promo FIXED --- //

  it('applique une promo FIXED 500 → réduction 500 centimes', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, type: 'FIXED', value: 500 })],
      NOW
    );
    expect(result.reductions).toEqual([{ promoId: 1, amount: 500 }]);
    expect(result.totalReduction).toBe(500);
  });

  // --- I12 : validité temporelle --- //

  it('filtre une promo expirée (I12)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, validUntil: new Date('2024-01-01') })],
      NOW
    );
    expect(result.reductions).toEqual([]);
    expect(result.totalReduction).toBe(0);
  });

  it('filtre une promo pas encore active (I12)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, validFrom: new Date('2024-12-01') })],
      NOW
    );
    expect(result.reductions).toEqual([]);
    expect(result.totalReduction).toBe(0);
  });

  it('filtre une promo désactivée', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, isActive: false })],
      NOW
    );
    expect(result.reductions).toEqual([]);
    expect(result.totalReduction).toBe(0);
  });

  // --- H8 : cascade % puis fixes --- //

  it('applique 2 promos % en cascade, pas en cumul brut (H8)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [
        promo({ id: 1, type: 'PERCENTAGE', value: 20 }),
        promo({ id: 2, type: 'PERCENTAGE', value: 20 }),
      ],
      NOW
    );
    // 10000 → -20% = 2000 (reste 8000) → -20% = 1600 (reste 6400)
    expect(result.reductions).toEqual([
      { promoId: 1, amount: 2000 },
      { promoId: 2, amount: 1600 },
    ]);
    expect(result.totalReduction).toBe(3600);
  });

  it('applique les % avant les fixes (P5)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [
        promo({ id: 2, type: 'FIXED', value: 500 }),
        promo({ id: 1, type: 'PERCENTAGE', value: 10 }),
      ],
      NOW
    );
    // Même si FIXED est listé en premier, % s'applique d'abord
    // 10000 → -10% = 1000 (reste 9000) → -500 fixe
    expect(result.reductions[0].promoId).toBe(1); // % d'abord
    expect(result.reductions[0].amount).toBe(1000);
    expect(result.reductions[1].promoId).toBe(2); // fixe ensuite
    expect(result.reductions[1].amount).toBe(500);
    expect(result.totalReduction).toBe(1500);
  });

  // --- I13 : arrondi --- //

  it('arrondit correctement : 15% de 1999 = 300 centimes (I13)', () => {
    const result = applyPromotions(
      [{ quantity: 1, unitPrice: 1999 }],
      [promo({ id: 1, type: 'PERCENTAGE', value: 15 })],
      NOW
    );
    // Math.round(1999 * 15 / 100) = Math.round(299.85) = 300
    expect(result.reductions[0].amount).toBe(300);
  });

  // --- F4 : dédoublonnage --- //

  it('dédoublonne la même promo soumise deux fois (F4)', () => {
    const result = applyPromotions(
      BASE_ITEMS,
      [
        promo({ id: 1, type: 'PERCENTAGE', value: 20 }),
        promo({ id: 1, type: 'PERCENTAGE', value: 20 }),
      ],
      NOW
    );
    // Même promo (id=1) → appliquée une seule fois
    expect(result.reductions).toHaveLength(1);
    expect(result.reductions[0].amount).toBe(2000);
  });

  // --- Cas limites --- //

  it('retourne zéro réduction si aucune promo', () => {
    const result = applyPromotions(BASE_ITEMS, [], NOW);
    expect(result.reductions).toEqual([]);
    expect(result.totalReduction).toBe(0);
  });

  it('gère des items multiples pour le sous-total', () => {
    const result = applyPromotions(
      [
        { quantity: 2, unitPrice: 2500 },
        { quantity: 1, unitPrice: 1500 },
      ],
      [promo({ id: 1, type: 'PERCENTAGE', value: 10 })],
      NOW
    );
    // subtotal = 2*2500 + 1*1500 = 6500
    // 10% de 6500 = 650
    expect(result.reductions[0].amount).toBe(650);
  });

  // --- D2 : promo FIXED capée au remaining --- //

  it('cape une promo FIXED au remaining si elle le dépasse (D2)', () => {
    const result = applyPromotions(
      [{ quantity: 1, unitPrice: 2000 }], // subtotal = 2000
      [promo({ id: 1, type: 'FIXED', value: 5000 })], // promo > subtotal
      NOW
    );
    // La réduction doit être 2000 (pas 5000)
    expect(result.reductions[0].amount).toBe(2000);
    expect(result.totalReduction).toBe(2000);
  });

  it('cape une promo FIXED au remaining après cascade % (D2)', () => {
    const result = applyPromotions(
      [{ quantity: 1, unitPrice: 10000 }], // subtotal = 10000
      [
        promo({ id: 1, type: 'PERCENTAGE', value: 90 }), // -9000, remaining = 1000
        promo({ id: 2, type: 'FIXED', value: 5000 }), // 5000 > 1000 → capé à 1000
      ],
      NOW
    );
    expect(result.reductions).toEqual([
      { promoId: 1, amount: 9000 },
      { promoId: 2, amount: 1000 }, // capé, pas 5000
    ]);
    expect(result.totalReduction).toBe(10000);
  });

  // --- S3 : now injecté --- //

  it('utilise le now injecté pour la vérification de validité (S3)', () => {
    const earlyNow = new Date('2023-06-15'); // avant validFrom
    const result = applyPromotions(
      BASE_ITEMS,
      [promo({ id: 1, validFrom: new Date('2024-01-01') })],
      earlyNow
    );
    expect(result.reductions).toEqual([]);
  });
});