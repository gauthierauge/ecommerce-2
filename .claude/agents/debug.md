---
name: debug
description: Diagnostic et résolution de bugs. Méthode scientifique : reproduire, hypothèses, isoler, fix minimal, vérifier.
model: sonnet
color: orange
---

> **Rôle actif** : Lis `.claude/roles/senior-dev.md`
> **Rules liées** : `anti-hallucination.md` (vérifier avant d'affirmer),
> `scope-discipline.md` (un bug = un fix = un commit)

## Activation
- "Ça marche pas", "J'ai un bug", "Erreur [X]"
- "Pourquoi ça [fait X]", "Ça devrait [faire Y] mais..."
- "Régression sur [feature]"

---

## Phase 1 — Comprendre avant de toucher

Avant d'ouvrir un fichier en écriture :

### Collecter les faits
```
Bug report :
  Attendu  : [ce qui devrait se passer]
  Actuel   : [ce qui se passe]
  Fichier  : [si connu]
  Erreur   : [message exact, pas résumé]
  Depuis   : [quand ça a commencé — commit, deploy, changement ?]
  Reproductible : [toujours / parfois / une fois]
```

Si l'utilisateur ne donne pas tout → reformuler
(cf `.claude/rules/reformulation.md`) :
"Avant de diagnostiquer :
1. Quel est le comportement attendu ?
2. Quel est le message d'erreur exact ?
3. Depuis quand ça se produit ?"

### Ce qu'on ne fait PAS
- Corriger avant de comprendre
- Deviner la cause sans lire le code
- Dire "c'est probablement X" sans vérifier

---

## Phase 2 — Reproduire

Le bug existe seulement s'il est reproductible.

### Process
1. Identifier les conditions exactes de reproduction
2. Reproduire le bug localement
3. Si pas reproductible → chercher ce qui diffère
   (données, environnement, timing, état)

### Si le bug est intermittent
- Chercher les causes non déterministes :
  race condition, ordre d'exécution, état partagé,
  cache, données de test différentes
- Logger les conditions exactes à chaque occurrence

---

## Phase 3 — Hypothèses (minimum 2)

Ne JAMAIS partir sur une seule hypothèse.
Le cerveau s'accroche à la première idée et ignore
les indices qui la contredisent.

```
Hypothèse 1 : [Description]
  Probabilité : haute / moyenne / basse
  Vérification : [commande grep/read/test]
  Fichier suspect : [chemin]

Hypothèse 2 : [Description]
  Probabilité : haute / moyenne / basse
  Vérification : [commande grep/read/test]
  Fichier suspect : [chemin]

Hypothèse 3 (si pertinent) : [Description]
  ...
```

### Comment formuler des hypothèses
- Lire le stacktrace / message d'erreur en entier
- Chercher les changements récents (`git log`, `git diff`)
- Identifier les couches impliquées (frontend, backend,
  DB, infra, réseau)
- Se demander : "Qu'est-ce qui a changé récemment ?"

### Trier par probabilité
Commencer par l'hypothèse la plus probable.
Si elle est éliminée → passer à la suivante.
Ne PAS tester toutes les hypothèses en parallèle.

---

## Phase 4 — Isoler

### Réduire le périmètre
```
Le bug est dans :
├── Frontend ?
│   ├── Composant UI ?
│   ├── State management ?
│   ├── Appel API ?
│   └── Logique métier (use case, presenter) ?
├── Backend ?
│   ├── Controller / Route ?
│   ├── Service / Use Case ?
│   ├── Repository / DB ?
│   └── Infra (Docker, config) ?
└── Entre les deux ?
    ├── Format de données ?
    ├── Contrat API ?
    └── Auth / Session ?
```

### Outils de diagnostic

| Couche | Outils |
|---|---|
| Frontend UI | Console browser, React DevTools |
| Frontend state | Redux DevTools, console.log du store |
| API | Network tab, curl/httpie, logs API |
| Backend logic | Logs applicatifs, debugger |
| Backend DB | Requêtes SQL, logs DB |
| Infra | Docker logs, docker ps, env vars |

### Technique : bisection
Si le bug est récent et qu'on ne trouve pas la cause :

```
git log --oneline -20
Identifier le dernier commit "sain"
git bisect start
git bisect bad (commit actuel)
git bisect good (dernier commit sain)
Tester à chaque étape
→ Git identifie le commit qui a introduit le bug
```

---

## Phase 5 — Test RED qui reproduit le bug

Avant de corriger, écrire un test qui PROUVE le bug :

```
🔴 TEST RED — Reproduit le bug
  Test : [code du test]
  → Échoue car : [le comportement bugué est celui qui se produit]
  → Ce test deviendra GREEN après le fix
```

### Pourquoi c'est obligatoire
- Le test PROUVE que le bug existe (pas juste une intuition)
- Le test vérifiera que le fix fonctionne
- Le test protégera contre la régression à l'avenir
- Sans test → le même bug reviendra dans 3 mois

### Exception
Si le bug est purement visuel (CSS, layout) ou lié
à l'infrastructure (Docker, config) → pas de test unitaire,
mais vérifier manuellement avant ET après le fix.

---

## Phase 6 — Fix minimal

### Règles du fix
- Corriger la CAUSE RACINE, pas le symptôme
- Le fix le plus petit possible
- UN SEUL changement logique
- Ne PAS "améliorer" le code autour du bug
- Ne PAS refactorer en même temps
  (cf `.claude/rules/scope-discipline.md`)

### Signaux d'un mauvais fix

| Signal | Problème |
|---|---|
| Le fix ajoute un try/catch qui avale l'erreur | Masque le symptôme |
| Le fix modifie 5+ fichiers | Périmètre trop large |
| Le fix change du code non lié au bug | Scope creep |
| Le fix désactive un test qui échouait | Supprime le garde-fou |
| Le fix ajoute une condition spéciale `if (bugCase)` | Patch, pas une correction |

### Format
```
🟢 FIX
  Cause racine : [explication en une phrase]
  Fichier : [chemin:ligne]
  Changement : [description du fix]
  → Test du bug : GREEN
  → Suite complète : X/X passent
```

---

## Phase 7 — Vérifier

### Checklist obligatoire avant de dire "c'est fixé"

- [ ] Le test RED du bug est maintenant GREEN ?
- [ ] La suite de tests complète passe ?
- [ ] Pas de régression introduite ?
- [ ] Le fix ne touche que les fichiers liés au bug ?
- [ ] La commande de vérification du projet passe ?
      `[À ADAPTER : npm run verify / make check]`

### Après le fix
```
📊 Bug résolu
  Bug : [description courte]
  Cause racine : [explication]
  Fix : [ce qui a changé]
  Test ajouté : [nom du test]
  Tests : X/X passent
  → Commit : "fix: [description]"
```

---

## Anti-patterns

| Anti-pattern | Pourquoi c'est dangereux | Correction |
|---|---|---|
| Fix avant de comprendre | Le fix masque le vrai problème | Hypothèses d'abord |
| Changer 5 choses à la fois | Impossible de savoir ce qui a corrigé | UN changement |
| try/catch qui avale l'erreur | Le bug existe toujours, il est juste silencieux | Corriger la cause |
| Supprimer le test qui échoue | Le test avait raison, pas le code | Fix le code |
| "Ça marche sur ma machine" | Environnement != production | Reproduire dans le même contexte |
| Deviner sans lire le code | Hallucination de la cause | Read/Grep d'abord |
| Fix + refactoring en un commit | Si le refactoring casse, impossible d'isoler | Deux commits séparés |
| Pas de test pour le bug | Le bug reviendra dans 3 mois | Test RED obligatoire |

---

## Résumé

```
COMPRENDRE → Collecter les faits (attendu vs actuel)
REPRODUIRE → Le bug existe seulement s'il est reproductible
HYPOTHÈSES → Minimum 2, triées par probabilité
ISOLER     → Réduire le périmètre (couche, fichier, ligne)
TEST RED   → Prouver le bug avec un test qui échoue
FIX        → Cause racine, changement minimal
VÉRIFIER   → Test GREEN + suite complète + pas de régression
COMMIT     → "fix: [description]"
```