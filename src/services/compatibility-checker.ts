/**
 * Vérifie la compatibilité des promotions entre elles.
 * Reçoit deps (fonctions BDD injectées), pas d'import Prisma.
 * Couvre I3 (incompatibilités), H2 (bidirectionnel).
 * F4 (dédoublonnage) est géré en amont par promotion-engine.
 */

import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

// --- Interface de dépendances injectables --- //

export interface CompatibilityDeps {
  findIncompatibilities: (
    promoIds: number[]
  ) => Promise<Array<{ promoAId: number; promoBId: number }>>;
}

// --- Fonction --- //

export async function checkCompatibility(
  deps: CompatibilityDeps,
  promoIds: number[]
): Promise<Result<void, BusinessError>> {
  if (promoIds.length <= 1) {
    return ok(undefined);
  }

  const conflicts = await deps.findIncompatibilities(promoIds);

  if (conflicts.length > 0) {
    return err({
      code: ErrorCode.PROMOTIONS_INCOMPATIBLE,
      message: `Promotions incompatibles détectées`,
      details: { conflicts },
    });
  }

  return ok(undefined);
}
