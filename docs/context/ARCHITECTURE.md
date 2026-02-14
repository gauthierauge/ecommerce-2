# Architecture — Workflow Commande E-commerce

> Version finale — figée en P12/P13 (phase Modèle, chaîne rouge)
> Toute modification en chaîne bleue doit être justifiée et validée.

---

## Stack

- **TypeScript** (strict)
- **Express** (API REST)
- **Prisma** (ORM) + **SQLite** (BDD, fichier local)
- **Vitest** (tests)
- **Zod** (validation d'entrée)

---

## Schéma BDD

### Enums

```
enum OrderStatus { created, paid, prepared, shipped, cancelled }
enum PromotionType { PERCENTAGE, FIXED }
```

### Tables

#### Product
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| name | String | |
| price | Int | Centimes (I13). 2500 = 25,00€ |
| stock | Int | Stock physique. Dispo = stock − SUM(réservations actives) |
| createdAt | DateTime @default(now()) | |

#### Cart
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| userId | String | Simulé (auth hors scope) |
| createdAt | DateTime @default(now()) | Pour calcul abandon (I10 : > 24h) |
| updatedAt | DateTime @updatedAt | |
| reminderSentAt | DateTime? | null = jamais relancé (I10). Idempotence paniers abandonnés |

#### CartItem
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| cartId | Int | FK → Cart |
| productId | Int | FK → Product |
| quantity | Int | Validé ≥ 1 (I9) |

Contrainte : `@@unique([cartId, productId])`

#### Order
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| cartId | Int **@unique** | **I11 : un panier = une commande** |
| userId | String | Copié depuis Cart |
| status | OrderStatus @default(created) | Machine à états (I2) |
| total | Int | Centimes, après promos (I7 : ≥ 0) |
| createdAt | DateTime @default(now()) | Référence pour I12 (validité promos) |

#### OrderItem
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| orderId | Int | FK → Order |
| productId | Int | Référence produit (audit) |
| quantity | Int | Snapshot quantité (I15) |
| unitPrice | Int | **Snapshot prix catalogue** (I15, I16). Valeur copiée, pas FK |

#### Reservation
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| orderId | Int | FK → Order (I18) |
| productId | Int | FK → Product |
| quantity | Int | Quantité réservée |
| expiresAt | DateTime | Expiration (I4, I5). Filtrage F7 : WHERE expiresAt > now |

Index : `@@index([expiresAt])` — accélère le cron d'expiration

#### Promotion
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| code | String @unique | Code promo unique |
| type | PromotionType | PERCENTAGE ou FIXED (enum, pas string) |
| value | Int | % (15 = 15%) ou centimes (1000 = 10€). I13 : tout en Int |
| validFrom | DateTime | Début validité (I12) |
| validUntil | DateTime | Fin validité (I12) |
| isActive | Boolean @default(true) | Désactivation manuelle |

#### PromotionIncompatibility
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| promoAId | Int | FK → Promotion |
| promoBId | Int | FK → Promotion |

Contrainte : `@@unique([promoAId, promoBId])`. Stocker les deux sens (A,B) et (B,A) — H2.

#### OrderPromotion
| Colonne | Type | Notes |
|---------|------|-------|
| id | Int @id @default(autoincrement()) | PK |
| orderId | Int | FK → Order |
| promotionId | Int | FK → Promotion |
| reductionAmount | Int | Centimes de réduction appliquée (snapshot) |

---

## Structure de fichiers

```
prisma/
├── schema.prisma
└── seed.ts

src/
├── app.ts                              — Setup Express, middleware, montage routes
├── configs/
│   ├── app.config.ts                   — Configuration centralisée (port, TTL, seuils)
│   └── server.ts                       — Point d'entrée (listen)
├── deps/
│   └── create-deps.ts                  — Factory d'injection de dépendances (Prisma → interfaces)
├── gateways/
│   └── fake-payment.ts                 — Stub PaymentGateway injectable
├── middleware/
│   ├── error-handler.ts                — Result.err → HTTP response (format uniforme)
│   ├── handle-result.ts                — Mapping Result<T,E> → réponse HTTP
│   └── validate.ts                     — Middleware zod générique
├── routes/
│   ├── product.routes.ts               — POST /products, GET /products/:id
│   ├── cart.routes.ts                  — POST /carts, POST /carts/:id/items, GET /carts/:id
│   ├── order.routes.ts                 — POST /orders, POST /orders/:id/pay|prepare|ship|cancel
│   ├── expiration.routes.ts            — POST /expiration/check
│   └── abandoned-cart.routes.ts        — POST /carts/abandoned/check
├── services/
│   ├── product-service.ts              — CRUD produit (create, getById)
│   ├── cart-service.ts                 — CRUD panier (create, addItem, getById)
│   ├── order-orchestrator.ts           — Séquence création commande
│   ├── order-state-machine.ts          — Table déclarative transitions (fonction pure)
│   ├── stock-manager.ts                — reserve(), release(), getAvailableStock()
│   ├── promotion-engine.ts             — Filtrage validité + calcul réductions (strategy)
│   ├── compatibility-checker.ts        — Vérification matrice incompatibilité
│   ├── total-calculator.ts             — Somme − réductions, clamp ≥ 0 (fonction pure)
│   ├── cart-validator.ts               — Validation état du panier en BDD (I6, I9)
│   ├── payment-handler.ts              — vérif expiresAt → charge() → transition
│   ├── expiration-checker.ts           — Transition cancelled + libération stock
│   └── abandoned-cart-checker.ts       — Détection paniers abandonnés (I10)
└── types/
    └── index.ts                        — Result<T,E>, ok(), err(), interfaces, enums, erreurs

tests/
├── product-service.test.ts
├── cart-service.test.ts
├── order-orchestrator.test.ts
├── order-state-machine.test.ts
├── stock-manager.test.ts
├── promotion-engine.test.ts
├── compatibility-checker.test.ts
├── total-calculator.test.ts
├── cart-validator.test.ts
├── payment-handler.test.ts
├── expiration-checker.test.ts
├── abandoned-cart-checker.test.ts
├── error-handler.test.ts
├── handle-result.test.ts
├── validate.test.ts
├── create-deps.test.ts
└── e2e-workflow.test.ts
```

---

## Architecture en couches

```
Requête HTTP
  → Route (controller) : parse params, valide body (zod), injecte now = new Date()
    → Service : reçoit tx + données validées + now, retourne Result<T, E>
      → Route : si ok → 200/201 + data, si err → next(AppError)
        → error-handler : mappe code erreur → HTTP status + body uniforme
```

### Règles de couches

1. **Routes** : aucun import Prisma, aucune logique métier. Uniquement validation zod + appel service + gestion Result
2. **Services** : aucun import Express (pas de req/res/next). Reçoivent `tx` en paramètre, retournent `Result<T, E>`
3. **`new Date()`** : uniquement dans la route ou un middleware. `now` est injecté à tous les services (S3)
4. **Helper `handleResult(res, next, result)`** : automatise le mapping Result → réponse HTTP. Évite que chaque route réinvente sa gestion d'erreur

---

## Validation en deux couches

| Couche | Outil | Responsabilité | Exemple |
|--------|-------|---------------|---------|
| Controller | Zod | Forme de la requête (types, champs requis) | `cartId: z.number().int().positive()` |
| Service | Logique métier | État du système (panier existe, stock dispo, promo valide) | cart-validator vérifie I6, I9 en BDD |

Zod vérifie l'input. Les services vérifient l'état.

---

## Contrat d'erreur API

### Format uniforme
```json
{
  "error": "STOCK_INSUFFICIENT",
  "message": "Stock insuffisant pour le produit 42 (demandé: 3, disponible: 1)",
  "details": { "productId": 42, "requested": 3, "available": 1 }
}
```

### Mapping erreurs → HTTP

| Erreur métier | Code | HTTP | Justification |
|--------------|------|------|---------------|
| Panier vide (I6) | CART_EMPTY | 400 | Input invalide |
| Quantité ≤ 0 (I9) | INVALID_QUANTITY | 400 | Input invalide |
| Prix ≤ 0 | INVALID_PRICE | 400 | Input invalide |
| Promo expirée/inactive (I12) | PROMOTION_INVALID | 400 | Promo pas applicable |
| Validation zod échouée | VALIDATION_ERROR | 400 | Body/params malformés |
| Paiement refusé | PAYMENT_FAILED | 402 | Gateway a refusé |
| Ressource non trouvée | NOT_FOUND | 404 | Produit, panier ou commande inexistant |
| Stock insuffisant (I1) | STOCK_INSUFFICIENT | 409 | État du système empêche l'action |
| Promos incompatibles (I3) | PROMOTIONS_INCOMPATIBLE | 409 | Conflit entre promos |
| Transition invalide (I2) | INVALID_TRANSITION | 409 | État actuel interdit cette action |
| Annulation trop tardive (I17) | CANCELLATION_TOO_LATE | 409 | Commande déjà préparée/expédiée |
| Commande déjà existante (I11) | ORDER_ALREADY_EXISTS | 409 | UNIQUE violée (P2002 mappé, S2) |
| Réservation expirée (I5) | RESERVATION_EXPIRED | 410 | La réservation n'existe plus |

---

## Endpoints API

| Méthode | URL | Action | Service |
|---------|-----|--------|---------|
| POST | /products | Créer un produit | product-service |
| GET | /products/:id | Lire un produit + stock dispo | product-service + stock-manager |
| POST | /carts | Créer un panier | cart-service |
| POST | /carts/:id/items | Ajouter/modifier un article | cart-service |
| GET | /carts/:id | Lire le panier avec items | cart-service |
| POST | /orders | Créer commande depuis panier | order-orchestrator |
| POST | /orders/:id/pay | Payer une commande | payment-handler |
| POST | /orders/:id/prepare | Marquer préparé | state-machine + UPDATE conditionnel |
| POST | /orders/:id/ship | Marquer expédié | state-machine + stock-manager (décrément définitif) |
| POST | /orders/:id/cancel | Annuler | state-machine + stock-manager (release) |
| POST | /expiration/check | Cron expiration | expiration-checker |
| POST | /carts/abandoned/check | Cron paniers abandonnés | abandoned-cart-checker |

12 endpoints. POST pour les transitions (action, pas mise à jour partielle).

Note : POST /expiration/check accepte un `now` optionnel en body pour la testabilité. Choix d'exercice, pas un design production (en prod : auth admin ou IP whitelist).

---

## Machine à états

### Transitions valides (6)
```
created  → paid        (paiement OK)
created  → cancelled   (annulation utilisateur)
created  → cancelled   (expiration réservation)
paid     → prepared    (préparation)
paid     → cancelled   (annulation utilisateur)
prepared → shipped     (expédition)
```

### États finaux (2)
- `shipped` — aucune sortie
- `cancelled` — aucune sortie

### Transitions interdites (14)
created → prepared, created → shipped,
paid → created, paid → shipped,
prepared → created, prepared → paid, prepared → cancelled (I17),
shipped → *, cancelled → *

### Effets de bord par transition

| Transition | Stock | Paiement | BDD |
|------------|-------|----------|-----|
| created → paid | Réservation maintenue | charge() appelé (après vérif expiresAt, S7) | orders.status = 'paid' |
| created → cancelled (annulation) | Réservations libérées | Aucun | orders.status, DELETE reservations |
| created → cancelled (expiration) | F3 : transition D'ABORD, puis libération | Aucun | UPDATE conditionnel, puis DELETE reservations |
| paid → prepared | Aucun changement | Aucun | orders.status = 'prepared' |
| paid → cancelled | Réservations libérées | Refund (dette technique, hors scope) | orders.status, DELETE reservations |
| prepared → shipped | Stock définitivement décrémenté + réservations supprimées | Aucun | orders.status, UPDATE product.stock, DELETE reservations |

### Implémentation
- **Table déclarative** : `Record<OrderStatus, OrderStatus[]>` — fonction pure `canTransition(from, to)` testable unitairement
- **UPDATE conditionnel** : `UPDATE orders SET status = :new WHERE id = :id AND status = :current` — atomique, protège contre les race conditions (H5)

---

## Choix d'architecture

### Stock : table de réservations (P6)
- Stock dispo = stock − SUM(réservations WHERE expiresAt > now) — **F7**
- Libérer = DELETE reservation
- Couvre I1, I4, I5, I14, I18

### Promos : strategy pattern (P7)
- Chaque type (PERCENTAGE, FIXED) = une fonction avec même interface
- Moteur orchestre : filtrage validité (I12) → dédoublonnage (F4) → compatibilité (I3) → tri (% d'abord) → cascade (H8)
- Signature stratégie : `(items, montantCourant, promo) → réduction`
- Ordre : promos % en cascade d'abord, puis fixes. Règle métier.

### Orchestration : service central (P7)
- `prisma.$transaction` englobe tout le workflow de création
- Flow : cart-validator → promos → total → stock → commande → order_items
- cart-validator appelé EN PREMIER (S5). Ordre non négociable
- Rollback natif Prisma si une étape échoue (S6)
- Erreur P2002 mappée → ORDER_ALREADY_EXISTS (S2)

### Paiement : interface injectable (H9)
- Contrat : `charge(orderId, amountInCents) → Result`
- Séquence : vérif expiresAt → charge() → transition (S7). Jamais charge() avant vérif
- Idempotent : UPDATE conditionnel (I8)

### Expiration : endpoint + lazy (H7)
- Cron externe appelle POST /expiration/check
- Lazy check dans le payment-handler (vérif expiresAt avant charge)
- F3 : transition cancelled D'ABORD, puis libération stock

---

## Montants et calculs (I13)

- Tous les montants en **centimes** (Int en Prisma, number entiers en TS)
- Pourcentages en **entier** (15 = 15%, pas 0.15)
- Arrondi : `Math.round(montant * pourcentage / 100)`
- Total : `Math.max(0, subtotal - reductions)` — I7
- Aucun flottant dans le stockage ni la chaîne de calcul

---

## Corrections obligatoires (P8-P10)

| ID | Correction | Origine |
|----|-----------|---------|
| F3 | Cron : transition cancelled AVANT libération stock | P8 |
| F4 | Dédoublonner les promos avant vérification compatibilité | P8 |
| F7 | Stock dispo filtre par `expiresAt > now` | P8 |
| S2 | Mapper erreur Prisma P2002 → ORDER_ALREADY_EXISTS (409) | P9 |
| S3 | `now` injecté une seule fois au début de l'orchestrateur | P9 |
| S7 | Séquence payment-handler : vérif expiresAt → charge() → transition | P9 |

---

## Mapping invariants → composants

| Invariant | Composant | Mécanisme |
|-----------|----------|-----------|
| I1 — Pas de survente | stock-manager | Stock dispo = calcul dynamique, vérif avant INSERT |
| I2 — Transitions ordonnées | order-state-machine | Table déclarative + UPDATE conditionnel |
| I3 — Promos incompatibles | compatibility-checker | Table PromotionIncompatibility + dédoublonnage F4 |
| I4 — Libération stock expiré | expiration-checker | Transition cancelled (F3) puis DELETE reservations |
| I5 — Paiement post-expiration | payment-handler | Vérif expiresAt > now AVANT charge() (S7) |
| I6 — Panier non vide | cart-validator | Vérification état panier en BDD |
| I7 — Total ≥ 0 | total-calculator | `Math.max(0, subtotal − reductions)` |
| I8 — Idempotence | payment-handler + UNIQUE(cartId) | UPDATE conditionnel, contrainte BDD |
| I9 — Quantités > 0 | cart-validator | Vérification état panier en BDD |
| I10 — Relance abandonnés | abandoned-cart-checker (cycle 3) | Filtrage updatedAt + absence commande + reminderSentAt null |
| I11 — Un panier = une commande | Order.cartId @unique | Contrainte BDD UNIQUE |
| I12 — Promos dans validité | promotion-engine | Vérif validFrom ≤ now ≤ validUntil |
| I13 — Centimes entiers | Convention globale | Int en Prisma, entiers en TS, Math.round |
| I14 — Isolation transactionnelle | prisma.$transaction | Transaction unique + UPDATE conditionnel |
| I15 — Snapshot panier | order-orchestrator | Copie items → OrderItem avec unitPrice |
| I16 — Prix catalogue BDD | order-orchestrator | Relecture Product.price dans la transaction |
| I17 — Annulation avant préparation | order-state-machine | cancelled autorisé depuis created et paid uniquement |
| I18 — Cohérence commande/réservations | order-orchestrator | Création séquentielle, rollback si échec |

**18/18 invariants mappés. Aucun orphelin.**

---

## Contraintes de fichiers

- Aucun fichier > 200 lignes (alerte à 150, découpage à 180)
- Un composant = un fichier src/ + un fichier tests/
- Pas de fichier fourre-tout (utils.ts, helpers.ts)
- Les services ne font pas `import PrismaClient` — ils reçoivent `tx`
- L'orchestrateur ne contient AUCUNE logique métier — uniquement du séquencement

---

## Dette technique documentée

| Sujet | Décision | Justification |
|-------|---------|---------------|
| `paid → cancelled` nécessite un refund | Hors scope | charge() simulé, refund = no-op. IPaymentGateway devra prévoir refund() si on sort du scope |
| S8 : panier réutilisé après annulation | Toléré | UNIQUE(cartId) empêche de recréer une commande sur un panier annulé. L'utilisateur peut créer un nouveau panier |
| POST /expiration/check avec `now` injectable | Choix de testabilité | En prod : auth admin ou IP whitelist |

---

## Analyse Wardley (Cycle 4)

> Voir `docs/WARDLEY_MAP.md` pour le diagramme complet et `docs/ARCHITECTURE_REVIEW.md` pour la revue détaillée.

### Positionnement des composants

| Composant | Stade d'évolution |
|-----------|-------------------|
| fake-payment | Genesis (I) — stub, à remplacer par Stripe |
| stock-manager, payment-handler, expiration-checker, abandoned-cart-checker, order-orchestrator | Custom (II) — logique métier spécifique |
| order-state-machine, promotion-engine, compatibility-checker | Product (III) — patterns connus, implémentation custom |
| total-calculator, create-deps, middleware | Commodity (IV) — code mécanique/trivial |

### Dettes techniques identifiées par la map

1. **fake-payment (Genesis)** — Seul composant qui ne fait rien de réel. Migration vers Stripe facilitée par l'interface `PaymentGateway`
2. **SQLite** — Suffisant pour le dev, mais pas pour la prod (concurrence, locks). Migration vers PostgreSQL quasi gratuite grâce à Prisma
3. **Pas de logging structuré** — Aucune observabilité en prod. Ajouter pino/winston en middleware
4. **Pas de `SELECT FOR UPDATE`** — I1 (survente) repose sur les transactions Prisma. Avec PostgreSQL, renforcer avec des locks explicites