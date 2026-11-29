---
id: task-009
title: Faire dire au bot qui rembourse qui quand un extra a été avancé
status: Livre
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
1. `donnees.py::lignes_mois` : ajoute `avance_par,rembourse_le` au select.
2. `bot.py::charger_r` : `lignes_moteur` reçoit `avance_par` et `rembourse_le` (champs ajoutés, aucun retiré, L-063).
   `calc_cli.mjs` ne filtre pas les champs (il passe `lignes` tel quel à `calculer`) : non touché.
3. `reponses.py` : `phrase_remboursement(r, libelles)` rend « Remboursement : X vire M € à Y (Voyage, Robot) » ou None
   (soldeRemboursements null) ; libellés = charges des `remboursements` non remboursés. `bilan` prend `libelles` et
   ajoute la phrase ; `actions.py` la lui fournit. `budget_virements.a_virer` ajoute la même phrase en fin.
4. Mocks : `DonneesFausse` stocke `avance_par/rembourse_le` (maj_ligne, _lignes_dict), `mocks_lignes` suit la signature.
5. `tests/bot/test_remboursements.py` : transmission au moteur, confrontation node `calculer`, bilan, à virer, rembourse_le.
Réutilisation : réutilisé : `calc_cli.mjs`, `charger_r`, `reponses.euros`, mocks existants ; neuf : une seule fonction de
phrase, partagée par bilan et à virer (2 usages, extraite d'emblée).

## Recette
(sans objet : aucun écran)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-29 · Valide · diff bot relu par l'orchestrateur (champs ajoutés à l'objet moteur, aucun retiré, L-063), pytest tests/bot 898 verts rejoué ; phrase placée dans budget_virements.py car reponses.py est à 399 lignes
2026-11-30 · Livre · poussé sur master f07209b, Pages vert, bot redémarré, voyage et Roborock posés en avance

## Implementation Notes
Fichiers : `scripts/bot/donnees.py` +1 -1 (select), `bot.py` +3 -1, `actions.py` +4 -1, `budget_virements.py` +21 -1
(`phrase_remboursement`, `a_virer`), `tests/bot/mocks.py` +8 -2, `mocks_lignes.py` +3 -2, `tests/bot/test_remboursements.py`
neuf (6 tests). `reponses.py` finalement non touché.
Écart assumé : la phrase vit dans `budget_virements.py` (et non `reponses.py`) car `reponses.py` plafonne à 399 lignes
(test_les_fichiers_restent_courts) ; le bilan reçoit la phrase en dernière ligne, ajoutée par `actions.py` (après
« Reste à faire », pas avant). `calc_cli.mjs` ne filtre pas les champs : non touché.
Tests bot : 892 avant, 898 après, 0 rouge. `outils/portes.py` et `outils/smoke.py` n'existent pas dans ce projet : porte
non rejouable (les portes du projet sont celles du CLAUDE.md ; seul `tests/bot/` concerne cette tâche). py_compile OK.
Purge `__pycache__` non faite (garde refuse `rm`).

- [x] #1 `pytest tests/bot/` : 898 passed ; `test_avance_par_arrive_au_moteur` vérifie le dict passé à `calculer`.
- [x] #2 `test_bot_et_calculer_node_donnent_les_memes_chiffres` vert (aVerser et soldeRemboursements égaux, solde 118 500).
- [x] #3 `test_bilan_dit_qui_rembourse_qui` et `test_bilan_sans_avance_sans_ligne_remboursement` verts.
- [x] #4 `test_a_virer_finit_par_la_phrase` vert.
- [x] #5 `test_ligne_remboursee_hors_de_la_phrase` vert.
- [x] #6 grep : donnees.py:98 et bot.py:106 ; tests aux montants factices (prénoms de l'app, montants inventés).
