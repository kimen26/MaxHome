---
id: task-008
title: Dire à l'écran qui a avancé un extra et qui rembourse qui
status: Todo
assignee: [executant]
labels: [budget, ecran]
priority: high
dependencies: [task-007]
created_date: '2026-11-29'
---

## Description
Suite de task-007 (moteur : `avance_par`, `rembourse_le`, `remboursements`, `soldeRemboursements` dans `calculer`).
Yann, 2026-11-29 : « souvent c'est l'un ou l'autre qui avance l'argent, donc il faut renvoyer à l'autre la moitié ;
comment on peut faire l'affichage pour que ce soit clair de qui doit rembourser à qui ? ».

Ce qui est demandé, carte « Ce mois seulement » de l'écran Budget :
- la feuille « D'où vient l'argent ? » propose, en plus de ses choix, « Payé par <prénom> » pour chaque membre, avec en
  détail « <autre> lui rend <part> » (part calculée par le moteur, jamais recalculée à l'écran) ;
- choisir « Payé par Claudia » écrit `{avance_par: "Claudia", financement: null}` ; choisir un autre financement remet
  `avance_par` à null ;
- le repère de la ligne dit « Payé par Claudia » (mots ET couleur, jamais la couleur seule) ;
- sous les lignes, un encadré « Remboursements entre vous » s'il y a au moins une avance ce mois :
  une ligne par avance non remboursée (« Voyage · payé par Claudia · Yann lui doit 1 435,00 € »), puis en gros le
  solde net « Yann vire 1 185,00 € à Claudia » avec une case « Remboursement fait » qui pose `rembourse_le` (now) et
  `rembourse_par` (le membre connecté) sur toutes les lignes du solde ; décocher les remet à null. Tout remboursé :
  « Remboursements faits ✓ » ;
- l'écran Stats passe `avance_par` et `rembourse_le` au moteur (sinon « X verse » y serait faux).

Hors sujet : le bot (task-009), la vue par compte `par-destinataire.js` (vérifiée en recette, corrigée à part si une
avance y apparaît comme « reste sur le commun »).

## Acceptance Criteria
- [ ] #1 `node tests/test_calc.mjs` vert (moteur inchangé) et un test node neuf ou étendu sur `financement-extra.js` :
      `optionsFinancement` contient une option par membre « Payé par <prénom> » dont le détail cite la part de l'autre
      lue dans le résultat du moteur ; `repereFinancement` d'une avance rend « Payé par <prénom> ».
- [ ] #2 Même test : la traduction d'un choix en champs de ligne donne `{avance_par: "Claudia", financement: null}` pour
      « Payé par Claudia » et `{avance_par: null, financement: "joint"}` pour « joint » (fonction pure exportée).
- [ ] #3 `node tests/recette_ecrans.mjs` avec des données factices qui ont deux avances croisées : capture de l'écran
      Budget à 360 px OUVERTE et regardée, l'encadré « Remboursements entre vous » montre les deux lignes et le solde net
      en une phrase « X vire N € à Y » ; rien ne déborde à 320 px.
- [ ] #4 Même recette : cocher « Remboursement fait » passe l'encadré à « Remboursements faits ✓ » ; une écriture en
      échec remet l'état d'avant (cycle optimiste et rollback réutilisé de `coche-ligne.js` ou `blocs-checklist.js`,
      D-024 : aucun cycle équivalent réécrit).
- [ ] #5 Cibles tactiles de la case et des choix de la feuille ≥ 48 px (mesurées par la recette ou `getBoundingClientRect`
      dans la recette), contraste du repère « Payé par » ≥ 4.5:1.
- [ ] #6 `frontend/socle/api.js` (chargement Stats) et `frontend/budget/ui-stats.js` passent `avance_par` et
      `rembourse_le` au moteur : `grep -n "avance_par" frontend/budget/ui-stats.js` rend au moins 1 ligne ; `node
      tests/planche_maquette.mjs` passe.

## Périmètre
- Autorisés :
  - `frontend/budget/financement-extra.js`
  - `frontend/budget/ui-extras.js`
  - `frontend/budget/budget.css`
  - `frontend/socle/api.js`
  - `frontend/budget/ui-stats.js`
  - `tests/test_financement_extra.mjs` (neuf, ou extension d'un test node existant des extras)
  - `tests/donnees_factices.mjs`
  - `tests/recette_ecrans.mjs`
- Interdits : `frontend/budget/calc.js` (moteur figé par task-007), tout `scripts/bot/`, `par-destinataire.js`,
  `ui-mouvements.js`
- Lane : budget

## Pièges connus
- Invariant 6 / D-024 : les écrans s'assemblent depuis `frontend/socle/blocs.js` (`caseACocher`, `choixDetaille`,
  `ligneCoche`) ; aucun HTML équivalent ni cycle optimiste/rollback équivalent réécrit.
- Invariant 1 : données factices seulement dans les tests et captures, jamais les montants réels.
- L-009 / L-028 : une capture se regarde, un log vert ne prouve rien ; « captures produites » n'est pas « écran conforme ».
- L-016 : un chevauchement vu sur une capture pleine page se confirme par une mesure de géométrie avant d'ouvrir le CSS.
- Règle mobile : 360 px de conception, 320 px sans débordement, cibles 48×48, contraste ≥ 4.5:1, jamais de hauteur fixe
  sur du texte, information jamais portée par la couleur seule.
- Montant affiché en positif sur cet écran (D-053) : seul « Reste » porte un signe.

## Implementation Plan
(écrit par l'exécutant AVANT de coder)

## Recette
(écrit par `banc`)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)

## Implementation Notes
(écrit par l'exécutant en rendant)
