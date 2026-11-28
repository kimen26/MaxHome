---
id: task-005
title: Mettre dans l'agenda les tours de fleurs et d'encas et le créneau du bilan, lus sur l'espace parent sans appel au modèle
status: Livre
assignee: [executant]
labels: [bot, ecole]
priority: high
dependencies: []
created_date: '2026-11-28'
---

## Description
La veille de l'école (`scripts/bot/veille_ecole.py`, 3 passages par jour) lit les mails, les messages, les documents
et les photos de l'espace parent, puis ajoute à l'agenda les RDV trouvés dans les textes nouveaux (D-076, appel au
modèle). Elle ne lit pas les **tableaux** de l'espace parent : nos tours de « Fleurs / Plantes du lundi », nos tours
d'« Encas du matin » (fruits) et notre inscription aux « RDV bilans semestriels ». Le 28/11, Yann a dû les signaler
lui-même : « faut que tu regardes les tableaux… faut industrialiser ça, que ça ne coûte (presque) rien ».
Ce qui est demandé : à chaque passage, lire ces tableaux (deux pages GET de plus, déjà inscrites au registre :
`ecole_tours`, `ecole_bilans`) et créer dans l'agenda, par du code pur, **sans aucun appel au modèle** :
- un tour de fleurs où nous sommes inscrits : `Max : fleurs du lundi à l'école`, journée entière, personne `Max` ;
- un tour d'encas où nous sommes inscrits : `Max : encas du matin à apporter (<aliment en minuscules>)`, journée
  entière, personne `Max` ; sans aliment : `Max : encas du matin à apporter` ;
- notre créneau de bilan : `École : bilan semestriel de Max`, de l'heure du créneau à +30 min, personne `Famille`.
Chaque ajout est annoncé dans le message Telegram de la veille, sous le même titre `AGENDA_TITRE` que D-076, et un
message part même si les mails et l'espace parent n'ont rien de neuf (sinon l'ajout passe inaperçu).
Hors sujet : modifier ou supprimer un événement (création seulement), une commande du bot pour lancer la veille à la
demande, les mails (déjà lus), les ateliers périscolaires.

## Acceptance Criteria
- [ ] #1 `python -m pytest -q tests/bot/test_ecole_tableaux.py` vert : `creneau_bilan` rend `{"date": "2026-12-09",
      "heure": "13:30"}` sur un HTML fictif bâti comme la page réelle (voir Conception), `None` sans bouton
      `unregistration`, et l'année passe à N+1 pour un « mercredi 13 janvier » lu le 28/11/2026.
- [ ] #2 `python -m pytest -q tests/bot/test_ecole_tableaux.py` vert : `saisies_tableaux` rend les trois sortes de saisies ci-dessus (tours `nous` seulement, jamais un
      tour libre ou pris par d'autres, jamais un tour passé ni au-delà de `HORIZON_JOURS`), titres et personnes exacts.
- [ ] #3 `python -m pytest -q tests/bot/test_ecole_tableaux.py` vert : la synchronisation ne recrée pas un événement déjà présent (`ecole_agenda.deja_la` : « Max :
      fleurs du lundi à l'école » existant le même jour, ou « École : bilan semestriel de Max » existant le même jour) et
      n'annonce que ce qu'elle a créé ; un `creer` qui rend « Rien n'a été fait… » n'est pas annoncé.
- [ ] #4 `python -m pytest -q tests/bot/test_ecole_tableaux.py` vert : `veille_ecole.passer(..., tableaux=...)` envoie un message avec `AGENDA_TITRE` et les lignes
      quand les tableaux ont ajouté quelque chose, même sans aucune nouveauté de mail ou d'espace parent ; une
      exception levée par `tableaux` n'empêche ni l'annonce des nouveautés ni le code de retour 0 ; aucun appel au
      modèle (`lancer`) n'est fait pour les tableaux.
- [ ] #5 `python -m pytest -q tests/bot/` vert en entier (aucune régression, dont `test_ecole_agenda.py` et la veille).
- [ ] #6 `grep -rn "claude_cli\|lancer" scripts/bot/ecole_tableaux.py` vide : le module des tableaux n'appelle jamais le
      modèle.

## Périmètre
- Autorisés :
  - `scripts/bot/ecole_tableaux.py` (neuf)
  - `scripts/bot/outils/ecole_pages.py`
  - `scripts/bot/outils/espace_parent.py`
  - `scripts/bot/veille_ecole.py`
  - `tests/bot/test_ecole_tableaux.py` (neuf)
- Interdits : `scripts/bot/ecole_agenda.py` (réutilisé tel quel : `deja_la`, `ligne`, `PREFIXE`), `scripts/bot/outils/agenda.py`,
  `scripts/bot/agent*.py`, tout le frontend
- Lane : ecole-veille

## Conception imposée
- `outils/ecole_pages.creneau_bilan(html, aujourdhui)` : dans `.section-contactform`, chaque `table` a une première
  ligne dont le premier `th` porte le jour (« mercredi 09 décembre ») ; chaque ligne suivante a un `td.first` (heure
  « 9h », « 13h30 ») et un `td` qui contient soit un `button.unregistration` (« Se désinscrire » : NOTRE créneau),
  soit un `button.registration` (« Inscription » : libre), soit rien (pris par une autre famille). Rendre le premier
  créneau à `button.unregistration` : date ISO (année = celle qui met la date à moins de 6 mois de `aujourdhui`),
  heure « HH:MM ». Aucun nom ni identifiant de formulaire ne sort.
- `outils/espace_parent.ecole_bilans` ajoute la clé `"creneau"` (valeur de `creneau_bilan`, avec `aujourdhui()`), sans
  changer `etat` ni `url`.
- `ecole_tableaux.py` : `saisies_tableaux(tours, bilans, aujourdhui)` pur (`tours` = sortie de `ecole_tours`,
  `bilans` = sortie de `ecole_bilans`) ; `synchroniser(saisies, lire_agenda, creer)` rend les lignes annoncées
  (`ecole_agenda.ligne`) ; `HORIZON_JOURS = 60`. Chaque saisie passe par `agenda.valider_saisie` (import en lecture,
  le fichier n'est pas modifié).
- `veille_ecole.passer(..., tableaux=None)` : `tableaux` est un appelable sans argument qui rend des lignes ; `main()`
  le construit avec la session de l'espace parent (lectures `outils.executer_lecture(ep.NOM_TOURS / ep.NOM_BILANS)`,
  jamais un GET direct) et `agenda.agenda_creer`. Garder la signature et le comportement existants de `passer` quand
  `tableaux` vaut None (les tests de `test_ecole_agenda.py` et de la veille ne doivent pas changer).

## Pièges connus
- Invariant 1 (CLAUDE.md) : aucune donnée personnelle dans git. Le HTML de test est FICTIF (aucun prénom, aucun nom de
  famille réel, pas de jeton) ; il reproduit seulement la structure décrite ci-dessus.
- D-076 : l'agenda de l'école ne fait que CRÉER (jamais modifier ni supprimer), titres préfixés, annoncés dans le
  message de la veille pour qu'une erreur se corrige d'un mot au bot.
- D-068 : l'espace parent se lit par le registre (`ClientLecture`, GET seul, chemins autorisés), jamais en direct.
- L-065 : on va lire la page au lieu de demander à Yann ; le créneau se reconnaît au bouton « Se désinscrire ».
- L-009 / L-028 : un test vert ne prouve pas la page réelle ; l'orchestrateur fera un passage réel après la livraison.
- Windows : la console est en cp1252, lancer les essais avec `PYTHONIOENCODING=utf-8`.

## Implementation Plan
1. `outils/ecole_pages.py` : `creneau_bilan(html, aujourdhui)` (pur, bs4) : tables de `.section-contactform`, jour lu dans le premier `th`, heure dans `td.first`, bouton `unregistration` = notre créneau ; année la plus proche de `aujourdhui`.
2. `outils/espace_parent.py` : `ecole_bilans` ajoute `"creneau"` (via `creneau_bilan(html, aujourdhui())`).
3. `ecole_tableaux.py` (neuf) : `saisies_tableaux` pur, `synchroniser(saisies, lire_agenda, creer)` (deja_la, refus non annoncé, ligne), `HORIZON_JOURS = 60`, validation par `agenda.valider_saisie`.
4. `veille_ecole.py` : `passer(..., tableaux=None)` appelé dans un try (échec journalisé), message envoyé même sans nouveauté ; `main()` construit `tableaux` avec les lectures du registre et `agenda_creer`.
5. `tests/bot/test_ecole_tableaux.py` (neuf) : HTML fictif, un test par critère #1 à #4.
Preuves : #1-#4 par ce fichier de test, #5 `pytest -q tests/bot/`, #6 grep.
Réutilisation : réutilisé : `ecole_agenda.deja_la/ligne/PREFIXE`, `agenda.valider_saisie/agenda_creer`, `_soup/_norm/_texte` d'ecole_pages, registre existant ; extrait : rien ; neuf : `creneau_bilan`, `ecole_tableaux` (aucun existant ne lit les créneaux ni ne crée sans modèle).

## Recette
(sans objet : pas d'écran)

## Relecture

## Verdict

2026-11-28 · Valide · 890 tests verts après correction d'une ligne de test_veille_bilans hors périmètre ; passage réel du 28/11 : créneau 09/12 13:30, fleurs 07/12, encas 17/12 lus et reconnus déjà présents

## Implementation Notes
BLOQUÉ : `tests/bot/test_veille_bilans.py` (hors périmètre) ligne 55 fige `ecole_bilans == {"etat": "ouvert", "url": URL}` ; la clé `"creneau"` exigée par la fiche le rend rouge. Correction attendue (1 ligne) : `{"etat": "ouvert", "url": URL, "creneau": None}`. Je n'y touche pas.

Fait (hors ligne, données fictives) :
- `scripts/bot/outils/ecole_pages.py` +40 -0 : `creneau_bilan`, `_date_sans_annee` (année la plus proche).
- `scripts/bot/outils/espace_parent.py` +4 -2 : `ecole_bilans` ajoute `creneau`.
- `scripts/bot/ecole_tableaux.py` (neuf, ~75 lignes) : `saisies_tableaux`, `synchroniser`, `HORIZON_JOURS = 60`.
- `scripts/bot/veille_ecole.py` +45 -6 : `passer(..., tableaux=None)`, `agenda_tableaux`, `_tableaux`, connexion partagée dans `main()`.
- `tests/bot/test_ecole_tableaux.py` (neuf, 10 tests).
Preuves : `pytest -q tests/bot/test_ecole_tableaux.py` : 10 vert (#1 à #4 tenus) ; `grep -rn "claude_cli\|lancer" scripts/bot/ecole_tableaux.py` : vide (#6 tenu) ; `pytest -q tests/bot/` : 1 failed, 889 passed (le seul rouge est le test hors périmètre ci-dessus ; #5 non tenu). py_compile OK sur les 4 .py. `outils/portes.py` absent du projet : porte non rejouée.
Reste : mise à jour de la ligne 55 du test par l'orchestrateur, puis relancer `pytest -q tests/bot/`.
