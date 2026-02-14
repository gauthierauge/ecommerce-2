# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projet

Système de gestion de commandes e-commerce en **TypeScript pur** (domaine uniquement, sans framework web ni base de données). Développé avec la méthodologie **Wardley Map** (Chaîne Rouge / Chaîne Bleue).

## Référence obligatoire

Avant chaque réponse, lis `.claude/rules/README.md` — ce sont les règles absolues du projet. Elles priment sur tout. Chaque réponse doit commencer par « J'ai lu les règles ».

## Organisation `.claude/`

La configuration de l'agent est dans `.claude/` — c'est la source de vérité :

### Rules (`.claude/rules/`)
9 fichiers de règles non négociables. Lire `README.md` pour l'index complet.
- `red-chain.md` — Chaîne rouge : zéro code, proposer sans décider
- `blue-chain.md` — Chaîne bleue : ne corriger rien sans accord explicite
- `code-constraints.md` — Taille fichiers, patterns obligatoires/interdits, coverage, TDD
- `TDD.md` — Cycle Red/Green/Refactor strict
- `minimum-prompts.md` — Minimum 2 prompts par phase, grille par taille de feature
- `prompt-structure.md` — Format 4 blocs obligatoire
- `chain-of-thought.md` — Montrer le raisonnement
- `pros-cons.md` — Comparer avant de recommander
- `reformulation.md` — Reformuler si prompt vague

### Agents (`.claude/agents/`)
6 agents spécialisés, chacun avec son workflow et ses règles :
- `architect.md` — Décisions d'architecture, comparaison d'options, ADR (ne code PAS)
- `tdd.md` — Double Loop ATDD/TDD : acceptance test RED → unit tests Red/Green/Refactor → acceptance GREEN
- `code-review.md` — Review structurée en lecture seule (ne modifie RIEN), rapport avec sévérités 🔴🟡🟢ℹ️
- `debug.md` — Diagnostic scientifique : reproduire → hypothèses (min 2) → isoler → test RED → fix minimal → vérifier
- `pair-programming.md` — IA = navigator, utilisateur = driver. Cadrage → guidage étape par étape → review continue
- `mentor.md` — Explication pédagogique : problème → analogie → dans le projet → piège

### Rôles (`.claude/roles/`)
4 rôles qui définissent le comportement de l'agent :
- `senior-dev.md` — Rôle par défaut. Standards : TDD, nommage, fichiers < 200 lignes, fonctions < 30 lignes
- `architect.md` — Conçoit, ne code pas. Minimum 2 options comparées, format ADR
- `code-reviewer.md` — Relit comme s'il maintenait le code à 3h du matin. Grille de review complète
- `mentor.md` — Pédagogie : une idée à la fois, concret avant abstrait, questions socratiques

### Commandes (`.claude/commands/`)
- `/status` — Phase en cours, prompts écrits, livrables produits, contraintes respectées, prochaine étape
- `/next` — Vérifie les conditions de passage, refuse si pas rempli, annonce la phase suivante

## Commandes build/test

```bash
npm install                        # Installer les dépendances
npm test                           # Tous les tests (vitest run)
npm run test:watch                 # Mode watch interactif
npm run test:coverage              # Tests + rapport de couverture
npx tsc                            # Vérification de types / compilation
npx vitest run tests/foo.test.ts   # Un seul fichier de test
```

## Stack

- **TypeScript** strict (ES2022, ESNext modules)
- **Vitest** avec coverage v8
- Zéro dépendance runtime — devDependencies uniquement : `typescript`, `vitest`, `@vitest/coverage-v8`
- Domaine pur : pas de Express, React, API HTTP, ni base de données

## Patterns obligatoires

Détails complets dans `.claude/rules/code-constraints.md`.

- **`Result<T, E>`** — `ok(value)` / `err(error)`, jamais de `throw` dans la logique métier
- **Injection de dépendances** — les deps passées en paramètre, jamais d'import direct entre composants
- **Fonctions pures** — même entrée → même sortie, pas d'état global mutable
- **Immutabilité** — ne jamais modifier un objet reçu, retourner un nouvel objet
- **Machine à états déclarative** — `Record<State, State[]>`
- **Injection du temps** — jamais `new Date()` en dur, injecter `now` en paramètre

### Patterns interdits
`throw` en logique métier | `any` | `console.log` dans `src/` | singleton/état global | `new Date()` en dur | fichiers fourre-tout (`utils.ts`, `helpers.ts`)

## Contraintes

- Aucun fichier > 200 lignes (alerte à 150, proposer découpage à 180)
- Coverage > 95% (objectif : 99%+)
- Un composant = un fichier `src/` + un fichier `tests/`
- Les orchestrateurs ne contiennent AUCUNE logique métier
- Montants en centimes (entiers) partout — pas de flottants pour les prix

## Méthodologie — Chaîne Rouge puis Chaîne Bleue

Détails complets dans `.claude/rules/red-chain.md` et `.claude/rules/blue-chain.md`.

### Règle absolue : pas de code avant la phase 7

Phases 1-6 (Chaîne Rouge) = réflexion uniquement. ZÉRO fichier dans `src/` ou `tests/`.

### Séquence des 10 phases

| # | Phase | Chaîne | Livrable |
|---|-------|--------|----------|
| 1 | Décision | 🔴 Rouge | `docs/INVARIANTS.md` |
| 2 | Hypothèse | 🔴 Rouge | Hypothèses validées/invalidées |
| 3 | Exploration | 🔴 Rouge | Comparaison d'architectures |
| 4 | Conversation | 🔴 Rouge | Cas limites identifiés |
| 5 | Moldable | 🔴 Rouge | Dry runs avec chiffres concrets |
| 6 | Modèle | 🔴 Rouge | `docs/ARCHITECTURE.md` |
| 7 | Génération | 🔵 Bleu | Composants dans `src/` (TDD) |
| 8 | Specific Coding | 🔵 Bleu | Décisions implicites analysées |
| 9 | Composable | 🔵 Bleu | Vérification indépendance |
| 10 | System | 🔵 Bleu | Orchestrateur + tests e2e |

### Règles d'exécution
- Ne jamais passer à la phase suivante sans validation explicite de l'utilisateur
- Après chaque échange, mettre à jour `prompts/PROMPTS.md` (voir template dans `docs/templates/PROMPTS_TEMPLATE.md`)
- Chaque nouvelle feature = un nouveau cycle rouge/bleu complet
- Minimum de prompts par taille de feature : voir `.claude/rules/minimum-prompts.md`
- Terminer chaque réponse par "À toi : que gardes-tu, modifies-tu, rejettes-tu ?"

## Journal des prompts

Template complet avec prompts pré-rédigés dans `docs/templates/PROMPTS_TEMPLATE.md`.

Format par prompt :
```
### P[N] - [titre court]
**Prompt :** > [prompt exact envoyé]
**Résumé de la réponse :** [2-3 lignes]
**Décision :** [gardé, modifié, rejeté et pourquoi]
```

Le champ **Décision** doit montrer un esprit critique. Ne jamais écrire "J'ai tout gardé".

## Architecture cible

Code source dans `src/` organisé par domaine métier :
- `src/types.ts` — Types, interfaces, `Result<T,E>`, erreurs typées
- `src/order/` — Workflow commande : orchestrateur, machine à états, validation panier, paiement, paniers abandonnés
- `src/stock/` — Réservation par tokens, expiration/libération
- `src/pricing/` — Moteur de promos (cascade), vérification compatibilité, calcul total
- `src/refund/` — Annulation partielle, modification de quantité, calcul remboursement

Tests dans `tests/` : un fichier par composant + `e2e-workflow.test.ts` pour les scénarios d'intégration.