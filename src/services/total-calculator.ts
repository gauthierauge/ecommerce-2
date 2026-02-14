/**
 * Calcule le total d'une commande : somme des items − réductions.
 * Fonction pure — pas de BDD, pas de tx.
 * Couvre I7 (total ≥ 0, clamp), I13 (centimes entiers).
 *
 * Les réductions sont déjà calculées en centimes par le moteur de promos.
 * L'ordre d'application (H8 cascade) est géré en amont.
 */

import type { LineItem, Reduction } from '../types/index.js';

export function calculateTotal(
  items: LineItem[],
  reductions: Reduction[]
): number {
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );

  const totalReductions = reductions.reduce(
    (sum, r) => sum + r.amount,
    0
  );

  return Math.max(0, subtotal - totalReductions);
}