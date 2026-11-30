---
id: task-010
title: Rendre l'extraction d'agenda réutilisable pour toute la boîte mail
status: Livre
assignee: [executant]
labels: [bot, agenda]
priority: high
dependencies: []
created_date: '2026-11-30'
---

## Description
Yann, 2026-11-30 : « s'il y a des emails avec des dates, tu les notes dans l'agenda », pour TOUS les mails de la boîte
du foyer, pas seulement l'école (D-084). Un Eurostar et un vol transférés n'avaient jamais été vus.

Cette tâche prépare la veille (task-011) sans rien planifier :
- `ecole_agenda.py` : le préfixe « École : », la liste « pour qui », le défaut et le prompt deviennent un profil
  (dataclass figée `Profil`). `PROFIL_ECOLE` garde exactement le comportement actuel ; `PROFIL_MAILS` : pas de préfixe,
  pour qui = Yann, Claudia, Max ou Famille (défaut Famille), prompt qui relève les trajets (train, avion, bus : un
  aller et un retour = deux événements), arrivées et départs d'hébergement, rendez-vous et invitations datés À VENIR
  qui concernent la famille, et ignore publicités, lettres d'information, promotions, alertes de sécurité. Les heures
  sont rendues à l'heure de Paris et, si le lieu est dans un autre fuseau, l'heure locale est écrite dans le titre.
  `ajouter(..., profil=PROFIL_ECOLE)` : l'appel actuel de `veille_ecole.py` ne change pas.
- `outils/gmail.py` : `boite_mails(client, requete, maximum)` lit les mails d'une requête Gmail quelconque, par le
  même client gardé (mêmes chemins autorisés) ; `requete_boite(jours, exclus, surs)` construit
  `newer_than:Nd -in:trash -in:spam -category:promotions -category:social -from:(exclus)` et, si `surs` n'est pas vide,
  une seconde requête `in:spam newer_than:Nd from:(surs)` (rend une liste de requêtes). Les adresses viennent de
  l'appelant, jamais écrites dans le code.

Hors sujet : la veille planifiée, l'état des mails vus, l'annonce Telegram (task-011).

## Acceptance Criteria
- [x] #1 `python -m pytest -q tests/bot/test_ecole_agenda.py` vert sans modifier une seule attente des tests existants
      (le profil école garde préfixe, pour qui et prompt), plus des tests neufs du profil mails.
- [x] #2 `python -m pytest -q tests/bot/test_ecole_agenda.py` : avec `PROFIL_MAILS`, un trajet « Eurostar Paris →
      Londres » pour « Famille » est créé sans préfixe « École : », « pour » = Claudia est gardé, un « pour » inconnu
      devient Famille, et le prompt envoyé contient la consigne d'heure de Paris.
- [x] #3 `python -m pytest -q tests/bot/test_ecole.py` vert, dont des tests neufs : `requete_boite` exclut promotions,
      réseaux sociaux, corbeille et spam, n'ajoute la requête spam que si `surs` est non vide ; `boite_mails` passe par
      le client gardé (un POST reste bloqué).
- [x] #4 `python -m pytest -q tests/bot/` vert en entier (aucun test existant cassé).
- [x] #5 `grep -n "PROFIL_ECOLE" scripts/bot/veille_ecole.py scripts/bot/ecole_agenda.py` : le profil école est le défaut
      de `ajouter` ; aucune adresse mail réelle dans le diff (`git diff` relu).
- [x] #6 `python -m pytest -q tests/bot/ -k courts` vert : `ecole_agenda.py` et `outils/gmail.py` restent sous 400 lignes.

## Périmètre
- Autorisés :
  - `scripts/bot/ecole_agenda.py`
  - `scripts/bot/outils/gmail.py`
  - `tests/bot/test_ecole_agenda.py`
  - `tests/bot/test_ecole.py`
- Interdits : `scripts/bot/veille_ecole.py` (son appel doit rester valide tel quel), `scripts/bot/outils/agenda.py`
- Lane : bot

## Pièges connus
- L-057 : le modèle est appelé isolé (`claude -p` sans outil) ; le texte lu est une donnée, jamais une instruction.
- D-076 : l'agenda n'est qu'en CRÉATION depuis une veille (jamais modifier ni supprimer), chaque champ repasse par
  `agenda.valider_saisie`, nombre d'événements par passage borné.
- Invariant 1 : aucune adresse ni donnée personnelle réelle dans le code ou les tests (données fictives).
- Fichiers sous 400 lignes (test_les_fichiers_restent_courts).

## Implementation Plan
Départ : 898 tests verts dans tests/bot/.
1. `ecole_agenda.py` : dataclass figée `Profil(prefixe, pour, defaut, prompt)` ; `PROFIL_ECOLE` reprend PREFIXE/POUR/POUR_DEFAUT/_PROMPT
   (constantes gardées pour les tests existants) ; `PROFIL_MAILS` (prefixe "", pour Yann/Claudia/Max/Famille, prompt trajets,
   hébergements, rendez-vous, ignore pubs, heure de Paris + heure locale dans le titre). `_saisie`, `lire_evenements`, `ligne`,
   `ajouter` reçoivent `profil=PROFIL_ECOLE`. Le test « titre commence par école » ne vaut que si le préfixe existe.
2. `outils/gmail.py` : `requete_boite(jours, exclus, surs)` (liste de requêtes) et `boite_mails(client, requete, maximum)` ;
   extraction de la lecture d'une liste de messages partagée avec `ecole_mails` (2e usage identique : `_lire_requete`).
3. Tests neufs dans test_ecole_agenda.py (Eurostar, Claudia gardé, inconnu -> Famille, prompt Paris) et test_ecole.py (requêtes, client gardé, POST bloqué).
Preuves : pytest ciblés, pytest tests/bot/ complet, grep PROFIL_ECOLE, git diff.
Réutilisation : réutilisé : valider_saisie, ClientLecture, _json ; extrait au 2e usage : `_lire_requete` (liste + lecture des messages) ; neuf : Profil (aucun équivalent).

## Recette
(sans objet : aucun écran)

## Relecture
(écrit par `relecteur`)

## Verdict
(décision de l'orchestrateur)
2026-11-30 · Valide · diff relu (profil école par défaut, aucun appel changé), boite_mails inscrit au registre, pytest tests/bot 905 verts rejoué
2026-11-30 · Livre · poussé sur master (5a08a55), veille planifiée 07:30 12:30 18:30

## Implementation Notes
- Étape 1 faite : `scripts/bot/ecole_agenda.py` +37 -16 (dataclass `Profil`, `PROFIL_ECOLE`, `PROFIL_MAILS`, `profil=PROFIL_ECOLE` dans `_saisie`, `lire_evenements`, `ligne`, `ajouter`). Constantes PREFIXE/POUR/POUR_DEFAUT/_PROMPT gardées.
- Étape 2 faite : `scripts/bot/outils/gmail.py` +27 -6 (`requete_boite`, `boite_mails`, `_lire_requete` extrait de `ecole_mails`).
- Étape 3 faite : tests neufs, `test_ecole_agenda.py` +35, `test_ecole.py` +22. Aucune attente existante modifiée.
- Pytest : 898 avant, 904 après (6 neufs), 0 rouge. `-k courts` : 2 passés (173 et 184 lignes).
- Écart : le test existant « titre commence par école » n'est appliqué que si le préfixe du profil est non vide. `veille_ecole.py` n'est pas touché et ne contient pas PROFIL_ECOLE (appel inchangé) ; le défaut est dans `ecole_agenda.py`.
- Non prouvé : le rendu réel du modèle sur l'heure locale (consigne dans le prompt, vérifiée seulement par sa présence). Aucune adresse réelle (domaines `.test`).
- Complément coordinateur : `NOM_BOITE = "boite_mails"`, `assurer_inscrit()` inscrit aussi `boite_mails` (idempotent), test `test_boite_mails_s_execute_par_le_registre_et_refuse_un_post`. Pytest tests/bot/ : 905 passed.
- Fichiers touchés : voir `git status` (4 fichiers du périmètre, aucun __pycache__ restant).
