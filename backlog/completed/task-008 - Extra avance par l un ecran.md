---
id: task-008
title: Dire à l'écran qui a avancé un extra et qui rembourse qui
status: Livre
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
- [x] #1 `node tests/test_calc.mjs` vert (moteur inchangé) et un test node neuf ou étendu sur `financement-extra.js` :
      `optionsFinancement` contient une option par membre « Payé par <prénom> » dont le détail cite la part de l'autre
      lue dans le résultat du moteur ; `repereFinancement` d'une avance rend « Payé par <prénom> ».
- [x] #2 `node tests/test_financement_extra.mjs` vert : la traduction d'un choix en champs de ligne donne `{avance_par: "Claudia", financement: null}` pour
      « Payé par Claudia » et `{avance_par: null, financement: "joint"}` pour « joint » (fonction pure exportée).
- [x] #3 `node tests/recette_ecrans.mjs` avec des données factices qui ont deux avances croisées : capture de l'écran
      Budget à 360 px OUVERTE et regardée, l'encadré « Remboursements entre vous » montre les deux lignes et le solde net
      en une phrase « X vire N € à Y » ; rien ne déborde à 320 px.
- [x] #4 `node tests/recette_ecrans.mjs` : cocher « Remboursement fait » passe l'encadré à « Remboursements faits ✓ » ; une écriture en
      échec remet l'état d'avant (cycle optimiste et rollback réutilisé de `coche-ligne.js` ou `blocs-checklist.js`,
      D-024 : aucun cycle équivalent réécrit).
- [x] #5 Cibles tactiles de la case et des choix de la feuille ≥ 48 px (mesurées par la recette ou `getBoundingClientRect`
      dans la recette), contraste du repère « Payé par » ≥ 4.5:1.
- [x] #6 `frontend/socle/api.js` (chargement Stats) et `frontend/budget/ui-stats.js` passent `avance_par` et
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
1. `financement-extra.js` : `repereFinancement(financement, avancePar)` (avance = « Payé par X », classe `financement-avance`) ;
   `optionsFinancement(..., {charge, montant})` ajoute une option `avance:<prénom>` par membre, détail « <autre> lui rend <part> »
   avec la part lue dans `calculer(...).remboursements` (aucun calcul à l'écran) ; fonctions pures exportées `champsDuChoix`
   (choix -> `{avance_par, financement}`) et `choixCourant(ligne)`.
2. `ui-extras.js` : feuille avec l'avance ; écriture via `champsDuChoix` (+ remise à null de `rembourse_*`) ; repère de ligne ;
   encadré « Remboursements entre vous » (lignes + solde `soldeRemboursements` + case `caseACocher`) ; cycle optimiste
   `appliquerEtEcrire` généralisé à un lot de lignes (même `appliquerBascule`/`annulerBascule`/`ecrireBascule`, pas de 2e cycle).
3. `api.js` + `ui-stats.js` : `avance_par`, `rembourse_le` lus et passés au moteur.
4. `budget.css` : repère avance, encadré, case 48 px.
5. `donnees_factices.mjs` : deux extras ponctuels avancés en croix (Voyage 2 870 € par Claudia, Cadeaux 500 € par Yann).
6. `recette_ecrans.mjs` : bouchon upsert tolère les nouvelles colonnes ; échec d'écriture injectable ; gestes `budget-remboursements`
   (capture, mesures 48 px, contraste, coche -> « Remboursements faits ✓ », échec -> état d'avant).
7. `tests/test_financement_extra.mjs` neuf (AC1, AC2).
Réutilisation : réutilisé : `calculer`, `caseACocher`, `choixDetaille`, cycle de `coche-ligne.js`, `creerFileEcritures` ; extrait : rien ;
neuf : `champsDuChoix` / encadré (aucun équivalent).
Preuves : AC1/2 tests node ; AC3/4/5 recette_ecrans (geste) + captures ouvertes ; AC6 grep + planche_maquette.

## Recette
(écrit par `banc`)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-29 · Valide · captures 360 et 320 ouvertes par l'orchestrateur (encadré, solde net, feuille Payé par, état fait), diff ui-extras relu (un seul cycle appliquerLot), test_calc et test_financement_extra rejoués OK ; proches-creation rouge sans lien
2026-11-30 · Livre · poussé sur master f07209b, Pages vert, bot redémarré, voyage et Roborock posés en avance

## Implementation Notes
Fichiers (approx. +/-) : financement-extra.js +38 -3 ; ui-extras.js +58 -17 ; budget.css +13 -0 ; api.js +1 -1 ; ui-stats.js +1 -1 ;
donnees_factices.mjs +11 -2 ; recette_ecrans.mjs +70 -3 ; tests/test_financement_extra.mjs neuf (+40).
Étapes 1 à 7 du plan faites. Cycle D-024 : `appliquerEtEcrire` devient `appliquerLot` (même appliquerBascule/annulerBascule/ecrireBascule,
une ligne ou plusieurs) ; aucun second cycle. Le bouchon d'upsert de la recette ne reconnaissait pas les colonnes financement/avance/
rembourse comme « état » (il créait des doublons) : corrigé dans recette_ecrans.mjs ; erreur « (bouchon) » du rollback provoqué exprès
exclue du décompte des erreurs console.
Écart assumé : échec partiel d'un lot (une ligne écrite, l'autre non) : l'écran revient à l'état d'avant, la base peut garder la 1re ;
un rechargement montre le vrai état. Non prouvé : écriture réelle Supabase (recette_connectee non lancée, hors périmètre).
`outils/portes.py` n'existe pas dans ce projet (portes = tableau de CLAUDE.md, lancées ci-dessous). Tests avant/après : test_calc OK / OK.
Recette complète `node tests/recette_ecrans.mjs` : seuls les 4 écrans proches-creation rouges (date du jour, connus avant moi).
Captures ouvertes et regardées : data/captures/ecrans/mois-remboursements-vue-360.png, mois-remboursements-vue-320.png,
mois-remboursements-faits-360.png (+ -320), mois-feuille-paye-par-360.png (+ -320).

- [x] AC1 `node tests/test_calc.mjs` -> « test_calc OK » ; `test_financement_extra.mjs` vérifie une option « Payé par <prénom> » par membre,
  détail = « Yann lui rend 1 435,00 € » lu de `calculer(...).remboursements`, `repereFinancement(null,"Claudia").texte === "Payé par Claudia"`.
- [x] AC2 `node tests/test_financement_extra.mjs` -> « test_financement_extra OK » (`champsDuChoix("avance:Claudia")` = {avance_par:"Claudia", financement:null} ; « joint » = {avance_par:null, financement:"joint"}).
- [x] AC3 geste `mois-remboursements` : captures 360 et 320 ci-dessus ouvertes : les deux lignes (Voyage en Italie / Cadeaux de Noël) et
  « Yann vire 1 185,00 € à Claudia » visibles, rien ne déborde (scrollWidth - innerWidth = 0 mesuré, 360 et 320).
- [x] AC4 même geste : coche -> « Remboursements faits ✓ » (mois-remboursements-faits-360.png, toast « Remboursement noté. ») ; écriture forcée
  en échec (`__bouchonEchecEcriture`) -> l'encadré reste « vire », pas « faits » (rollback vérifié par le geste) ; décoche -> « vire » de nouveau.
- [x] AC5 mesuré dans le geste (getBoundingClientRect) : case 48x48 et ligne cliquable >= 56 px ; choix de la feuille >= 48 px ; contraste du repère
  « Payé par » calculé >= 4.5 (#5b2a86 sur #f1e9f8, environ 9:1).
- [x] AC6 `grep -n avance_par frontend/budget/ui-stats.js` -> ligne 20 ; api.js ligne 54 lit avance_par,rembourse_le ; `node tests/planche_maquette.mjs` -> « planches OK ».
