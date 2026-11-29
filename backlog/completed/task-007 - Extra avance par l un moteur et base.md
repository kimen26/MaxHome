---
id: task-007
title: Compter un extra avancé par l'un et calculer ce que l'autre lui rembourse
status: Livre
assignee: [executant]
labels: [budget, calcul]
priority: high
dependencies: []
created_date: '2026-11-29'
---

## Description
Yann, 2026-11-29 : « souvent c'est l'un ou l'autre qui avance l'argent, donc il faut renvoyer à l'autre la moitié ».
Exemple réel de novembre : Claudia a payé un voyage de son compte, Yann a payé un robot laveur du sien. Aujourd'hui un
extra n'a que trois financements (D-075) : à financer, compte joint, chacun ajoute à son virement au commun. Aucun ne dit
« l'un a payé de son compte perso, l'autre lui doit sa part ».

Cette tâche pose le modèle et le calcul, sans écran ni bot (tâches suivantes task-008 écran, task-009 bot) :
- deux colonnes sur `lignes` : `avance_par text null` (prénom du membre qui a payé) et `rembourse_le timestamptz null`
  (le remboursement a été fait), plus `rembourse_par text null` (qui l'a coché) ;
- une ligne avancée sort des virements au commun (comme « joint ») mais reste dans les dépenses par catégorie ;
- le moteur rend la part que l'autre doit pour chaque ligne avancée, et le solde net du mois : un seul virement de l'un
  vers l'autre, avances dans les deux sens compensées.

Choix d'architecture (tranché, à graver en D-082 par l'orchestrateur) : on n'ajoute PAS de valeur à la contrainte
`lignes_financement_valeurs` (l'élargir demande un `drop constraint`, bloqué par le garde SQL, L-056). `avance_par` est
une colonne orthogonale ; contrainte neuve `lignes_avance_sans_financement` : `avance_par is null or financement is null`.
Une ligne avec `avance_par` non nul est une avance, quoi que dise le reste.

Hors sujet : tout écran (`ui-*.js`, CSS), tout `scripts/bot/`, la règle par défaut des extras (task-009), la saisie des
lignes réelles de novembre (faite par l'orchestrateur après task-009).

## Acceptance Criteria
- [ ] #1 `python scripts/sql.py supabase/migrations/040_lignes_avance.sql` passe, et une seconde fois aussi (idempotent,
      sans aucun `drop`, L-056). Un `select avance_par, rembourse_le, rembourse_par from lignes limit 1` passe.
- [ ] #2 `node tests/test_calc.mjs` vert : une ligne `{montant_centimes: -287000, avance_par: "Claudia"}` d'une charge
      `egales` ne change ni `aVerser`, ni `totalCommun`, ni `parts` (identiques à un calcul sans cette ligne), mais entre
      dans `parCategorie`, et `parAvance` vaut -287000.
- [ ] #3 `node tests/test_calc.mjs` vert : `remboursements` liste `{charge_id, payeur: "Claudia", doit: "Yann",
      part_centimes: 143500, rembourse: false}` ; la part suit la règle effective de la ligne via `repartir` (egales :
      poids 1/1 ; proport : revenus ; cle : cle_pct), un test par règle.
- [ ] #4 `node tests/test_calc.mjs` vert : avances croisées (Claudia avance -287000 egales, Yann avance -49999 egales,
      revenus `{Claudia, Yann}` dans cet ordre) donnent `soldeRemboursements` = `{de: "Yann", vers: "Claudia",
      montant_centimes: 118500}` ; une ligne avec `rembourse_le` non nul n'entre pas dans le solde ; aucun reste dû donne
      `soldeRemboursements: null`.
- [ ] #5 `node tests/test_calc.mjs` vert : `calculer` lève sur `avance_par` absent des membres, sur une avance de montant
      positif, sur une avance de règle `perso`. Tous les tests d'avant restent verts (`node tests/test_calc.mjs` exit 0).
- [ ] #6 `frontend/socle/api.js` lit `avance_par, rembourse_le, rembourse_par` dans le chargement du mois et
      `frontend/budget/mod-budget.js` les passe dans `etat.lignes` ; `docs/regles-repartition.md` a une section « Extra
      avancé par l'un » (`grep -n "avance_par" docs/regles-repartition.md` rend au moins 1 ligne) ; `node
      tests/recette_ecrans.mjs` passe sans erreur nouvelle (écran Ce mois inchangé : aucune ligne n'a encore
      `avance_par`).

## Périmètre
- Autorisés :
  - `supabase/migrations/040_lignes_avance.sql` (neuf)
  - `frontend/budget/calc.js`
  - `frontend/socle/api.js`
  - `frontend/budget/mod-budget.js`
  - `docs/regles-repartition.md`
  - `tests/test_calc.mjs`
- Interdits : tout `frontend/budget/ui-*.js`, `financement-extra.js`, CSS, tout `scripts/bot/`, `supabase/schema.sql`
- Lane : budget

## Pièges connus
- Invariant 1 : aucune donnée personnelle dans git. Les montants réels de novembre ne vont pas dans les tests ; les
  montants des critères sont des exemples, n'importe quel montant fictif convient s'il prouve la même chose.
- Invariant 4 : centimes entiers, jamais de float pour l'argent ; arrondi par `repartir` (reste au premier membre).
- Invariant 3 : la règle de répartition est une donnée de la charge (`regleEffective`), jamais en dur dans le calcul.
- L-056 : une migration MaxHome est idempotente sans rien supprimer (`add column if not exists`, contrainte ajoutée dans
  un bloc `do $$ … if not exists (select 1 from pg_constraint …)`, comme la migration 038).
- D-075 : un état de financement inconnu est une donnée corrompue et lève, jamais compté en silence ; même règle pour
  `avance_par`.
- L-063 : le bot passe par `calc_cli.mjs` avec des lignes objet ; ne pas changer la forme des lignes reçues, seulement
  lire des champs en plus (le bot les enverra en task-009).
- RLS : la policy `lignes_rw` est par ligne, elle couvre les colonnes neuves sans rien changer (comme 038).

## Implementation Plan
1. Migration 040 (neuve, calquée sur 038) : 3 colonnes `add column if not exists` + contrainte `lignes_avance_sans_financement` dans un bloc `do $$`, aucun drop. Appliquée 2 fois.
2. `calc.js` : `avanceLigne` (lit `avance_par`), `compteDansLeCommun` faux si avance ; dans `calculer`, une ligne avancée est validée (membre connu, montant négatif, règle non perso, sinon lève), sommée dans `parAvance` et `parCategorie`, exclue du commun ; `remboursements` via `repartir` selon la règle effective (egales 1/1, proport revenus, cle cle_pct) ; `soldeRemboursements` net entre les deux membres (lignes non remboursées), sinon null.
3. `api.js` + `mod-budget.js` : lire et passer `avance_par, rembourse_le, rembourse_par`.
4. `docs/regles-repartition.md` : section « Extra avancé par l'un ».
5. `tests/test_calc.mjs` : un bloc couvrant AC2 à AC5.
Preuves : sql.py x2 + select ; test_calc.mjs ; recette_ecrans.mjs ; grep doc.
Réutilisation : réutilisé : `repartir`, `regleEffective`, `montantLigne`, patron de la 038 ; extrait : aucun ; neuf : `avanceLigne` et le calcul des remboursements (rien n'existait).

## Recette
(sans objet : aucun rendu d'écran ne change)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-29 · Valide · moteur et base relus par l'orchestrateur, diff calc.js 55 lignes, migration 040 idempotente ; test_calc OK rejoue ; recette rouge seulement sur proches-creation, sans lien et liee a la date
2026-11-30 · Livre · poussé sur master f07209b, Pages vert, bot redémarré, voyage et Roborock posés en avance

## Implementation Notes
Fichiers : `supabase/migrations/040_lignes_avance.sql` (neuf, +28), `frontend/budget/calc.js` +55 -1, `frontend/socle/api.js` +1 -1, `frontend/budget/mod-budget.js` +1 -1, `docs/regles-repartition.md` +10, `tests/test_calc.mjs` +59.
Étapes 1 à 5 du plan faites. Écart : aucun. `outils/portes.py` n'existe pas dans ce projet (portes = commandes du CLAUDE.md) ; pas de `tests/` pytest touché (aucun `.py` modifié). Les autres fichiers modifiés dans `git status` (ui-mouvements.js, scripts/bot/*, tests/bot/*) ne sont pas de moi.

Critères :
- [x] #1 `python scripts/sql.py supabase/migrations/040_lignes_avance.sql` deux fois : « OK (pas de retour) » chacune ; `select avance_par, rembourse_le, rembourse_par from lignes limit 1` rend les trois colonnes à null.
- [x] #2 `node tests/test_calc.mjs` : `test_calc OK`, exit 0 (aVerser, totalCommun, parts identiques, parCategorie.Loisirs = -287000, parAvance = -287000).
- [x] #3 idem : remboursements `{charge_id:2, payeur:"Claudia", doit:"Yann", part_centimes:143500, rembourse:false}` ; tests proport (28000), cle 80 % (2000), egales, règle du mois.
- [x] #4 idem : avances croisées = `{de:"Yann", vers:"Claudia", montant_centimes:118500}` ; ligne remboursée ignorée (143500) ; tout remboursé = null.
- [x] #5 idem : lève sur avance_par inconnu, montant positif, règle perso ; anciens tests verts.
- [~] #6 api.js et mod-budget.js lisent et passent les 3 colonnes ; `grep -c avance_par docs/regles-repartition.md` = 3 ; `node tests/recette_ecrans.mjs` : seuls 4 « écrans cassés » `proches-creation @ 320/360/768/1200 : proches : 7 jours, attendu 8 (quatre week-ends)`, sur l'écran Proches (sans rapport avec le budget, probablement lié à la date du jour 2026-11-29), non vérifié comme antérieur à ma modification (git stash interdit). Écran Ce mois : aucune erreur.
DoD : `node --check` ok sur calc.js, api.js, mod-budget.js, test_calc.mjs ; pas de `.py` touché ; `outils/portes.py` absent du projet.
