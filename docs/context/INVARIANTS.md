# Invariants critiques — Workflow Commande E-commerce

> Phase 1 (Décision) — P1 + challenge utilisateur
> 18 invariants identifiés, classés par domaine

---

## Stock

### I1 — Pas de survente (réservation atomique)
- **Règle** : on ne peut pas réserver plus de stock que ce qui est réellement disponible, même avec des requêtes concurrentes
- **Violation** : 2 utilisateurs achètent le dernier article → 2 commandes créées, 1 seul article en stock
- **Gravité** : bloquant
- **Responsable** : gestionnaire de stock + transaction BDD

### I4 — Libération du stock si paiement échoue/expire
- **Règle** : si le paiement n'aboutit pas dans le délai imparti, les réservations sont libérées
- **Violation** : stock bloqué indéfiniment → articles affichés "en rupture" alors qu'ils ne sont pas vendus
- **Gravité** : bloquant
- **Responsable** : handler d'expiration (scheduler)

### I18 — Cohérence commande/réservations
- **Règle** : chaque ligne de commande a exactement une réservation de stock correspondante, et vice-versa. Pas de réservation orpheline, pas de ligne sans réservation
- **Violation** : commande de 3 articles mais seulement 2 réservations → un article "vendu" sans stock bloqué
- **Gravité** : bloquant
- **Responsable** : orchestrateur de création (crée les réservations en séquence, rollback si une échoue)

---

## Transitions d'état

### I2 — Transitions d'état ordonnées
- **Règle** : une commande suit created → paid → prepared → shipped. Chaque transition n'est possible que depuis l'état précédent
- **Violation** : une commande `created` passe directement à `shipped` sans paiement
- **Gravité** : bloquant
- **Responsable** : machine à états

### I17 — Annulation possible uniquement avant préparation
- **Règle** : une commande ne peut être annulée (cancelled) que depuis les états `created` ou `paid`, pas après `prepared` ou `shipped`
- **Violation** : annulation d'une commande déjà en livraison → stock re-libéré mais colis déjà parti
- **Gravité** : bloquant
- **Responsable** : machine à états (transitions autorisées vers `cancelled`)

---

## Paiement

### I5 — Paiement rejeté après expiration de la réservation
- **Règle** : si un paiement arrive après que la réservation a expiré, il doit être rejeté
- **Violation** : paiement accepté sur du stock déjà libéré et re-réservé par un autre → survente
- **Gravité** : bloquant
- **Responsable** : handler de paiement (vérifie que la réservation est encore valide)

### I8 — Idempotence des opérations critiques
- **Règle** : les opérations critiques (création de commande, paiement, libération de stock, expiration) sont idempotentes — les appeler 2 fois produit le même résultat sans effet de bord supplémentaire
- **Violation** : double-click → deux commandes ; webhook reçu 2 fois → double transition ; scheduler tourne 2 fois → double libération
- **Gravité** : bloquant
- **Responsable** : chaque handler concerné (à détailler opération par opération en phase Hypothèse)

---

## Promotions

### I3 — Promotions incompatibles rejetées
- **Règle** : deux promotions déclarées incompatibles ne peuvent pas être appliquées ensemble sur la même commande
- **Violation** : promo "Noël -30%" + promo "Black Friday -40%" appliquées ensemble → -70%, perte nette
- **Gravité** : bloquant
- **Responsable** : vérificateur de compatibilité

### I12 — Promotions valides à la date de la commande
- **Règle** : une promotion n'est applicable que si la commande est créée entre `validFrom` et `validUntil`
- **Violation** : promo expirée hier encore appliquée → prix incorrect
- **Gravité** : bloquant
- **Responsable** : moteur de promotions (vérification temporelle)

---

## Panier & validation

### I6 — Panier non vide
- **Règle** : impossible de créer une commande à partir d'un panier vide
- **Violation** : commande créée avec 0 articles, total = 0, réservation de rien
- **Gravité** : bloquant
- **Responsable** : validateur de panier

### I9 — Quantités strictement positives
- **Règle** : chaque article du panier doit avoir une quantité ≥ 1
- **Violation** : quantité 0 ou -1 → calcul de total incohérent, réservation de stock impossible
- **Gravité** : bloquant
- **Responsable** : validateur de panier

### I10 — Relance uniquement sur paniers réellement abandonnés
- **Règle** : seuls les paniers > 24h SANS commande associée sont éligibles à la relance
- **Violation** : relance d'un panier qui a déjà une commande en cours → confusion utilisateur, double commande potentielle
- **Gravité** : dégradé
- **Responsable** : handler de paniers abandonnés

### I11 — Une seule commande par panier
- **Règle** : un panier ne peut donner naissance qu'à une seule commande
- **Violation** : double-click → deux commandes, deux réservations, deux paiements
- **Gravité** : bloquant
- **Responsable** : orchestrateur de création + contrainte BDD unique

### I15 — Snapshot du panier à la création
- **Règle** : la commande fige le contenu du panier au moment de la création — toute modification ultérieure du panier ne doit pas affecter la commande
- **Violation** : utilisateur modifie son panier après création de commande → prix changent, stock incohérent
- **Gravité** : bloquant
- **Responsable** : orchestrateur de création (copie des items)

---

## Calculs & montants

### I7 — Total ≥ 0 après réductions
- **Règle** : le total final d'une commande ne peut jamais être négatif, même avec des promotions cumulées
- **Violation** : promo fixe de 50€ sur un panier de 30€ → total -20€
- **Gravité** : bloquant
- **Responsable** : calculateur de total (clamp à 0)

### I13 — Précision monétaire (centimes)
- **Règle** : tous les calculs monétaires sont exacts au centime près. Montants stockés en centimes (Int en Prisma, entiers en TS). Pourcentages stockés en entier (15 pour 15%, pas 0.15). Arrondi via `Math.round(montant * pourcentage / 100)`. Aucun flottant dans le stockage ni la chaîne de calcul — le seul flottant intermédiaire est absorbé par Math.round
- **Violation** : 19.99€ × 3 = 59.96999... au lieu de 59.97€ → écart comptable
- **Gravité** : bloquant
- **Responsable** : convention globale (types Int en Prisma, number entiers en TS, Math.round pour les arrondis)

---

## Infrastructure & concurrence

### I14 — Isolation transactionnelle
- **Règle** : deux opérations concurrentes portant sur le même stock ou la même commande ne peuvent pas créer d'état incohérent. Le système garantit l'isolation transactionnelle indépendamment du moteur de BDD utilisé
- **Violation** : deux requêtes lisent stock=1 en même temps → les deux réservent → stock = -1
- **Gravité** : bloquant
- **Responsable** : couche BDD — transactions avec isolation (mécanisme à préciser en phase Exploration)

### I16 — Intégrité des prix catalogue
- **Règle** : le prix unitaire dans la commande provient du catalogue (BDD) au moment de la création, pas du panier côté client
- **Violation** : un prix change entre l'ajout au panier et la validation → le client paie un ancien prix
- **Gravité** : bloquant
- **Responsable** : orchestrateur de création (relecture du prix depuis la BDD)

---

## Résumé

| ID | Règle courte | Gravité | Responsable |
|----|-------------|---------|-------------|
| I1 | Pas de survente | bloquant | stock + BDD |
| I2 | Transitions ordonnées | bloquant | machine à états |
| I3 | Promos incompatibles | bloquant | compatibilité checker |
| I4 | Libération stock expiré | bloquant | handler expiration |
| I5 | Paiement post-expiration rejeté | bloquant | handler paiement |
| I6 | Panier non vide | bloquant | validateur panier |
| I7 | Total ≥ 0 | bloquant | calculateur total |
| I8 | Idempotence opérations critiques | bloquant | chaque handler |
| I9 | Quantités > 0 | bloquant | validateur panier |
| I10 | Relance vrais abandonnés | dégradé | handler abandonnés |
| I11 | Un panier = une commande | bloquant | orchestrateur + BDD |
| I12 | Promos dans validité temporelle | bloquant | moteur promos |
| I13 | Centimes + Int + Math.round | bloquant | convention globale |
| I14 | Isolation transactionnelle | bloquant | couche BDD |
| I15 | Snapshot panier | bloquant | orchestrateur |
| I16 | Prix depuis catalogue BDD | bloquant | orchestrateur |
| I17 | Annulation avant préparation | bloquant | machine à états |
| I18 | Cohérence commande/réservations | bloquant | orchestrateur |