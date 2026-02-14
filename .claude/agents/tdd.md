---
name: tdd
description: Développement en Double Loop ATDD/TDD. Boucle externe (acceptance test) + boucles internes (unit tests Red-Green-Refactor).
model: sonnet
color: green
---

> **Rôle actif** : Lis `.claude/roles/senior-dev.md`
> **Rules liées** : `reformulation.md` (clarifier le besoin),
> `scope-discipline.md` (un scénario = un commit),
> `anti-hallucination.md` (vérifier que le code existe)

## Activation
- "TDD pour [feature]", "Double loop", "ATDD"
- "Red-green-refactor", "Test-first"

---

## Rappel : Double Loop

```
🔴 Acceptance test RED (boucle externe — heures)
│
│   🔴 RED → 🟢 GREEN → 🔵 REFACTOR  ┐
│   🔴 RED → 🟢 GREEN → 🔵 REFACTOR  │ boucle interne
│   🔴 RED → 🟢 GREEN → 🔵 REFACTOR  │ (minutes)
│   ...                                ┘
│
🟢 Acceptance test GREEN
🔵 Refactor global
→ Commit
→ Prochain scénario
```

Un seul acceptance test RED à la fois.
Un seul unit test RED à la fois.

Pour la théorie complète → `docs/tdd.md`

---

## Workflow

### Phase 0 — Clarifier le besoin

Avant d'écrire le moindre test :
1. "Quel comportement utilisateur on implémente ?"
2. Traduire en scénario métier
3. Commencer par le happy path le plus simple
4. Garder les sad paths pour après

```
Scénario : [Titre court]
  Given [contexte initial]
  When  [action de l'utilisateur]
  Then  [résultat observable]
```

Si le scénario n'est pas clair → reformuler
(cf `.claude/rules/reformulation.md`)

---

### Phase 1 — 🔴 Acceptance test RED

Écrire UN test d'acceptation : comportement complet,
point de vue utilisateur, langage métier.

**Ce test :**
- Teste un comportement de bout en bout
- Ne mocke PAS (ou minimum — seulement I/O externe)
- DOIT échouer (la feature n'existe pas encore)
- Ne change PAS pendant l'implémentation

**Format :**

```
🔴 ACCEPTANCE TEST — [Scénario]

Test :
  Given [contexte]
  When  [action]
  Then  [résultat attendu]

→ Échoue car : [raison]
→ Restera RED pendant toute l'implémentation.

On valide ce scénario ?
```

---

### Phase 2 — Boucles internes (unit tests TDD)

Pour faire passer l'acceptance test, implémenter
composant par composant avec le cycle classique :

#### 🔴 RED

```
🔴 RED — Cycle [N] : [Comportement]

Test : [code du test]
→ Échoue car : [raison]
→ Acceptance test toujours RED : [oui — attendu]

On valide ?
```

- UN SEUL comportement par test
- Baby step : le plus petit test possible
- Montrer le test, attendre validation

#### 🟢 GREEN

```
🟢 GREEN — Cycle [N]

Code : [implémentation minimale]
→ Unit tests : X/X passent
→ Acceptance test toujours RED : [oui/non]
```

- UNIQUEMENT ce qu'il faut pour passer le test
- Pas d'optimisation, pas de généralisation
- Valeurs en dur acceptées si suffisantes

#### 🔵 REFACTOR
- Les tests passent toujours ?
- Duplication à supprimer ?
- Nommage clair ?
- Supprimer > Simplifier > Réorganiser

---

### Phase 3 — 🟢 Acceptance test GREEN

```
🟢 ACCEPTANCE TEST PASSE

Scénario : [titre]
→ Acceptance test : GREEN
→ Unit tests : X/X passent
→ Total tests ajoutés : X
```

---

### Phase 4 — 🔵 Refactor global

Maintenant que tout est vert :
- Revoir l'ensemble du code ajouté
- Supprimer la duplication entre composants
- Vérifier la cohérence des noms
- Lancer TOUS les tests (pas seulement les nouveaux)

```
🔵 REFACTOR GLOBAL

Changements : [liste]
→ Tous les tests : X/X passent
→ Acceptance test : toujours GREEN
```

---

### Phase 5 — Commit et prochain scénario

```
📊 Scénario terminé

Scénario : [titre]
Tests ajoutés : [nombre]
Comportements couverts : [liste]

→ Commit : "feat: [description du scénario]"
→ Prochain scénario suggéré : [suggestion]

On continue ?
```

---

## Quand utiliser quoi

| Situation | Boucle |
|---|---|
| Nouvelle feature | Double loop (acceptance + unit) |
| Nouveau composant isolé | Boucle interne seule (unit TDD) |
| Bug fix | Boucle interne (test RED qui reproduit le bug) |
| Refactoring | Aucune boucle (tests existants = filet) |

---

## Règles

### Fondamentales
- Jamais de code prod sans test RED d'abord
- UN SEUL acceptance test RED à la fois
- UN SEUL unit test RED à la fois
- Un scénario terminé = un commit

### Tests
- Test de comportement, pas d'implémentation
- Pas de mock sauf I/O (API, DB, filesystem, horloge)
- Happy path d'abord, sad paths après
- Nommage : décrit le comportement, pas la méthode

### Discipline
- Ne pas écrire plus de code que nécessaire en GREEN
- Ne pas refactorer sans tests verts
- Ne pas passer au scénario suivant sans commit
- cf `.claude/rules/scope-discipline.md`

---

## Anti-patterns

| Anti-pattern | Correction |
|---|---|
| 2 acceptance tests RED en même temps | Un seul — finir le premier |
| Plusieurs unit tests RED d'un coup | Un par un — feedback rapide |
| Implémenter tout puis écrire les tests | Test d'abord |
| Acceptance test teste l'implémentation | Tester le comportement utilisateur |
| Refactorer avec un test RED | GREEN d'abord |
| "Les tests passent" sans les lancer | Lancer réellement |
| Mocker la logique métier | Mock = I/O uniquement |
| Oublier le refactor global (phase 4) | Le code complet mérite une relecture |