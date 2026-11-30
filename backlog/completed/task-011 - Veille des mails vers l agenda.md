---
id: task-011
title: Noter dans l'agenda les dates des mails du foyer, trois fois par jour
status: Livre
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
- lecture comme `veille_ecole.lire_mails` : `gmail.assurer_inscrit()`, `gmail.session_gmail(boîte)`, puis pour chaque
  requête `outils.executer_lecture(gmail.NOM_BOITE, session=..., requete=..., maximum=...)` ; agenda comme
  `veille_ecole._agender` mais avec `profil=ecole_agenda.PROFIL_MAILS` ;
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
- [x] #1 `python -m pytest -q tests/bot/test_veille_mails.py` vert (neuf) : deux mails nouveaux dont un trajet -> un
      ajout et un seul message « Ajouté à l'agenda depuis les mails : » ; repasser avec le même état -> rien lu en double.
- [x] #2 `python -m pytest -q tests/bot/test_veille_mails.py` : aucun ajout -> aucun message ; envoi Telegram en échec
      -> sortie 2 et état inchangé ; Gmail en échec -> sortie 0 et état inchangé.
- [x] #3 `python -m pytest -q tests/bot/test_veille_mails.py` : les expéditeurs de l'école sont passés en `exclus` et
      `mails_expediteurs_surs` en `surs` ; paramètre absent -> pas de requête spam.
- [x] #4 `python -m pytest -q tests/bot/` vert en entier.
- [x] #5 `python -m pytest -q tests/bot/ -k courts` vert : `veille_mails.py` sous 400 lignes ; aucune adresse ni donnée
      réelle dans les tests (`git diff` relu).
- [x] #6 `grep -n "07:30" scripts/setup_task_mails.ps1` rend la ligne des heures (07:30, 12:30, 18:30) et le fichier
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
1. `scripts/bot/veille_mails.py` : `lire_mails(donnees, http)` (assurer_inscrit, session_gmail(ecole_boite), une
   `executer_lecture(NOM_BOITE, requete=..., maximum=15)` par requête de `requete_boite(7, exclus, surs)`, dédoublonné par id ;
   None si illisible) ; `nouveaux(etat, mails)` pur (empreinte non vue, vus bornés à 600) ; `passer(...)` : agender avec
   PROFIL_MAILS, message si au moins un ajout, état écrit après envoi réussi ou sans ajout, sortie 2 si envoi KO,
   Gmail KO = 0 sans état ; `main()` câblage comme veille_ecole.
2. `scripts/setup_task_mails.ps1` : copie adaptée de setup_task_ecole.ps1 (07:30, 12:30, 18:30, sans accents).
3. `tests/bot/test_veille_mails.py` : critères 1 à 3, plus test « courts » (< 400 lignes).
Preuve : pytest ciblé puis `tests/bot/` entier ; grep du .ps1.
Réutilisation : réutilisé : veille_ecole.empreinte, lire_etat, ecrire_etat, destination, configurer_journal (journal
propre en paramètre impossible sans modifier : j'ouvre mon propre journal), ecole.lire_expediteurs, ecole_agenda.ajouter,
gmail.requete_boite/boite_mails ; neuf : la décision « nouveaux » et le passage (aucune équivalence mails-boîte entière).

## Recette
(sans objet : aucun écran)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-30 · Valide · diff relu, 918 verts rejoués, passage réel : 2 vols ajoutés (heures corrigées, consigne resserrée), modèle muet ne marque plus rien vu, tâche planifiée 07:30 12:30 18:30 lancée code 0
2026-11-30 · Livre · poussé sur master (5a08a55), veille planifiée 07:30 12:30 18:30

## Implementation Notes
- Fichiers : scripts/bot/veille_mails.py (+152), scripts/setup_task_mails.ps1 (+33), tests/bot/test_veille_mails.py (+121).
- Preuves : test_veille_mails.py 10 passed (#1 #2 #3) ; tests/bot/ 915 passed (#4) ; -k courts 3 passed, fichier 152 lignes (#5) ;
  grep 07:30 lignes 2 et 12, aucun caractere non ASCII dans le .ps1 (#6). Aucune adresse reelle (example.org).
- Ecarts : agenda en echec = sortie 0, rien marque vu (fiche muette) ; journal propre data/veille_mails.log (veille_ecole non modifiee).
- Non fait (hors perimetre) : enregistrement de la tache, parametre mails_expediteurs_surs en base. Pas de lancement reel.
