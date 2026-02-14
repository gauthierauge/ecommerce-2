import { describe, it, expect } from 'vitest';
import { calculateTotal } from '../src/services/total-calculator.js';

describe('total-calculator', () => {
  // --- Cas nominal --- //

  it('calcule le total sans réduction (somme qty × unitPrice)', () => {
    const total = calculateTotal(
      [
        { quantity: 2, unitPrice: 2500 },
        { quantity: 1, unitPrice: 1500 },
      ],
      []
    );
    // 2×2500 + 1×1500 = 6500
    expect(total).toBe(6500);
  });

  it('calcule le total avec un seul article', () => {
    const total = calculateTotal(
      [{ quantity: 3, unitPrice: 1000 }],
      []
    );
    expect(total).toBe(3000);
  });

  // --- Réductions --- //

  it('applique une réduction fixe de 500 centimes', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 2000 }],
      [{ promoId: 1, amount: 500 }]
    );
    // 2000 - 500 = 1500
    expect(total).toBe(1500);
  });

  it('applique plusieurs réductions', () => {
    const total = calculateTotal(
      [
        { quantity: 2, unitPrice: 2500 },
        { quantity: 1, unitPrice: 1500 },
      ],
      [{ promoId: 1, amount: 650 }, { promoId: 2, amount: 300 }]
    );
    // subtotal = 6500, réductions = 650 + 300 = 950
    // total = 6500 - 950 = 5550
    expect(total).toBe(5550);
  });

  // --- I7 : total ≥ 0 (clamp) --- //

  it('clampe le total à 0 si réductions > sous-total (I7)', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 3000 }],
      [{ promoId: 1, amount: 5000 }]
    );
    // 3000 - 5000 = -2000 → clampé à 0
    expect(total).toBe(0);
  });

  it('clampe à 0 avec plusieurs réductions dépassant le sous-total (I7)', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 1000 }],
      [{ promoId: 1, amount: 600 }, { promoId: 2, amount: 600 }]
    );
    // 1000 - 1200 = -200 → clampé à 0
    expect(total).toBe(0);
  });

  it('retourne 0 quand le sous-total est exactement égal aux réductions', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 1000 }],
      [{ promoId: 1, amount: 1000 }]
    );
    expect(total).toBe(0);
  });

  // --- I13 : centimes entiers --- //

  it('travaille avec des entiers (centimes), pas de flottants', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 1999 }],
      [{ promoId: 1, amount: 300 }]
    );
    // 1999 - 300 = 1699, pas de problème d'arrondi
    expect(total).toBe(1699);
    expect(Number.isInteger(total)).toBe(true);
  });

  // --- Fonction pure --- //

  it('retourne le même résultat pour les mêmes inputs', () => {
    const items = [{ quantity: 2, unitPrice: 2500 }];
    const reductions = [{ promoId: 1, amount: 500 }];
    const r1 = calculateTotal(items, reductions);
    const r2 = calculateTotal(items, reductions);
    expect(r1).toBe(r2);
  });

  // --- Cas avec liste vide de réductions --- //

  it('gère une liste vide de réductions', () => {
    const total = calculateTotal(
      [{ quantity: 1, unitPrice: 5000 }],
      []
    );
    expect(total).toBe(5000);
  });
});