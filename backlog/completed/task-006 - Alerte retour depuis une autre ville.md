---
id: task-006
title: Donner aux alertes de vols une ville de retour différente et l'afficher dans Pépites et Alertes
status: Livre
assignee: [executant]
labels: [voyages, veille]
priority: high
dependencies: []
created_date: '2026-11-28'
---

## Description
Yann et Claudia préparent un voyage au Brésil du 30 avril au 8 ou 9 mai 2027 : arrivée à Rio (GIG), retour depuis
Campinas (VCP), départ Orly ou Roissy. C'est un billet combiné (« multi-destination » chez Google), pas un
aller-retour. Yann veut le vrai prix de ce billet dans l'alerte du matin, pas une estimation. MaxVoyage le relèvera
par SerpAPI (tâche jumelle HO `2026-11-28_maxvoyage-billet-combine`). MaxHome fait foi pour les alertes (D-056). Il
lui faut donc :
- un champ « retour depuis » sur une alerte ;
- un affichage clair de ce billet dans Pépites (« retour depuis Campinas ») ;
- le résumé de l'alerte dans l'écran Alertes.

Ce qui est demandé :
- colonne `retour_depuis text[] null` dans `veille_alertes` (null = retour depuis la destination, comme aujourd'hui) ;
- le contrat `pepites.json` gagne deux champs additifs par offre : `retour_depuis` (code IATA ou null) et
  `ville_retour` (nom ou null). La version reste 1 ;
- l'offre d'un billet combiné s'affiche « Depuis ORY · retour depuis Campinas · … » dans Pépites ;
- le résumé d'une alerte dans la liste dit « retour depuis Campinas ».

Hors sujet :
- saisir ou modifier `retour_depuis` dans le formulaire (posé en base par l'orchestrateur ; le formulaire ne doit
  simplement pas l'effacer) ;
- le relevé lui-même (MaxVoyage) ;
- le bot.

## Acceptance Criteria
- [x] #1 `python scripts/sql.py supabase/migrations/039_alertes_retour_depuis.sql` passe, et le relancer une seconde
      fois passe aussi (idempotent : `add column if not exists`). Un `select retour_depuis from veille_alertes where
      id = 19` rend null.
- [x] #2 `node tests/test_voyages.mjs` vert : `resumeAlerte` d'une alerte qui a `retour_depuis: ["VCP"]` contient
      « retour depuis Campinas » (nom pris par `nomDe`, code brut si inconnu) ; sans `retour_depuis` (null ou absent),
      le résumé est inchangé, octet pour octet, par rapport à aujourd'hui.
- [x] #3 `node tests/test_voyages.mjs` vert : la ligne de vol d'une offre qui a `retour_depuis: "VCP", ville_retour:
      "Campinas"` contient « retour depuis Campinas » ; une offre sans ces champs donne exactement le texte d'aujourd'hui.
- [x] #4 `node tests/test_voyages.mjs` vert : `valeursAlerte` ne renvoie aucune clé `retour_depuis`. La mise à jour
      envoie un PATCH des seuls champs du formulaire, donc le champ posé en base n'est jamais effacé.
- [x] #5 `docs/briefs/veille-vols.md` documente `retour_depuis` (table de correspondance des alertes, ligne
      `retour_depuis` → `return_from`) et les deux champs d'offre `retour_depuis`, `ville_retour` (contrat additif,
      version 1) : `grep -n "retour_depuis" docs/briefs/veille-vols.md` rend au moins 2 lignes.
- [x] #6 `node tests/recette_ecrans.mjs` passe sans erreur nouvelle sur les écrans Pépites et Alertes, et la capture
      Pépites à 360 px est ouverte et regardée (rien ne déborde).

## Périmètre
- Autorisés :
  - `supabase/migrations/039_alertes_retour_depuis.sql` (neuf)
  - `frontend/voyages/alertes.js`
  - `frontend/voyages/pepites.js`
  - `frontend/voyages/ui-pepites.js`
  - `docs/briefs/veille-vols.md`
  - `tests/test_voyages.mjs`
- Interdits : `frontend/voyages/ui-alertes.js` (formulaire inchangé), `scripts/publier_pepites.py`, `scripts/lire_alertes.py`
  (`select=*` fait passer la colonne), tout `scripts/bot/`, le dépôt MaxVoyage
- Lane : veille-vols

## Pièges connus
- Invariant 1 MaxHome : aucune donnée personnelle dans git. Les tests utilisent des alertes fictives, jamais les vraies
  dates de naissance ni les vraies alertes.
- D-056 : MaxHome fait foi pour les alertes, MaxVoyage recopie par id. Une colonne neuve passe par `lire_alertes.py`
  (`select=*`) sans toucher au script.
- D-024 : les écrans s'assemblent depuis `frontend/socle/blocs*.js`, sans HTML équivalent redessiné. On ajoute du texte
  dans la ligne existante `pp-vol`, pas un nouveau bloc.
- L-009 / L-028 : une capture se regarde, un log vert ne prouve rien.
- `publier_pepites.py` ne vérifie que 7 champs d'offre : des champs additifs passent sans le toucher (lu par l'audit du
  2026-11-28).

## Implementation Plan
1. Migration 039 (`add column if not exists retour_depuis text[]`), appliquée deux fois (AC1).
2. `alertes.js` : `resumeAlerte` ajoute « retour depuis <villes> » (via `villes`) après les destinations, seulement si `retour_depuis` non vide ; `valeursAlerte` inchangé (AC2, AC4).
3. `pepites.js` : `ligneVol` préfixe « retour depuis <ville_retour ou code> » si `retour_depuis` (AC3). `ui-pepites.js` : aucun changement nécessaire (la ligne `pp-vol` appelle déjà `ligneVol`, d'où « Depuis ORY · retour depuis Campinas · … »).
4. Tests ajoutés dans `tests/test_voyages.mjs` (AC2 à AC4) ; doc `veille-vols.md` (AC5) ; recette écrans (AC6).
Réutilisation : réutilisé : `villes`, `ligneVol`, ligne `pp-vol` existante · extrait : rien · neuf : aucun module, deux fragments de texte.

## Recette
(écrit par `banc`)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-28 · Valide · diff relu, 16 tests voyages rejoués, migration appliquée deux fois, capture Pépites 360 regardée par l'exécutant

## Implementation Notes
Fichiers : migration 039 (+4 neuf) ; alertes.js +1 -0 ; pepites.js +2 -1 ; test_voyages.mjs +19 -0 ; veille-vols.md +4 -0. `ui-pepites.js` non modifié (ligneVol suffit : « Depuis ORY · retour depuis Campinas · … »).
Preuves :
- #1 `sql.py 039` deux fois : « OK (pas de retour) » x2 ; `select retour_depuis ... id = 19` : `null`.
- #2, #3, #4 `node tests/test_voyages.mjs` : 16 tests OK (2 neufs : billet combiné, PATCH sans retour_depuis). Résumé sans champ identique (assert.equal null/absent).
- #5 `grep -n retour_depuis docs/briefs/veille-vols.md` : 2 lignes (table + contrat offre).
- #6 `node tests/recette_ecrans.mjs` : « recette écrans OK », 364 captures. Capture ouverte : data/captures/ecrans/pepites-360.png : cartes lisibles, rien ne déborde, texte non coupé. Aucune offre de test n'a de retour_depuis : la nouvelle mention n'y est pas visible (couverte par test unitaire). Alertes-360.png non rouverte.
DoD : pytest 890 passed (avant non relevé) ; node --check OK sur les 3 js.
Écart : `outils/portes.py` n'existe pas dans ce dépôt (introuvable), porte non rejouable. Un `sed -i` sur la fiche refusé par la garde (j'ai coché par Edit). Purge __pycache__ non faite.
