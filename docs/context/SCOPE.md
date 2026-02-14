# Périmètre du projet — Workflow Commande E-commerce

> Phase 1 (Décision) — P2 + challenge utilisateur

---

## IN (inclus)

| Fonctionnalité | Précisions |
|---|---|
| Création de commande depuis un panier | Cœur du workflow |
| Promotions (codes promo + remises auto) | Incompatibilités, validité temporelle, cascade |
| Réservation temporaire de stock | Atomique, avec expiration |
| Machine à états de la commande | created → paid → prepared → shipped + cancelled |
| Libération de stock si échec/expiration | Scheduler / handler dédié |
| Relance panier abandonné après 24h | Cycle 3 dédié |
| CRUD produit minimal (create + read) | Source de vérité pour prix et stock. Pas de update/delete — c'est du seed, pas un back-office |

## OUT (hors périmètre)

| Fonctionnalité | Justification |
|---|---|
| Authentification utilisateur | userId simulé, l'exercice porte sur le workflow |
| Interface de paiement réel (Stripe, PayPal) | Simulé via une interface injectable. Le handler traite succès/échec/expiration |
| Notifications email | Pas de valeur pour l'exercice |
| Historique des commandes | Les commandes sont en BDD, listables, mais pas d'endpoint dédié avec pagination |
| Gestion des retours / remboursements | Feature complète → nécessiterait son propre cycle rouge/bleu |
| Tableau de bord admin | Frontend hors scope |

---

## Critères de réussite

| # | Critère | Vérification |
|---|---------|-------------|
| C1 | Tous les tests passent | `npm test` → 0 failures |
| C2 | Montants en entiers partout | Schema Prisma : tous les montants en `Int`, aucun `Float`. Pas de `parseFloat` dans src/ |
| C3 | Pas de survente sous concurrence | Test d'intégration : N requêtes simultanées sur stock=1, exactement 1 réussit. Vérifier que c'est la logique applicative qui rejette, pas juste SQLite qui sérialise |
| C4 | Transitions invalides rejetées | Test vérifie chaque combinaison état × transition impossible → rejet avec bon code d'erreur |
| C5 | Paiement post-expiration rejeté | Test : créer commande, expirer la réservation, tenter le paiement → rejeté, stock libéré |

---

## Notes

- **Paiement simulé** : on définit une interface injectable (`IPaymentGateway` ou similaire) avec un contrat clair (charge, refund, status). L'implémentation simulée retourne des résultats déterministes. Brancher Stripe plus tard = implémenter l'interface.
- **C3 (concurrence)** : SQLite sérialise les écritures par défaut. Le test doit vérifier que notre code gère explicitement le rejet, pas qu'il s'appuie sur un timeout BDD. À préciser en phase Exploration.