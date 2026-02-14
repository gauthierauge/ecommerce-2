/**
 * Orchestrateur de création de commande.
 * Séquence les services sans logique métier.
 * Couvre I1 (stock), I6 (panier vide), I16 (prix catalogue),
 * I3 (compatibilité), I18 (réservation/commande), S3 (now injecté).
 */

import { type Result, ok, err, ErrorCode, type BusinessError, type LineItem, type Reduction } from '../types/index.js';
import { validateCart } from './cart-validator.js';
import { applyPromotions, type PromotionData } from './promotion-engine.js';
import { calculateTotal } from './total-calculator.js';

// --- Interface de dépendances --- //

export interface OrchestratorDeps {
  // Lecture panier
  findCartWithItems: (id: number) => Promise<CartWithItems | null>;
  // Prix catalogue (I16)
  findProductsByIds: (ids: number[]) => Promise<Array<{ id: number; name: string; price: number; stock: number }>>;
  // Compatibilité promos (I3)
  findIncompatibilities: (promoIds: number[]) => Promise<Array<{ promoAId: number; promoBId: number }>>;
  // Stock (I1)
  getProductStock: (productId: number) => Promise<number>;
  sumActiveReservations: (productId: number, now: Date) => Promise<number>;
  createReservation: (data: { productId: number; quantity: number; orderId: number; expiresAt: Date }) => Promise<{ id: number; productId: number; quantity: number; orderId: number; expiresAt: Date }>;
  // Promos
  findPromotionsByCodes: (codes: string[]) => Promise<PromotionData[]>;
  // Création commande
  createOrder: (data: { cartId: number; userId: string; total: number }) => Promise<{ id: number; cartId: number; userId: string; total: number; status: string; createdAt: Date }>;
  createOrderItem: (data: { orderId: number; productId: number; quantity: number; unitPrice: number }) => Promise<void>;
  createOrderPromotion: (data: { orderId: number; promotionId: number; reductionAmount: number }) => Promise<void>;
}

interface CartItemWithProduct {
  id: number;
  productId: number;
  quantity: number;
  product: { name: string; price: number };
}

interface CartWithItems {
  id: number;
  userId: string;
  items: CartItemWithProduct[];
}

interface CreateOrderParams {
  cartId: number;
  promoCodes?: string[];
  now: Date;
  reservationTtlMinutes: number;
}

interface OrderResult {
  id: number;
  cartId: number;
  userId: string;
  status: string;
  total: number;
  items: Array<{ productId: number; quantity: number; unitPrice: number }>;
  reductions: Reduction[];
}

// --- Fonction principale --- //

export async function createOrder(
  deps: OrchestratorDeps,
  params: CreateOrderParams
): Promise<Result<OrderResult, BusinessError>> {
  // 1. Lire le panier
  const cart = await deps.findCartWithItems(params.cartId);
  if (!cart) {
    return err({ code: ErrorCode.NOT_FOUND, message: `Panier ${params.cartId} non trouvé`, details: { cartId: params.cartId } });
  }

  // 2. Valider le panier — vide ? (I6)
  const preValidItems = cart.items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.product.price }));
  const validResult = validateCart(preValidItems);
  if (!validResult.success) return validResult;

  // 3. Relire les prix catalogue (I16)
  const productIds = cart.items.map((i) => i.productId);
  const products = await deps.findProductsByIds(productIds);
  if (products.length !== productIds.length) {
    const foundIds = new Set(products.map((p) => p.id));
    const missing = productIds.filter((id) => !foundIds.has(id));
    return err({ code: ErrorCode.NOT_FOUND, message: `Produit(s) non trouvé(s)`, details: { missingProductIds: missing } });
  }

  // 4. Construire les items avec prix catalogue
  const catalogItems = cart.items.map((item) => {
    const product = products.find((p) => p.id === item.productId)!;
    return { productId: item.productId, quantity: item.quantity, unitPrice: product.price };
  });

  // 5. Promos (I3, I12, H8)
  let reductions: Reduction[] = [];
  if (params.promoCodes && params.promoCodes.length > 0) {
    const promos = await deps.findPromotionsByCodes(params.promoCodes);
    if (promos.length > 0) {
      const promoIds = promos.map((p) => p.id);
      const conflicts = await deps.findIncompatibilities(promoIds);
      if (conflicts.length > 0) {
        return err({ code: ErrorCode.PROMOTIONS_INCOMPATIBLE, message: 'Promotions incompatibles', details: { conflicts } });
      }
      const lineItems: LineItem[] = catalogItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice }));
      const promoResult = applyPromotions(lineItems, promos, params.now);
      reductions = promoResult.reductions;
    }
  }

  // 6. Calculer le total (I7, I13)
  const lineItems: LineItem[] = catalogItems.map((i) => ({ quantity: i.quantity, unitPrice: i.unitPrice }));
  const total = calculateTotal(lineItems, reductions);

  // 7. Créer la commande
  const order = await deps.createOrder({ cartId: params.cartId, userId: cart.userId, total });

  // 8. Réserver le stock par item (I1)
  const expiresAt = new Date(params.now.getTime() + params.reservationTtlMinutes * 60_000);
  for (const item of catalogItems) {
    const stock = await deps.getProductStock(item.productId);
    const reserved = await deps.sumActiveReservations(item.productId, params.now);
    const available = stock - reserved;
    if (available < item.quantity) {
      return err({
        code: ErrorCode.STOCK_INSUFFICIENT,
        message: `Stock insuffisant pour le produit ${item.productId}`,
        details: { productId: item.productId, requested: item.quantity, available },
      });
    }
    await deps.createReservation({ productId: item.productId, quantity: item.quantity, orderId: order.id, expiresAt });
  }

  // 9. Créer les order items (snapshot I15, I16)
  for (const item of catalogItems) {
    await deps.createOrderItem({ orderId: order.id, productId: item.productId, quantity: item.quantity, unitPrice: item.unitPrice });
  }

  // 10. Créer les order promotions
  for (const reduction of reductions) {
    await deps.createOrderPromotion({ orderId: order.id, promotionId: reduction.promoId, reductionAmount: reduction.amount });
  }

  return ok({
    id: order.id,
    cartId: order.cartId,
    userId: order.userId,
    status: order.status,
    total,
    items: catalogItems.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice })),
    reductions,
  });
}
