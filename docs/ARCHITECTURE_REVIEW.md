# Revue architecturale — Analyse Wardley

## Sur-engineerings identifiés

| Composant | Constat | Impact |
|-----------|---------|--------|
| total-calculator | 25 lignes pour `sum + Math.max(0, ...)`. Codé from scratch alors que c'est une opération arithmétique triviale | Aucun — le coût est nul, la testabilité est maximale. Pas de lib à importer pour 1 fonction |
| create-deps | Factory DI mécanique (124 lignes de mapping Prisma→interfaces) | Acceptable — c'est le prix de l'injection de dépendances. Alternative : un framework DI (tsyringe, inversify) mais c'est de l'over-engineering pour ce projet |
| compatibility-checker | 39 lignes pour vérifier une matrice de conflits | Acceptable — simple et testable. Un graphe de conflits plus complexe nécessiterait une lib, mais 39 lignes suffisent |

**Verdict :** Aucun composant n'est réellement sur-engineeré. Le projet a maintenu le principe du code minimal.

## Sous-engineerings identifiés

| Composant | Risque | Ce qui manque |
|-----------|--------|---------------|
| fake-payment | Genesis — ne simule aucun cas d'erreur, aucun délai, aucune idempotence côté gateway | Remplacer par Stripe SDK. L'interface `PaymentGateway` rend la migration indolore (1 fichier à changer) |
| stock-manager | Pas de lock distribué — la réservation atomique repose sur les transactions SQLite | En prod avec PostgreSQL + plusieurs instances, il faudrait `SELECT ... FOR UPDATE` ou un advisory lock. Le pattern actuel fonctionne car tout passe par `$transaction` |
| expiration-checker | Pas de gestion de batch massif — traite 10 commandes max par appel | Suffisant pour le volume actuel. Si le volume augmente, ajouter une pagination ou un worker dédié |

## Les 3 inerties principales

| Inertie | Coût de migration | Verdict |
|---------|-------------------|---------|
| **SQLite → PostgreSQL** | **Quasi nul.** Prisma abstrait le driver. Changer `provider = "sqlite"` en `provider = "postgresql"` + adapter l'URL. Aucune requête SQL manuelle dans le code | Inertie fantasmée |
| **Réservation temporaire → Queue (Redis/SQS)** | **Moyen.** Nécessite de remplacer `stock-manager` + `expiration-checker`. L'injection de dépendances facilite le remplacement, mais la logique de transition F3 (cancel avant release) devrait être reproduite dans le consumer de la queue | Inertie réelle mais maîtrisée |
| **Promotion engine → Moteur de règles externe** | **Point de bascule : > 5-6 types de promos.** Actuellement 2 types (PERCENTAGE, FIXED). Le pattern cascade est simple. Avec des promos conditionnelles (achetez 3 payez 2, livraison gratuite > 50€), le `if/else` ne tiendrait plus | Inertie faible — le code est isolé dans 1 fichier |

## Recommandation : next move

**Priorité 1 — Remplacer le fake-payment par un vrai Stripe SDK.**
- C'est le seul composant en Genesis (I). Tout le reste est au minimum Custom (II).
- Le coût est faible : implémenter `PaymentGateway` avec `stripe.charges.create()`.
- Le bénéfice est immédiat : on passe de "stub qui dit toujours oui" à un vrai flux de paiement.

**Priorité 2 — Migrer SQLite vers PostgreSQL.**
- Nécessaire pour la prod (concurrence, performance, locks).
- Le coût est quasi nul grâce à Prisma.
- Permet d'utiliser `SELECT FOR UPDATE` pour renforcer I1 (pas de survente).

**Priorité 3 — Monitoring et observabilité.**
- Aucun logging structuré dans le projet. En prod, on ne saurait pas diagnostiquer une erreur.
- Ajouter un middleware de logging (pino/winston) + traçage des transactions.
