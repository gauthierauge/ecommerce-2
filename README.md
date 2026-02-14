# Workflow de Commande E-Commerce

Projet d'IA Applicative — Systeme de gestion de commandes e-commerce complet, developpe avec la methodologie **Wardley Map** (Chaine Rouge / Chaine Bleue).

## Stack technique

| Couche | Technologie |
|--------|-------------|
| Langage | TypeScript strict (ES2022) |
| API | Express 4 |
| Base de donnees | SQLite via Prisma ORM |
| Validation | Zod |
| Tests | Vitest + Supertest |
| Coverage | @vitest/coverage-v8 |

**Dependances runtime :** 3 (`express`, `@prisma/client`, `zod`)

## Installation et lancement

```bash
# 1. Installer les dependances
npm install

# 2. Generer le client Prisma
npm run db:generate

# 3. Creer la base de donnees
npm run db:push

# 4. Lancer le serveur
npm run dev
# => http://localhost:3000
```

## Commandes disponibles

| Commande | Description |
|----------|-------------|
| `npm run dev` | Lancer le serveur (port 3000) |
| `npm test` | Executer les 161 tests |
| `npm run test:watch` | Mode watch interactif |
| `npm run test:coverage` | Tests + rapport de couverture |
| `npm run db:generate` | Generer le client Prisma |
| `npm run db:push` | Appliquer le schema a la BDD |

## Endpoints API (11 routes)

### Produits

| Methode | Route | Description |
|---------|-------|-------------|
| POST | `/products` | Creer un produit (`name`, `price` en centimes, `stock`) |
| GET | `/products/:id` | Consulter un produit et son stock disponible |

### Paniers

| Methode | Route | Description |
|---------|-------|-------------|
| POST | `/carts` | Creer un panier (`userId`) |
| POST | `/carts/:id/items` | Ajouter un article (`productId`, `quantity`) |
| GET | `/carts/:id` | Consulter le panier avec ses articles |

### Commandes

| Methode | Route | Description |
|---------|-------|-------------|
| POST | `/orders` | Creer une commande depuis un panier (`cartId`, `promoCodes?`) |
| POST | `/orders/:id/pay` | Payer la commande |
| POST | `/orders/:id/prepare` | Marquer comme preparee |
| POST | `/orders/:id/ship` | Marquer comme expediee |
| POST | `/orders/:id/cancel` | Annuler (avant preparation uniquement) |

### Systeme

| Methode | Route | Description |
|---------|-------|-------------|
| POST | `/expiration/check` | Verifier les reservations expirees |
| POST | `/carts/abandoned/check` | Detecter les paniers abandonnes (> 24h) |

Le fichier `requests.http` contient 20 requetes pretes a l'emploi pour tester toutes les routes (compatible VS Code REST Client / IntelliJ).

## Architecture

### Modele de donnees (8 entites)

```
Product ──< CartItem >── Cart
Product ──< OrderItem >── Order ──< Reservation
                          Order ──< OrderPromotion >── Promotion
                                                       Promotion ──< PromotionIncompatibility
```

### Machine a etats des commandes

```
created ──→ paid ──→ prepared ──→ shipped
  │           │
  └──→ cancelled ←──┘
```

5 transitions valides, toute autre transition est rejetee.

### Organisation du code source

```
src/
├── configs/
│   ├── app.config.ts        # Configuration centralisee (port, TTL, seuils)
│   └── server.ts            # Point d'entree (listen)
├── services/                # Logique metier pure
│   ├── order-orchestrator.ts    # Orchestration de la creation de commande
│   ├── order-state-machine.ts   # Machine a etats declarative
│   ├── stock-manager.ts         # Reservation / liberation de stock
│   ├── promotion-engine.ts      # Moteur de promos (cascade)
│   ├── compatibility-checker.ts # Verification d'incompatibilites promos
│   ├── total-calculator.ts      # Calcul du total (somme - reductions)
│   ├── cart-validator.ts        # Validation du panier
│   ├── cart-service.ts          # CRUD panier
│   ├── product-service.ts       # CRUD produit
│   ├── payment-handler.ts       # Paiement (verif expiration + charge)
│   ├── expiration-checker.ts    # Expiration des reservations
│   └── abandoned-cart-checker.ts # Detection paniers abandonnes
├── routes/                  # Controleurs Express (zero logique metier)
├── middleware/               # Error handler, validation Zod, Result handler
├── deps/                    # Injection de dependances (factory)
├── gateways/                # Passerelle de paiement (stub injectable)
├── types/                   # Types, interfaces, Result<T,E>
└── app.ts                   # Cablage Express
```

### Patterns appliques

| Pattern | Utilisation |
|---------|-------------|
| **Result\<T, E\>** | Toutes les erreurs metier (`ok(value)` / `err(error)`), zero `throw` |
| **Injection de dependances** | Chaque service recoit ses deps en parametre |
| **Machine a etats declarative** | `Record<State, State[]>` pour les transitions |
| **Strategy + cascade** | Promos PERCENTAGE d'abord, puis FIXED |
| **Transaction atomique** | Creation de commande en une seule transaction Prisma |
| **Injection du temps** | `now` injecte en parametre, jamais `new Date()` en dur |

### Patterns interdits (et respectes)

- Zero `throw` dans la logique metier
- Zero `any` dans les types
- Zero `console.log` dans `src/`
- Zero singleton ou etat global
- Zero `new Date()` en dur dans les services

## Tests

### Metriques

| Metrique | Valeur |
|----------|--------|
| Fichiers de test | 17 |
| Tests totaux | 161 |
| Coverage statements | 99.13% |
| Coverage branches | 99.37% |
| Duree totale | ~4s |

### Repartition

| Fichier de test | Tests | Composant teste |
|-----------------|-------|-----------------|
| `order-state-machine.test.ts` | 31 | Toutes les transitions + gardes |
| `promotion-engine.test.ts` | 14 | Cascade, deduplication, arrondis |
| `create-deps.test.ts` | 11 | Factory d'injection |
| `total-calculator.test.ts` | 10 | Somme, reductions, clamp >= 0 |
| `e2e-workflow.test.ts` | 9 | Scenarios complets (supertest + SQLite reel) |
| `cart-validator.test.ts` | 9 | Panier vide, quantites invalides |
| `cart-service.test.ts` | 9 | CRUD panier |
| `product-service.test.ts` | 9 | CRUD produit |
| `stock-manager.test.ts` | 9 | Reserve / release / disponible |
| `order-orchestrator.test.ts` | 8 | Creation atomique |
| `compatibility-checker.test.ts` | 8 | Matrice d'incompatibilites |
| `payment-handler.test.ts` | 7 | Expiration + charge + transition |
| `expiration-checker.test.ts` | 7 | Transition puis suppression |
| `abandoned-cart-checker.test.ts` | 7 | Seuil 24h, idempotence |
| `error-handler.test.ts` | 6 | Mapping erreurs → HTTP |
| `validate.test.ts` | 4 | Middleware Zod |
| `handle-result.test.ts` | 3 | Middleware Result |

Les tests e2e utilisent **supertest** sur une vraie base SQLite (pas de mocks).

## Methodologie Wardley Map

Le projet a ete developpe en suivant la methodologie **Chaine Rouge / Chaine Bleue** sur 3 cycles complets.

### Chaine Rouge (phases 1-6) — Penser, zero code

1. **Decision** — Definition de 18 invariants metier non negociables
2. **Hypothese** — Validation/invalidation d'hypotheses techniques
3. **Exploration** — Comparaison de 3 architectures pour chaque problematique
4. **Conversation** — Jeu du dev senior sceptique, decouverte de 7 failles
5. **Moldable** — Dry runs avec chiffres concrets
6. **Modele** — Architecture figee, mapping invariants → composants

### Chaine Bleue (phases 7-10) — Coder en TDD strict

7. **Generation** — Un composant a la fois, cycle Red/Green/Refactor
8. **Specific Coding** — Analyse des decisions implicites
9. **Composable** — Verification d'independance entre composants
10. **System** — Orchestrateur + tests e2e

### Invariants metier (18 regles)

Chaque invariant a au moins un test dedie. Exemples :

| ID | Regle | Gravite |
|----|-------|---------|
| I1 | Pas de survente — reservation atomique | Bloquant |
| I2 | Transitions ordonnees (created → paid → prepared → shipped) | Bloquant |
| I3 | Promotions incompatibles rejetees | Bloquant |
| I5 | Paiement refuse si reservation expiree | Bloquant |
| I7 | Total toujours >= 0 apres reductions | Bloquant |
| I11 | Une seule commande par panier (UNIQUE constraint) | Bloquant |
| I13 | Precision en centimes (entiers partout) | Bloquant |

Liste complete dans `docs/context/INVARIANTS.md`.

### Analyse Wardley

Le positionnement de chaque composant sur l'axe Genesis → Commodity est documente dans `docs/WARDLEY_MAP.md`.

| Evolution | Composants |
|-----------|------------|
| Genesis (I) | fake-payment (stub) |
| Custom (II) | stock-manager, payment-handler, expiration-checker, abandoned-cart-checker, order-orchestrator |
| Product (III) | order-state-machine, promotion-engine, compatibility-checker |
| Commodity (IV) | total-calculator, create-deps, middleware, Prisma, SQLite |

## Documentation

| Document | Contenu |
|----------|---------|
| `PROMPTS.md` | Journal complet de tous les prompts (3 cycles) |
| `docs/context/INVARIANTS.md` | 18 invariants metier |
| `docs/context/ARCHITECTURE.md` | Architecture detaillee + analyse Wardley |
| `docs/WARDLEY_MAP.md` | Carte Wardley (diagramme ASCII + positionnement) |
| `docs/ARCHITECTURE_REVIEW.md` | Sur/sous-engineerings, inerties, next moves |
| `requests.http` | 20 requetes pour tester l'API |

## Decisions architecturales cles

| Decision | Justification |
|----------|---------------|
| Stock par reservations (pas de decrement) | Permet l'expiration automatique sans restaurer le stock |
| Promotions en cascade (% puis fixe) | Mathematiquement correct : 2x -20% sur 100 = 64, pas 60 |
| Transaction Prisma unique pour la creation | Atomicite : tout reussit ou tout annule |
| `now` injecte une seule fois par requete | Pas de derive temporelle dans une transaction |
| Cron : transition AVANT suppression des reservations | Si crash entre les deux, l'ordre est deja annule |
| Disponible = stock - SUM(reservations non expirees) | Les reservations expirees sont ignorees automatiquement |
