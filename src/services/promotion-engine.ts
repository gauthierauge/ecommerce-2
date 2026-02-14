/**
 * Moteur de promotions — filtre, trie, applique en cascade.
 * Fonction pure — pas de BDD, pas de tx.
 * Couvre I12 (validité temporelle), I13 (centimes, arrondi),
 * H8 (cascade % puis fixes), P5 (% d'abord), F4 (dédoublonnage).
 * S3 : now injecté en paramètre.
 */

import type { PromotionType, LineItem, Reduction } from '../types/index.js';

// --- Types d'entrée --- //

export interface PromotionData {
  id: number;
  code: string;
  type: PromotionType;
  value: number; // % entier ou centimes
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
}

interface PromotionResult {
  reductions: Reduction[];
  totalReduction: number;
}

// --- Logique --- //

function isValid(promo: PromotionData, now: Date): boolean {
  return promo.isActive && promo.validFrom <= now && promo.validUntil >= now;
}

function deduplicate(promos: PromotionData[]): PromotionData[] {
  const seen = new Set<number>();
  return promos.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
}

function sortPromotions(promos: PromotionData[]): PromotionData[] {
  return [...promos].sort((a, b) => {
    if (a.type === 'PERCENTAGE' && b.type !== 'PERCENTAGE') return -1;
    if (a.type !== 'PERCENTAGE' && b.type === 'PERCENTAGE') return 1;
    return 0;
  });
}

function computeSubtotal(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

export function applyPromotions(
  items: LineItem[],
  promotions: PromotionData[],
  now: Date
): PromotionResult {
  const subtotal = computeSubtotal(items);

  // F4 : dédoublonnage
  const unique = deduplicate(promotions);

  // I12 : filtrage validité
  const valid = unique.filter((p) => isValid(p, now));

  // P5 : % d'abord, fixes ensuite
  const sorted = sortPromotions(valid);

  // H8 : cascade
  const reductions: Reduction[] = [];
  let remaining = subtotal;

  for (const promo of sorted) {
    let amount: number;
    if (promo.type === 'PERCENTAGE') {
      amount = Math.round((remaining * promo.value) / 100);
    } else {
      amount = Math.min(promo.value, Math.max(0, remaining));
    }
    reductions.push({ promoId: promo.id, amount });
    remaining -= amount;
  }

  const totalReduction = reductions.reduce((sum, r) => sum + r.amount, 0);

  return { reductions, totalReduction };
}
