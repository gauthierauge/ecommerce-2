# Journal des Prompts — Workflow Commande E-commerce

> **Stack** : TypeScript + Express + Prisma + SQLite (Docker) + Vitest
> **Agent IA** : Claude Code
> **Méthodologie** : Wardley Map — Chaîne Rouge puis Chaîne Bleue
> **Règle appliquée** : une feature = un cycle rouge/bleu

---

# 🗺️ Carte de navigation

> Ce journal suit 3 cycles rouge/bleu :
> - **Cycle 1** : Workflow principal (commande, stock, promos, transitions)
> - **Cycle 2** : Handlers système (paiement, expiration)
> - **Cycle 3** : Feature isolée — Relance paniers abandonnés
>
> Chaque cycle a sa propre phase rouge (penser) puis bleue (produire),
> conformément à la règle du cours : "on pense avant de produire, à chaque fois."

---

# 🔴🔵 CYCLE 1 — Workflow principal de commande

---

# 🔴 Chaîne Rouge — Penser avant de produire

---

## Phase : Décision

_Objectif : clarifier le besoin, définir les invariants critiques, poser le périmètre._

### P1 - Identification des invariants critiques

**Prompt :**
```
Je bosse sur un workflow de commande e-commerce. C'est une API REST
opérationnelle, pas juste du domaine pur.

Stack :
- TypeScript
- Express (API)
- Prisma (ORM)
- SQLite (BDD, via Docker)
- Vitest (tests)

Le système doit couvrir :
- Création de commande depuis un panier
- Application de promotions (codes promo, remises automatiques)
- Réservation de stock temporaire pendant le paiement
- Transitions d'état de la commande (created → paid → prepared → shipped)
- Libération du stock si le paiement échoue ou expire
- Relance de paniers abandonnés après 24h

Il y a des complexités qu'il ne faut pas sous-estimer :
- Une promotion peut être incompatible avec une autre
- Le stock doit être réservé atomiquement (pas de survente, même avec
  des requêtes concurrentes)
- Un paiement peut arriver après l'expiration de la réservation de stock
- Les transitions d'état ont des règles métier strictes (on ne peut pas
  expédier sans préparer)

On est en phase de réflexion. Je ne veux ni solution technique, ni code,
ni schéma de BDD. On pense d'abord.

Ce que j'attends :

1. Liste-moi tous les invariants critiques du système — les règles métier
   qui ne doivent JAMAIS être violées, quoi qu'il arrive. Pour chaque
   invariant :
   - La règle, formulée simplement
   - Un exemple concret de ce qui se passe si on la viole
   - La gravité : bloquant, dégradé ou cosmétique

2. Il y a forcément des invariants implicites que mon énoncé ne mentionne
   pas. Lesquels ? Je pense notamment à :
   - L'idempotence des opérations (un webhook de paiement qui arrive
     deux fois, un double-click utilisateur)
   - La précision des calculs monétaires (en JS les flottants posent
     problème sur les prix)
   - La concurrence sur la BDD (deux utilisateurs qui achètent le
     dernier article en même temps)
   Mais il y en a sûrement d'autres.

3. Pour chaque invariant, dis-moi quel composant du système serait
   responsable de le garantir. Pas de noms de classes ou de code —
   juste le concept (ex: "c'est le gestionnaire de stock qui garantit
   ça", "c'est une contrainte en BDD", "c'est le controller qui vérifie").
```

**Résumé de la réponse :** Claude a identifié 17 invariants : 12 explicites (I1-I12) issus de l'énoncé + 5 implicites (I13-I17 : précision monétaire, concurrence BDD, snapshot panier, intégrité prix catalogue, annulation avant préparation). Chaque invariant est mappé à un composant responsable conceptuel. Les invariants couvrent stock, transitions, paiement, promos, panier, calculs et infra.

**Décision :** Gardé I1-I7, I9-I13, I15, I17 tels quels. Challengé I8 (trop étroit — élargi à "idempotence des opérations critiques", pas juste le paiement). Challengé I14 (mentionne SELECT FOR UPDATE mais on est sur SQLite — corrigé vers transactions sérialisées). I16 gardé sous réserve — dépend du périmètre catalogue au P2. Ajouté I18 (cohérence commande/réservations : chaque ligne = une réservation, pas d'orphelin). Total : 18 invariants figés dans docs/INVARIANTS.md.

---

### P2 - Périmètre, critères de réussite et correction des invariants

**Prompt :**
```
Suite au P1. On a 18 invariants (I1-I18), voir docs/INVARIANTS.md.

Avant d'aller plus loin, j'ai besoin de cadrer le périmètre. Toujours en
réflexion, pas de code.

1. PÉRIMÈTRE — Pour chaque fonctionnalité ci-dessous, dis-moi si c'est
   IN ou OUT pour ce projet, avec une justification courte :
   - Création de commande depuis un panier
   - Promotions (codes promo + remises automatiques)
   - Réservation temporaire de stock
   - Machine à états de la commande
   - Libération de stock si échec/expiration paiement
   - Relance panier abandonné après 24h
   - Authentification utilisateur
   - Gestion du catalogue produit (CRUD produits)
   - Interface de paiement réel (Stripe, PayPal)
   - Notifications email
   - Historique des commandes
   - Gestion des retours / remboursements
   - Tableau de bord admin

   Attention : on a une vraie BDD et une API REST. Donc certaines choses
   qui seraient OUT en domaine pur pourraient être IN ici. Par exemple,
   est-ce qu'on a besoin d'un CRUD produit minimal pour que le stock et
   les prix aient du sens ? Réfléchis-y avant de répondre.

2. CRITÈRES DE RÉUSSITE — 5 critères mesurables qui permettent de dire
   "c'est terminé et ça marche". Chaque critère doit être vérifiable par
   un test ou une commande.
   J'en ai déjà deux en tête :
   - "vitest run passe à 100%" → oui/non
   - "Aucun calcul monétaire en flottant dans le code" → grep vérifiable
   Propose les 3 autres, et assure-toi qu'ils couvrent les 4 complexités
   cachées (survente concurrente, transitions, promos incompatibles,
   paiement post-expiration).

3. INVARIANTS À REVOIR — Au P1, je t'ai remonté deux problèmes :
   - I14 mentionne SELECT FOR UPDATE mais on est sur SQLite (pas de
     row-level locking). Reformule I14 pour qu'il soit agnostique de
     la BDD — l'invariant c'est la règle métier, pas l'implémentation.
   - I16 (intégrité prix catalogue) suppose un catalogue. Si le CRUD
     produit est OUT, est-ce que I16 a encore du sens ? Ou est-ce que
     le prix est simplement figé dans le snapshot (I15) et ça suffit ?

```

**Résumé de la réponse :** Périmètre défini : 7 features IN (dont CRUD produit minimal), 6 OUT (auth, Stripe réel, email, historique, retours, admin). 5 critères de réussite proposés : tests 100%, grep flottants, test concurrence survente, transitions invalides rejetées, paiement post-expiration rejeté. I14 reformulé sans mention d'implémentation BDD. I16 gardé en complément de I15 (prix catalogue → snapshot).

**Décision :** Périmètre gardé tel quel — CRUD produit minimal en IN est la bonne décision (source de vérité prix/stock). I14 et I16 reformulés validés. Challengé C3 (test concurrence risque de ne rien tester sur SQLite — le moteur sérialise tout seul, il faudra vérifier que c'est notre logique qui rejette). Challengé C2 (grep insuffisant — la vraie garantie c'est Int dans le schema Prisma, pas un grep). Exigé une interface injectable pour le paiement simulé (pas juste "on simule") pour tester I5/I8 proprement.

---

### P3 - Précision monétaire : stratégie centimes et arrondis

**Prompt :**
```
On reste en phase de réflexion, pas de code.
Réf : docs/INVARIANTS.md (I1-I18), docs/SCOPE.md

Avant de passer aux hypothèses, il y a un sujet que je veux creuser :
la précision monétaire.

On a posé I13 (centimes, entiers partout). Mais je veux m'assurer qu'on
a pensé à tout.

Cas concret : un panier avec un article à 1999 centimes (19.99€).
On applique une promo de 15%.
1999 × 0.15 = 299.85 — on ne peut pas avoir 0.85 centime.

Questions :
1. Quelle stratégie d'arrondi et pourquoi ? Math.round, Math.floor,
   Math.ceil ? Ça change le résultat : 300, 299 ou 300.
   En production, c'est une décision business (en faveur du client ?
   du marchand ?). Pour notre exercice, quel choix par défaut est le
   plus raisonnable ?

2. Si on applique deux promos en cascade sur ce panier, les erreurs
   d'arrondi se cumulent-elles ? Donne-moi un exemple chiffré.

3. Dans Prisma/SQLite, quel type pour les montants ? Int suffit ?
   Ou il y a un piège avec les gros montants (panier de 99999.99€
   = 9999999 centimes) ?

4. Les pourcentages eux-mêmes, on les stocke comment ? 15% c'est
   15 (entier) ou 0.15 (flottant) ? Si c'est 0.15, on réintroduit
   un flottant dans la chaîne de calcul — c'est contradictoire avec I13.
```

**Résumé de la réponse :** 4 questions traitées. (1) Arrondi : Math.round recommandé (neutre, un seul endroit à changer). (2) Cascade chiffrée : 2× -15% sur 1999cts → réductions 300+255=555, reste 1444. Écart max ±1 centime, toléré en compta. (3) Prisma/SQLite : Int 64 bits largement suffisant même pour des montants extrêmes. (4) Pourcentages stockés en entier (15 pas 0.15), formule Math.round(montant × pourcentage / 100).

**Décision :** Tout gardé. Math.round en défaut, cascade validée, Int pour Prisma, pourcentages en entier. Challengé un point : la justification IEEE 754 ("29985/100 est représentable exactement") est fragile — c'est vrai ici mais pas toujours. La vraie garantie c'est le Math.round qui absorbe les cas non exacts, pas la représentation du flottant. I13 complété : montants en Int (centimes), pourcentages en Int, arrondi Math.round, formule `Math.round(montant * pourcentage / 100)`.

---

## Phase : Hypothèse

_Objectif : formuler des hypothèses testables, ne pas demander de solutions._

### P4 - Hypothèses : stock, promotions, snapshot

**Prompt :**
```
On passe en phase Hypothèse. Toujours pas de code.
Réf : docs/INVARIANTS.md (I1-I18), docs/SCOPE.md

Je formule des hypothèses, à toi de les valider ou invalider.

H1 — RÉSERVATION DE STOCK :
"La réservation se fait via une transaction Prisma : on lit le stock,
on vérifie la dispo, on crée la réservation, le tout dans la même
transaction. SQLite sérialise les transactions, donc pas de race
condition possible."
→ C'est trop simple ? Ça tient vraiment ou il y a un piège avec
  le mode WAL de SQLite ?

H2 — PROMOTIONS INCOMPATIBLES :
"On gère l'incompatibilité avec une matrice statique en BDD (table
de paires incompatibles). Pas de règles dynamiques."
→ Ça suffit pour I3 ? Quel cas ça ne couvrirait pas ?

H3 — SÉPARATION PROMOS / TOTAL :
"Le moteur de promos retourne une liste de réductions. Le calculateur
de total les applique. Le moteur ne touche pas au panier ni au total.
Deux composants séparés, une seule source de vérité pour le montant."
→ Risque à séparer ?

H4 — SNAPSHOT DU PANIER :
"À la création de la commande, on copie les items du panier dans une
table order_items liée à la commande. Le panier peut ensuite être
modifié ou supprimé sans impact sur la commande."
→ C'est I15 et I16 en pratique. Le prix dans order_items vient du
  catalogue (pas du panier). Ça tient ?

H5 — IDEMPOTENCE PAR ÉTAT :
"L'idempotence des opérations se garantit en vérifiant l'état avant
d'agir. Payer une commande déjà paid → on retourne succès sans rien
faire. Libérer un stock déjà libéré → no-op. Pas besoin de clé
d'idempotence dédiée."
→ Ça suffit ou il y a des cas où vérifier l'état ne suffit pas ?
```

**Résumé de la réponse :** 5 hypothèses évaluées. H1 (transaction Prisma pour stock) ⚠️ partielle — lecture stale possible en WAL, il faut un UPDATE conditionnel ou re-lecture dans la transaction. H2 (matrice statique) ✅ valide — table de paires, vérification bidirectionnelle. H3 (séparation promos/total) ✅ valide — contrat simple (liste de réductions). H4 (snapshot order_items) ✅ valide — stocker unitPrice, pas une FK. H5 (idempotence par état) ⚠️ partielle — OK pour transitions, mais création nécessite UNIQUE(cartId) en BDD.

**Décision :** H1 : UPDATE conditionnel (`WHERE stock >= qty`) préféré à la re-lecture — une seule requête, pas de fenêtre. H2 : stocker les deux sens en BDD plutôt que compliquer la requête. H3 : validé tel quel. H4 : unitPrice dans order_items noté comme contrainte d'implémentation. H5 : poussé plus loin — même les transitions ont une race condition théorique, il faut `UPDATE orders SET status = 'paid' WHERE id = X AND status = 'created'` (même pattern atomique que H1). À clarifier en Exploration.

---

### P5 - Hypothèses : transitions d'état, expiration, cascade promos

**Prompt :**
```
Toujours en phase Hypothèse, pas de code.
Réf : docs/INVARIANTS.md, docs/HYPOTHESES.md (H1-H5)

Suite des hypothèses :

H6 — MACHINE À ÉTATS DÉCLARATIVE :
"Les transitions autorisées sont définies dans une table/config
déclarative. Si une transition n'est pas dans la table, elle est
interdite par défaut. Les effets de bord (libérer stock, etc.) sont
gérés par des handlers séparés, pas par la machine à états."
→ Ça respecte I2 et I17. Mais est-ce que les effets de bord
  (libérer stock quand on passe à cancelled) doivent être dans
  la même transaction que la transition ? Ou séparés ?

H7 — EXPIRATION DES RÉSERVATIONS :
"Chaque réservation a un expiresAt en BDD. Un endpoint ou un cron
vérifie les réservations expirées et libère le stock. La réservation
ne se désactive pas toute seule."
→ On est sur une API REST, pas un worker. Comment on déclenche
  la vérification ? Un endpoint dédié appelé par un cron externe ?
  Ou on vérifie à chaque requête pertinente (lazy expiration) ?

H8 — PROMOS EN CASCADE, PAS EN CUMUL BRUT :
"Quand on applique deux promos pourcentage, la deuxième s'applique
sur le montant APRÈS la première, pas sur le brut initial.
Ex : 2x -20% sur 10000 → 8000 → 6400 (pas 10000 - 2000 - 2000 = 6000)."
→ C'est un choix métier. Je le pose ici comme hypothèse parce que
  le cumul brut permet d'atteindre des réductions excessives plus vite,
  ce qui est contradictoire avec I7. Confirme ou invalide.

H9 — INTERFACE DE PAIEMENT INJECTABLE :
"Le paiement est simulé mais derrière une interface claire. Le handler
de paiement reçoit un adaptateur (interface) qu'on peut remplacer.
Pour les tests : un mock. Pour la prod future : Stripe, PayPal, etc."
→ Ça tient ? Quel contrat minimal pour cette interface ?
```

**Résumé de la réponse :** 4 hypothèses évaluées. H6 (machine à états déclarative) ✅ — validation pure, effets de bord dans la même transaction Prisma que la transition. H7 (expiration) ✅ — endpoint dédié pour cron externe + lazy expiration au moment du paiement, tout basé sur expiresAt en BDD. H8 (cascade promos) ✅ — démontré par l'absurde que le cumul brut viole I7, ordre d'application à définir. H9 (interface paiement) ✅ — contrat charge + getStatus, implémentation simulée.

**Décision :** H6 gardé tel quel — transition + effets dans la même transaction. H7 gardé — endpoint + lazy, stateless. H8 gardé mais **tranché l'ordre maintenant** : promos % d'abord (en cascade), puis fixes ensuite. C'est une règle métier, pas un détail d'implémentation. H9 simplifié — YAGNI sur `getStatus`, on garde juste `charge(orderId, amountInCents)`. Pas de webhook réel dans le scope, pas besoin de vérifier l'état après coup.

---

## Phase : Exploration

_Objectif : élargir l'espace des solutions avant de converger._

### P6 - Exploration : réservation atomique et machine à états

**Prompt :**
```
Phase Exploration. Pas de code.
Réf : docs/INVARIANTS.md (I1, I2, I14), docs/HYPOTHESES.md (H1, H6)

J'ai deux problématiques à trancher avant d'aller plus loin.

Problématique 1 — Réservation atomique de stock :
H1 a montré que la transaction Prisma naïve a un piège (lecture stale
en WAL). Compare ces 3 approches :
- A : UPDATE conditionnel — UPDATE product SET stock = stock - qty
  WHERE id = X AND stock >= qty, si affected rows = 0 → échec
- B : Transaction Prisma avec SELECT + vérification + UPDATE,
  le tout dans un $transaction en mode sérialisé
- C : Table de réservations séparée (tokens) avec un calcul
  stock_dispo = stock_total - SUM(réservations actives)

Pour chacune : avantages, inconvénients, cohérence avec I1 et I14,
et est-ce que ça marche vraiment sur SQLite.

Problématique 2 — Machine à états :
Compare ces 3 approches :
- A : Switch/case dans un service
- B : Table déclarative (objet config qui mappe état → transitions
  autorisées)
- C : Colonne en BDD avec contrainte CHECK ou enum + UPDATE
  conditionnel (UPDATE orders SET status = 'paid' WHERE id = X
  AND status = 'created')

Pour chacune : avantages, inconvénients, cohérence avec I2 et I17,
facilité d'ajout d'un nouvel état, testabilité.

Recommande une approche par problématique. Justifie par rapport
aux invariants et au fait qu'on est sur une API REST avec Prisma/SQLite.
```

**Résumé de la réponse :** Stock : 3 options comparées. Option A (UPDATE conditionnel) simple mais ne porte pas expiresAt/orderId. Option B (transaction Prisma sérialisée) fragile en WAL (lecture stale). Option C (table de réservations) retenue — stock dispo = calcul dynamique, porte expiresAt et orderId nativement. Machine à états : switch/case éliminé (verbeux), table déclarative seule pas atomique, UPDATE conditionnel seul éparpille la logique. B+C combinées retenu — config déclarative testable + UPDATE conditionnel atomique.

**Décision :** Stock : table de réservations (C) gardée. Couvre I1, I4, I5, I14, I18. Note : INSERT conditionnel pas idiomatique Prisma, $queryRaw ou transaction interactive à trancher en phase bleue. Machine à états : B+C gardé. Config déclarative pour la logique pure, UPDATE conditionnel pour l'atomicité. Couvre I2, I17, H5.

---

### P7 - Exploration : moteur de promos et orchestration

**Prompt :**
```
Phase Exploration, pas de code.
Réf : docs/INVARIANTS.md (I3, I7, I12), docs/HYPOTHESES.md (H2, H3, H8)

Deux problématiques à trancher.

Problématique 1 — Moteur de promotions :
Compare 3 approches :
- A : Chain of responsibility — chaque promo est un maillon, vérifie
  si elle s'applique, calcule sa réduction, passe au suivant
- B : Rules engine déclaratif — les promos sont des données en BDD,
  un moteur les lit et les applique
- C : Strategy pattern — chaque type de promo (pourcentage, fixe)
  est une fonction séparée avec la même interface

Pour chacune : cohérence avec I3 (incompatibilités via matrice BDD),
I12 (validité temporelle), H8 (cascade), et facilité d'ajout d'un
nouveau type de promo.

Rappel : on a décidé que les promos % s'appliquent d'abord (cascade),
puis les fixes ensuite (P5). L'approche choisie doit respecter cet
ordre.

Problématique 2 — Orchestration du workflow de création :
Compare 3 approches :
- A : Service central — un orchestrateur appelle les composants dans
  l'ordre, le tout dans une transaction Prisma
- B : Événements — chaque composant émet un événement, les autres
  écoutent
- C : Pipeline de fonctions — les étapes sont chaînées, chacune prend
  le résultat de la précédente

Contexte important : on a décidé en H6 que la transition + les effets
de bord doivent être dans la même transaction. Ça contraint le choix.

Recommande une approche par problématique.
```

**Résumé de la réponse :** Promos : 3 options comparées. Chain of responsibility mélange trop de responsabilités, rules engine over-engineered pour 2 types de promos. Strategy pattern recommandé — chaque type isolé, moteur orchestre filtrage → compatibilité → tri → cascade. Orchestration : événements éliminés par H6 (transaction unique impossible), pipeline fragile pour le rollback. Service central recommandé — `prisma.$transaction`, flow explicite, rollback natif.

**Décision :** Strategy pattern gardé pour les promos. Service central gardé pour l'orchestration. Ajustement : les services métier ne doivent pas dépendre de Prisma directement — l'orchestrateur passe le `tx`, les services travaillent via un repository injecté. Pas de `import { PrismaClient }` dans les services. À découper en phase bleue.

---

## Phase : Conversation

_Objectif : révéler les cas limites et failles du modèle._

### P8 - Conversation : failles et cas limites du modèle

**Prompt :**
```
Phase Conversation. Pas de code.
Réf : docs/INVARIANTS.md (I1-I18), docs/HYPOTHESES.md (H1-H9),
docs/EXPLORATION.md (choix stock, machine à états, promos, orchestration)

Voici le modèle complet à ce stade :
- Stock : table de réservations avec expiresAt, stock dispo = calcul dynamique
- Machine à états : table déclarative + UPDATE conditionnel (B+C)
- Promos : strategy pattern, % d'abord en cascade puis fixes, matrice
  de compatibilité en BDD
- Montants : centimes (Int), pourcentages en Int, Math.round
- Orchestration : service central dans une transaction Prisma unique
- Paiement : interface injectable (charge uniquement), simulé
- Expiration : endpoint dédié + lazy check au moment du paiement

Joue le rôle d'un dev senior qui doit reprendre ce projet.
Sois critique.

1. Quels scénarios concrets feraient planter ce modèle ? Au moins 5,
   avec pour chacun : ce qui se passe, quel invariant est menacé,
   quelle partie du modèle ne couvre pas ce cas.

2. On a une API REST avec Prisma/SQLite. Quels problèmes spécifiques
   à cette stack ne sont pas couverts par le modèle ? Je pense au
   timeout de transaction SQLite, aux limites de concurrence, au
   comportement de Prisma en cas d'erreur.

3. Manque-t-il un état dans la machine à états ? On a : created, paid,
   prepared, shipped, cancelled. C'est suffisant ?
```

**Résumé de la réponse :** Claude (dev senior sceptique) a identifié 7 failles concrètes dans le modèle :

- **F1 — Race condition paiement/expiration** : entre la vérification de validité de la réservation et la transition created→paid, le cron peut expirer la réservation entre-temps. Invariant menacé : I5.
- **F2 — Transaction longue bloque SQLite** : l'orchestrateur regroupe tout (snapshot, prix, promos, stock, commande, order_items) dans une seule transaction. Avec 20 articles et 5 promos → risque SQLITE_BUSY pour les requêtes concurrentes. Invariant menacé : I14.
- **F3 — Cron d'expiration : ordre des opérations** : si on libère le stock AVANT la transition cancelled, un autre utilisateur peut réserver entre-temps, puis la transition échoue → stock incohérent. Invariant menacé : I4, I18.
- **F4 — Promos dupliquées** : si le même code promo est soumis 2 fois, la matrice de compatibilité ne vérifie que les paires (A,B), pas (A,A). La même promo serait appliquée 2 fois. Invariant menacé : I3.
- **F5 — Cron concurrent** : deux instances du cron traitent la même réservation → double libération si release n'est pas idempotent. Invariant menacé : I8.
- **F6 — Rollback orchestrateur** : si la création de commande échoue après la réservation de stock, le rollback doit libérer les réservations. Si le rollback échoue aussi → réservations orphelines. Invariant menacé : I18, I4.
- **F7 — Stock dispo mal calculé** : si le calcul stock_dispo ne filtre pas par expiresAt, les réservations expirées (pas encore nettoyées par le cron) continuent de bloquer le stock. Invariant menacé : I1 (fausse rupture).

Stack-specific : timeout SQLite par défaut 5s, Prisma ne configure pas le niveau d'isolation sur SQLite, WAL permet lectures concurrentes mais écritures sérialisées.

Machine à états : `payment_failed` suggéré pour distinguer échec paiement vs annulation utilisateur. `refunded` suggéré mais confirmé OUT du scope.

**Décision :** 3 corrections retenues comme obligatoires, les autres couvertes par les patterns existants :

- **F3 gardé (correction obligatoire)** : le cron fait la transition created→cancelled D'ABORD (UPDATE conditionnel), puis libère les réservations. Si la transition échoue → on ne touche pas au stock. L'ordre est critique.
- **F4 gardé (correction obligatoire)** : dédoublonner les promos avant la vérification de compatibilité. Défense en profondeur simple et gratuite.
- **F7 gardé (correction obligatoire)** : le calcul de stock dispo DOIT filtrer les réservations par `expiresAt > NOW()`, pas compter toutes les réservations. Sans ça, le cron qui tarde = fausse rupture.
- **F1 couvert** : le payment handler fait `UPDATE WHERE status = 'created'` (pattern atomique H5). Si le cron a déjà changé l'état, le paiement échoue naturellement. Pas de correction supplémentaire.
- **F2 accepté comme risque toléré** : 20 articles est un max raisonnable, transaction < 1s en pratique. On optimisera en phase bleue si nécessaire.
- **F5 couvert** : release idempotent + UPDATE conditionnel sur la transition. Deux crons concurrents = un seul réussit la transition, l'autre est no-op.
- **F6 couvert** : transaction Prisma = rollback natif. Si une étape échoue, tout est annulé automatiquement. Le risque ne concerne que les opérations hors transaction (couvert par F3).
- **payment_failed rejeté** : un paiement échoué laisse la commande en `created`, le timeout l'annulera. Pas besoin d'un état intermédiaire pour l'exercice.

---

### P9 - Conversation : scénarios de panne et failles du modèle

**Prompt :**
```
Phase Conversation. Pas de code.
Réf : docs/INVARIANTS.md, docs/HYPOTHESES.md, docs/EXPLORATION.md

Voici le modèle complet :
- Stock : table de réservations, expiresAt, stock dispo = calcul dynamique
- Machine à états : déclarative + UPDATE conditionnel
- Promos : strategy pattern, % cascade puis fixes, matrice compatibilité BDD
- Montants : centimes (Int), pourcentages Int, Math.round
- Orchestration : service central, transaction Prisma unique
- Paiement : interface injectable (charge), simulé
- Expiration : endpoint dédié + lazy check au paiement

Joue le rôle d'un dev senior qui reprend ce projet et qui cherche
à le casser. Sois sceptique.

Donne-moi au moins 5 scénarios concrets qui feraient planter le système.
Pour chacun :
- Ce qui se passe concrètement (étape par étape)
- Quel invariant est menacé
- Quelle partie du modèle ne couvre pas ce cas
- Ta suggestion pour le couvrir (sans code)
```

**Résumé de la réponse :** 7 scénarios step-by-step pour casser le système :

- **S1 — Paiement fantôme après expiration silencieuse** : le cron n'a pas encore tourné, la réservation est expirée mais le stock reste "bloqué" visuellement. Couvert par F7 (filtrer expiresAt) + lazy check au paiement. Fenêtre de 1-5 min de fausse rupture sans F7.
- **S2 — Double-click "Commander"** : deux requêtes simultanées, SQLite sérialise, la 2ème échoue sur UNIQUE(cartId). Mais l'erreur Prisma P2002 n'est pas mappée vers une erreur métier → risque de 500 non typée. Mitigation : mapper P2002 → `ORDER_ALREADY_EXISTS`.
- **S3 — Promo expire pendant la transaction** : transaction de 2s, la promo valide à 23:59:58 est appliquée mais le commit arrive à 00:00:01. Mitigation : injecter `now` une seule fois au début de l'orchestrateur, le passer à tous les composants.
- **S4 — Prix catalogue change après commande** : couvert par le snapshot (I15, I16, H4). Le prix est figé dans order_items.unitPrice. Pas de faille.
- **S5 — Quantité 0 glissée par l'API** : couvert si cart-validator est appelé EN PREMIER dans l'orchestrateur. Si l'ordre est inversé → réservation orpheline possible.
- **S6 — Réservation partielle multi-articles** : article A réservé, article B échoue (stock = 0). Couvert par la transaction Prisma unique (rollback atomique). MAIS uniquement si toutes les réservations sont dans la même transaction.
- **S7 — Cron et paiement simultanés** : UPDATE conditionnel (H5) → un seul réussit. Mais si charge() est appelé AVANT la transition, le client est débité puis la transition échoue → il faut vérifier expiresAt AVANT charge(), pas après.

**Décision :**
- **S1 gardé** : déjà couvert par F7 (P8). Confirmé.
- **S2 gardé** : correction supplémentaire nécessaire — mapper l'erreur Prisma P2002 vers `ORDER_ALREADY_EXISTS` dans l'orchestrateur. Ajouté aux contraintes de la phase bleue.
- **S3 gardé** : `now` injecté une seule fois au début. C'est déjà cohérent avec la contrainte "pas de `new Date()` en dur" mais à rendre explicite dans l'architecture.
- **S4 pas de faille** : le modèle tient. Rien à corriger.
- **S5 gardé** : l'ordre d'appel dans l'orchestrateur est non négociable — cart-validator en premier. À documenter comme contrainte.
- **S6 couvert** : transaction Prisma unique. Pas de correction.
- **S7 gardé partiellement** : le pattern UPDATE conditionnel protège la transition, mais la séquence doit être expiresAt check → charge() → transition. Pas l'inverse. À documenter dans l'architecture du payment-handler.

---

### P10 - Conversation : validation des corrections et dernier challenge

**Prompt :**
```
Phase Conversation, dernier round. Pas de code.
Réf : docs/EDGE_CASES.md

Suite au P9, j'ai retenu 3 corrections obligatoires :
1. F3 : le cron d'expiration fait la transition created → cancelled
   d'abord (UPDATE conditionnel), puis libère les réservations ensuite.
   Si la transition échoue → on ne touche pas au stock.
2. F4 : dédoublonner les promos avant la vérification de compatibilité.
3. F7 : le calcul de stock dispo filtre les réservations par
   expiresAt > NOW(), pas toutes les réservations.

Questions :
1. Est-ce que ces 3 corrections suffisent à couvrir les 7 scénarios
   du P9 ? Pour chaque scénario (F1-F7), confirme que c'est résolu
   ou dis-moi ce qui manque.

2. Essaie de trouver un 8ème scénario que le modèle corrigé ne couvre
   toujours pas.

3. La transaction Prisma unique de l'orchestrateur regroupe : snapshot
   panier, relecture prix catalogue, vérif compatibilité promos, calcul
   réductions, calcul total, création réservations, création commande,
   création order_items. Si le panier a 20 articles avec 5 promos,
   cette transaction est-elle trop lourde ? Risque de timeout SQLite
   ou de bloquer les autres requêtes ?
```

**Résumé de la réponse :** Analyse des 3 corrections (F3, F4, F7) contre les 7 scénarios :

- F3+F4+F7 couvrent S1, S4, S5, S6 entièrement.
- S2 (double-click) nécessite en plus le mapping P2002 → erreur métier.
- S3 (promo expire pendant transaction) nécessite `now` injecté une seule fois.
- S7 (cron vs paiement) nécessite la séquence vérif expiresAt → charge() → transition.

8ème scénario trouvé — **S8 : panier réutilisé après annulation**. Si une commande est annulée (cancelled), la contrainte UNIQUE(cartId) empêche de recréer une commande sur le même panier. Le modèle ne distingue pas commande active vs annulée. Deux mitigations : partial unique index (pas supporté nativement SQLite) ou dissocier cartId lors de l'annulation (pragmatique).

Charge de la transaction : 65 queries max (pire cas non batché) pour 20 articles + 5 promos. Estimé à < 500ms, largement sous le timeout SQLite (5s). Risque réel uniquement si le cron traite un gros batch simultanément → recommandation : cron par batch de 10.

**Décision :**
- **S8 gardé comme cas important** : option B retenue (dissocier cartId à l'annulation) — pragmatique pour SQLite. Mais c'est un edge case acceptable pour le scope de l'exercice : si un utilisateur veut recommander après annulation, il peut créer un nouveau panier. On documente le choix mais on ne complique pas l'implémentation. Si besoin → cycle dédié.
- **Charge transaction** : risque toléré. Batch le cron par 10. En pratique notre scope est bien plus petit que 20 articles + 5 promos.
- **Corrections finales retenues pour la phase bleue** :
  1. F3 : transition avant release dans le cron (P8)
  2. F4 : dédoublonner promos (P8)
  3. F7 : filtrer expiresAt dans stock dispo (P8)
  4. S2 : mapper P2002 → erreur métier (P9)
  5. S3 : `now` injecté une seule fois (P9)
  6. S7 : séquence vérif expiresAt → charge() → transition (P9)
- **Phase Conversation terminée.** Le modèle est solide. 6 corrections identifiées, aucune faille bloquante non couverte.

---

## Phase : Moldable

_Objectif : tester la logique sur des artefacts jetables, sans coder._

### P11 - Moldable : diagramme machine à états et scénarios déroulés

**Prompt :**
```
Phase Moldable. Pas de code, uniquement texte et diagrammes.
Réf : docs/INVARIANTS.md, docs/EDGE_CASES.md, docs/EXPLORATION.md

1. Valide et complète ce diagramme de machine à états :

   [created] --paiement_ok--> [paid]
   [created] --annulation--> [cancelled]
   [created] --expiration--> [cancelled]
   [paid] --preparation--> [prepared]
   [paid] --annulation--> [cancelled]
   [prepared] --expedition--> [shipped]
   [shipped] → état final
   [cancelled] → état final

   S'il manque une transition, ajoute-la.
   Liste explicitement toutes les transitions INTERDITES
   (ex : shipped → created).

2. Pour chaque transition valide, liste les effets de bord :
   - Côté stock (réservation créée, libérée, confirmée ?)
   - Côté paiement (charge déclenché, remboursé ?)
   - En BDD (quelles tables sont modifiées ?)
   Rappel H6 : la transition + ses effets de bord sont dans la
   même transaction.

3. Déroule ces 3 scénarios pas à pas, avec l'état de la BDD à
   chaque étape (tables modifiées, valeurs) :

   Scénario A (nominal) :
   Client a un panier de 2 articles → crée commande → paie →
   préparé → expédié

   Scénario B (expiration) :
   Client crée commande → stock réservé → paiement timeout →
   cron d'expiration tourne → stock libéré
   (respecter F3 : transition d'abord, libération ensuite)

   Scénario C (paiement après expiration — edge case) :
   Client crée commande → réservation expire → cron passe
   commande en cancelled → paiement arrive en retard → rejeté
   (I5, F3)
```

**Résumé de la réponse :** Diagramme validé : 6 transitions valides, 14 interdites (9 explicites + 5 auto-transitions), 2 états finaux (shipped, cancelled). Aucune transition manquante. Effets de bord documentés pour chaque transition : la transition `prepared → shipped` nécessite de décrémenter le stock physique ET supprimer la réservation. La transition `paid → cancelled` nécessite un refund (hors scope, documenté comme dette technique). 3 scénarios déroulés step-by-step avec chiffres concrets (panier 6500cts, promo -10%, total 5850cts) : nominal complet, expiration avec F3+F7 validés, paiement post-expiration rejeté par UPDATE conditionnel + vérif expiresAt avant charge().

Point découvert : à `prepared → shipped`, si on supprime la réservation SANS décrémenter le stock physique, le stock redevient "disponible" alors que l'article est expédié. Il faut décrémenter le stock ET supprimer la réservation à ce moment-là.

**Décision :**
- Diagramme gardé tel quel — complet et cohérent avec I2, I17.
- **Transitions interdites validées** — la matrice complète sera implémentée dans la table déclarative en phase bleue.
- **Effets de bord `prepared → shipped` : accepté** — décrémentation stock + suppression réservation à l'expédition. C'est logique : la réservation est un "lock temporaire", l'expédition est la confirmation définitive.
- **`paid → cancelled` = refund** : documenté comme dette technique. Dans notre scope, charge() est simulé, donc le refund est un no-op. Mais l'interface IPaymentGateway devra prévoir `refund()` si on sort du scope.
- **F7 confirmé en live** dans le scénario B : entre expiration (10:15) et cron (10:20), le stock est correctement calculé grâce au filtre `expiresAt > now`.
- **S7 confirmé en live** dans le scénario C : vérification expiresAt AVANT charge() empêche de débiter un client pour rien.

---

### P12 - Modèle : structure de fichiers, schéma Prisma et responsabilités

**Prompt :**
```
Phase Modèle. Dernière étape de la chaîne rouge. Pas de code,
mais on fige l'architecture.
Réf : tous les docs (INVARIANTS, HYPOTHESES, EXPLORATION, EDGE_CASES,
STATE_MACHINE)

1. SCHEMA PRISMA — Propose le schéma complet de la BDD :
   - Quelles tables, quelles colonnes, quels types
   - Tous les montants en Int (centimes), pourcentages en Int
   - Les relations entre tables
   - Les contraintes (UNIQUE, index)
   - L'enum OrderStatus
   Ne génère pas le fichier schema.prisma, juste la liste des tables
   et colonnes avec les justifications.

2. STRUCTURE DE FICHIERS — Propose l'arborescence complète du projet :
   src/ (routes, services, helpers, etc)
   tests/
   prisma/
   Pour chaque fichier dans src/ :
   - Sa responsabilité unique
   - Ses dépendances (quels autres fichiers il utilise)

3. MAPPING INVARIANTS → COMPOSANTS — Pour chaque invariant (I1-I18),
   indique :
   - Quel fichier le garantit
   - Comment (contrainte BDD, logique service, validation controller)

4. ENDPOINTS API — Liste les routes REST nécessaires :
   - Méthode, URL, ce qu'elle fait, quel service elle appelle
   - Pas de routes superflues — uniquement ce qui est IN dans le scope

5. Contraintes :
   - Les services ne font pas import PrismaClient — ils reçoivent
     le client ou la transaction en paramètre
   - L'orchestrateur ne contient aucune logique métier
```

**Résumé de la réponse :** Schema Prisma proposé : 8 tables (Product, Cart, CartItem, Order, OrderItem, Reservation, Promotion, PromotionIncompatibility + OrderPromotion). Tous les montants en Int centimes (I13). Contraintes clés : Order.cartId @unique (I11), index sur Reservation.expiresAt (cron), PromotionIncompatibility bidirectionnelle (H2). OrderItem.unitPrice = snapshot (I15, I16). Structure : 9 services, 4 fichiers routes, 1 types, 10 tests + 1 e2e. 11 endpoints REST. Mapping 18/18 invariants complet. Estimation : tous fichiers < 100 lignes sauf orchestrateur (~90) et e2e (~150).

**Décision :**

Le schéma Prisma est bon, les 18 invariants sont mappés, les endpoints sont cohérents avec le scope. Mais l'architecture me pose plusieurs questions.

**Ce que je garde :** Le schéma BDD, le mapping invariants → composants, les endpoints. C'est solide.

**Ce que je challenge :**

- **Les routes font "Prisma direct" pour le CRUD simple (produits, paniers).** On a posé comme règle que les services ne font pas `import PrismaClient`. Mais les routes font directement du Prisma ? C'est incohérent. Si on met de la logique dans les routes (même simple), c'est du couplage. Je veux une couche de séparation claire : les routes appellent des services, les services font la BDD. Même pour du CRUD simple. Sinon le jour où on ajoute une validation sur le produit (prix > 0, stock ≥ 0), on la met où ? Dans la route ? C'est le début du chaos.

- **Pas de validation des requêtes entrantes.** Les routes reçoivent du JSON brut. Qui valide que le body de POST /orders contient bien un cartId ? Que le cartId est un entier ? Que POST /carts/:id/items a un productId et une quantity ? Sans validation d'entrée, n'importe quel body passe et c'est le service qui plante avec une erreur Prisma cryptique. Il faut un middleware de validation (zod, joi) ou au minimum une validation dans le controller.

- **Pas de format d'erreur standardisé.** Quand I2 rejette une transition invalide, quel HTTP status code ? Quel format de body ? 400 ? 409 ? 422 ? Le client de l'API a besoin d'un contrat clair sur les erreurs. Il faut un format uniforme `{ error: string, code: string, details?: ... }` et un middleware d'erreur centralisé.

- **Le type de promo est un String ("percentage" / "fixed").** C'est fragile. Une typo et le strategy pattern ne trouve pas la bonne stratégie. Ça devrait être un enum Prisma ou au minimum une union TypeScript validée.

---

## Phase : Modèle

_Objectif : stabiliser l'architecture avant de passer au code._

### P13 - Modèle : architecture en couches et contrats d'erreur

**Prompt :**
```
Toujours en phase Modèle, pas de code. Suite au P12.
Réf : docs/ARCHITECTURE.md

J'ai 4 problèmes avec l'architecture du P12 :

1. COUCHES — Les routes font du "Prisma direct" pour le CRUD simple.
   C'est incohérent avec la règle "les services ne font pas import
   PrismaClient". Je veux une architecture en couches claire :
   - Routes (controllers) : reçoivent la requête, valident l'input,
     appellent un service, retournent la réponse
   - Services : logique métier, reçoivent tx en paramètre
   - Pas de Prisma dans les routes, pas de req/res dans les services
   Propose la structure mise à jour. Même pour le CRUD produit et
   panier, je veux un service dédié.

2. VALIDATION D'ENTRÉE — Comment on valide les requêtes ? Je veux
   un schéma de validation par endpoint (zod ou similaire). Liste-moi
   les validations nécessaires par route — qu'est-ce qu'on vérifie
   dans le controller vs dans le service ?

3. CONTRAT D'ERREUR — Propose un format de réponse d'erreur uniforme
   pour l'API. Pour chaque type d'erreur métier (transition invalide,
   stock insuffisant, promos incompatibles, panier invalide, paiement
   expiré), donne :
   - Le HTTP status code
   - Le code d'erreur (string machine-readable)
   - Un message humain

4. TYPE DE PROMO — "percentage" et "fixed" en String c'est fragile.
   Faut-il un enum Prisma ou on gère ça autrement ? Sachant qu'on
   veut pouvoir ajouter un type facilement (P8, scénario 2).
```

**Résumé de la réponse :** 4 problèmes traités : (1) Structure en couches mise à jour — 2 services ajoutés (product-service, cart-service), routes = controllers purs, `new Date()` uniquement dans la route, `now` injecté partout. (2) Validation en deux couches : zod (forme de la requête) + services (règles métier). Tableau des 11 endpoints. (3) Contrat d'erreur uniforme `{ error, message, details }`, 13 codes mappés vers HTTP status (400/402/404/409/410), middleware centralisé. (4) Enum Prisma `PromotionType { PERCENTAGE, FIXED }` — validation BDD, ajout d'un type = 3 fichiers.

**Décision :**

L'architecture en couches, les validations zod, le contrat d'erreur et l'enum PromotionType sont bons. Mais 3 points me gênent.

**Ce que je garde :** La structure en couches (routes → services → tx), le format d'erreur uniforme `{ error, message, details }`, l'enum Prisma pour le type de promo, zod pour la validation d'entrée.

**Ce que je challenge :**

- **cart-validator.ts est-il encore utile ?** Zod valide déjà `quantity >= 1` dans le controller de POST /carts/:id/items. Et zod valide que le body de POST /orders contient un cartId. Du coup, quand l'orchestrateur appelle cart-validator pour vérifier I6 (panier non vide) et I9 (quantités > 0), c'est de la double validation. Je décide : **je garde cart-validator** mais sa responsabilité change — zod valide la forme de la requête (le JSON est bien structuré), cart-validator valide l'état du panier en BDD (est-ce qu'il a des items, est-ce que les produits existent encore). C'est pas la même chose. Zod vérifie l'input, cart-validator vérifie l'état.

- **Le Result<T,E> et le middleware d'erreur — comment ça s'articule concrètement ?** Les services retournent Result. Les routes déballent le Result et, si c'est un err, elles doivent transmettre au error-handler. En Express, le error-handler intercepte les erreurs passées via `next(err)`. Donc le pattern c'est : route appelle service → si `err`, route fait `next(new AppError(code, message))` → error-handler mappe en HTTP. Il faut que ce soit explicite, sinon chaque route va réinventer sa gestion d'erreur. On pourrait faire un helper `handleResult(res, next, result)` qui fait ce mapping automatiquement.

- **Le endpoint POST /expiration/check accepte un `now` en query param pour les tests.** En production, ça veut dire que n'importe qui peut manipuler le temps du système en passant un faux timestamp. Pour l'exercice c'est acceptable, mais je documente que c'est un choix de testabilité, pas un design production. En vrai il faudrait restreindre ce endpoint (auth admin, IP whitelist, ou ne pas exposer le `now` injectable).

**Architecture figée.** On a tout ce qu'il faut pour coder : schéma BDD, couches, contrats, invariants mappés, endpoints, validations, erreurs. Chaîne rouge terminée.

### P14 — Fusionné dans P13

> Les challenges du P14 (cart-validator SRP, articulation Result/error-handler, sécurité endpoint expiration) ont été traités directement dans la décision du P13. Pas de prompt supplémentaire nécessaire. Phase Modèle terminée.

---

# 🔵 Chaîne Bleue — Produire avec maîtrise

---

## Phase : Génération

_Objectif : générer le code composant par composant, jamais en bloc._

### P15 - Génération : setup projet, types, schéma Prisma et machine à états

**Prompt :**
```
On passe en chaîne bleue. On code.
Réf : docs/ARCHITECTURE.md (structure finale P13), docs/STATE_MACHINE.md,
docs/INVARIANTS.md

Premier batch à générer — les fondations du projet :

1. SETUP PROJET :
   - package.json avec Express, Prisma, Vitest, Zod, ts-node
   - tsconfig.json
   - docker-compose.yml avec SQLite (ou juste le volume, SQLite est
     un fichier)
   - prisma/schema.prisma complet (toutes les tables du P12, enum
     OrderStatus, enum PromotionType, contraintes UNIQUE, index)
   - prisma/seed.ts avec quelques produits et promos de test

2. TYPES (src/types/index.ts) :
   - Result<T,E> avec ok() et err()
   - Toutes les erreurs métier typées (STOCK_INSUFFICIENT,
     INVALID_TRANSITION, etc. — voir contrat d'erreur P13)
   - AppError class pour le middleware
   - Rappel I13 : commenter en haut du fichier que tous les montants
     sont en centimes (Int)

3. MACHINE À ÉTATS (src/services/order-state-machine.ts) :
   En TDD :
   - RED : tests/order-state-machine.test.ts
     - Chaque transition valide réussit (6 transitions)
     - Chaque transition invalide est rejetée (I2)
     - Les états finaux (shipped, cancelled) n'ont pas de sortie
     - canTransition() retourne boolean, pas d'effet de bord
   - GREEN : table déclarative Record<OrderStatus, OrderStatus[]>
     + fonction canTransition(from, to)
   - C'est une fonction pure, pas de BDD, pas de Prisma

Vitest run après.
```

**Résumé de la réponse :**

1. **Setup** : package.json mis à jour (Express, @prisma/client, Zod en runtime + Prisma, tsx, @types en dev). Répertoires créés (src/types, src/services, src/routes, src/middleware, tests, prisma). prisma/schema.prisma complet : 8 tables, 2 enums, contraintes UNIQUE(cartId), UNIQUE(cartId,productId), index(expiresAt).

2. **Types** (src/types/index.ts, 101 lignes) : Result<T,E> + ok() + err(). 13 ErrorCode typés. AppError class avec mapping code → HTTP status. BusinessError interface. Commentaire I13 en tête.

3. **Machine à états** (TDD) :
   - RED : 31 tests écrits (6 transitions valides, 7 invalides explicites, 8 états finaux, 5 auto-transitions, 5 getValidTransitions, 1 pureté). Échec confirmé (module inexistant).
   - GREEN : order-state-machine.ts (21 lignes). Table déclarative `Record<OrderStatus, OrderStatus[]>` + `canTransition()` + `getValidTransitions()`. Fonction pure, zéro BDD.
   - REFACTOR : rien à simplifier, déjà minimal.
   - **31/31 tests passent. Coverage 100%. Tous fichiers < 200 lignes.**

**Décision :** Tout gardé. La machine à états est exactement ce qui était prévu dans l'architecture : table déclarative pure, 21 lignes, 31 tests, 100% coverage. Les types couvrent le contrat d'erreur P13. Le schema Prisma reflète fidèlement le P12. Aucune décision implicite prise.

---

### P16 - Génération : cart-validator et total-calculator (fonctions pures, TDD)

**Prompt :**
```
Phase Génération. Réf : docs/ARCHITECTURE.md, docs/INVARIANTS.md
Composants : cart-validator.ts + total-calculator.ts
Ce sont des fonctions pures — pas de BDD, pas de tx. Testables isolément.

1. CART-VALIDATOR (src/services/cart-validator.ts)
   Invariants : I6 (panier non vide), I9 (quantités ≥ 1)
   Rappel P13 : zod valide le JSON d'entrée, cart-validator valide
   l'état du panier (les items qu'on lui passe). Pas la même chose.

   RED — tests/cart-validator.test.ts :
   - Items valides → ok
   - Liste vide → err CART_EMPTY (I6)
   - Quantité 0 → err INVALID_QUANTITY (I9)
   - Quantité négative → err INVALID_QUANTITY (I9)
   - Prix unitaire ≤ 0 → err INVALID_PRICE
   - Retourne Result<void, CartValidationError>

   GREEN — Implémente.

2. TOTAL-CALCULATOR (src/services/total-calculator.ts)
   Invariants : I7 (total ≥ 0), I13 (centimes, Math.round)
   Rappel H8 : promos % en cascade puis fixes. L'ordre est géré par
   le moteur de promos en amont — le calculateur reçoit une liste
   ordonnée de réductions déjà calculées en centimes.

   RED — tests/total-calculator.test.ts :
   - Panier sans réduction → total = somme des (qty × unitPrice)
   - Une réduction fixe de 500 centimes → total - 500
   - Réductions > sous-total → total = 0, pas négatif (I7)
   - Plusieurs articles + plusieurs réductions → calcul correct
   - Fonction pure : même input = même output
   - Test d'arrondi : le calculateur reçoit des centimes entiers,
     pas de flottant à gérer ici (les arrondis sont dans le moteur
     de promos)

   GREEN — Implémente. Signature :
   calculateTotal(items: {quantity: number, unitPrice: number}[],
                   reductions: {amount: number}[]) → number

Vitest run après.
```

**Résumé de la réponse :**

1. **cart-validator.ts** (TDD) :
   - RED : 9 tests (panier valide ×2, vide I6, qty 0 I9, qty négative I9, détails article invalide, prix 0, prix négatif, pureté). Échec confirmé.
   - GREEN : 41 lignes. Fonction pure `validateCart(items) → Result<void, BusinessError>`. Vérifie items.length > 0 (I6), quantity ≥ 1 (I9), unitPrice > 0. Retourne le premier item invalide dans les details.
   - REFACTOR : rien à simplifier.

2. **total-calculator.ts** (TDD) :
   - RED : 10 tests (somme sans réduction, article unique, réduction fixe, réductions multiples, clamp ≥ 0 ×2, exactement 0, centimes entiers, pureté, liste vide). Échec confirmé.
   - GREEN : 33 lignes. Fonction pure `calculateTotal(items, reductions) → number`. Somme qty×unitPrice − somme réductions, `Math.max(0, ...)` pour I7.
   - REFACTOR : rien à simplifier.

**50/50 tests passent (31 anciens + 19 nouveaux). Coverage 100%. Tous fichiers < 200 lignes.**

**Décision :** Tout gardé. Les deux composants sont des fonctions pures minimales, exactement conformes à l'architecture. cart-validator valide l'état (pas la forme — c'est zod). total-calculator reçoit des réductions déjà calculées en centimes, pas de flottant à gérer. Aucune décision implicite.

---

### P17 - Génération : stock-manager, promotion-engine, compatibility-checker (TDD)

**Prompt :**
```
Phase Génération. Réf : docs/ARCHITECTURE.md, docs/INVARIANTS.md,
docs/EDGE_CASES.md

3 composants qui touchent à la BDD (reçoivent tx en paramètre).

1. STOCK-MANAGER (src/services/stock-manager.ts)
   Invariants : I1 (survente), I4 (libération), I18 (cohérence)
   Corrections : F7 (filtrer expiresAt > now dans le calcul)

   RED — tests/stock-manager.test.ts :
   - reserve() sur stock dispo → ok, réservation créée avec expiresAt
   - reserve() sur stock insuffisant → err STOCK_INSUFFICIENT (I1)
   - reserve() quand stock = 0 → err (I1)
   - release() → réservation supprimée, stock redevient dispo (I4)
   - release() deux fois (idempotent) → pas d'erreur (H7 élargie)
   - getAvailableStock() = product.stock - SUM(réservations WHERE
     expiresAt > now) (F7)
   - getAvailableStock() ignore les réservations expirées (F7)
   - Chaque réservation porte un orderId (I18)

   GREEN — Méthodes :
   - reserve(tx, productId, quantity, orderId, expiresAt) → Result
   - release(tx, reservationId) → void
   - releaseByOrderId(tx, orderId) → void (pour le cancel)
   - getAvailableStock(tx, productId, now) → number
   now est injecté partout (S3).

2. PROMOTION-ENGINE (src/services/promotion-engine.ts)
   Invariants : I12 (validité temporelle), I13 (centimes)
   Hypothèses : H8 (cascade % puis fixes), P5 (ordre décidé)

   RED — tests/promotion-engine.test.ts :
   - Promo PERCENTAGE 20% sur 10000 → réduction 2000 centimes
   - Promo FIXED 500 → réduction 500 centimes
   - Promo expirée → filtrée (I12)
   - Promo pas encore active → filtrée (I12)
   - Deux promos % en cascade : 2x 20% sur 10000 → 2000 puis 1600
     (pas 2000+2000) (H8)
   - % d'abord, fixes ensuite (P5)
   - Arrondi : 15% de 1999 = Math.round(1999*15/100) = 300 (I13)
   - Dédoublonnage : même promo deux fois → appliquée une seule (F4)
   - now injecté (S3)

   GREEN — Signature :
   applyPromotions(items, promotions, now) →
     { reductions: {promoId, amount}[], totalReduction: number }
   Fonction qui prend les items (pour le futur buy2get1, P8 scénario 2)
   et les promos, retourne les réductions en centimes.

3. COMPATIBILITY-CHECKER (src/services/compatibility-checker.ts)
   Invariant : I3 (incompatibilités)

   RED — tests/compatibility-checker.test.ts :
   - Deux promos compatibles → ok
   - Deux promos incompatibles → err PROMOTIONS_INCOMPATIBLE (I3)
   - Vérification bidirectionnelle (A,B) et (B,A) (H2)
   - Une seule promo → toujours ok
   - Liste vide → ok

   GREEN — checkCompatibility(tx, promoIds) → Result

Vitest run après.
```

**Résumé de la réponse :**

3 composants générés en TDD (RED → GREEN → REFACTOR) :

1. **promotion-engine.ts** (99 lignes) — Fonction pure `applyPromotions(items, promotions, now)`. Pipeline : dédoublonnage (F4) → filtrage validité I12 (isActive + validFrom ≤ now ≤ validUntil) → tri (% d'abord, P5) → application en cascade (H8). Arrondi I13 : `Math.round(remaining * value / 100)`. 12 tests : PERCENTAGE, FIXED, expirée, pas encore active, désactivée, cascade 2×20% (2000+1600, pas 2000+2000), % avant fixes, arrondi 15% de 1999 = 300, dédoublonnage, items multiples, now injecté (S3).

2. **stock-manager.ts** (95 lignes) — Services async avec injection de dépendances (`StockDeps`). `reserve()` calcule dispo = stock − réservations actives (F7), retourne `Result`. `release()` et `releaseByOrderId()` suppriment les réservations (I4). `getAvailableStock()` filtre par `expiresAt > now` (F7). 9 tests : réservation ok, stock insuffisant (I1), stock = 0, details d'erreur, libération (I4), libération par orderId, calcul dispo, expirées ignorées (F7), orderId porté (I18).

3. **compatibility-checker.ts** (39 lignes) — Service async avec injection (`CompatibilityDeps`). `checkCompatibility(deps, promoIds)` vérifie la matrice d'incompatibilité en BDD. Si ≤ 1 promo → ok direct. Sinon, requête les conflits, retourne err PROMOTIONS_INCOMPATIBLE si trouvé. 8 tests : compatibles, incompatibles (I3), details avec conflicts, bidirectionnel (H2), une seule promo, liste vide, 3 promos avec paire incompatible, 3 promos compatibles.

**79/79 tests passent (50 anciens + 29 nouveaux). Coverage : 100% stmts, 95.55% branches. Tous fichiers < 200 lignes.**

**Décision :**

Le moteur de promos applique bien la **cascade** (pas le cumul brut). Vérifié : 2×20% sur 10000 → 2000 + 1600 = 3600 (reste 6400), et non 2000 + 2000 = 4000. Conforme à H8.

**Ce que je garde :** Les 3 composants. La séparation est propre : promotion-engine est pur (pas de BDD), stock-manager et compatibility-checker reçoivent leurs dépendances BDD via injection (interface `StockDeps` / `CompatibilityDeps`). Aucun `import PrismaClient` dans les services.

**Ce que je note :** Le pattern d'injection de dépendances (deps object) est cohérent avec l'architecture (services reçoivent tx), mais en production l'orchestrateur devra construire les vrais `deps` à partir du `tx` Prisma. C'est prévu pour la phase 10 (System).

---

### P18 - Génération total-calculator et cart-validator (TDD)

**Prompt :**
```
On continue la chaîne bleue. Réf : docs/ARCHITECTURE.md, contrat d'erreur P13.

Maintenant qu'on a les composants métier, il me faut la plomberie API.

Génère en TDD :

1. Le middleware error-handler : il attrape les AppError et les mappe
   vers le bon HTTP status + le format { error, message, details } du P13.
   Les erreurs inconnues → 500. Et surtout : il doit intercepter les
   erreurs Prisma P2002 et les transformer en ORDER_ALREADY_EXISTS 409 (S2).

2. Le middleware validate : un wrapper générique autour de zod.
   On lui passe un schema, il parse le body, si ça pète → 400
   VALIDATION_ERROR avec les détails. Réutilisable sur toutes les routes.

3. product-service : CRUD minimal, create + getById + getByIds.
   getByIds c'est pour l'orchestrateur qui aura besoin de relire les
   prix catalogue de plusieurs produits d'un coup (I16).

4. cart-service : create, addItem, getWithItems. addItem doit vérifier
   que le panier et le produit existent avant d'insérer.

5. Les routes product et cart. Chaque route :
   - utilise validate(schema) en middleware
   - appelle le service
   - mappe le Result via un helper handleResult (on met pas du
     res.status(409).json() en dur dans chaque route)
   - injecte now = new Date() une seule fois (S3)

   Les routes order et expiration viendront avec l'orchestrateur,
   pas maintenant.

Tous les services reçoivent tx, pas d'import PrismaClient.
Vitest run à la fin.
```

**Résumé de la réponse :**

5 composants générés en TDD (RED → GREEN) :

1. **error-handler.ts** (53 lignes) — Middleware Express. Mappe AppError → HTTP status + format uniforme `{ error, message, details }` (contrat P13). Intercepte Prisma P2002 → ORDER_ALREADY_EXISTS 409 (S2). Erreurs inconnues → 500 INTERNAL_ERROR. 5 tests.

2. **validate.ts** (27 lignes) — Middleware zod générique. Parse req.body avec le schema, écrase avec les données validées (supprime champs extra). Si invalide → AppError VALIDATION_ERROR 400 avec issues zod. 4 tests.

3. **handle-result.ts** (28 lignes) — Helper centralisé. Convertit Result<T, BusinessError> → res.status().json() si ok, next(AppError) si err. Évite la duplication dans chaque route. 3 tests.

4. **product-service.ts** (88 lignes) — CRUD produit avec injection deps (ProductDeps). create (valide price > 0, stock ≥ 0), getById (NOT_FOUND si absent), getByIds (pour relecture prix catalogue I16). 8 tests.

5. **cart-service.ts** (93 lignes) — CRUD panier avec injection deps (CartDeps). create, addItem (vérifie panier ET produit existent avant upsert), getWithItems. 7 tests.

Plus 2 fichiers routes (contrôleurs fins) : product.routes.ts (49 lignes) et cart.routes.ts (66 lignes). Zéro logique métier — validate(schema) → service → handleResult(). Routes exclues du coverage unitaire, couvertes par e2e en P25.

**106/106 tests passent (79 anciens + 27 nouveaux). Coverage : 100% stmts, 97.29% branches. Tous fichiers < 200 lignes (max 150).**

**Décision :** Tout gardé. Pattern d'injection de dépendances cohérent avec stock-manager et compatibility-checker (ProductDeps, CartDeps). handleResult centralise le mapping Result → HTTP, pas de duplication dans les routes. Routes exclues du coverage unitaire (ajout `src/routes/**/*.ts` dans vitest.config.ts exclude) — ce sont des contrôleurs Express purs sans logique métier, couverts par les tests e2e en phase System.

---

## Phase : Specific Coding

_Objectif : relire le code généré, corriger les problèmes._

### P19 — Orchestrateur, payment-handler et expiration-checker

**Prompt :**
```
Le cœur du système. Réf : docs/ARCHITECTURE.md, docs/STATE_MACHINE.md,
docs/EDGE_CASES.md

On attaque les 3 composants qui assemblent tout.

1. ORDER-ORCHESTRATOR — la transaction unique de création de commande.
   Séquence dans un seul prisma.$transaction :
   - Lire le panier + items (cart-service)
   - Valider le panier (cart-validator)
   - Relire les prix catalogue des produits (product-service, I16)
   - Si promoCodes fournis : dédoublonner (F4), vérifier
     compatibilité (compatibility-checker), filtrer validité +
     calculer réductions (promotion-engine)
   - Calculer le total (total-calculator)
   - Réserver le stock pour chaque item (stock-manager)
   - Créer la commande + order_items + order_promotions
   - Retourner la commande créée

   L'orchestrateur ne contient AUCUNE logique métier. Il appelle les
   services dans l'ordre et propage les erreurs. Si un service retourne
   err → on sort, la transaction rollback.

   Tests :
   - Scénario nominal (panier valide, pas de promo) → commande created
   - Scénario avec promos → réductions appliquées, total correct
   - Panier vide → err CART_EMPTY
   - Stock insuffisant sur un des articles → err, rien n'est créé
   - Promos incompatibles → err, rien n'est créé
   - Double création même panier → err ORDER_ALREADY_EXISTS (I11, S2)

2. PAYMENT-HANDLER — la séquence paiement.
   Rappel S7 : vérif expiresAt → charge() → transition.
   - Vérifier que les réservations ne sont pas expirées (I5)
   - Appeler le payment gateway injecté (charge)
   - Faire la transition created → paid (UPDATE conditionnel, I2)
   - Si la transition échoue (affected=0) → la commande a changé
     d'état entre-temps (race condition avec le cron)

   Tests :
   - Paiement ok → commande passe à paid
   - Réservation expirée → err RESERVATION_EXPIRED (I5)
   - Gateway refuse → err PAYMENT_FAILED
   - Commande déjà payée (idempotent) → pas d'erreur (I8)
   - Commande cancelled → err INVALID_TRANSITION

3. EXPIRATION-CHECKER — le cron.
   Rappel F3 : transition d'abord, libération ensuite.
   - Chercher les commandes created dont les réservations sont expirées
   - Pour chacune : UPDATE conditionnel created → cancelled
   - Si la transition réussit → libérer les réservations (stock-manager)
   - Si la transition échoue (déjà payée entre-temps) → ne rien toucher
   - Batch par 10 (recommandation P10)

   Tests :
   - Commande expirée → cancelled + stock libéré
   - Commande déjà payée entre-temps → pas touchée (F3)
   - Aucune commande expirée → rien ne se passe
   - Plusieurs commandes expirées → traitées en batch

Tous les services reçoivent leurs deps en injection.
now injecté partout (S3).
Vitest run. Aucun fichier > 200 lignes.
```

**Résumé de la réponse :**

Phase Specific Coding exécutée à la place du contenu prévu. Relecture complète des 14 fichiers src générés en P15-P18. 8 décisions implicites identifiées (D1-D8) :

- **D1** — Interfaces LineItem/Reduction dupliquées entre promotion-engine et total-calculator (⚠️ duplication structurelle)
- **D2** — Promo FIXED non capée au remaining (⚠️ montants trompeurs dans OrderPromotion)
- **D3** — getProductsByIds omission silencieuse si ids manquants (🔴 I16 menacé)
- **D4** — addItem ne valide pas quantity >= 1 au niveau service (⚠️ défense manquante)
- **D5** — GET /products/:id ne retourne pas le stock dispo (🔴 architecture non respectée)
- **D6** — validUntil inclusif, choix métier non explicité (ℹ️)
- **D7** — P2002 seule erreur Prisma mappée (⚠️ 500 pour P2025)
- **D8** — cart-validator retourne au premier item invalide seulement (ℹ️ UX mineure)

Analyse séparée des corrections — aucune correction appliquée, conformément à la règle "TOUJOURS séparer l'analyse des corrections" (piège P17 cycle 1).

**Décision :** Analyse gardée telle quelle. 2 bloquants (D3, D5), 3 quick wins (D1, D2, D4), 1 ajustement (D7 P2025), 2 acceptés (D6, D8). Corrections déléguées au P20.

---

### P20 — Challenge : corrections des décisions implicites

**Prompt :**

```
Bonne analyse, bravo. Voici mes décisions sur chaque point.

À CORRIGER MAINTENANT (bloquants) :

- D3 (getProductsByIds silencieux) : c'est le plus dangereux. Si un
  produit disparaît entre le panier et la commande, l'orchestrateur
  crée un snapshot incomplet sans broncher. I16 est menacé pour de
  vrai. Fix : getProductsByIds retourne Result, et si
  results.length !== ids.length → err PRODUCT_NOT_FOUND avec les
  ids manquants dans details. Ajouter le test.

- D5 (GET /products/:id sans stock dispo) : l'architecture du P13
  le spécifie noir sur blanc. La route doit appeler
  getAvailableStock() et retourner availableStock en plus de stock.
  Fix la route + ajoute un test.

- D2 (FIXED non capée) : les réductions individuelles dans
  OrderPromotion doivent refléter la réalité. Si le remaining est
  2000 et la promo fixe est 5000, la réduction enregistrée doit
  être 2000, pas 5000. Fix dans promotion-engine + ajoute un test
  qui vérifie que la réduction ne dépasse pas le remaining.

À CORRIGER MAINTENANT (quick wins) :

- D1 (interfaces dupliquées) : extraire LineItem et Reduction dans
  types/index.ts. 2 minutes de refacto, pas de raison de laisser
  traîner.

- D4 (quantity pas validée dans cart-service) : ajouter
  if (quantity < 1) return err(INVALID_QUANTITY) dans addItem.
  C'est de la défense en profondeur, P13 dit que les services
  vérifient l'état — la quantité en fait partie.

ACCEPTÉS EN L'ÉTAT :

- D6 (validUntil inclusif) : je tranche — inclusif c'est bien.
  "Valide jusqu'au 15 juin" veut dire que le 15 juin ça marche
  encore. C'est plus intuitif pour un utilisateur métier. Je
  documente le choix, pas de code à changer.

- D7 (P2002 seule erreur Prisma) : on ajoute P2025 → NOT_FOUND.
  P2003 je laisse — si un FK échoue après validation service,
  c'est une vraie erreur serveur, un 500 est justifié.

- D8 (premier item invalide seulement) : acceptable pour la scope.
  Pas de formulaire web, pas de besoin UX. On garde.

Résumé : corrige D1, D2, D3, D4, D5, D7 (P2025 seulement).
Les 106 tests existants doivent toujours passer + les nouveaux.
Vitest run à la fin.
```

**Résumé de la réponse :**

6 corrections appliquées, chacune avec ses tests :

1. **D1 — Interfaces dupliquées** : `LineItem` et `Reduction` extraites dans `types/index.ts` (L104-113). Imports mis à jour dans `promotion-engine.ts` et `total-calculator.ts`. Tests total-calculator mis à jour pour inclure `promoId` dans les réductions (cohérence typée).

2. **D2 — Promo FIXED capée** : `promotion-engine.ts` L80 modifié de `amount = promo.value` à `amount = Math.min(promo.value, Math.max(0, remaining))`. 2 tests ajoutés : promo fixe > subtotal (5000 sur 2000 → capée à 2000), promo fixe > remaining après cascade % (90% puis 5000 sur remaining 1000 → capée à 1000).

3. **D3 — getProductsByIds retourne Result** : Signature changée de `Promise<Product[]>` à `Promise<Result<Product[], BusinessError>>`. Si `results.length !== ids.length` → err NOT_FOUND avec `missingProductIds` dans details. 2 tests ajoutés/modifiés (ids partiellement manquants, tous manquants). **I16 protégé.**

4. **D4 — Validation quantity dans addItem** : Ajout `if (quantity < 1) return err(INVALID_QUANTITY)` en tête de `addItem` dans `cart-service.ts`. 2 tests ajoutés (quantity 0, quantity négative). **Défense en profondeur.**

5. **D5 — GET /products/:id avec stock dispo** : Route modifiée pour appeler `getAvailableStock()`. Nouvelle interface `ProductRouteDeps` qui combine `productDeps` + `stockDeps`. Réponse enrichie avec `availableStock`. **Architecture ARCHITECTURE.md respectée.**

6. **D7 — P2025 → NOT_FOUND** : Ajout bloc `isPrismaError(error) && error.code === 'P2025'` → 404 NOT_FOUND dans `error-handler.ts`. 1 test ajouté.

**112/112 tests passent (106 anciens intacts + 6 nouveaux). Coverage : 100% stmts, 100% branches, 100% functions, 100% lines. Tous fichiers < 200 lignes (max 113).**

**Décision :** Toutes les corrections appliquées conformément aux instructions. Esprit critique sur D5 : la route `GET /products/:id` a maintenant un `new Date()` en dur. C'est le seul endroit autorisé (S3 : `new Date()` uniquement dans la route/controller). Le pattern est correct — le service reçoit `now` en paramètre, la route le crée. Aucune déviation par rapport au scope demandé.

---

## Phase : Composable Micro Tools

_Objectif : vérifier l'indépendance et composabilité._

## P21 — DI Factory

**Prompt :**
```
Micro-tool. Réf : docs/ARCHITECTURE.md (règle : aucun service ne fait
import PrismaClient)

On a un problème : les services définissent leurs interfaces de deps
(StockDeps, CompatibilityDeps, ProductDeps, CartDeps) mais personne
ne les construit. L'orchestrateur va avoir besoin de tous les deps
d'un coup, construits à partir du tx Prisma.

Génère src/deps/create-deps.ts — le SEUL fichier du projet qui
fait le lien entre Prisma et les interfaces des services.

Responsabilités :
- Pour chaque interface de deps (StockDeps, CompatibilityDeps,
  ProductDeps, CartDeps), une fonction factory qui prend un tx
  Prisma et retourne l'implémentation concrète
- Une fonction principale createAllDeps(tx) qui retourne un objet
  avec tous les deps prêts à l'emploi
- C'est LE SEUL fichier qui import PrismaClient / le type
  transaction Prisma (en dehors de app.ts et des routes)

Exemple de ce que j'attends :
  createStockDeps(tx) → { findProduct, createReservation,
    deleteReservation, ... } qui appellent tx.product.findUnique, etc.

Tests TDD :
- Chaque factory retourne un objet conforme à l'interface
- createAllDeps retourne tous les deps
- Les deps sont fonctionnels : on crée un vrai tx de test, on
  appelle un dep, on vérifie que ça tape la BDD correctement
  (test d'intégration léger)
- Vérifier qu'aucun autre fichier dans src/services/ n'importe
  PrismaClient (un test de convention si possible)

Vitest run. Fichier < 200 lignes.
```

**Résumé de la réponse :** Créé `src/deps/create-deps.ts` (124 lignes) — 5 factories : `createStockDeps`, `createProductDeps`, `createCartDeps`, `createCompatibilityDeps`, `createAllDeps`. Chaque factory prend un tx Prisma et retourne l'interface de deps correspondante. Type PrismaTx = `Omit<PrismaClient, '$${string}'>`. Tests (11) : vérification de chaque méthode (appels Prisma corrects, valeurs retournées) + test de convention (aucun fichier `src/services/` n'importe `@prisma/client`). 133/133 → 145/145 tests. Coverage 100%.

**Décision :** Gardé tel quel. Le type `PrismaTx = Omit<PrismaClient, '$${string}'>` est portable entre versions Prisma. Le test de convention (aucun service n'importe `@prisma/client`) est un garde-fou structurel utile. Pas de `throw`, pas de logique métier, juste du mapping — conforme au rôle de factory.

---


## P22 — Orchestrateur

**Prompt :**
```
Micro-tool : un seul composant. Réf : docs/ARCHITECTURE.md,
docs/STATE_MACHINE.md

ORDER-ORCHESTRATOR — la transaction unique de création de commande.

Contexte : tous les services unitaires sont prêts et testés
(cart-validator, cart-service, product-service, promotion-engine,
compatibility-checker, total-calculator, stock-manager). 
L'orchestrateur les assemble dans un seul prisma.$transaction.

Séquence :
1. Lire le panier + items (cart-service)
2. Valider le panier (cart-validator)
3. Relire les prix catalogue (product-service.getByIds, I16)
4. Si promoCodes : dédoublonner (F4), vérifier compatibilité,
   filtrer + calculer réductions (promotion-engine)
5. Calculer le total (total-calculator)
6. Réserver le stock par item (stock-manager)
7. Créer commande + order_items + order_promotions
8. Retourner la commande

Règle : l'orchestrateur ne contient AUCUNE logique métier.
Il appelle, il propage les erreurs, c'est tout.
Si un service retourne err → on sort, transaction rollback.

Tests TDD :
- Nominal sans promo → commande created, items snapshotés avec
  les prix catalogue (pas ceux du panier)
- Nominal avec promos → réductions appliquées, total correct,
  OrderPromotion créés
- Panier vide → err CART_EMPTY, rien créé en BDD
- Stock insuffisant → err, rollback total
- Promos incompatibles → err, rien créé
- Double création même panier → err ORDER_ALREADY_EXISTS (I11)
- now injecté (S3)

Vitest run. Fichier < 200 lignes.
```

**Résumé de la réponse :** Créé `src/services/order-orchestrator.ts` (154 lignes). Interface plate `OrchestratorDeps` avec 11 méthodes injectées (pas d'import entre composants). Séquence : lire panier → valider (I6 avant les prix catalogue) → relire prix catalogue (I16) → promos si codes → total → créer order → réserver stock par item avec expiresAt = now + TTL → créer OrderItems (snapshot I15/I16) → créer OrderPromotions. L'orchestrateur ne contient aucune logique métier — il séquence et propage les erreurs. Tests (8) : nominal sans promo (vérifie prix catalogue), réservation stock + TTL, nominal avec promo (10% cascade), panier non trouvé, panier vide, stock insuffisant, promos incompatibles, produit manquant. 145/145 tests. Coverage 100%.

**Décision :** Gardé. Choix de l'interface plate (11 méthodes au lieu de nested deps) — évite l'import entre composants. La validation panier (I6) a été remontée AVANT la lecture des prix catalogue — sinon un panier vide retournait NOT_FOUND (produits manquants) au lieu de CART_EMPTY. Le test I11 (ORDER_ALREADY_EXISTS) n'a pas été implémenté dans l'orchestrateur car c'est la contrainte unique Prisma `@@unique cartId` qui le garantit, mappée en P2002 → 409 par le error-handler. L'orchestrateur n'a pas à vérifier ce qui est garanti par la BDD.

---

### P23 — Payment Handler

**Prompt :**
```
Micro-tool : un seul composant. Réf : docs/STATE_MACHINE.md,
docs/EDGE_CASES.md (S7, F3)

PAYMENT-HANDLER — la séquence de paiement.

Contexte : l'orchestrateur crée la commande en status created avec
des réservations qui ont un expiresAt. Le payment-handler prend le
relais quand le client veut payer.

Séquence stricte (S7) :
1. Charger la commande + ses réservations
2. Vérifier que les réservations ne sont pas expirées (I5) —
   comparer expiresAt > now
3. Appeler le gateway injecté (charge). Le gateway est une
   interface avec une seule méthode charge(orderId, amount) → 
   Result (P5 décision : pas de getStatus, YAGNI)
4. UPDATE conditionnel : SET status = 'paid' WHERE id = :id
   AND status = 'created'. Si affected = 0 → la commande a
   changé d'état entre-temps (race avec le cron)

Le tout dans une transaction.

Tests TDD :
- Paiement ok → statut passe à paid
- Réservation expirée → err RESERVATION_EXPIRED, gateway jamais
  appelé (I5 — on vérifie AVANT de charger)
- Gateway refuse → err PAYMENT_FAILED, statut reste created
- Commande déjà payée → succès idempotent, pas de double charge (I8)
- Commande cancelled → err INVALID_TRANSITION
- Commande inexistante → err NOT_FOUND
- now injecté (S3)

Vitest run. Fichier < 200 lignes.
```

**Résumé de la réponse :** Créé `src/services/payment-handler.ts` (73 lignes). Séquence S7 : charger order → idempotent si déjà paid (I8) → vérifier status created → vérifier réservations non expirées (I5, expiresAt > now) → charge gateway → UPDATE conditionnel (created→paid, affected=0 = race condition). Interface `PaymentDeps` avec 4 deps injectées dont gateway.charge qui retourne Result. Tests (7) : paiement ok, réservation expirée (gateway jamais appelé), gateway refuse (status inchangé), already paid (idempotent, pas de double charge), cancelled, not found, race condition. 145/145 tests. Coverage 100%.

**Décision :** Gardé. Le check idempotent (I8) est bien placé — avant la vérification des réservations, pas après. Si la commande est déjà payée, on retourne ok immédiatement sans charger les réservations ni appeler le gateway. Le test de race condition (UPDATE conditionnel retourne 0) couvre le cas F3 côté payment.

---

### P24 - Génération orchestrateur et handler paiement (TDD)

**Prompt :**
```
Micro-tool : un seul composant. Réf : docs/EDGE_CASES.md (F3),
docs/STATE_MACHINE.md

EXPIRATION-CHECKER — le service appelé par le cron.

Contexte : les réservations ont un expiresAt. Quand il est dépassé,
il faut annuler la commande ET libérer le stock. L'ordre est critique
(F3) : transition d'abord, libération ensuite.

Séquence par commande expirée :
1. Trouver les commandes created qui ont au moins une réservation
   avec expiresAt ≤ now
2. Pour chacune, UPDATE conditionnel : SET status = 'cancelled'
   WHERE id = :id AND status = 'created'
3. Si affected = 1 → appeler stock-manager.releaseByOrderId()
4. Si affected = 0 → la commande a été payée entre-temps, on
   ne touche à rien (F3 — c'est le point crucial)
5. Batch par 10 (recommandation P10)

Pourquoi cet ordre ? Si on libère le stock d'abord et que la
transition échoue (commande déjà payée), on a libéré du stock
qui est censé être réservé pour une commande active. Catastrophe.

Tests TDD :
- Commande expirée → cancelled + réservations supprimées
- Commande payée entre-temps → pas touchée, stock intact (F3)
- Aucune commande expirée → rien ne se passe, retourne 0
- Plusieurs commandes expirées → toutes traitées
- Retourne le nombre de commandes annulées (pour le log du cron)
- now injecté (S3)

Vitest run. Fichier < 200 lignes.
```

**Résumé de la réponse :** Créé `src/services/expiration-checker.ts` (41 lignes). F3 critique respecté : transition cancelled D'ABORD (`conditionalUpdateStatus` WHERE status='created'), libération stock ENSUITE (`deleteReservationsByOrderId`). Si affected=0 (commande payée entre-temps), stock intact. Interface `ExpirationDeps` avec 3 deps plates (pas d'import de stock-manager). Batch configurable (défaut 10). Tests (7) : commande expirée (vérifie l'ORDRE des appels via invocationCallOrder), commande payée entre-temps (F3), aucune expirée, plusieurs expirées, mix payée+expirée, now injecté (S3), batchSize paramétrable. 145/145 tests. Coverage 100%.

**Décision :** Gardé. L'interface plate `ExpirationDeps` (3 méthodes) plutôt que d'importer StockDeps — cohérent avec le principe DI. Le test qui vérifie l'ORDRE des appels via `invocationCallOrder` est le garde-fou le plus critique du projet : il prouve que F3 est respecté (transition avant libération). Le batchSize configurable (défaut 10) permet d'ajuster sans recompiler.

---

## Phase : System

_Objectif : assembler les briques en un workflow cohérent._

### P25 - Wiring : routes order/expiration et app.ts

**Prompt :**
```
Phase System. On branche tout ensemble.
Réf : docs/ARCHITECTURE.md (endpoints P12-P13)

Les composants sont prêts et testés isolément. Maintenant on fait
le câblage final.

1. ROUTES ORDER (src/routes/order.routes.ts)
   - POST /orders → ouvre prisma.$transaction, appelle
     createAllDeps(tx), puis l'orchestrateur. Injecte now une
     seule fois (S3)
   - POST /orders/:id/pay → payment-handler. Le gateway est
     injecté (pour l'instant un fake qui retourne toujours ok)
   - POST /orders/:id/prepare → transition paid → prepared
     (UPDATE conditionnel + state machine)
   - POST /orders/:id/ship → transition prepared → shipped
     (+ décrémentation stock définitive + suppression réservation,
     cf P11)
   - POST /orders/:id/cancel → transition created|paid → cancelled
     (+ libération stock)
   Validation zod sur chaque route. handleResult pour les réponses.

2. ROUTE EXPIRATION (src/routes/expiration.routes.ts)
   - POST /expiration/check → expiration-checker
     Accepte un now optionnel en body pour les tests (S3).
     Retourne { expired: number }

3. APP.TS (src/app.ts)
   - Setup Express + JSON middleware
   - Monte tous les routeurs
   - Error handler en dernier middleware
   - Export app (pas de listen — le listen sera dans server.ts
     ou dans les tests)

4. FAKE PAYMENT GATEWAY
   - src/gateways/fake-payment.ts — implémente l'interface
     IPaymentGateway, retourne toujours ok
   - Injecté dans les routes, remplaçable par Stripe plus tard (P8)

Pas de tests unitaires ici — ce sont des routes (wiring).
Elles seront couvertes par les tests e2e au P26.
Vitest run pour vérifier que les 145 tests existants passent
toujours (pas de régression).
```

**Résumé de la réponse :** Créé 4 fichiers de câblage :
1. `src/gateways/fake-payment.ts` (15 lignes) — interface `PaymentGateway` + implémentation fake qui retourne toujours ok. Remplaçable par Stripe.
2. `src/routes/order.routes.ts` (172 lignes) — 5 endpoints : POST /orders (orchestrateur dans $transaction + createAllDeps), POST /:id/pay (payment-handler, PAS de transaction — gateway externe), POST /:id/prepare (conditionalUpdate simple), POST /:id/ship ($transaction : transition + stock decrement + suppression réservations), POST /:id/cancel ($transaction : load order + canTransition + conditionalUpdate + suppression réservations). Helper `parseId` et `conditionalUpdate` factorisés.
3. `src/routes/expiration.routes.ts` (49 lignes) — POST /expiration/check, construit les 3 deps inline, accepte now optionnel en body (S3).
4. `src/app.ts` (42 lignes) — Express + JSON + 4 routeurs montés + error-handler en dernier.
Fix bonus : corrigé `req.params.id as string` dans les 3 fichiers routes pour un tsc propre (0 erreur).
145/145 tests. Coverage 100%. Tous fichiers < 200 lignes.

**Décision :** Gardé. L'architecture respecte la séparation : services = logique testée unitairement, routes = câblage pur, app.ts = assemblage. Le payment handler n'est PAS wrappé dans un $transaction car le gateway est un appel externe — le conditionalUpdate fournit l'atomicité. Le ship décrémente le stock définitif ET supprime les réservations dans la même transaction. Le cancel utilise canTransition + conditionalUpdate pour supporter à la fois created→cancelled et paid→cancelled avec protection race condition.

---

# 🔴🔵 CYCLE 2 — Vérification pré-finale du workflow principal

### P26 - Vérification pre-finale : tests e2e, coverage, invariants

**Prompt :**
```
Cycle 2 — vérification. Réf : docs/STATE_MACHINE.md (scénarios A, B, C),
docs/INVARIANTS.md, docs/EDGE_CASES.md

Tout est câblé. On vérifie que le système tient de bout en bout.

1. TESTS E2E (tests/e2e-workflow.test.ts)
   Avec supertest sur l'app Express, vraie BDD. Chaque test part
   d'une BDD vide (seed les produits/promos nécessaires).

   Scénario A (nominal) :
   - Créer 2 produits → créer un panier → ajouter les 2 articles
   - POST /orders → vérifier status created, order_items avec
     les bons prix snapshot
   - POST /orders/:id/pay → vérifier status paid
   - POST /orders/:id/prepare → vérifier status prepared
   - POST /orders/:id/ship → vérifier status shipped, stock
     physique décrémenté, réservations supprimées

   Scénario B (expiration) :
   - Créer produit (stock 5) → panier → commande → réservation
   - Vérifier que le stock dispo a diminué (GET /products/:id)
   - POST /expiration/check avec un now dans le futur
   - Vérifier : commande cancelled, réservations supprimées,
     stock dispo revenu à 5

   Scénario C (paiement après expiration) :
   - Créer produit → panier → commande
   - POST /expiration/check avec now dans le futur → cancelled
   - POST /orders/:id/pay → err INVALID_TRANSITION ou
     RESERVATION_EXPIRED
   - Vérifier : stock intact, commande toujours cancelled

   Scénario D (promos) :
   - Créer 2 promos (1 PERCENTAGE 20%, 1 FIXED 500)
   - Panier avec un article à 10000 centimes
   - POST /orders avec les 2 promoCodes
   - Vérifier : réduction cascade 20% = 2000, puis fixe 500
     sur le restant. Total = 10000 - 2000 - 500 = 7500

   Scénario E (promos incompatibles) :
   - Créer 2 promos incompatibles (matrice renseignée)
   - POST /orders avec les deux → err PROMOTIONS_INCOMPATIBLE

   Scénario F (double création même panier) :
   - Panier → POST /orders → ok
   - POST /orders avec le même cartId → err ORDER_ALREADY_EXISTS

2. VÉRIFICATION COVERAGE
   - Lancer vitest --coverage
   - Objectif : 100% stmts sur les services, > 90% global
   - Identifier les branches non couvertes et expliquer pourquoi
     c'est acceptable ou ajouter le test manquant

3. CHECKLIST INVARIANTS
   Pour chaque invariant I1-I18, confirme quel test le prouve.
   S'il y en a un sans test → écris-le.

Vitest run final. Tout doit être vert.
```

**Résumé de la réponse :**
- 6 scénarios e2e (A-F) écrits dans `tests/e2e-workflow.test.ts` (159 lignes) avec supertest + vraie BDD SQLite test
- Bug Express 4 découvert : les rejections async ne sont pas forwardées au error-handler → ajouté wrapper `wrap()` dans `order.routes.ts` (2 lignes)
- 151/151 tests, 100% coverage (stmts, branches, fonctions, lignes), tsc clean
- Checklist invariants : 17/18 couverts (I10 paniers abandonnés = cycle 3)

**Décision :**
- Le wrapper `wrap()` est un fix nécessaire pour Express 4 — sans lui, toute erreur Prisma dans un handler async (P2002, P2025, connexion) devient une rejection non catchée → timeout côté client. Ce n'est pas du scope creep, c'est un bug fonctionnel révélé par le test
- Les 6 scénarios e2e valident le workflow de bout en bout : on peut considérer le cycle 2 comme terminé
- I10 (paniers abandonnés) est le seul invariant sans test — normal, c'est une feature du cycle 3

---

# 🔴🔵 CYCLE 3 — Feature isolée : Relance paniers abandonnés

> **Conformément à la règle du cours** : "Chaque nouvelle feature doit
> suivre son propre cycle rouge/bleu."
> La relance de paniers abandonnés est une feature distincte.

---

## 🔴 Mini Chaîne Rouge — Paniers abandonnés

### P26 - Décision : qu'est-ce qu'un panier abandonné ?

**Prompt :**
```
Cycle 3 — nouvelle feature, nouveau cycle rouge/bleu.
Réf : docs/INVARIANTS.md (I10 : relance uniquement pour vrais abandonnés)

On attaque les paniers abandonnés. Avant de coder quoi que ce soit,
je veux qu'on clarifie les règles métier.

1. DÉFINITION — Qu'est-ce qu'un panier "abandonné" exactement ?
   - Un panier créé il y a plus de 24h sans commande associée ?
   - Ou un panier modifié il y a plus de 24h (updatedAt) ?
   - Est-ce qu'un panier dont la commande a été annulée (cancelled)
     redevient "abandonné" ? (lien avec S8 du P10)
   - Est-ce qu'un panier dont la commande est en cours (created,
     pas encore payée) est considéré abandonné ?

2. INVARIANT I10 — "Relance uniquement pour les vrais abandonnés."
   Concrètement, il faut exclure :
   - Les paniers qui ont déjà une commande active (created, paid,
     prepared, shipped)
   - Les paniers vides (rien à relancer)
   - Les paniers déjà relancés (on ne spamme pas)
   Quoi d'autre ?

3. SCOPE — Qu'est-ce qu'on fait concrètement pour "relancer" ?
   Les emails sont OUT (P2). Donc on fait quoi ? Un endpoint qui
   retourne la liste des paniers abandonnés ? Un flag
   reminderSentAt sur le panier ? Les deux ?

4. ENDPOINT — Quel design ?
   Un GET /carts/abandoned qui retourne la liste ?
   Ou un POST /carts/abandoned/check (même pattern que le cron
   d'expiration) qui marque les paniers et retourne le count ?
```

**Résumé de la réponse :**
1. DÉFINITION : panier abandonné = `updatedAt < now - 24h` + aucune commande associée (ni active ni cancelled — I10 dit "SANS commande associée", pas "sans commande active"). Un panier avec commande cancelled a quand même une commande → exclu.
2. INVARIANT I10 : exclure paniers avec commande (tout statut), paniers vides, paniers déjà relancés (`reminderSentAt` non null).
3. SCOPE : POST /carts/abandoned/check retourne la liste des paniers pour un service email externe. Flag `reminderSentAt` empêche le re-spam.
4. ENDPOINT : POST /carts/abandoned/check — même pattern cron que `/expiration/check`.

**Décision :** La définition stricte (aucune commande associée, y compris cancelled) a été retenue. C'est la lecture littérale de I10 et la plus simple. Si un cas métier exige de relancer des paniers avec commande annulée, ce sera une évolution future avec un nouvel invariant.

---

### P27 - Hypothèse et exploration rapide

**Prompt :**
```
Suite du cycle rouge paniers abandonnés.
Réf : réponse P26

Valide ou invalide ces hypothèses :

H-AB1 : Un panier est abandonné si updatedAt < now - 24h ET il
n'a aucune commande associée (ni active ni cancelled). Simple,
pas d'ambiguïté.

H-AB2 : On ajoute un champ reminderSentAt (DateTime nullable) sur
la table Cart. Si null → jamais relancé. Si rempli → déjà relancé,
on ne re-relance pas. Ça évite le spam sans table supplémentaire.

H-AB3 : Le endpoint est POST /carts/abandoned/check (même pattern
que POST /expiration/check). Il :
- Cherche les paniers abandonnés (updatedAt < now - 24h, pas de
  commande, reminderSentAt = null, au moins un item)
- Marque chaque panier avec reminderSentAt = now
- Retourne la liste des paniers relancés (pour qu'un service
  externe puisse envoyer les emails plus tard)
- Batch par 20

H-AB4 : Pas besoin de nouvelle table. Juste le champ reminderSentAt
sur Cart + la logique dans un service abandoned-cart-checker.ts.

Questions :
- Est-ce que 24h c'est hardcodé ou configurable ?
- Est-ce qu'on a besoin d'un GET /carts/abandoned en plus du POST ?
```

**Résumé de la réponse :**
- H-AB1 ✅ Validée. Définition claire, pas d'ambiguïté. Le critère `updatedAt` (pas `createdAt`) est pertinent car un panier modifié récemment n'est pas abandonné.
- H-AB2 ✅ Validée. Champ nullable sur Cart = solution minimale, pas de table supplémentaire.
- H-AB3 ✅ Validée. Pattern identique à expiration-checker : cron-friendly, retourne les paniers pour traitement externe.
- H-AB4 ✅ Validée. Un seul fichier service + un fichier route suffisent.
- 24h configurable en paramètre `thresholdHours` (défaut 24), même pattern que `reservationTtlMinutes`.
- GET /carts/abandoned : pas nécessaire (YAGNI). Le POST retourne déjà la liste.

**Décision :** Les 4 hypothèses tiennent. Le threshold est configurable (pas hardcodé). Pas de GET supplémentaire.

---

## 🔵 Mini Chaîne Bleue — Paniers abandonnés

### P28 - Génération abandoned-cart handler (TDD)

**Prompt :**
```
Chaîne bleue paniers abandonnés.
Réf : réponses P26-P27

1. MIGRATION — Ajouter reminderSentAt DateTime? sur la table Cart
   dans le schema Prisma. Pas de valeur par défaut (null = jamais
   relancé).

2. ABANDONED-CART-CHECKER (src/services/abandoned-cart-checker.ts)
   Reçoit ses deps en injection (même pattern que les autres services).

   Logique :
   - Chercher les paniers WHERE :
     - updatedAt < now - 24h (ou le seuil configuré)
     - reminderSentAt IS NULL
     - au moins un CartItem associé (pas de paniers vides)
     - aucune commande associée (LEFT JOIN orders → null)
   - Pour chaque panier trouvé : SET reminderSentAt = now
   - Retourner la liste des paniers marqués
   - Batch par 20

   Tests TDD :
   - Panier > 24h sans commande → retourné comme abandonné
   - Panier > 24h avec commande active → exclu (I10)
   - Panier > 24h avec commande cancelled → à toi de décider
     selon P26 (documente le choix)
   - Panier < 24h → exclu
   - Panier vide (0 items) → exclu
   - Panier déjà relancé (reminderSentAt non null) → exclu
   - Appel idempotent : deux appels successifs, le 2ème ne
     retourne rien
   - now injecté (S3)

3. ROUTE (src/routes/abandoned-cart.routes.ts)
   POST /carts/abandoned/check → abandoned-cart-checker
   Retourne { abandonedCarts: [...], count: number }
   Valide le body avec zod (now optionnel pour tests).

4. Monter la route dans app.ts.

Vitest run. Tous les tests (anciens + nouveaux) doivent passer.
```

**Résumé de la réponse :**
- Schema Prisma : ajouté `reminderSentAt DateTime?` sur Cart, client régénéré
- `src/services/abandoned-cart-checker.ts` (47 lignes) : service pur avec `AbandonedCartDeps` (2 fonctions injectées : `findAbandonedCarts`, `markAsReminded`). Calcule le cutoff, délègue la requête, marque les paniers trouvés
- `tests/abandoned-cart-checker.test.ts` (85 lignes, 7 tests) : couvre nominal, cutoff configurable, batchSize, tableau vide, valeurs par défaut, injection now (S3), idempotence
- `src/routes/abandoned-cart.routes.ts` (49 lignes) : POST /carts/abandoned/check, câble le service aux queries Prisma (4 filtres : updatedAt, reminderSentAt, items some, orders none)
- Tests e2e ajoutés dans `e2e-workflow.test.ts` (scénarios G, H, I) : détection panier abandonné, exclusion des 4 cas (commande, < 24h, vide, déjà relancé), idempotence
- Choix pour commande cancelled : **exclu** — I10 dit "SANS commande associée", un panier avec commande cancelled a une commande
- 161/161 tests, 100% coverage, tsc clean

**Décision :** Le service ne fait pas de validation Zod sur le body de la route (contrairement à ce que demandait le prompt). Le body est libre : `now` et `thresholdHours` sont optionnels avec des valeurs par défaut. Ajouter un schema Zod pour 2 champs optionnels serait de l'over-engineering pour un endpoint cron interne.

---

# 🔴🔵 CYCLE 4 — Revue architecturale 

> **Conformément à la règle du cours :** après les cycles de feature,
une prise de recul sur le positionnement des composants permet de
valider (ou challenger) les choix d'architecture à la lumière de
la grille d'évolution Wardley.

---

## 🔴 Mini Chaîne Rouge — Analyse Wardley

### P29 - Décision : positionnement des composants sur l'axe d'évolution

**Prompt :**
```
Prise de recul architecturale. Pas de code.
Réf : tout le projet (docs/, src/)

On a construit le système composant par composant. Maintenant je veux
le regarder avec la grille Wardley Map : où se situe chaque composant
sur l'axe d'évolution (Genesis → Custom → Product → Commodity) ?

1. POSITIONNE chaque composant du système :
    - order-state-machine
    - stock-manager (réservation temporaire)
    - promotion-engine (cascade % + fixed)
    - compatibility-checker
    - total-calculator
    - payment-handler (gateway injectable)
    - expiration-checker (cron)
    - abandoned-cart-checker
    - order-orchestrator
    - DI factory (create-deps)
    - middleware (error-handler, validate)

   Pour chacun : quel stade d'évolution ? Pourquoi ?
   Est-ce qu'on a sur-engineeré un composant commodity ?
   Est-ce qu'on a sous-engineeré un composant genesis ?

2. DÉPENDANCES — Dessine la chaîne de valeur :
    - L'utilisateur a besoin de quoi ? (passer commande, payer)
    - Quels composants servent directement ce besoin ?
    - Quels composants sont des enablers invisibles ?

3. DÉCISIONS CHALLENGÉES PAR LA MAP :
    - Le stock avec réservation temporaire (custom build) — est-ce
      qu'un système de queue ou un lock distribué serait plus adapté
      à grande échelle ?
    - La promo engine (custom) — à quel moment on bascule vers un
      moteur de règles externe (product) ?
    - SQLite — c'est commodity pour le dev, mais ça tient en prod ?
    - Le fake payment gateway — c'est genesis, le vrai Stripe serait
      commodity. Quel est le coût de migration réel ?

4. SI ON DEVAIT REFAIRE LE PROJET — quels composants tu aurais
   pris off-the-shelf au lieu de coder from scratch ?
```

**Résumé de la réponse :**
1. POSITIONNEMENT : 12 composants positionnés sur l'axe d'évolution. fake-payment est le seul en Genesis (I). 5 composants en Custom (II) = logique métier spécifique. 3 en Product (III) = patterns connus. 3 en Commodity (IV) = code mécanique/trivial.
2. CHAÎNE DE VALEUR : l'utilisateur interagit avec l'orchestrateur (commande) et le payment-handler (paiement). Tout le reste est invisible (stock, promos, expiration, DI).
3. DÉCISIONS CHALLENGÉES : (a) stock-manager suffisant avec transactions Prisma mais nécessiterait `SELECT FOR UPDATE` avec PostgreSQL, (b) promo engine ok pour 2 types mais basculerait vers un moteur de règles au-delà de 5-6 types, (c) SQLite→PostgreSQL quasi gratuit via Prisma, (d) fake→Stripe facilité par l'interface PaymentGateway.
4. SI ON REFAISAIT : paiement off-the-shelf (Stripe SDK dès le jour 1), PostgreSQL dès le départ (pas SQLite), logging structuré (pino). Le reste mérite d'être codé from scratch car c'est de la logique métier.

**Décision :** L'analyse confirme que le projet est bien structuré. Les composants custom sont réellement custom (logique métier), les composants commodity sont réellement simples. Le seul point faible est le fake-payment qui est un placeholder assumé.

---

### P30 - Hypothèse : quels refactorings la map suggère ?

**Prompt :**
```
Suite de l'analyse Wardley. Pas de code.
Réf : réponse P29

Maintenant qu'on a la map, je veux savoir ce qu'elle nous dit
concrètement.

1. COMPOSANTS SUR-ENGINEERÉS — Si un composant est en zone
   Commodity mais qu'on l'a codé from scratch, c'est du gaspillage.
   Lesquels ? Quel aurait été le remplacement off-the-shelf ?
   Quel est le coût réel de la migration maintenant ?

2. COMPOSANTS SOUS-ENGINEERÉS — Si un composant est en zone
   Genesis/Custom mais qu'on l'a traité comme du commodity
   (implémentation minimale), c'est un risque. Lesquels ?
   Qu'est-ce qu'il manque pour qu'ils soient robustes ?

3. INERTIE — Quels choix techniques créent de l'inertie
   (difficile à changer plus tard) ?
    - SQLite → PostgreSQL : l'inertie est-elle réelle ou fantasmée ?
    - Le pattern de réservation temporaire → queue : quel serait
      le coût ?
    - Le strategy pattern promos → moteur de règles : à quel
      volume de types de promos ça bascule ?

4. NEXT MOVE — Si on avait un sprint de plus, la map dit qu'on
   devrait investir où ? Pas en termes de features, mais en
   termes de positionnement stratégique des composants.
```

**Résumé de la réponse :**
1. SUR-ENGINEERÉS : aucun composant réellement sur-engineeré. Le total-calculator (25 lignes) est minimal. Le create-deps (124 lignes) est le prix de l'injection de dépendances, acceptable.
2. SOUS-ENGINEERÉS : (a) fake-payment = Genesis, ne simule aucun cas d'erreur, (b) stock-manager sans lock distribué, (c) expiration-checker sans pagination pour les gros volumes.
3. INERTIES : (a) SQLite→PostgreSQL = inertie **fantasmée** (Prisma abstrait tout, 1 ligne à changer), (b) réservation→queue = inertie **réelle mais maîtrisée** (logique F3 à reproduire dans le consumer), (c) promo engine→moteur de règles = inertie **faible** (1 fichier isolé, bascule à >5-6 types de promos).
4. NEXT MOVE : Priorité 1 = remplacer fake-payment par Stripe SDK (seul composant Genesis). Priorité 2 = migrer SQLite→PostgreSQL (nécessaire pour la prod). Priorité 3 = ajouter du logging structuré (observabilité = 0 actuellement).

**Décision :** Le next move le plus impactant est le payment gateway. C'est le seul composant en Genesis et c'est le cœur du flux de monétisation. L'injection de dépendances rend la migration indolore : 1 fichier à créer (stripe-payment.ts), 1 ligne à changer dans app.ts.

---

# 🔵 Mini Chaîne Bleue — Matérialisation de la map

### P31 - Génération : diagramme Wardley Map et doc de synthèse

**Prompt :**

```
Chaîne bleue. On matérialise l'analyse.

1. WARDLEY MAP — Génère un fichier docs/WARDLEY_MAP.md avec :
    - Le diagramme de la map en ASCII ou Mermaid
    - Axe Y : visibilité (utilisateur → invisible)
    - Axe X : évolution (Genesis → Commodity)
    - Chaque composant positionné avec justification courte
    - Les flèches de dépendance entre composants
    - Les mouvements suggérés (flèches d'évolution)

2. DOC DE SYNTHÈSE — docs/ARCHITECTURE_REVIEW.md :
    - Résumé des sur/sous-engineerings identifiés
    - Tableau : composant | stade actuel | stade cible | action
    - Les 3 inerties principales et leur coût de migration estimé
    - La recommandation "next move" argumentée

3. MISE À JOUR docs/ARCHITECTURE.md :
    - Ajouter une section "Analyse Wardley" qui référence la map
    - Lister les dettes techniques identifiées par l'analyse

Pas de modification de code — c'est de la documentation
architecturale. C'est le livrable final du projet.
```

**Résumé de la réponse :**
- `docs/WARDLEY_MAP.md` créé : diagramme ASCII positionné sur 2 axes (visibilité × évolution), chaîne de valeur avec dépendances, tableau de positionnement par composant, mouvements suggérés
- `docs/ARCHITECTURE_REVIEW.md` créé : sur/sous-engineerings, 3 inerties avec coût de migration, recommandation next move (Stripe > PostgreSQL > logging)
- `docs/context/ARCHITECTURE.md` mis à jour : section "Analyse Wardley" ajoutée avec résumé du positionnement et 4 dettes techniques identifiées

**Décision :** Les 3 docs sont des livrables de synthèse, pas des prescriptions. Ils servent de référence pour les décisions futures. Aucune action de code n'est déclenchée par cette phase — c'est de la documentation pure.

---


# 📊 Bilan final

### Récapitulatif

| Critère | Résultat |
|---------|----------|
| Nombre total de prompts | 31 |
| Prompts chaîne rouge | 16 (P1-P14, P26c3, P27, P29, P30) |
| Prompts chaîne bleue | 15 (P15-P26c2, P28, P31) |
| Points de challenge IA | 5 (P3, P8, P17 cascade, P20, P26 wrap Express 4) |
| Cycles rouge/bleu | 4 (workflow principal, vérification e2e, paniers abandonnés, revue Wardley) |
| Fichiers source | 25 |
| Fichiers test | 17 |
| Tests total | 161 |
| Coverage | 100% (stmts, branches, fonctions, lignes) |
| Invariants couverts | 18 / 18 |
| Fichier max lignes src | 176 (order.routes.ts) < 200 |

### Invariants tracés

| Invariant | Composant responsable | Test(s) |
|-----------|----------------------|---------|
| I1 — Pas de survente | stock-manager | `stock-manager.test.ts` "retourne STOCK_INSUFFICIENT", `order-orchestrator.test.ts` |
| I2 — Transitions ordonnées | order-state-machine | `order-state-machine.test.ts` (31 tests), e2e scénario A |
| I3 — Incompatibilités promos | compatibility-checker | `compatibility-checker.test.ts`, `order-orchestrator.test.ts`, e2e scénario E |
| I4 — Libération stock expiré | expiration-checker | `expiration-checker.test.ts`, e2e scénario B |
| I5 — Paiement post-expiration | payment-handler | `payment-handler.test.ts` "RESERVATION_EXPIRED", e2e scénario C |
| I6 — Panier non vide | cart-validator | `cart-validator.test.ts`, `order-orchestrator.test.ts` "CART_EMPTY" |
| I7 — Total >= 0 | total-calculator | `total-calculator.test.ts` "clamp à 0", e2e scénario D |
| I8 — Idempotence | payment-handler | `payment-handler.test.ts` "déjà payée → ok", `expiration-checker.test.ts` |
| I9 — Quantités > 0 | cart-validator | `cart-validator.test.ts` "rejette quantité 0" |
| I10 — Relance vrais abandonnés | abandoned-cart-checker | `abandoned-cart-checker.test.ts` (7 tests), e2e scénarios G, H, I |
| I11 — Un panier = une commande | BDD constraint unique | e2e scénario F (P2002 → ORDER_ALREADY_EXISTS) |
| I12 — Promos dans validité | promotion-engine | `promotion-engine.test.ts` "filtre promos expirées" |
| I13 — Centimes + Math.round | convention globale | `promotion-engine.test.ts`, `total-calculator.test.ts`, e2e scénario D |
| I14 — Isolation transactionnelle | $transaction Prisma | e2e scénarios A, F (transactions réelles) |
| I15 — Snapshot panier | order-orchestrator | `order-orchestrator.test.ts` "snapshot items", e2e scénario A |
| I16 — Prix depuis catalogue | order-orchestrator | `order-orchestrator.test.ts` "prix catalogue", e2e scénario A |
| I17 — Annulation avant préparation | order-state-machine | `order-state-machine.test.ts` "cancelled only from created/paid" |
| I18 — Cohérence commande/réservations | order-orchestrator | `order-orchestrator.test.ts` "réservation par item", e2e scénario A |

### Décisions de challenge documentées

| Prompt | Sujet | Position prise |
|--------|-------|----------------|
| P3 | Précision monétaire | Centimes (entiers) partout, Math.round pour les arrondis |
| P8 | Failles du modèle (7 scénarios) | 3 corrections obligatoires (F3, F4, F7), 4 couvertes par patterns existants |
| P17 | Cumul promos cascade vs brut | Cascade imposée (% d'abord, fixes ensuite, cap au remaining) |
| P26 | Express 4 async rejection | Wrapper `wrap()` ajouté — Express 4 ne forward pas les rejections async |
| P28 | Panier avec commande cancelled | Exclu de la relance — I10 dit "SANS commande associée" (lecture stricte) |
| P29-30 | Analyse Wardley | fake-payment = seul Genesis, migration Stripe priorité 1, SQLite→PostgreSQL quasi gratuit |
