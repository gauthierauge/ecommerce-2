/**
 * Tests e2e — supertest + vraie BDD SQLite.
 * Scénarios A-F couvrant le workflow complet.
 * Chaque test part d'une BDD vide (cleanup beforeEach).
 */

import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { execSync } from 'node:child_process';
import supertest from 'supertest';
import type { Express } from 'express';
import type { PrismaClient } from '@prisma/client';

// --- Setup BDD test (avant tout import Prisma) --- //

const DB_PATH = path.join(process.cwd(), 'prisma', 'test.db');
process.env.DATABASE_URL = `file:${DB_PATH}`;

let app!: Express;
let prisma!: PrismaClient;

beforeAll(async () => {
  execSync('npx prisma db push --accept-data-loss --skip-generate', {
    env: { ...process.env },
    stdio: 'pipe',
  });
  const mod = await import('../src/app.js');
  app = mod.app;
  prisma = mod.prisma;
});

afterAll(async () => { await prisma.$disconnect(); });

beforeEach(async () => {
  await prisma.orderPromotion.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.promotionIncompatibility.deleteMany();
  await prisma.promotion.deleteMany();
  await prisma.product.deleteMany();
});

// --- Helpers --- //

const api = () => supertest(app);

async function seedProduct(name: string, price: number, stock: number) {
  const res = await api().post('/products').send({ name, price, stock });
  expect(res.status).toBe(201);
  return res.body as { id: number; name: string; price: number; stock: number };
}

async function seedCartWithItems(userId: string, items: Array<{ productId: number; quantity: number }>) {
  const cart = await api().post('/carts').send({ userId });
  expect(cart.status).toBe(201);
  for (const item of items) {
    const res = await api().post(`/carts/${cart.body.id}/items`).send(item);
    expect(res.status).toBe(201);
  }
  return cart.body.id as number;
}

async function seedPromo(code: string, type: 'PERCENTAGE' | 'FIXED', value: number) {
  const now = new Date();
  return prisma.promotion.create({
    data: {
      code, type, value,
      validFrom: new Date(now.getTime() - 86_400_000),
      validUntil: new Date(now.getTime() + 86_400_000),
      isActive: true,
    },
  });
}

// --- Scénarios --- //

describe('E2E Workflow', () => {
  it('A — nominal : created → paid → prepared → shipped (I2, I15, I16)', async () => {
    const p1 = await seedProduct('Clavier', 5000, 10);
    const p2 = await seedProduct('Souris', 2500, 20);
    const cartId = await seedCartWithItems('user-A', [
      { productId: p1.id, quantity: 2 },
      { productId: p2.id, quantity: 1 },
    ]);

    const order = await api().post('/orders').send({ cartId });
    expect(order.status).toBe(201);
    expect(order.body.status).toBe('created');
    expect(order.body.total).toBe(12500);
    const oid = order.body.id;

    const pay = await api().post(`/orders/${oid}/pay`);
    expect(pay.status).toBe(200);
    expect(pay.body.status).toBe('paid');

    const prep = await api().post(`/orders/${oid}/prepare`);
    expect(prep.status).toBe(200);
    expect(prep.body.status).toBe('prepared');

    const ship = await api().post(`/orders/${oid}/ship`);
    expect(ship.status).toBe(200);
    expect(ship.body.status).toBe('shipped');

    const p1After = await api().get(`/products/${p1.id}`);
    expect(p1After.body.stock).toBe(8);
    const p2After = await api().get(`/products/${p2.id}`);
    expect(p2After.body.stock).toBe(19);
    const reservations = await prisma.reservation.findMany({ where: { orderId: oid } });
    expect(reservations).toHaveLength(0);
  });

  it('B — expiration : stock libéré après timeout (I4)', async () => {
    const p = await seedProduct('Widget', 3000, 5);
    const cartId = await seedCartWithItems('user-B', [{ productId: p.id, quantity: 3 }]);

    const order = await api().post('/orders').send({ cartId });
    expect(order.status).toBe(201);

    const before = await api().get(`/products/${p.id}`);
    expect(before.body.availableStock).toBe(2);

    const future = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    const exp = await api().post('/expiration/check').send({ now: future });
    expect(exp.body.expired).toBe(1);

    const dbOrder = await prisma.order.findUnique({ where: { id: order.body.id } });
    expect(dbOrder!.status).toBe('cancelled');
    const after = await api().get(`/products/${p.id}`);
    expect(after.body.availableStock).toBe(5);
  });

  it('C — paiement après expiration rejeté (I5)', async () => {
    const p = await seedProduct('Gadget', 2000, 10);
    const cartId = await seedCartWithItems('user-C', [{ productId: p.id, quantity: 1 }]);
    const order = await api().post('/orders').send({ cartId });
    const oid = order.body.id;

    const future = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
    await api().post('/expiration/check').send({ now: future });

    const pay = await api().post(`/orders/${oid}/pay`);
    expect(pay.status).toBe(409);
    expect(pay.body.error).toBe('INVALID_TRANSITION');

    const dbOrder = await prisma.order.findUnique({ where: { id: oid } });
    expect(dbOrder!.status).toBe('cancelled');
  });

  it('D — promos cascade : 20% puis fixe 500 (H8, I7, I13)', async () => {
    const p = await seedProduct('Premium', 10000, 5);
    const promo1 = await seedPromo('TWENTY', 'PERCENTAGE', 20);
    const promo2 = await seedPromo('FIVE', 'FIXED', 500);
    const cartId = await seedCartWithItems('user-D', [{ productId: p.id, quantity: 1 }]);

    const order = await api().post('/orders').send({ cartId, promoCodes: ['TWENTY', 'FIVE'] });
    expect(order.status).toBe(201);
    expect(order.body.total).toBe(7500);
    expect(order.body.reductions).toEqual([
      { promoId: promo1.id, amount: 2000 },
      { promoId: promo2.id, amount: 500 },
    ]);
  });

  it('E — promos incompatibles rejetées (I3)', async () => {
    const p = await seedProduct('Item', 8000, 10);
    const promo1 = await seedPromo('PROMO_A', 'PERCENTAGE', 30);
    const promo2 = await seedPromo('PROMO_B', 'FIXED', 1000);
    await prisma.promotionIncompatibility.create({
      data: { promoAId: promo1.id, promoBId: promo2.id },
    });

    const cartId = await seedCartWithItems('user-E', [{ productId: p.id, quantity: 1 }]);
    const order = await api().post('/orders').send({ cartId, promoCodes: ['PROMO_A', 'PROMO_B'] });
    expect(order.status).toBe(409);
    expect(order.body.error).toBe('PROMOTIONS_INCOMPATIBLE');
  });

  it('F — double création même panier rejetée (I11)', async () => {
    const p = await seedProduct('Solo', 4000, 10);
    const cartId = await seedCartWithItems('user-F', [{ productId: p.id, quantity: 1 }]);

    const res1 = await api().post('/orders').send({ cartId });
    expect(res1.status).toBe(201);

    const res2 = await api().post('/orders').send({ cartId });
    expect(res2.status).toBe(409);
    expect(res2.body.error).toBe('ORDER_ALREADY_EXISTS');
  });

  it('G — panier abandonné > 24h sans commande détecté (I10)', async () => {
    const p = await seedProduct('Truc', 1000, 10);
    const cart = await api().post('/carts').send({ userId: 'user-G' });
    await api().post(`/carts/${cart.body.id}/items`).send({ productId: p.id, quantity: 1 });
    await prisma.cart.update({
      where: { id: cart.body.id },
      data: { updatedAt: new Date(Date.now() - 48 * 60 * 60_000) },
    });

    const res = await api().post('/carts/abandoned/check').send({});
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.abandonedCarts[0].userId).toBe('user-G');
    expect(res.body.abandonedCarts[0].items).toHaveLength(1);
  });

  it('H — exclut : avec commande, < 24h, vide, déjà relancé (I10)', async () => {
    const p = await seedProduct('Machin', 500, 50);
    const old = new Date(Date.now() - 48 * 60 * 60_000);

    // Avec commande → exclu
    const c1 = await api().post('/carts').send({ userId: 'u-order' });
    await api().post(`/carts/${c1.body.id}/items`).send({ productId: p.id, quantity: 1 });
    await prisma.cart.update({ where: { id: c1.body.id }, data: { updatedAt: old } });
    await api().post('/orders').send({ cartId: c1.body.id });

    // < 24h → exclu
    const c2 = await api().post('/carts').send({ userId: 'u-recent' });
    await api().post(`/carts/${c2.body.id}/items`).send({ productId: p.id, quantity: 1 });

    // Vide → exclu
    const c3 = await api().post('/carts').send({ userId: 'u-empty' });
    await prisma.cart.update({ where: { id: c3.body.id }, data: { updatedAt: old } });

    // Déjà relancé → exclu
    const c4 = await api().post('/carts').send({ userId: 'u-reminded' });
    await api().post(`/carts/${c4.body.id}/items`).send({ productId: p.id, quantity: 1 });
    await prisma.cart.update({ where: { id: c4.body.id }, data: { updatedAt: old, reminderSentAt: new Date() } });

    // Valide abandonné → retourné
    const c5 = await api().post('/carts').send({ userId: 'u-valid' });
    await api().post(`/carts/${c5.body.id}/items`).send({ productId: p.id, quantity: 2 });
    await prisma.cart.update({ where: { id: c5.body.id }, data: { updatedAt: old } });

    const res = await api().post('/carts/abandoned/check').send({});
    expect(res.body.count).toBe(1);
    expect(res.body.abandonedCarts[0].userId).toBe('u-valid');
  });

  it('I — idempotent : 2e appel ne retourne rien', async () => {
    const p = await seedProduct('Bidule', 300, 5);
    const cart = await api().post('/carts').send({ userId: 'u-idem' });
    await api().post(`/carts/${cart.body.id}/items`).send({ productId: p.id, quantity: 1 });
    await prisma.cart.update({
      where: { id: cart.body.id },
      data: { updatedAt: new Date(Date.now() - 48 * 60 * 60_000) },
    });

    const r1 = await api().post('/carts/abandoned/check').send({});
    expect(r1.body.count).toBe(1);

    const r2 = await api().post('/carts/abandoned/check').send({});
    expect(r2.body.count).toBe(0);
  });
});
