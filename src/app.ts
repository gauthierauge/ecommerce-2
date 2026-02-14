/**
 * Point d'entrée Express — câble tous les routeurs.
 * Export app (pas de listen — le listen sera dans server.ts).
 */

import express from 'express';
import { PrismaClient } from '@prisma/client';
import { errorHandler } from './middleware/error-handler.js';
import { productRoutes } from './routes/product.routes.js';
import { cartRoutes } from './routes/cart.routes.js';
import { orderRoutes } from './routes/order.routes.js';
import { expirationRoutes } from './routes/expiration.routes.js';
import { abandonedCartRoutes } from './routes/abandoned-cart.routes.js';
import { createProductDeps, createCartDeps, createStockDeps } from './deps/create-deps.js';
import { fakePaymentGateway } from './gateways/fake-payment.js';
import { appConfig } from './configs/app.config.js';

const prisma = new PrismaClient();

const app = express();
app.use(express.json());

// --- Routes --- //

app.use('/products', productRoutes({
  productDeps: createProductDeps(prisma),
  stockDeps: createStockDeps(prisma),
}));

app.use('/carts', cartRoutes(createCartDeps(prisma)));

app.use('/orders', orderRoutes({
  prisma,
  gateway: fakePaymentGateway,
  reservationTtlMinutes: appConfig.reservationTtlMinutes,
}));

app.use('/expiration', expirationRoutes({ prisma }));
app.use('/carts/abandoned', abandonedCartRoutes({ prisma }));

// --- Error handler (dernier middleware) --- //

app.use(errorHandler);

export { app, prisma };
