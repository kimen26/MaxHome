---
id: task-009
title: Faire dire au bot qui rembourse qui quand un extra a été avancé
status: Todo
assignee: [executant]
labels: [budget, bot]
priority: medium
dependencies: [task-007]
created_date: '2026-11-29'
---

## Description
Suite de task-007 (moteur : une ligne avec `avance_par` sort des virements au commun ; `calculer` rend `remboursements`
et `soldeRemboursements`). Le bot appelle le même moteur par `calc_cli.mjs` (L-063) mais ne lui passe aujourd'hui que
`montant_centimes, regle, financement` : une avance y serait comptée comme une charge normale, donc « X verse » faux.

Ce qui est demandé :
- `donnees.py` lit `avance_par, rembourse_le` des lignes du mois ; `bot.py` les passe au moteur ;
- le bilan du bot ajoute, s'il reste un remboursement dû : « Remboursement : Yann vire 1 185,00 € à Claudia (Voyage,
  Robot) » ; rien si `soldeRemboursements` est null ;
- la réponse « à virer » (`budget_virements.a_virer`) ajoute la même phrase en fin.

Hors sujet : déclarer une avance ou cocher le remboursement par le bot (l'écran le fait, task-008), la règle par défaut
des extras (déjà 50/50 depuis le 2026-11-29).

## Acceptance Criteria
- [ ] #1 `python -m pytest -q tests/bot/` vert, dont un test neuf : une ligne mockée `avance_par: "Claudia"` arrive au
      moteur avec ce champ (le dict passé à `calc_cli` le contient).
- [ ] #2 `python -m pytest -q tests/bot/test_remboursements.py` vert, test de confrontation (L-014, invariant 7) : pour les mêmes lignes factices avec deux avances croisées, `aVerser`
      et `soldeRemboursements` rendus par le bot (via `calc_cli.mjs`) égalent ceux de `calculer` appelé en node.
- [ ] #3 `python -m pytest -q tests/bot/test_remboursements.py` vert : le bilan contient « Remboursement : Yann vire 1 185,00 € à Claudia » et les libellés des lignes dues ;
      sans avance due, aucune ligne « Remboursement ».
- [ ] #4 `python -m pytest -q tests/bot/test_remboursements.py` vert : la réponse « à virer » finit par la même phrase quand un remboursement est dû.
- [ ] #5 `python -m pytest -q tests/bot/test_remboursements.py` vert : une ligne avec `rembourse_le` non nul n'apparaît plus dans la phrase.
- [ ] #6 `grep -n "avance_par" scripts/bot/donnees.py scripts/bot/bot.py` rend au moins 2 lignes ; aucun montant réel
      dans les tests (`git diff` des tests relu).

## Périmètre
- Autorisés :
  - `scripts/bot/donnees.py`
  - `scripts/bot/bot.py`
  - `scripts/bot/reponses.py`
  - `scripts/bot/actions.py`
  - `scripts/bot/budget_virements.py`
  - `tests/bot/test_remboursements.py` (neuf)
  - `tests/bot/mocks.py`
  - `tests/bot/mocks_lignes.py`
- Interdits : `frontend/` (moteur figé par task-007), `scripts/bot/calc_cli.mjs` sauf s'il filtre les champs des lignes
  (le dire dans le plan avant de le toucher)
- Lane : bot

## Pièges connus
- L-063 : le bot passe par `calc_cli.mjs` avec des lignes OBJET ; il aplatissait `regle` et le moteur comptait faux. On
  ajoute des champs à l'objet, on n'en retire aucun.
- L-014 / invariant 7 : une règle qui vit en JS et en Python se teste par confrontation, pas deux fois séparément.
- Invariant 1 : données factices seulement dans les tests.
- Invariant 4 : centimes entiers ; `euros()` du bot pour l'affichage.

## Implementation Plan
(écrit par l'exécutant AVANT de coder)

## Recette
(sans objet : aucun écran)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)

## Implementation Notes
(écrit par l'exécutant en rendant)
