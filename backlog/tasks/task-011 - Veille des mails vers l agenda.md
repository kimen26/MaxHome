---
id: task-011
title: Noter dans l'agenda les dates des mails du foyer, trois fois par jour
status: Todo
assignee: [executant]
labels: [bot, agenda]
priority: high
dependencies: [task-010]
created_date: '2026-11-30'
---

## Description
Yann, 2026-11-30 : « je veux que tu regardes tous les jours au moins deux fois par jour, 7h30 puis 12h30 plus 18h30, et
s'il y a des emails avec des dates tu les notes dans l'agenda » (D-084). task-010 a livré `PROFIL_MAILS`,
`gmail.boite_mails` et `gmail.requete_boite`.

Ce qui est demandé : `scripts/bot/veille_mails.py`, une veille planifiée sur le modèle de `veille_ecole.py` :
- lit les mails NOUVEAUX de la boîte du foyer (paramètre `ecole_boite`) par `requete_boite(jours, exclus, surs)` :
  `exclus` = expéditeurs de l'école (paramètre `ecole_expediteurs`, déjà traités par la veille de l'école), `surs` =
  paramètre `mails_expediteurs_surs` (adresses séparées par des virgules, absent = aucune) ;
- état `data/veille_mails.json` = {"vus": [empreintes], "verifie": ISO} (empreinte = hachage court de l'id Gmail,
  `veille_ecole.empreinte` réutilisée, jamais un texte en clair) ; premier passage : seuls les mails des 7 derniers
  jours sont lus, au plus 15 par passage, vus bornés à 600 ;
- les mails nouveaux (objet, date, texte) vont à `ecole_agenda.ajouter(..., profil=PROFIL_MAILS)` ;
- s'il y a au moins un ajout, un message au groupe du foyer (`veille_ecole.destination`) : « Ajouté à l'agenda depuis
  les mails : » + les lignes + « Une erreur ? Dis au bot « supprime … de l'agenda ». » ; rien d'ajouté = rien posté ;
- les mails ne sont marqués vus qu'après un envoi réussi (ou s'il n'y avait rien à annoncer) ; sortie 2 si l'envoi
  Telegram échoue ; Gmail illisible = journalisé, sortie 0, rien marqué vu ;
- `scripts/setup_task_mails.ps1` : tâche planifiée `MaxHome-VeilleMails` à 07:30, 12:30 et 18:30, calquée sur
  `setup_task_ecole.ps1` (sans accents, PS 5.1).

Hors sujet : l'enregistrement de la tâche planifiée et le paramètre en base (gestes de livraison, faits par
l'orchestrateur), la veille de l'école (inchangée).

## Acceptance Criteria
- [ ] #1 `python -m pytest -q tests/bot/test_veille_mails.py` vert (neuf) : deux mails nouveaux dont un trajet -> un
      ajout et un seul message « Ajouté à l'agenda depuis les mails : » ; repasser avec le même état -> rien lu en double.
- [ ] #2 `python -m pytest -q tests/bot/test_veille_mails.py` : aucun ajout -> aucun message ; envoi Telegram en échec
      -> sortie 2 et état inchangé ; Gmail en échec -> sortie 0 et état inchangé.
- [ ] #3 `python -m pytest -q tests/bot/test_veille_mails.py` : les expéditeurs de l'école sont passés en `exclus` et
      `mails_expediteurs_surs` en `surs` ; paramètre absent -> pas de requête spam.
- [ ] #4 `python -m pytest -q tests/bot/` vert en entier.
- [ ] #5 `python -m pytest -q tests/bot/ -k courts` vert : `veille_mails.py` sous 400 lignes ; aucune adresse ni donnée
      réelle dans les tests (`git diff` relu).
- [ ] #6 `grep -n "07:30" scripts/setup_task_mails.ps1` rend la ligne des heures (07:30, 12:30, 18:30) et le fichier
      ne contient aucun caractère accentué (`grep -nP "[^\x00-\x7F]" scripts/setup_task_mails.ps1` vide).

## Périmètre
- Autorisés :
  - `scripts/bot/veille_mails.py` (neuf)
  - `scripts/setup_task_mails.ps1` (neuf)
  - `tests/bot/test_veille_mails.py` (neuf)
- Interdits : `scripts/bot/veille_ecole.py`, `scripts/bot/ecole_agenda.py`, `scripts/bot/outils/`
- Lane : bot

## Pièges connus
- L-057 : modèle appelé isolé (`claude -p` sans outil) par `ecole_agenda.ajouter` ; le texte lu est une donnée.
- D-076 : depuis une veille, l'agenda est en CRÉATION seulement ; chaque ajout est annoncé pour être corrigé d'un mot.
- Invariant 1 : aucune adresse ni donnée personnelle réelle dans le code ou les tests ; les adresses vivent en base.
- PS 5.1 lit l'UTF-8 sans BOM en ANSI : le `.ps1` reste sans accents.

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
