# Hypothèses — Workflow Commande E-commerce

> Phase 2 (Hypothèse) — P4, P5 + challenges utilisateur

---

## H1 — Réservation de stock via transaction Prisma
- **Formulation** : la réservation se fait via une transaction Prisma (lire stock, vérifier dispo, créer réservation)
- **Verdict** : ⚠️ Partielle
- **Raison** : SQLite en mode WAL ne sérialise pas les lectures. Deux transactions peuvent lire `stock=1` en même temps (lecture stale)
- **Décision** : préférer un UPDATE conditionnel (`UPDATE product SET stock = stock - qty WHERE stock >= qty`). Une seule requête, pas de fenêtre entre lire et écrire. À explorer en détail en P6

## H2 — Matrice statique de compatibilité promos
- **Formulation** : incompatibilités gérées par une table de paires `(promo_a, promo_b)` en BDD
- **Verdict** : ✅ Valide
- **Décision** : stocker les deux sens en BDD (`(A,B)` et `(B,A)`) plutôt que compliquer la requête. Requête simple `WHERE (promo_a, promo_b) IN (...)`

## H3 — Séparation moteur de promos / calculateur de total
- **Formulation** : le moteur retourne une liste de réductions, le calculateur applique et clampe à 0
- **Verdict** : ✅ Valide
- **Décision** : contrat simple (liste de réductions en centimes). Deux composants testables indépendamment

## H4 — Snapshot via table order_items + prix catalogue
- **Formulation** : à la création, copier les items dans `order_items` avec le prix lu depuis la table `product`
- **Verdict** : ✅ Valide
- **Décision** : `order_items.unitPrice` est un snapshot (valeur copiée), pas une FK vers product. Contrainte d'implémentation notée pour la phase bleue

## H5 — Idempotence par vérification d'état
- **Formulation** : vérifier l'état avant d'agir (commande déjà paid → retourner succès)
- **Verdict** : ⚠️ Partielle
- **Raison** : ne suffit pas pour la création (l'état n'existe pas encore) → contrainte UNIQUE(cartId) en BDD pour I11
- **Décision** : même les transitions ont une race condition théorique. Pattern atomique : `UPDATE orders SET status = 'paid' WHERE id = X AND status = 'created'` (même logique que H1). Idempotence par état pour les no-op, atomicité BDD pour les mutations

## H6 — Machine à états déclarative
- **Formulation** : transitions définies dans une table/config déclarative, interdites par défaut si absentes. Effets de bord gérés par des handlers séparés
- **Verdict** : ✅ Valide
- **Décision** : la machine à états valide (pure), l'orchestrateur exécute transition + effets de bord dans la même transaction Prisma. Rollback de tout si un effet échoue

## H7 — Expiration des réservations (endpoint + lazy)
- **Formulation** : endpoint dédié pour cron externe + lazy expiration au moment du paiement
- **Verdict** : ✅ Valide
- **Décision** : les deux mécanismes se complètent sans dépendre l'un de l'autre. Tout basé sur `expiresAt` en BDD, pas de timer en mémoire (API stateless)

## H8 — Promos en cascade, pas en cumul brut
- **Formulation** : la deuxième promo s'applique sur le montant après la première, pas sur le brut
- **Verdict** : ✅ Valide
- **Décision** : cascade validée. **Ordre d'application tranché** : promos % d'abord (en cascade), puis promos fixes ensuite. C'est une règle métier, pas un détail d'implémentation

## H9 — Interface de paiement injectable
- **Formulation** : paiement simulé derrière une interface injectable
- **Verdict** : ✅ Valide
- **Décision** : contrat simplifié — juste `charge(orderId, amountInCents)`. YAGNI sur `getStatus` (pas de webhook réel dans le scope). On ajoutera si le besoin apparaît

---

## Résumé

| ID | Sujet | Verdict | Pattern retenu |
|----|-------|---------|----------------|
| H1 | Stock réservation | ⚠️ | UPDATE conditionnel atomique |
| H2 | Promos incompatibles | ✅ | Matrice statique, deux sens en BDD |
| H3 | Séparation promos/total | ✅ | Liste de réductions en centimes |
| H4 | Snapshot order_items | ✅ | unitPrice copié, pas FK |
| H5 | Idempotence | ⚠️ | État pour no-op, UPDATE conditionnel pour mutations |
| H6 | Machine à états | ✅ | Validation pure + transaction orchestrateur |
| H7 | Expiration réservations | ✅ | Endpoint cron + lazy au paiement |
| H8 | Cascade promos | ✅ | % d'abord, puis fixes. Règle métier |
| H9 | Interface paiement | ✅ | charge() seul, YAGNI sur getStatus |