# Exploration — Workflow Commande E-commerce

> Phase 3 (Exploration) — P6, P7 + challenges utilisateur

---

## Problématique 1 — Réservation atomique de stock

### Options comparées

| Option | Description | Verdict |
|--------|------------|---------|
| A — UPDATE conditionnel | `UPDATE product SET stock = stock - qty WHERE stock >= qty` | Simple mais ne porte pas expiresAt, orderId. Nécessiterait une table de réservations quand même |
| B — Transaction Prisma sérialisée | SELECT + vérif + UPDATE dans `$transaction` | Lecture stale possible en WAL. Prisma ne force pas SERIALIZABLE sur SQLite |
| C — Table de réservations | Table `reservation` avec id, orderId, productId, quantity, expiresAt. Stock dispo = stock - SUM(réservations actives) | ✅ Retenu |

### Choix : C — Table de réservations

- Porte nativement `expiresAt` (I4, I5), `orderId` (I18), traçabilité
- Stock disponible = calcul dynamique, toujours frais
- Libérer = DELETE de la réservation
- Couvre I1, I4, I5, I14, I18

### Note d'implémentation

Le INSERT conditionnel (`INSERT ... WHERE stock_dispo >= qty`) n'est pas du Prisma idiomatique. En phase bleue : soit `$queryRaw`, soit transaction interactive avec re-lecture. Prisma n'est peut-être pas idéal pour ce pattern — à trancher à l'implémentation.

---

## Problématique 2 — Machine à états

### Options comparées

| Option | Description | Verdict |
|--------|------------|---------|
| A — Switch/case | Logique dans un switch | Verbeux, pas de protection concurrence |
| B — Table déclarative | Objet config : état → transitions autorisées | Lisible, testable, mais pas atomique |
| C — UPDATE conditionnel BDD | `UPDATE orders SET status = :new WHERE status = :current` | Atomique mais logique éparpillée |
| **B+C combinées** | Config déclarative + UPDATE conditionnel | ✅ Retenu |

### Choix : B+C combinées

Flow :
1. Vérifier dans la table déclarative que la transition est autorisée (rapide, pas de BDD)
2. Exécuter `UPDATE orders SET status = :new WHERE id = :id AND status = :current`
3. Si `affected rows = 0` → erreur (état changé concurremment ou transition invalide)

- Config testable unitairement
- UPDATE conditionnel protège contre les race conditions (H5)
- Un seul endroit à modifier pour ajouter un état
- Couvre I2, I17, H5

---

## Problématique 3 — Moteur de promotions

### Options comparées

| Option | Description | Verdict |
|--------|------------|---------|
| A — Chain of responsibility | Chaque promo est un maillon, vérifie + calcule + passe au suivant | Mélange trop de responsabilités (filtrage, compatibilité, calcul) |
| B — Rules engine déclaratif | Promos = données en BDD, moteur les lit et applique | Over-engineered pour 2 types de promos |
| C — Strategy pattern | Chaque type (%, fixe) est une fonction séparée avec même interface | ✅ Retenu |

### Choix : C — Strategy pattern

- Chaque type de promo isolé (pourcentage, fixe)
- Moteur orchestre : filtrage validité (I12) → compatibilité (I3) → tri (% d'abord) → cascade (H8)
- Signature : `(items, montantCourant, promo) → réduction`
- Ajout d'un nouveau type = ajouter une stratégie, pas toucher au moteur
- Couvre I3, I7, I12, H3, H8

---

## Problématique 4 — Orchestration du workflow

### Options comparées

| Option | Description | Verdict |
|--------|------------|---------|
| A — Service central | Orchestrateur séquence les composants dans une transaction Prisma | ✅ Retenu |
| B — Événements | Chaque composant émet un événement, les autres écoutent | Incompatible avec H6 (transaction unique) |
| C — Pipeline de fonctions | Étapes chaînées, chacune prend le résultat de la précédente | Fragile pour le rollback |

### Choix : A — Service central

- `prisma.$transaction` englobe tout le workflow
- Flow explicite et lisible : valider panier → vérifier promos → réserver stock → créer commande
- Rollback natif si une étape échoue
- Couvre H6, I11, I15, I16, I18

### Contrainte d'architecture

Les services métier **ne dépendent pas de PrismaClient directement**. L'orchestrateur passe le `tx` (transaction), les services travaillent via un repository injecté. Pas de `import { PrismaClient }` dans les services métier.

---

## Coût d'évolution (challenge P7)

5 scénarios d'évolution analysés — tous absorbés en < 4 fichiers modifiés :

| Scénario | Fichiers impactés | Verdict |
|----------|------------------|---------|
| Nouveau type de promo (livraison gratuite) | +1 stratégie, 1 modif moteur | ✅ < 4 fichiers |
| Nouvel état (refunded) | 1 modif config, +1 handler | ✅ < 4 fichiers |
| Remplacement SQLite → PostgreSQL | schema.prisma, potentiellement $queryRaw | ✅ < 4 fichiers |
| Paiement réel (Stripe) | +1 implémentation interface | ✅ 1 fichier |
| Notification à la transition | +1 effet dans orchestrateur | ✅ < 4 fichiers |

L'architecture tient. La signature des stratégies prend `(items, montantCourant, promo)` — pas juste `montant` — pour permettre les promos conditionnelles (ex: "livraison gratuite si > 3 articles").