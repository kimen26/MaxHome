---
id: task-012
title: Montrer sous chaque extra avancé qui a payé, qui doit combien, avec sa propre case
status: Livre
assignee: [executant]
labels: [ecran, budget]
priority: high
dependencies: []
created_date: '2026-11-30'
---

## Description
Yann, 2026-11-30, après avoir regardé l'écran Mois de novembre : « je ne vois pas qui a payé le Brésil et combien je
dois rembourser ? Pareil pour le robot, il faut avoir les cases séparées : moi déjà payé et Claudia doit envoyer vers
moi » (D-085). Aujourd'hui, tout est dans l'encadré violet « Remboursements entre vous », en bas de la carte « Ce mois
seulement », loin des lignes. Il n'y a qu'un solde net et UNE case qui coche tout d'un coup.

Ce qui est demandé (écran Mois, carte « Ce mois seulement », `frontend/budget/ui-extras.js`) :
- sous chaque extra avancé (ligne `.ligne.extra` qui a un remboursement dans `etat.resultat.remboursements`), un
  tiroir de remboursement sur toute la largeur de la ligne, avant « Changer le financement » :
  - 1re phrase : « <payeur> a déjà payé <montant de la ligne> » ;
  - 2e phrase, en gros : « <doit> envoie <part_centimes> à <payeur> », ou « <doit> a remboursé <payeur> ✓ » quand
    c'est fait ;
  - une case 48 × 48 « Remboursement fait » propre à CET extra. Elle pose ou retire `rembourse_le` et `rembourse_par`
    sur cette seule ligne, par `appliquerLot` (le cycle optimiste/rollback existant, D-024) ;
- les montants viennent tous du moteur (`etat.resultat.remboursements`, `part_centimes`) et de la ligne : aucun calcul
  de part dans l'écran ;
- l'encadré violet du bas ne garde que le récapitulatif, sans case : « En un seul virement : <de> vire <montant> à
  <vers> » (`soldeRemboursements`), et seulement s'il reste au moins deux remboursements non faits. Sinon, il
  n'apparaît pas. L'ancienne case unique et `basculerRemboursement` (tout d'un coup) disparaissent.
- Mobile : la case et la ligne cliquable font au moins 48 px. Aucune hauteur fixe sur le texte. Contraste ≥ 4.5. Rien
  ne déborde à 320 px. L'état n'est jamais porté par la seule couleur : « envoie » contre « a remboursé ✓ ».

Hors sujet : le bot (il garde son solde net), le moteur `calc.js` (inchangé), les données factices déjà en place (deux
avances croisées, id 12 et 13, gardées telles quelles).

## Acceptance Criteria
- [x] #1 `node tests/recette_ecrans.mjs` vert : le geste `mois-remboursements`, réécrit, trouve sous « Voyage en Italie »
      les phrases « Claudia a déjà payé » et « Yann envoie 1 435,00 € à Claudia », et sous « Cadeaux de Noël »
      « Yann a déjà payé » et « Claudia envoie 250,00 € à Yann ».
- [x] #2 `node tests/recette_ecrans.mjs` : cocher la case du Voyage ne change QUE le Voyage (« a remboursé ✓ ») ; les
      Cadeaux restent « envoie ». Une écriture en échec remet l'état d'avant (rollback, message d'erreur).
- [x] #3 `node tests/recette_ecrans.mjs` : l'encadré du bas montre « En un seul virement » tant que les deux sont
      ouverts, et disparaît quand il n'en reste qu'un ; aucune case dans cet encadré.
- [x] #4 `node tests/recette_ecrans.mjs` : mesures à 360 et 320 px, case ≥ 48 × 48, ligne cliquable ≥ 48 px de haut,
      contraste des phrases ≥ 4.5, débordement horizontal 0. Captures `mois-remboursements-*-360.png` et `-320.png`
      produites, puis OUVERTES et regardées par l'exécutant (L-028).
- [x] #5 `node tests/test_calc.mjs` et `node tests/test_financement_extra.mjs` verts (moteur et feuille inchangés).
- [x] #6 `grep -n "basculerRemboursement" frontend/budget/ui-extras.js` vide et `wc -l frontend/budget/ui-extras.js`
      sous 400 lignes.

## Périmètre
- Autorisés :
  - `frontend/budget/ui-extras.js`
  - `frontend/budget/budget.css`
  - `tests/recette_ecrans.mjs`
- Interdits : `frontend/budget/calc.js`, `frontend/budget/financement-extra.js`, `tests/donnees_factices.mjs`, `scripts/bot/`
- Lane : budget-ecran

## Pièges connus
- D-024 / invariant 6 : un écran n'écrit pas de second cycle optimiste/rollback ; la case par extra passe par
  `appliquerLot` déjà présent, et la case vient de `caseACocher` (`frontend/socle/blocs.js`), pas d'un HTML refait.
- L-066 / L-068 : un montant affiché vient du moteur (`etat.resultat`), jamais d'un calcul refait dans l'écran.
- L-028 : « captures produites » est un résultat de script, « écran conforme » un jugement porté en OUVRANT l'image.
- L-016 : la capture pleine page fige la barre du bas (`position:fixed`) au milieu du contenu ; un chevauchement vu
  dessus se confirme par une mesure de géométrie avant de toucher au CSS.
- Mobile parents : 360 px de conception, 320 px sans débordement, cibles 48 px, contraste ≥ 4.5, jamais la couleur seule.

## Implementation Plan
1. ui-extras.js : `tiroirRemboursement(c)` (rendu dans `ligne`, avant « Changer le financement ») : phrases + `caseACocher` (attr `rembourser`, id = charge) ; montants = `etat.resultat.remboursements` (part_centimes) et montant de la ligne. `basculerRemboursement(chargeId)` remplacée par `basculerRemboursementExtra(chargeId)` : une seule ligne, via `appliquerLot`. Encadré du bas réduit au récapitulatif « En un seul virement », sans case, seulement si >= 2 non faits.
2. budget.css : tiroir pleine largeur, case 48 px (spécificité ID), phrase en gros, retire les règles de l'ancien encadré à case.
3. recette_ecrans.mjs : réécrire `mois-remboursements` (phrases, case par extra, rollback, encadré, mesures, captures).
4. Preuves : recette_ecrans, test_calc, test_financement_extra, grep/wc, ouverture des captures.
Réutilisation : réutilisé : caseACocher, appliquerLot, soldeRemboursements du moteur ; extrait : rien ; neuf : le tiroir (nouvelle place, aucun équivalent).

## Recette
(écrit par `banc`, écran seulement : par critère visuel, tenu, non tenu ou non prouvé, avec le chemin de la capture)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-30 · Valide · diff relu par l'orchestrateur, recette écrans verte, captures 360 et 320 ouvertes : une case par extra, récapitulatif sans case
2026-11-30 · Livre · poussé sur master (72e5f78)

## Implementation Notes
Fichiers : frontend/budget/ui-extras.js (diff +40 -39 environ), budget.css +9 -10, tests/recette_ecrans.mjs +45 -30 environ.
Preuves : #1 #2 #3 #4 `node tests/recette_ecrans.mjs` -> « recette écrans OK » (368 captures) ; le geste réécrit vérifie les phrases des deux extras, le récap sans case, la coche du seul Voyage, le rollback bouchonné, la disparition du récap à 1 ouvert, les mesures 360/320 (case >= 48, tiroir >= 48, contraste >= 4.5, débord 0).
#5 test_calc OK, test_financement_extra OK. #6 grep basculerRemboursement : vide ; wc -l ui-extras.js = 196.
Captures ouvertes : data/captures/ecrans/mois-remboursements-vue-360.png (deux tiroirs violets pleine largeur, « Claudia a déjà payé 2 870,00 € », phrase en gros violette sur 2 lignes, grosse case vide, récap « En un seul virement » en bas), mois-remboursements-faits-320.png (Voyage vert « Yann a remboursé Claudia ✓ » case cochée, Cadeaux toujours « envoie », rien ne déborde ; bannière d'erreur du bouchon et toast transitoires), mois-remboursements-360.png (pleine page, récap seul en bas sans case ; une feuille de financement y apparaît car le geste suivant l'ouvre, comportement antérieur).
Écarts : sed une fois pour renommer basculerRemboursement en cocherRemboursement (critère 6) ; scripts python pour le bloc CSS et le geste (CRLF préservé). `outils/portes.py` n'existe pas dans ce projet : porte non rejouable. Non prouvé : P30 réel, police Android maximale.
