import type { OrderStatus } from '../types/index.js';

/**
 * Machine à états déclarative — table de transitions autorisées.
 * Fonction pure, pas de BDD, pas d'effet de bord.
 * Couvre I2 (transitions ordonnées), I17 (annulation avant préparation).
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  created: ['paid', 'cancelled'],
  paid: ['prepared', 'cancelled'],
  prepared: ['shipped'],
  shipped: [],
  cancelled: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function getValidTransitions(from: OrderStatus): OrderStatus[] {
  return [...TRANSITIONS[from]];
}