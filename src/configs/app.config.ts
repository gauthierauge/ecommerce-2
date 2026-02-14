/**
 * Configuration centralisée de l'application.
 * Toutes les valeurs hardcodées sont extraites ici.
 */

export const appConfig = {
  port: Number(process.env.PORT) || 3000,

  /** Durée de réservation de stock avant expiration (minutes) */
  reservationTtlMinutes: 30,

  /** Seuil d'inactivité pour les paniers abandonnés (heures) */
  abandonedCartThresholdHours: 24,

  /** Nombre max de paniers abandonnés traités par batch */
  abandonedCartBatchSize: 20,
} as const;
