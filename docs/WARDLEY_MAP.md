# Wardley Map — Workflow Commande E-commerce

## Diagramme

```
                    Genesis          Custom           Product          Commodity
                    (I)              (II)             (III)            (IV)

 Visible           ┌────────────────┬────────────────┬────────────────┬────────────────┐
 (Utilisateur)     │                │                │                │                │
                   │                │  order-         │                │  Express       │
                   │                │  orchestrator   │                │  Zod           │
                   │                │  [séquencement] │                │                │
                   │                │                │                │                │
                   ├────────────────┼────────────────┼────────────────┼────────────────┤
                   │                │                │                │                │
                   │                │  payment-       │  order-state-  │  error-handler │
                   │                │  handler        │  machine       │  validate.ts   │
                   │                │  [gateway       │  [FSM décl.]   │  handle-result │
                   │                │   injectable]   │                │                │
                   │                │                │                │                │
                   ├────────────────┼────────────────┼────────────────┼────────────────┤
                   │                │                │                │                │
                   │                │  stock-manager  │  promotion-    │  total-        │
                   │                │  [réservation   │  engine        │  calculator    │
                   │                │   temporaire]   │  [cascade]     │  [sum+clamp]   │
                   │                │                │                │                │
                   │                │  expiration-    │  compatibility-│  create-deps   │
                   │                │  checker        │  checker       │  [DI factory]  │
                   │                │  [cron F3]      │  [matrice]     │                │
                   │                │                │                │                │
                   │                │  abandoned-cart-│                │                │
 Invisible         │  fake-payment  │  checker        │                │  Prisma        │
 (Infrastructure)  │  [genesis]     │  [I10]          │                │  SQLite        │
                   └────────────────┴────────────────┴────────────────┴────────────────┘
```

## Chaîne de valeur (dépendances)

```
Utilisateur
  └─> Passer commande
       └─> order-orchestrator
            ├─> cart-validator (I6, I9)
            ├─> promotion-engine (I3, I12) ──> compatibility-checker
            ├─> total-calculator (I7, I13)
            └─> stock-manager (I1) ──> create-deps ──> Prisma
  └─> Payer
       └─> payment-handler (I5, I8) ──> fake-payment (gateway)
  └─> Expiration automatique
       └─> expiration-checker (I4, F3)
  └─> Relance paniers
       └─> abandoned-cart-checker (I10)
  └─> Transitions d'état
       └─> order-state-machine (I2, I17)
```

## Positionnement par composant

| Composant | Stade | Justification |
|-----------|-------|---------------|
| order-state-machine | Product (III) | FSM déclarative = pattern bien connu, `Record<State, State[]>` est standard |
| stock-manager | Custom (II) | Réservation temporaire avec expiration = logique métier spécifique, pas de lib standard |
| promotion-engine | Product (III) | Cascade % puis fixe = pattern connu, mais notre implémentation est custom (tri + boucle) |
| compatibility-checker | Product (III) | Matrice d'incompatibilité = pattern standard (graphe de conflits) |
| total-calculator | Commodity (IV) | Sum + clamp à 0, 25 lignes. Aucune complexité |
| payment-handler | Custom (II) | Séquence idempotente avec vérification d'expiration = logique métier complexe |
| expiration-checker | Custom (II) | Ordre F3 (transition AVANT libération) = logique métier critique |
| abandoned-cart-checker | Custom (II) | Détection + marquage = logique métier simple mais spécifique au domaine |
| order-orchestrator | Custom (II) | Séquencement de 10 étapes sans logique métier = custom car spécifique au workflow |
| create-deps | Commodity (IV) | Factory DI = pattern mécanique, aucune logique |
| middleware | Commodity (IV) | Error handler, validation Zod, handle-result = patterns Express standard |
| fake-payment | Genesis (I) | Stub pur, ne fait rien. Le vrai (Stripe) serait Commodity |

## Mouvements suggérés

1. **fake-payment → Commodity** : remplacer par Stripe SDK (gateway injectable, coût de migration faible grâce à l'interface `PaymentGateway`)
2. **SQLite → Product** : migrer vers PostgreSQL pour la prod (Prisma abstrait le driver, coût de migration quasi nul)
3. **promotion-engine → Product** : si le nombre de types de promos dépasse 5-6, envisager un moteur de règles externe
4. **stock-manager → Product** : si la concurrence augmente, envisager un lock distribué (Redis) ou une queue (mais le pattern actuel suffit avec les transactions Prisma)
