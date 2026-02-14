/**
 * Fake Payment Gateway — retourne toujours ok.
 * Implémente l'interface attendue par PaymentDeps.gateway.
 * Remplaçable par Stripe ou autre en production.
 */

import { type Result, ok, type BusinessError } from '../types/index.js';

export interface PaymentGateway {
  charge: (orderId: number, amount: number) => Promise<Result<void, BusinessError>>;
}

export const fakePaymentGateway: PaymentGateway = {
  charge: async (_orderId, _amount) => ok(undefined),
};
