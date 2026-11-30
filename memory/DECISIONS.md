# DECISIONS
_D-NNN : relire le fichier au moment d'écrire pour prendre le numéro suivant._

## D-001 — Stack : site statique public + Supabase (Auth + RLS) — PROPOSÉE (2026-09-04)
Contexte : Yann publie ses projets sur GitHub Pages (repo public), mais les données
(salaires, charges) doivent rester privées et partagées avec Claudia seulement.
Arbitrage : le code est public, les données ne sont jamais dans le repo. Elles vivent
dans Supabase (Postgres gratuit), protégées par Auth email/mot de passe (2 comptes,
inscription désactivée) et des politiques RLS. La clé anon publiée dans le HTML est
inoffensive sans session valide. Réutilise l'expérience Supabase de MaxVoyage.
Alternatives écartées : Google Sheets partagé (pas d'app), fichier chiffré côté client
(pas de multi-utilisateur simple), backend perso (hébergement à payer/maintenir).
Statut : à valider par Yann.

## D-001 — validée par Yann le 2026-09-04 ; front en HTML/JS vanille sans build.

## D-002 — Projet Supabase dédié, comptes créés à la main, allowlist par email (2026-09-04)
Contexte : le MCP Supabase MaxVoyage était injoignable (timeout) et mélanger deux apps
dans une base est fragile. Arbitrage : un projet Supabase propre à MaxBudget, créé par
Yann (1 min). Inscription publique désactivée ET table `membres` (email) consultée par
la RLS via `est_membre()` : double garde. La table sert aussi de liste des personnes
pour les revenus. Pas de service_role nulle part : l'import passe par SQL Editor.

## D-003 — Modèle : charge = type (egales | proport) + montant par mois (2026-09-04)
Extrait du classeur « Comptes 2025/2026 ». Montants négatifs = dépenses, positifs =
remboursements (CAF). Le prorata se calcule sur les revenus nets du mois. Les feuilles
2023 (par compte bancaire) et « Garde Max » ne sont pas importées en V0.

## D-004 — Déploiement Pages par workflow Actions depuis frontend/ (2026-09-05)
Pages « branche » n'accepte que / ou /docs. Un workflow `actions/deploy-pages` publie
frontend/ seul : le reste du repo (scripts, tests) ne part pas sur le site.

## D-005 — Provisionnement par script Management API, secrets dans .env (2026-09-05)
`scripts/provision.py` est idempotent (projet, schéma, import, comptes, config.js).
Le jeton PAT, le mot de passe DB et les mots de passe des comptes vivent dans .env,
jamais affichés (hook garde-secrets). Le repo GitHub a été créé avec le jeton git
déjà stocké dans le gestionnaire d'identifiants Windows, sans le lire en clair.

## D-006 — Pas de virement bancaire automatique (2026-09-05)
Boursorama n'expose pas d'API de virement aux particuliers ; DSP2 exige un prestataire
agréé (Bridge, Powens) sous contrat, et le scraping avec 2FA est fragile et dangereux.
Arbitrage : l'app calcule « qui vire combien où » (compte cible, IBAN masqué, montant
copiable, case « fait ») + rappel Telegram le 1er et le 5. Virement permanent côté
banque, l'app n'affiche que l'ajustement. Yann d'accord le 2026-09-05.
Abandonnés : simulateur garde (pas de garde actuellement), export (sans intérêt).

## D-007 — Découpage frontend en modules par responsabilité (2026-09-05)
Contexte : Lot A ajoute panneaux Charges/Comptes, bloc « à faire », ponctuels,
ajustements — `app.js` (211 lignes) aurait dépassé 400 lignes en un seul fichier.
Arbitrage : `api.js` (accès Supabase, aucune logique UI), `calc.js` (moteur pur,
inchangé dans son rôle), `ui-mois.js` (écran principal : revenus, charges par
catégorie, bloc à faire, ponctuels, ajustements), `ui-charges.js` (panneau gestion
charges), `ui-comptes.js` (panneau CRUD comptes), `app.js` (orchestrateur : routing,
auth, état partagé). Chaque module importe `etat` partagé depuis `app.js` plutôt que
de dupliquer les requêtes réseau.

## D-008 — package.json `"type": "module"` (2026-09-05)
`tests/test_calc.mjs` importait `calc.js` en ESM (`export`/`import`), mais
`package.json` déclarait `"type": "commonjs"` (bug préexistant, jamais exécuté
avec Node ≥ 22 qui applique strictement les extensions). Corrigé en `"module"` :
sans impact sur le navigateur (index.html charge déjà `app.js` en
`<script type="module">`, qui ignore package.json).

## D-009 — script `scripts/sql.py` générique, réutilisable pour toute migration (2026-09-05)
Sur le modèle de `provision.py::sql`, lit `.env` (SUPABASE_PAT, SUPABASE_REF) sans
jamais rien afficher, exécute un fichier .sql via la Management API. Complété par
`scripts/check_secrets.py` qui teste la PRÉSENCE d'une clé (jamais sa valeur) —
utilisé pour vérifier que les secrets Telegram sont absents avant de décider de ne
pas déployer l'Edge Function `rappel-virements`.

## D-010 — Rappel Telegram en chat privé avec Yann, déployé par script (2026-09-06)
Le bot BudgetCYM_bot parle à Yann en privé (pas de groupe créé). Claudia pourra être
ajoutée en créant un groupe et en relançant `scripts/deploy_rappel.py` après mise à jour
de MAXBUDGET_TELEGRAM_CHAT_ID. Planification pg_cron `0 7 1,5 * *` (UTC) par le script,
qui remplace la migration 003 manuelle. La fonction exige un JWT : un appel anonyme = 401.

## D-011 — Tâche planifiée MaxBudget-Bot : script livré, installation manuelle par Yann (2026-09-06)
Contexte : `Register-ScheduledTask` a renvoyé « Accès refusé » (HRESULT 0x80070005) dans
le shell de la session agent, non élevé (pas dans le groupe Administrators du token
courant). Un `New-ScheduledTaskPrincipal -LogonType Interactive` exige la création depuis
une session avec élévation UAC, que l'agent ne peut pas fournir. Arbitrage : livrer
`scripts/setup_task.ps1` (calqué sur MaxVoyage, idempotent) et `scripts/start_bot.ps1`
(boucle de relance + verrou anti-double-instance par PID, car pas de port à sonder comme
le serveur web MaxVoyage) tels quels, testés uniquement en foreground (`python
scripts/bot/bot.py` démarre, journalise, aucun secret). Yann doit lancer lui-même
`scripts\setup_task.ps1` en PowerShell administrateur une fois, puis
`Start-ScheduledTask -TaskName MaxBudget-Bot`.

## D-012 — Correctifs grammaire découverts en écrivant les tests (2026-09-06)
En écrivant les ≥15 cas de test de `commandes.py`, deux écarts trouvés par rapport au
brief (« août 2026 » sans « en », « rembours… » = positif) :
1. `RE_MOIS_NOM` exigeait `\ben (mois)` : « impots 345 aout 2026 » (sans « en ») ne
   matchait pas alors que le brief liste explicitement ce format. Corrigé en rendant
   « en » optionnel dans le regex.
2. Le mot-clé « rembours » servait à déterminer le signe (positif) mais restait dans le
   libellé passé au fuzzy match, faisant chuter le ratio sous le seuil 0,75 et renvoyant
   une ambiguïté au lieu d'écrire la charge. Corrigé en retirant « rembours\w* » du
   libellé avant le matching (le signe reste déterminé sur le texte d'origine).
Mnémonique : un cas du brief non testé littéralement (« août 2026 » vs « en août ») est un
bug qui dort.

## D-013 — MaxBudget supervisé par MaxOps, liens dans l'en-tête (2026-09-05)
Bloc MaxBudget ajouté à `../MaxOps/services.yaml` (process bot, tâche, API Telegram
avec garde anti-409, site Pages, fraîcheur log). Champ générique `links:` ajouté à
MaxOps (app.py + index.html) : site, GitHub, dashboard Supabase pour chaque projet.
MaxOps n'est pas un dépôt git : modifications non versionnées, documentées dans son README.

## D-014 — MaxOps : page en cartes KPI et sondage progressif (2026-09-05)
La page restait figée sur « Sondage… » : `/api/status` sondait tout d'un bloc en
~15 s (un process PowerShell par tâche planifiée, plus un aller-retour HTTPS vers
GitHub Pages). Découpé en `/api/projects` (inventaire, aucune sonde) puis
`/api/status/<projet>` appelé en parallèle : squelette immédiat, chaque carte se
remplit dès sa réponse. Rendu refait en cartes : verdict par projet, KPI « N / total »,
jauge une barre par sonde, liens, détail trié du plus grave au plus sain.
`/api/status` conservé pour le watchdog et le selftest.

## D-015 — refonte design : `mouvements` remplace `virements` (2026-09-06)
Le handoff design (inbox/design_handoff_maxbudget_refonte) demandait une check-list de
virements cochables, pas seulement les deux versements au commun. La table `virements`
(clé annee+mois+prenom) ne pouvait pas porter un mouvement quelconque : elle est remplacée
par un couple modèle/occurrence — `mouvements_recurrents` (défini une fois, mode
fixe/charge/part) et `mouvements` (une ligne par mois, générée à l'ouverture, `fait_le`
horodaté). Les deux versements au commun deviennent des récurrents `mode='part'`, ce qui
les rend modifiables comme les autres. Migration 005 additive : `virements` conservée
telle quelle, ses lignes recopiées ; elle sera retirée quand plus rien ne la lira.
Le montant d'un mouvement est recalculé à l'affichage tant qu'il n'est pas fait, puis figé
au moment de la coche — sinon un changement de charge réécrirait un virement déjà parti.

## D-016 — la règle de répartition devient surchargeable au mois (2026-09-06)
`lignes.regle` (nullable) surcharge `charges.regle` pour un mois donné ; `calculer()` lit
`ligne.regle ?? charge.regle`. Motif : certains mois demandent un partage différent sans
changer le réglage permanent de la charge. `calc.js` accepte les deux formes de dictionnaire
`lignes` (nombre nu ou objet `{montant_centimes, regle}`) pour ne pas casser `calc_cli.mjs`
ni les tests existants — équivalence vérifiée par un test dédié.

## D-017 — le rappel replie sur les récurrents quand le mois est vierge (2026-09-06)
L'Edge Function lit les `mouvements` en base, or ceux-ci ne sont créés qu'à l'ouverture du
mois dans l'app. Le rappel du 1er tombe précisément avant cette ouverture : il aurait
annoncé « aucun mouvement à faire » alors qu'il y en a. Elle liste donc les récurrents
actifs (titre, jour, qui) sans montant, celui-ci dépendant des charges du mois pas encore
saisies. Le bot, lui, génère les occurrences manquantes (scripts/bot/mouvements.py) parce
qu'il écrit ; la fonction de rappel ne fait que lire et n'a pas à créer de lignes.

## D-018 — MaxBudget devient MaxHome, suite mono-dépôt et mono-foyer (2026-09-06)
Le produit s'élargit au foyer entier (Budget, Tâches, bientôt Courses). Un seul dépôt, un
seul site, un seul projet Supabase, une seule Auth : les modules sont des écrans de la même
app, `membres`, la RLS `est_membre()` et le bot restent partagés. Renommage fait partout où
le nom est vivant (dépôt GitHub → Pages sur /MaxHome/, projet Supabase `maxhome`, secrets
`MAXHOME_TELEGRAM_*`, tâche planifiée `MaxHome-Bot`, MaxOps) ; le dossier local, le handle
`@BudgetCYM_bot` et les archives mémoire gardent l'ancien nom. Pas de `foyer_id` tant qu'un
seul couple utilise l'app : passer multi-foyer sera une migration additive, pas une refonte.
Les écrans s'assemblent à partir de blocs partagés (`frontend/blocs.js` : ligne cochable,
carte-liste, chiffres, ligne de réglage, panneau) plutôt que redessinés par module.

## D-019 — module Tâches : points = pénibilité, importance = ordre (2026-09-06)
Même patron que les mouvements : `taches_recurrentes` (modèle) génèrent des `taches`
(occurrences datées par période : le jour, le dimanche, le dernier du mois). Les points
d'une tâche faite sont sa pénibilité (la contrainte), figés à la coche ; l'importance ne
rapporte rien, elle trie la liste — sinon on récompense l'urgence, pas l'effort. Une
occurrence non faite dont la période est finie depuis plus d'un jour est purgée : on ne
rattrape pas un biberon d'avant-hier, et la liste « en retard » ne s'empile pas. Les tâches
« au besoin » (poubelle, verre) ne se génèrent pas : un geste les crée déjà faites.

## D-020 — module Courses : pas de modèle/occurrence (2026-09-06)
Les tâches et les mouvements ont un modèle récurrent qui engendre des occurrences ; les
courses non. Un article est ajouté, coché dans le magasin, puis vidé : le cycle est trop
court pour qu'un modèle apporte quoi que ce soit. Une seule table `courses`, plus une table
`courses_rayons` ordonnée par parcours de magasin (pas alphabétique) pour que la liste se
lise dans l'ordre où on marche. Le panier se vide en un geste au lieu de se décocher article
par article.

## D-021 — « fait <titre> » vise une tâche ou un mouvement, jamais au hasard (2026-09-06)
Le bot sert trois modules ; `fait <titre>` est ambigu. Règle : avec un titre, on cherche
d'abord parmi les tâches du jour, et on ne bascule une tâche que si le titre lui correspond
vraiment (seuil flou) ; sinon on retombe sur les mouvements. Sans titre, c'est toujours le
virement au commun de l'expéditeur — cocher une tâche exige de dire laquelle, on ne devine
pas à la place de l'utilisateur. Le fuzzy accepte désormais un mot du libellé : les titres de
tâches (« Étendre et plier le linge ») sont trop longs pour qu'un mot isolé atteigne 0,75 de
similarité globale.

## D-022 — un plancher de 1 point par tâche faite (2026-09-06)
Le frontend renvoyait 0 point pour une tâche hors liste sans pénibilité, le bot renvoyait 1 :
la même tâche valait 0 ou 1 selon le canal, et la balance divergeait silencieusement.
Tranché : cocher une tâche rapporte toujours au moins 1 point, sinon elle ne compterait pas
dans l'équilibre. Règle identique dans `frontend/taches.js` et `scripts/bot/taches.py`, avec
un test croisé qui exécute les deux et compare (`tests/bot/test_taches.py`).

## D-023 — une tâche prévue plusieurs fois s'affiche sur une ligne (2026-09-07)
« Laver les biberons » deux fois par jour faisait deux lignes ; la liste du matin dépassait
vingt lignes et se lisait mal. Désormais une ligne par tâche et par période, avec « 0/2 fait »,
cochée autant de fois que prévu : chaque coche prend l'occurrence de rang suivant. Le modèle
(`taches`) ne change pas, le bot continue de lister et cocher par occurrence ; seul le rendu
regroupe. La liste passe de 20 à 13 lignes sur le jeu de départ.

## D-024 — blocs de comportement à côté des blocs d'affichage (2026-09-07)
`blocs.js` donnait le HTML mais chaque écran réécrivait le même cycle : figer → fermer la
feuille → rendre → rouvrir sur PC → écrire → toast → rollback (check-lists), ou ouvrir →
soumettre → écrire → fermer → rendre → toast → rafraîchir (réglages). Ces cycles vivent
maintenant une seule fois dans `socle/blocs-checklist.js` et `socle/blocs-reglages.js` ; les
formulaires se composent avec `socle/blocs-form.js` (échappement et `value` garantis). Un écran
assemble affichage ET comportement, il n'écrit ni HTML équivalent ni cycle équivalent. Étend
l'invariant 6.

## D-025 — un module = un dossier et un descripteur ; app.js ne cite aucun module (2026-09-07)
`frontend/` se lit désormais comme le produit : `socle/` (partagé), `budget/`, `taches/`,
`courses/`. Chaque dossier porte un `mod-*.js` qui décrit le module (écrans, onglets, état
initial, référentiels, chargement, résumé d'accueil) ; `modules.js` les liste ; `app.js`
boucle dessus et ne connaît que le registre. Le socle reçoit le registre par injection
(`enregistrerModules`) plutôt que par import, pour éviter un cycle de modules ES. Ajouter un
module = un dossier, une ligne dans `modules.js`, ses sections dans `index.html`, ses tables,
son `.py` côté bot. Pas de microservices ni de backend dédié tant qu'un seul foyer utilise
l'app : Supabase + RLS est le backend (D-018).

## D-026 — les écritures d'un même élément sont sérialisées (2026-09-07)
L'affichage est optimiste : coche puis décoche rapprochées partaient en parallèle et la base
gardait celle qui arrivait en dernier, pas le dernier geste. C'est l'origine des « lignes
fantômes » restées cochées (L-013). `creerFileEcritures()` dans `blocs.js` enfile les écritures
par identifiant ; les éléments distincts restent parallèles. Les champs sont figés à
l'enfilement, jamais relus au moment de l'écriture.

## D-027 — les parts remplacent la pénibilité ; obligatoire et « à deux » sont des axes séparés (2026-09-12)
Handoff `inbox/design_handoff_maxhome_taches`. Trois changements liés, tous dictés par le même
souci : un seul chiffre, pas de coefficient à débattre.
1. La valeur d'une tâche est CHOISIE sur une échelle non linéaire `0,5 · 1 · 2 · 3 · 5 · 8`,
   stockée en quarts de part (entiers, comme les centimes pour l'argent — le quart permet de
   diviser exactement un 0,5 fait à deux). Chaque cran contient déjà le temps et la pénibilité :
   cinq bricoles du matin (4 parts) ne rattrapent pas une salle de bain (8). Les minutes restent
   affichées comme repère, jamais dans une formule. Abandonnés : `penibilite` 1-5, et la piste
   intermédiaire `points = (minutes / 5) × coef`.
2. `obligatoire` est un booléen INDÉPENDANT des parts : il ne rapporte rien. Un bonus créerait un
   second système de points en concurrence avec l'échelle. Il affiche un point rouge, il trie, et
   il alimente un KPI hebdomadaire calculé sur les seules tâches obligatoires — la réponse mesurée
   à « untel gère toujours l'incontournable ».
3. Fait à deux, les parts se DIVISENT (`qui` + `qui2`, base / 2 chacun). Jamais multiplier : sinon
   tout faire à deux devient la stratégie gagnante et la balance ne veut plus rien dire. L'écart
   par personne ne s'applique pas quand c'est fait à deux.
Les parts se figent à la coche (`taches.parts_quart`) : changer le barème ne réécrit jamais une
semaine passée. Rend D-019 et D-022 caducs (voir L-020).
Points tranchés à l'ouverture : le mot reste « parts » (pas « coups de main ») ; le palier 5 est
gardé même si aucune tâche de départ ne l'utilise ; `importance` reste en base sans usage ; l'écart
vaut exactement un cran.

## D-028 — `importance` meurt en silence si on oublie le rappel du soir (2026-09-12)
En basculant le tri de `importance` vers `obligatoire`, `supabase/functions/rappel-taches/index.ts`
restait le seul lecteur de `importance == 3`. Une colonne qu'on cesse de maintenir ne casse rien :
elle se vide, et le rappel du soir n'aurait plus rien envoyé, sans erreur ni log. Le filtre bascule
sur `obligatoire` dans le même lot. Règle générale : avant d'abandonner une colonne, chercher TOUS
ses lecteurs, y compris hors du dépôt front (Edge Functions, bot, cron).

## D-029 — le moment (matin / soir) vit sur la tâche récurrente, et il est nullable (2026-09-12)
La maquette de l'écran Jour montre deux cartes côte à côte, « Matin » et « Soir ». Aucune colonne
ne portait ce moment. Arbitrage : `taches_recurrentes.moment` (pas `taches.moment`) — le moment
d'une routine ne change pas d'un jour à l'autre, comme sa fréquence ou son obligation ; le mettre
sur l'occurrence obligerait à le recopier à chaque génération.
Nullable à dessein : une tâche hebdo, mensuelle ou « au besoin » n'a pas de moment, et une
quotidienne pas encore réglée reste NULL plutôt que de se voir imposer un choix arbitraire.
L'écran Jour la montre alors dans une carte « Sans moment » — une tâche n'est jamais invisible
parce qu'un réglage manque.
Limite acceptée : une tâche faite DEUX fois par jour (biberons, dents, table) n'a qu'un moment en
base, alors qu'elle appartient aux deux. Deux colonnes ou une table de moments seraient plus
justes, mais pour trois tâches dans un foyer, le réglage se corrige d'un tap. À rouvrir seulement
si l'usage le réclame.

## D-030 — le prénom de l'enfant vit en base, jamais dans le dépôt (2026-09-12)
Les titres de tâches portent le prénom de l'enfant (« Bain de … », « Déposer … ») : c'est ce que Claudia et Yann
veulent lire. Mais le dépôt est PUBLIC (invariant 1), donc le prénom ne peut pas être écrit dans
une migration versionnée. Arbitrage : les migrations créent les titres avec « le petit », et
`scripts/renommer_enfant.py` applique le prénom lu dans `.env` (PRENOM_ENFANT, ignoré par git).
Idempotent, réversible (`--inverse`). Le prénom n'existe donc qu'en base et dans un fichier local.
Corollaire pour les migrations futures : elles doivent accepter les DEUX formes de titre (avec le
prénom et avec « le petit »), sinon un `where titre in (...)` ne trouve plus rien après renommage
— c'est ce que fait 012_moment.sql.

## D-031 — le bot redémarre par le dossier de démarrage, pas par une tâche planifiée (2026-09-12)
`Register-ScheduledTask` et `schtasks /Create` sont refusés sur cette machine, même pour une tâche
au niveau utilisateur (`/RL LIMITED`) et même hors session élevée : la création de tâches planifiées
y est verrouillée par politique. D-011 et L-006 attendaient « Yann le fera en PowerShell admin » —
l'élévation n'aurait rien changé, ce n'est pas une question de droits de session.
Arbitrage : un raccourci `MaxHome-Bot.lnk` dans le dossier de démarrage de l'utilisateur
(`[Environment]::GetFolderPath('Startup')`), qui lance `scripts/start_bot.ps1` masqué. Aucun
privilège requis, le bot repart à chaque ouverture de session, et `start_bot.ps1` garde son rôle :
verrou anti-double-instance (`data/bot.lock`, PID mort = on écrase) et relance automatique 5 s
après un arrêt de `bot.py`.
Vérifié en réel : bot et superviseur arrêtés, verrou retiré, raccourci lancé comme Windows le
ferait — le bot est reparti sous un nouveau PID et a journalisé « bot démarré ».
Limite : le bot ne tourne que si la session Windows de Yann est ouverte. Un service (NSSM) ou une
Edge Function planifiée serait nécessaire pour une écoute 24/7 — inutile tant que le PC reste
allumé aux heures où le foyer s'en sert.

## D-032 — le bot groupe aussi les occurrences, et sépare le matin du soir (2026-09-12)
D-023 avait tranché « une tâche prévue plusieurs fois tient sur une ligne » pour l'application,
en excluant explicitement le bot (« il continue de lister par occurrence »). La raison invoquée
alors — une liste illisible — valait pourtant autant sur Telegram : le message du soir affichait
16 lignes pour 12 tâches, « Laver les biberons » deux fois, « Faire à manger » deux fois.
Le bot groupe désormais à l'AFFICHAGE (`regrouper_pour_affichage` dans taches.py, pure et testée),
avec le compte `(0/2)` seulement quand la tâche est prévue plusieurs fois. Le CIBLAGE et la COCHE
restent par occurrence : `fait biberons` coche le rang suivant, pas les deux — une non-régression
que le test `test_basculer_biberons_ne_coche_qu_une_occurrence` protège (vérifié par mutation :
saboter la coche fait bien échouer le test).
Depuis 012_moment.sql, la liste se lit en deux blocs « Matin » / « Soir », plus un bloc pour les
tâches sans moment, jamais perdues.
Le rappel de 19h suit la même logique de ton : « à faire avant ce soir » pour ce qui est encore
faisable, puis un constat neutre « Pas fait ce matin ». Réclamer à 19h une tâche du matin comme si
elle restait à faire est un reproche creux ; la faire disparaître trahirait le but du module, qui
est justement de rendre visible ce que chacun porte.

## D-033 — MaxHome s'installe comme une app, mais sans service worker (2026-09-12)
`frontend/manifest.webmanifest` + cinq icônes (`frontend/icones/`, générées par
`scripts/generer_icones.mjs`, rejouable) rendent l'app installable sur l'écran d'accueil :
icône, plein écran sans barre d'URL, barre d'état au bleu du projet.
Piège du sous-chemin : le site est servi sous `https://kimen26.github.io/MaxHome/`, pas à la
racine du domaine. `start_url` et `scope` sont donc RELATIFS (`./`) ; un `/` initial pointerait
sur `kimen26.github.io/` et casserait l'installation. Vérifié en servant `frontend/` sous
`/MaxHome/` en local, pas seulement raisonné.
**Pas de service worker**, volontairement. Toute donnée utile vient de Supabase : un cache
n'apporterait rien hors ligne, et le risque dominant est inverse — un worker mal purgé sert un
JS périmé à Claudia et Yann, qui ne vont pas vider un cache navigateur. Chrome et Brave
installent une PWA sur la seule base d'un manifeste valide avec icônes et `display: standalone`.
Position réversible : si un besoin hors-ligne réel apparaît, un worker minimal (coquille
seulement, network-first sur le HTML, versionné, purge à l'activation) s'ajoutera sans toucher
au manifeste.

**Remplacée par D-034** : le besoin hors-ligne réel est apparu (courses en magasin), le worker a
été ajouté.

## D-034 — service worker ajouté, hash calculé dans le workflow (pas de build local) (2026-09-12)
Le besoin qui manquait à D-033 est arrivé : la liste de courses doit rester utilisable dans le
magasin, là où le réseau est mauvais. Calqué sur `MaxPlay/site/sw.js` (stratégie par type) et
`MaxPlay/studio/minijeux/scripts/gen-sw-version.mjs` (hash de contenu, jamais de version en dur).
Le risque que D-033 redoutait (un worker mal purgé sert un JS périmé sans recours pour Claudia et
Yann) est résolu, pas contourné :
- `frontend/sw.js` — coquille (tout `frontend/`, listée par parcours du disque, jamais à la main)
  en cache-first, versionnée par un hash de contenu. Supabase (tout hôte contenant `supabase`) en
  **network-first, jamais mis en cache** : deux téléphones écrivent dans la même base, un cache
  ici créerait des divergences invisibles entre Claudia et Yann — non négociable. Google Fonts en
  stale-while-revalidate. `skipWaiting()` + `clients.claim()` à l'activation : la mise à jour ne
  demande aucun geste (fermer un onglet, vider un cache) que Claudia et Yann ne sauraient pas faire.
- `scripts/gen-sw-version.mjs` — différence clé avec MaxPlay : **MaxHome n'a aucune étape de
  build** (`.github/workflows/pages.yml` publie `frontend/` tel quel). Le hash est donc calculé
  DANS le workflow, juste avant `upload-pages-artifact` (`node scripts/gen-sw-version.mjs`), pas
  via un `npm run build` local qui n'existe pas. Vérifié : changer un fichier de `frontend/` puis
  relancer le script change bien le hash (`caa85942267c` → `71c56980c74e` sur un octet ajouté à
  `style.css`, confirmé une seconde fois proprement après un faux négatif de protocole de test).
- Vérifié avec Playwright, `frontend/` servi sous `/MaxHome/` (condition réelle GitHub Pages, pas
  à la racine) : le worker s'enregistre, la coquille (39 fichiers) est bien en cache après le
  premier chargement, **une requête vers `*.supabase.co` n'est jamais mise en cache** (test explicite,
  le plus important), et un second chargement réseau coupé affiche l'app.

## D-035 — Un bandeau sans reprise possible n'affiche pas de bouton, et l'attente n'est pas rouge

Contexte : correction du démarrage sur token pas encore valide (L-029). Trois choix d'affichage
ont été tranchés au passage, tous visibles sur `data/captures/token/`.

**Bandeau OU toast, jamais les deux.** `echec()` appelait les deux avec le même texte : Claudia et
Yann voyaient le message deux fois à l'écran, ce qui se lit comme deux pannes distinctes (visible
sur la capture d'origine du rapport). Le bandeau seul suffit — il est persistant, le toast s'efface.

**Pas de bouton « Réessayer » quand retenter redonnerait la même erreur.** `bandeauErreur(msg, null)`
affichait quand même le bouton, qui ne faisait que masquer le bandeau. Un bouton qui ne répare rien
apprend à ne plus faire confiance aux boutons. Désormais `$("#btn-reessayer").hidden = !reessayer` :
pas d'action de reprise fournie, pas de bouton. La reprise manuelle reste en place partout où elle
a un sens (pannes réseau), c'est seulement l'attente automatique qui s'en passe.

**L'attente s'affiche en ambre, pas en rouge.** Une reprise automatique en cours n'est pas une
panne. Pour des parents, rouge veut dire « c'est cassé, appelle ton fils ». Variante `.patience`
sur le bandeau, palette ambre déjà présente (`--ambre-texte` sur `--ambre-fond`, contraste ~7:1,
au-delà du 4.5:1 exigé). Le message dit ce qui se passe et ce qu'il faut faire — rien :
« Connexion en cours de validation… », et non le brut « JWT issued at future ».

Vérification : `tests/recette_token.mjs` rejoue la séquence réelle (token refusé au démarrage,
puis `TOKEN_REFRESHED`) et mesure sur le DOM — message unique, pas de bouton, pas de jargon, puis
bandeau parti et cartes réellement peuplées. Les deux captures ont été ouvertes, pas seulement le
log (L-009, L-028).

## D-036 — Fidélité à la maquette : les blocs s'adaptent, le shell change, les cibles passent par ::before (2026-09-13)

Contexte : `inbox/Audit Refonte/…/AUDIT-ecarts.md` a montré pourquoi la refonte Tâches/Courses du
2026-09-12 ne ressemblait pas à la maquette : les gabarits Budget avaient été réutilisés « parce
qu'ils existaient » (invariant 6 lu comme une interdiction de redessiner), les tokens du handoff
n'avaient jamais été fusionnés, la navigation par module (D-025) ne pouvait pas porter la barre
basse à quatre entrées, et la règle 44 px avait grossi le visuel au lieu de la zone tapable.
Yann : « je veux retrouver le visuel… menu clair et central. C'est la cible ! ». Cinq arbitrages,
détaillés dans `docs/briefs/refonte-fidelite.md` :

1. **Fidélité > invariant 6** sur les écrans couverts par la maquette : les blocs du socle
   gagnent des variantes compactes (`.carte-tete`, `.ligne`, `ligneCoche({ compacte })`), ils ne
   sont pas contournés. Un écran ne garde pas un gabarit hérité au motif qu'il existe.
2. **Cibles tactiles** : taille VISUELLE de la maquette, zone tapable ≥ 44 px par le `::before`
   de `.cible44`. Exception documentée à rules/mobile-parents.md (48 px) : ici les utilisateurs
   sont Claudia et Yann, et Yann a demandé la densité de la maquette. Les mini-cycles du tableau
   Parts (minutes, écart, moment) restent sans zone élargie : deux `::before` de 44 px à 2 px
   d'écart se recouvrent et le tap tombe sur le mauvais (constaté par Playwright).
3. **Shell** : barre basse GLOBALE Tâches · Budget · Courses · Réglages ; segmenté d'en-tête par
   module ; « Réglages » est un module synthétique assemblé par le socle depuis le champ
   `reglages` des descripteurs (Parts | Charges | Comptes | Magasin). Le menu « Plus » disparaît ;
   D-025 tient toujours (app.js ne cite aucun module), seul le contrat du descripteur change.
4. **Budget compact** : un écran Mois (salaires, trois chiffres, À faire/Fait, charges en deux
   colonnes, « Ce mois seulement », FAB → « Ligne de ce mois »). L'ancien écran Charges fusionne
   dedans ; la référence par charge devient Réglages · Charges ; Récurrents + Comptes deviennent
   Réglages · Comptes. « Ce mois seulement » = charges `ponctuel` (elles entrent dans le commun)
   ET régularisations entre nous (table `ajustements`, transfert perso → perso qui corrige les
   restes) : les deux ne valent que ce mois-ci, elles vivent dans la même carte.
5. **Blocs hérités retirés** : « Par catégorie » sous la grille Semaine, liste Catégorie/consigne
   sous le tableau Parts. Modifier/Retirer une récurrente : tap sur son titre dans le tableau.

Et une règle de méthode qui en découle : **un CSS par module** (`budget.css`, `taches.css`,
`courses.css`) + `style.css`/`socle.css` pour le socle, pour que plusieurs agents travaillent en
parallèle sans se marcher dessus — c'est ce qui a permis de livrer les quatre lots le même jour.

Vérification : `tests/planche_maquette.mjs` met chaque capture à côté de son image de référence
(`tests/outils/capture_maquette.mjs` rend la maquette dans Playwright) ; onze planches regardées.

## D-037 — Module Agenda : les voyages en base, les vacances lues à la volée, la zone en paramètre (2026-09-22)

Contexte : Yann veut « une zone avec tout ça » — les voyages de MaxVoyage, un calendrier, les
vacances scolaires par zone. Exploration de MaxVoyage : c'est un veilleur de prix d'avion local
(FastAPI + SQLite, jamais déployé) ; ses « voyages » sont quatre carnets HTML écrits à la main
sous `frontend/voyages/`, pleins de données personnelles (dates, budget, âge de l'enfant), sans
aucune table ni export. Aucun code, aucun compte, aucune base partagés avec MaxHome.
Arbitrages :
1. **Les carnets ne migrent pas.** Le dépôt MaxHome est public (invariant 1) : seul le
   nécessaire au calendrier entre en base — `voyages(titre, lieu, debut, fin, note)`, saisis
   dans Réglages · Voyages. Le détail reste dans MaxVoyage ou dans la note. Les quatre voyages
   réels ont été posés en base par un script `inbox/` (jamais commité).
2. **Les vacances scolaires ne sont pas stockées** : l'app lit l'API publique
   data.education.gouv.fr (même source que `MaxVoyage/backend/holidays.py`, CORS ouvert,
   vérifié) depuis le navigateur, cache `localStorage` 7 jours, repli sur le cache périmé hors
   ligne — annoncé à l'écran (« hors ligne, liste peut-être ancienne »), jamais une liste vide
   silencieuse. Pas de table, pas d'Edge Function, rien à maintenir côté serveur.
3. **La zone du foyer vit dans `parametres(cle, valeur)`**, une table clé/valeur générique
   (première clé : `zone`), pas une colonne ni une constante. L'écran Vacances compare les
   trois zones ; changer la zone du foyer est un bouton explicite, pas un effet de la
   consultation. Défaut « Zone C » dans le code (comme MaxVoyage) tant que la clé manque.
4. **Fériés calculés en JS** (Pâques par Meeus, 11 fériés de métropole) : aucune source à
   interroger pour une règle stable depuis un siècle.
5. **La grille du mois a son propre mois** (`etat.agenda`), pas le sélecteur partagé du Budget
   (`avecMois`) : on feuillette l'agenda à plusieurs mois, on regarde le budget au mois courant.
6. Le shell absorbe un cinquième module sans réglage : barre basse en colonnes automatiques,
   segmenté Réglages à cinq entrées qui passe le libellé sur deux lignes à 320 px, barre PC qui
   replie sur deux lignes. Un sixième module ne touchera pas ces feuilles.
Alternatives écartées : servir les carnets HTML depuis MaxHome (données perso dans un dépôt
public) ; un iframe vers MaxVoyage (jamais hébergé, local seulement) ; une table `vacances`
remplie par cron (une source de vérité de plus à synchroniser pour une donnée publique).

## D-038 — Réglages des tâches : par thème, part spé, « à deux » pour tout, chacun ses parts (2026-09-24)

Contexte : retour de Yann sur Réglages · Parts — texte d'intro trop long, colonne « Jour »
incomprise, « À 2 » sans intérêt en réglage, écart d'un cran trop rigide pour « déposer le
petit » (ça coûte plus de temps à Claudia).
Arbitrages :
1. **Un tableau par thème** (la catégorie existante : Cuisine, Ménage, Max…), pas par cadence.
   Dans un thème : quotidien, hebdo, mensuel, au besoin. Les tâches « au besoin » apparaissent
   enfin dans les réglages (elles n'étaient dans aucune carte de cadence).
2. **Colonne « Rythme »** : « 2×/j », « 3×/sem. », « 1×/mois ». C'est un minimum, pas un plafond ;
   une mensuelle peut valoir 2× (le 1× figé des mensuelles a disparu). La fréquence se change
   dans la fiche, pas au tap : un mauvais tap créerait des occurrences.
3. **Part équiv / part spé** : `taches_recurrentes.parts_spe` (jsonb prénom → quarts) remplace
   `ecart_prenom` (colonne gardée, plus lue). Migration 017 a repris l'écart existant tel quel
   (Dépose école : Yann 3, Claudia 2 — à vérifier par Yann, qui dit l'inverse).
4. **À deux possible sur toute tâche**, choisi à la coche ; `partageable` n'est plus lu. Chacun
   prend SES parts pleines (ça pousse au partage), réductibles à ⅔ ou ⅓ dans le détail — pas de
   micro-réglage. Lecture retenue de « 1/3 2/3 ou full » : la part de chaque personne, pas un
   partage d'un total. Stockage : `taches.parts_quart2` + `tiers`/`tiers2` ; une ligne à deux
   d'avant 017 (`parts_quart2` null) garde l'ancienne règle (base divisée), la balance passée
   ne bouge pas. Crédit au tiers = flottant, affiché au centième (« 0,67 »).
5. **L'explication passe dans une feuille** ouverte par « ? » ; l'en-tête dit « Tâches —
   Répartition des tâches de la maison en « parts » » ; l'entrée du segmenté Réglages
   s'appelle « Tâches ».
6. Le bot fige désormais les parts de la personne qui coche (`parts_de`), il figeait la base
   brute et ignorait l'écart.
Alternatives écartées : parts au tiers arrondies au quart entier (0,5 × ⅓ et ⅔ tombaient sur la
même valeur) ; un moment par occurrence (« Nourrir Max » matin/midi/soir) — une tâche 3×/j sur
une seule ligne suffit en réglage, le découpage par carte attend l'avis de Yann.

## D-039 — Répartition dite en clair, charges sur une colonne au téléphone (2026-09-28)

Contexte : Yann, sur Réglages · Charges et l'écran Mois : « hyper pas clair le bouton des 50/50
ou prorata… tout est écrasé, les lignes et mots ne se terminent pas ». À 360 px, le segmenté
gris « 50/50 | Prorata » débordait de la ligne et son état actif ne tenait qu'à une nuance
(blanc sur gris) ; les charges en deux colonnes laissaient ~90 px au libellé (« Crédit
immobilie », « Alimentat »). Les deux venaient de la maquette, suivie à la lettre (D-036 §1).
Arbitrages — le retour d'usage prime sur la maquette, à 360 px :
1. **Un seul bloc de choix** `choixDetaille` (socle/blocs.js) : chaque option dit ce qu'elle
   implique sous son titre (« Prorata » / « C 47 % · Y 53 % », calculé sur les salaires du mois
   par `budget/repartition.js`) ; l'actif est plein bleu ET coché ✓. Utilisé partout où l'on
   choisit une règle : Réglages · Charges, feuille d'une charge, feuille « Ligne de ce mois ».
   Vocabulaire gardé (50/50, Prorata) ; « Clé % » → « Clé fixe », « Perso » → « Un seul paie ».
2. **Réglages · Charges empilé** : libellé + référence, puis le choix en pleine largeur, puis
   l'écart du mois en toutes lettres (« Ce mois : −1 250,00 € · Garder comme référence »). Les
   colonnes Référence | Règle | Ce mois et le « = / ≠ » disparaissent. Une charge en « dernier
   montant » montre ce dernier montant. L'écran règle la règle PAR DÉFAUT (il montrait la règle
   du mois et enregistrait celle par défaut) ; une exception du mois est écrite sous la ligne.
3. **Écran Mois** : charges sur une colonne sous 640 px, deux au-dessus ; libellé 15 px qui
   passe à la ligne, règle et écart écrits dessous (la pastille ambre, couleur seule, disparaît).
   Salaires avec prénoms entiers, total commun en pleine largeur, restes côte à côte, À faire /
   Fait sans double cadre, « Ce mois seulement » en 15 px.
4. Une charge dont la catégorie n'est pas dans `CATEGORIES` s'affiche après les autres au lieu
   de disparaître des deux écrans.
Écart assumé à la planche maquette (mois, charges-ref). Tailles de texte des `.mvt` scopées à
`.carte-mvts` : les Tâches gardent leur densité.

## D-040 — Montant habituel, Réglages · Charges en liste, mise à jour sans geste (2026-09-28)

Contexte : Yann, capture à l'appui, le soir du déploiement de D-039 : « on ne voit pas ce qui est
sélectionné, à quoi sert le champ Dernier, on ne peut rien en faire… c'est quoi la logique ? ».
Deux constats. (a) Sa capture montrait une version d'au moins deux déploiements plus tôt : la
coquille servie cache-first ne se renouvelait qu'à la deuxième ouverture complète, jamais pour
une app ramenée au premier plan. (b) `defaut_dernier` n'avait AUCUN effet : `prefixe()` le lisait
mais n'était appelée nulle part ; chaque mois se tapait à la main, la « référence » n'était qu'un
placeholder gris. Arbitrages :
1. **Montant habituel** (`budget/habituel.js`) : par charge, « Toujours le même » (montant noté,
   `defaut_dernier = false`) ou « Change chaque mois » (dernier saisi, à défaut le noté). Pas de
   migration : les deux colonnes existaient.
2. **Remplir d'un geste, jamais en silence** : un bandeau en tête de l'écran Mois dit combien de
   charges manquent (« les virements ne sont justes qu'une fois toutes remplies ») et propose
   « Remplir avec les montants habituels » — une seule écriture (`api.majLignes`). Écarté : créer
   les lignes automatiquement à l'ouverture d'un mois — écritures invisibles, mois futurs figés
   avec un montant qui peut changer d'ici là, divergence avec le bot et le rappel Telegram.
3. **Réglages · Charges = une liste qui se lit** (nom, « Toujours le même · 50/50 », montant
   habituel, chevron) ; tout réglage se fait dans la feuille de la charge
   (`ui-charge-feuille.js`), choix locaux jusqu'à « Enregistrer ». Remplace les choix en ligne
   de D-039 §2. Depuis cet écran la feuille est toujours une feuille, même sur PC (pas d'aside).
4. **Mise à jour sans geste** (index.html) : `updateViaCache: "none"`, `update()` à chaque retour
   au premier plan, rechargement au `controllerchange` — différé à l'arrière-plan si un champ a
   le focus ou qu'une feuille est ouverte. Porte : `tests/recette_mise_a_jour.mjs` (vérifiée
   rouge sur l'ancien index.html).
Les 16 charges réelles sont toutes « Change chaque mois » : c'est à Yann de passer en « Toujours
le même » celles qui ne bougent pas (le geste Remplir marche dans les deux cas).

## D-041 — Tâches : le temps fait les parts, créneaux, étapes, variantes, répétable (2026-09-28)

Contexte : Yann trouve Réglages · Tâches encore confus. Ce qu'il veut régler : le temps (les
points, « on s'en fout au fond »), obligatoire ou pas, le rythme, et « répét oui/non ». Il a
relu et corrigé toute la liste des tâches, découpée en étapes (lessive, Roborock, débarrasser).
Arbitrages :
1. **1 part = 5 minutes, 0,5 sous 3 minutes.** `minutes` devient la source, `parts_quart` est
   recalculé à l'enregistrement et reste ce que lisent bot, rappel et balance (rien d'aval ne
   change). La fiche ne parle jamais de parts. Plus d'échelle, plus de « + » pénibilité : on
   estime le temps ressenti. Le check `parts_quart in (échelle)` de 008 est retiré (018).
2. **Créneaux** pour le quotidien : matin, midi, soir, nuit, chacun tous les jours, en semaine
   ou le week-end (« nourrir Max » : midi seulement le week-end). Une occurrence par créneau du
   jour, rang = index du créneau (jamais renuméroté : l'index unique reste stable), moment écrit
   sur l'occurrence (`taches.moment`). Cartes Midi et Nuit à l'écran Jour quand elles servent ;
   « Sans moment » devient « Dans la journée ».
3. **Étapes** = récurrents enfants (`parent_id`). Le parent ne crée rien, ses étapes suivent son
   rythme (thème et fréquence recopiés à l'enregistrement du parent). Écran Jour : une ligne par
   tâche regroupée (« 0/2 »), la case coche toutes les étapes restantes pour soi, le détail les
   coche une à une (on se partage parfois : redescendre une heure après). Étape `facultatif` :
   aucune occurrence, un « + » dans le détail l'ajoute faite (vaisselle à la main). Dans les
   cartes Semaine/Mois les étapes restent des lignes à part (titres explicites) : assez lisible
   pour trois étapes, à revoir si ça gêne.
4. **Variantes** (`variantes` jsonb, nom + minutes) : réchauffer / commandé / cuisiner. Première
   variante par défaut à la coche, changeable dans le détail ; `taches.variante` garde le choix.
5. **Répétable** : « +1 » sur une ligne déjà faite = une occurrence de plus, faite par moi, sans
   ressaisie (biberon après la sieste, courses en plus). Le rythme reste un minimum.
6. **Liste à lire, fiche pour saisir** : plus de boutons-cycles dans les lignes de Réglages (on
   ne voyait plus ce qui se lisait et ce qui se réglait). Chacun son temps et plusieurs façons
   de faire sont repliés en petit sous le temps. Les étapes s'ouvrent depuis la fiche.
7. La liste réelle vit en base (`inbox/taches_liste_2026-09-28.sql`) : anciennes lignes
   reprises par id quand c'est la même corvée, les autres désactivées, historique intact.
Alternatives écartées : un moment par récurrent + fois (ne dit pas « midi le week-end ») ;
étapes en jsonb dans le parent (chaque étape doit se cocher et se créditer seule) ; « + »
pénibilité (Yann n'en a pas voulu, il donne des minutes ressenties).

## D-042 — Une charge tient sur une rangée, son argent a un compte, le mois dit ce qui manque (2026-09-28)

Contexte : Yann, sur D-040 : « plus clair, mais tu perds une place de ouf : tout doit tenir sur
une ligne — nom, 50/50 | Prorata, montant modifiable, où cet argent doit être déplacé » ; et à
l'écran Mois : « préciser Septembre 2026 (fin de mois) » ; « j'ai juste noté les 2 salaires, tu
me dis que tout est fait ??? ». Enquête : les 2 virements de septembre avaient été cochés le
13/09 à 22:56 par un test, avant la saisie des salaires (montants figés en 50/50, L-041).
Arbitrages :
1. **Rangée compacte** (ui-charges-ref.js) : nom (→ feuille pour le reste), bouton de partage
   qui AFFICHE sa valeur en mots (« 50/50 », « Prorata » ; tap = bascule, écrit tout de suite ;
   « Clé 60 % » / « Un seul paie » ouvrent la feuille), montant éditable (tapé = « Toujours le
   même », vidé = « Change chaque mois », en italique le dernier repris), « va sur » (compte).
   Au-dessus de 640 px, une ligne. Remplace la liste lecture seule de D-040 §3.
2. **Compte à remplir sans migration** (compte-charge.js) : « Commun » par défaut (les virements
   au commun couvrent déjà les charges) ; un autre compte = un mouvement récurrent mode
   `charge` (commun → compte, ou compte du payeur pour « Un seul paie »), que le calcul, le bot
   et le rappel savent déjà traiter. Au plus un récurrent actif par charge ; le virement non
   coché du mois affiché suit le changement. Écarté : `charges.compte_id` + nouveau mode (calcul
   JS et Python, bot à redéployer, confrontation L-014). Aucun compte n'existe encore en base :
   l'écran dit de les créer dans Réglages · Comptes.
3. **Le mois dit ce qui manque, dans l'ordre** (etat-mois.js, une seule fonction pour l'accueil,
   le sous-titre et la carte À faire) : salaire à noter → charges à remplir → virements à faire
   → tout viré → aucun virement prévu. « Tout est fait » n'apparaît plus tant qu'un salaire ou
   une charge manque. Un virement coché dont le montant figé ne correspond plus au calcul porte
   une note ambre (« décoche puis recoche ») ; pas de recalcul automatique (D-015 tient).
4. Titre « Septembre 2026 (fin de mois) », carte « Salaires de fin de mois » : le mois est celui
   du salaire reçu à sa fin. Reste négatif en rouge ; prorata « salaires à saisir » tant qu'un
   seul salaire manque (il affichait « C 0 % · Y 100 % »).
Données : les 2 virements de septembre décochés en base (même geste que « Annuler la coche »).

## D-043 — Ajouter et terminer une charge depuis Réglages · Charges (2026-09-28)

Contexte : Yann veut ajouter des lignes (catégorie + titre) et mettre fin à d'autres, rangées
dans une catégorie « Terminées » en bas. Arbitrages :
1. « + Ajouter une charge » (feuille : nom, catégorie, 50/50 | Prorata, défaut Prorata) crée une
   charge régulière qui reprend le dernier montant ; le montant se règle ensuite dans la rangée.
   Nom vide ou déjà pris par une charge active : refusé.
2. « Terminer cette charge » (feuille, avec confirmation) = `actif: false`, pas de suppression :
   les mois passés gardent leur montant. Carte « Terminées (N) » repliée en bas, « Reprendre ».
3. Écran Mois : une charge terminée n'est plus proposée (ni bandeau, ni « Remplir »), mais reste
   affichée dans un mois où elle a une ligne — sinon son montant compterait sans être visible.
Réalisé par un sous-agent Sonnet sur spec, vérifié ici (captures 320/360, recette connectée).

## D-044 — Chaque déplacement d'argent se coche, avec qui l'a fait (2026-09-29)

Contexte : Yann : « on coche les virements vers le compte joint, mais toutes les autres actions
faut les cocher aussi, tous les déplacements un à un, et note qui l'a fait ». Enquête : 4 comptes
existent désormais, dont 3 communs (courant joint, joint épargne, joint du crédit). Le choix
« va sur » d'une charge excluait TOUS les comptes communs : impossible d'envoyer le crédit ou
les livrets ailleurs, donc aucun virement de charge dans la liste À faire.
Arbitrages :
1. « Commun » = le compte commun PRINCIPAL (premier par id, `compteCommun()`), les autres
   communs sont des destinations comme un livret. Pas de colonne « principal » : un seul usage.
2. `mouvements.fait_par` (migration 019), posé à la coche par l'écran Mois (prénom connecté)
   et par le bot, effacé à la décoche et par « annuler ». Coches passées : null, pas inventées.
   Affiché « 28/09 · Yann » dans Fait et « Fait le 28/09 par Yann » dans le détail.
3. Les récurrents « part » pointent vers le commun principal (ils avaient compte_vers null).
Reste à faire côté données : choisir « va sur » pour chaque charge qui part ailleurs
(Réglages · Charges) ; chacune devient alors un virement à cocher chaque mois.

## D-045 — Le carnet de voyage entre dans MaxHome : lieux, résas et pièces en base, le récit en texte (2026-09-29)

Contexte : Yann veut une fiche de voyage « utile pour tout » sur le téléphone : carte, lieux
ajoutés par l'appli ou le bot et localisés par l'IA, un topo, les réservations (qui, combien,
code, dates) et les QR codes hébergés. Il rappelle que rien ne doit finir sur le dépôt public.
D-037 avait laissé les 4 carnets HTML dans MaxVoyage (jamais hébergé, donc invisibles sur le
téléphone) pour cette raison. Arbitrages (détail d'exécution : docs/briefs/carnet-voyage.md) :
1. **Les données du carnet vivent en base, derrière la RLS**, jamais dans git : même régime que
   les salaires. Le HTML ne migre pas tel quel ; il est converti une fois (inbox/, ignoré).
2. **Trois listes typées et un texte**, pas un document : `voyage_lieux` (carte, jour par jour,
   bot ligne à ligne), `voyage_resas` (code, prix en centimes, payé par), `voyage_pieces` +
   bucket Storage privé `voyages` (URL signées), `voyages.topo` en markdown léger (prose que
   l'IA réécrit d'un bloc). Carte, jour par jour et budget se **déduisent**, rien n'est stocké
   deux fois. Écartés : un JSONB par voyage (bot et appli écrivent le même document, pas de
   requête « prochaine résa ») ; le HTML en base (non éditable au téléphone).
3. **Carte Leaflet chargée à la demande (cdnjs), tuiles OSM** — ce qu'utilisaient déjà les
   carnets. Géocodage Nominatim (gratuit, sans clé, 1 requête/s). L'IA (Claude haiku par le CLI
   local du bot, D-011) n'intervient qu'en second recours pour localiser, et pour réécrire le
   topo : zéro coût d'API.
4. **Hors ligne à l'aéroport** : les pièces d'un voyage proche (≤ 14 jours) ou en cours sont
   copiées dans Cache Storage à l'ouverture de la fiche.
5. Heures des résas en heure locale du lieu, sans fuseau (`timestamp`) : un vol affiche l'heure
   du billet, pas l'heure de Paris convertie.

## D-046 — Chaque ligne du mois se valide dans sa catégorie (2026-09-29)

Contexte : Yann, capture du téléphone à l'appui : « c'est TOUTES les lignes qui doivent se faire
valider, laisse-les dans leur catégorie, ajoute la case et le nom quand c'est fait avec la date ».
Arbitrages :
1. La coche vit sur la ligne du mois (`lignes.fait_le`, `lignes.fait_par`, migration 021), pas
   sur la charge : chaque mois se revalide. Affichée « ✓ Yann · 29/09 », décochable.
2. Pas de montant saisi, pas de validation (toast « Saisis d'abord le montant »).
3. Une charge envoyée vers un autre compte (récurrent mode charge) : sa ligne porte LA case et
   dit « va sur <compte> » ; son mouvement sort de la carte À faire mais reste en base, coché
   en même temps (montant figé) pour que le bot et le rappel Telegram restent justes.
4. L'état du mois compte les lignes non validées : « N à valider », « Tout est validé ».
5. Case commune `.case` (socle.css, 26 px, tap 48 px) + `caseACocher()` dans blocs.js : une
   seule case pour mouvements, charges et « Ce mois seulement ».
Hors périmètre : le bot ne sait pas valider une ligne de charge (seulement les mouvements).
Dev et tests par un sous-agent Sonnet sur spec, vérifiés ici (captures 360/320, portes).

## D-047 — Carnet V2 : le récit en blocs typés, le budget en enveloppes, la fiche en tableau de bord (2026-09-30)

Contexte : Yann, sur la V1 (D-045) : éditer « en bloc », cadrer les grandes lignes du budget puis
cocher ce qui est fait à tel prix, et une fiche « dynamique, visuelle, qui invite à préparer son
voyage » — sur PC, des lignes pleine largeur ne vont pas. Arbitrages (détail : brief carnet-voyage.md §V2) :
1. **Le topo devient des blocs** (`voyage_blocs` : resume | info | astuce | attention). Un bloc
   s'édite seul, le bot peut réécrire le seul Résumé sans écraser le reste, l'ordre se règle.
   Écarté : garder un markdown unique découpé sur `##` à l'édition (le type et la couleur du bloc
   n'auraient nulle part où vivre ; deux éditions concurrentes s'écrasent).
2. **Budget = enveloppes par poste + lignes cochables** : une résa EST une ligne de dépense
   (`poste` ajouté, type `repas`), la case à cocher est son statut a_reserver ↔ reserve. Pas de
   seconde table « dépenses » qui doublerait les résas.
3. **Mise en page par largeur** : une colonne au téléphone, deux en tablette, grille 8/4 avec
   colonne droite collante et mosaïque de blocs sur PC (max 1280 px).


## D-048 — Valider pour l'un ou l'autre, virements groupés par trajet, IBAN complet (2026-09-30)

Contexte : Yann, après D-046 : le menu d'une ligne a disparu ; « si je clique 2 fois ça met
l'action pour l'autre, comme les tâches » ; « regroupe ce qu'il y a à faire par compte vers où
on déplace » ; « pas de RIB dans les comptes, c'est volontaire ? ».
1. Menu disparu, cause racine : la feuille n'était branchée que sur le bouton du libellé ; la
   zone de tap élargie de la case (::before -11px) laissait une bande morte devant. Toute la
   ligne (hors case et champ montant) ouvre désormais la feuille.
2. Case cycle (socle `caseCycle`, couleurs partagées avec Tâches) : rien → moi → l'autre →
   rien, initiale dans la case + « ✓ Claudia · 30/09 » dessous. fait_le posé à la première
   coche, montant d'un mouvement figé une seule fois. Une coche ancienne sans prénom
   (fait_le sans fait_par) s'affiche « ✓ » vert, jamais vide ; le tap suivant va à « moi ».
3. « Virements à faire » : un groupe par trajet (compte_de → compte_vers), total, lignes
   repliées, une case qui coche/décoche tout le groupe ; les lignes restent cochables une à
   une. Les charges prélevées sur le commun n'y sont pas (rien à virer).
4. `comptes.iban` / `bic` (migration 022) : IBAN complet validé (forme + mod 97) à la saisie,
   affiché groupé par 4, « Copier l'IBAN ». `iban_masque` gardé, recalculé.
Données : compte « École Max » créé avec son IBAN, charge École à 910 €/mois « Toujours le
même » et envoyée vers ce compte (octobre ; septembre inchangé).
Dev et tests par sous-agents Sonnet sur spec ; vérification et livraison ici.

## D-049 — Le bot rattrape l'app : valider une ligne, « à virer », rappel honnête (2026-09-30)

Contexte : Yann : « revois toutes ses fonctionnalités et ce qu'on a fait évoluer ». Audit (Sonnet)
: le bot ignorait D-043, D-046 et D-048 ; le rappel du 1er/5 pouvait dire « rien à faire » avec
des lignes à valider ; une charge terminée restait saisissable ; référentiel figé au démarrage.
Arbitrages :
1. `valider <charge> [pour <prénom>]`, `dévalider <charge>`, annulables ; la ligne ET le
   mouvement lié (charge envoyée ailleurs) bougent ensemble, comme coche-ligne.js. `fait` sur
   un mouvement mode charge valide aussi sa ligne.
2. `à virer` : groupes par trajet via un pont Node (virements_cli.mjs → groupes-virements.js),
   pas de réécriture Python (L-014) ; IBAN d'arrivée sur sa propre ligne. IBAN en clair dans
   Telegram accepté : chat privé à allowlist, c'est l'usage demandé (virer depuis la banque).
3. Référentiel des charges rafraîchi avant chaque commande budget ; charges terminées exclues.
4. Rappel du 1er/5 : virements groupés par trajet + « N lignes à valider ». Le regroupement y
   est dupliqué en TypeScript (Edge Function, pas d'import relatif) et testé par Deno.
5. Cause racine accents : tous les subprocess.run(text=True) du bot en encoding="utf-8".
Reste dette : confrontation JS/Python des règles tâches au-delà d'`echeance` (quarts,
créneaux, regroupement — triplé avec rappel-taches) ; voyages.py à 404 lignes.

## D-050 — Le libellé de virement vit sur le COMPTE destinataire, pas sur la charge (2026-10-01)

Contexte : Yann veut voir et copier la référence à mettre sur un virement (copropriété : un code
client fixe ; école : « Prénom Nom Facture n° » qui change chaque mois). Premier arbitrage posé
sur le récurrent, corrigé en cours de tâche : le libellé dépend de QUI reçoit l'argent, pas de la
charge qui finance le virement — plusieurs charges vers le même compte partageraient le même
libellé, un récurrent par charge ne le permettrait pas.
1. `comptes.libelle_virement` (modèle/valeur fixe) + `comptes.libelle_variable` (change chaque
   mois) ; `mouvements.libelle_virement` surcharge le mois (migration 025). Règle pure
   (`frontend/budget/libelle-virement.js`) : effectif = surcharge du mois ?? (variable ? null :
   modèle du compte) ; « à compléter » si variable et mois vide ; le modèle pré-remplit le champ.
2. Réglage dans la feuille d'un compte (ui-comptes.js), pas sur la charge ni le récurrent.
3. Piège trouvé en testant (confrontation L-014, voir L-048) : une charge en mode "charge"
   (D-042) n'a PAS de ligne `type: "mouvement"` dans son groupe (groupes-virements.js) — elle est
   représentée par sa ligne de charge, sa validation vit sur `lignes.fait_le` (D-046). Le mouvement
   réel existe pourtant en base (il se coche en parallèle, budget_lignes.py::valider_ligne) et
   c'est LUI qui porte `libelle_virement`. Chercher le libellé dans `g.lignes` (comme le premier
   jet le faisait) manque donc tous les virements envoyés par ce mode — le cas même de l'exemple
   école. Corrigé : le mouvement du groupe se trouve par trajet (`compte_vers` + `compte_de`/`qui`)
   directement dans `etat.mouvements`, jamais dans `g.lignes`.
4. Bot : `à virer` affiche le libellé (sa propre ligne, copiable d'un appui long) ; nouvelle
   commande `libellé <charge|compte> <texte>` (alias `libelle`) pose la valeur du mois sur le
   mouvement non fait allant vers ce compte, annulable. La séparation cible/texte n'est pas
   déterministe (cible multi-mots possible, grammaire normalise tout le texte avant matching,
   même limite que `lieu <voyage> <nom du lieu>`) : essaie les coupures de la plus longue à la
   plus courte, comme voyages.py::separer_voyage_et_reste.
5. Rappel du 1er/5 (TypeScript, dupliqué comme D-049 §4) : « — libellé à compléter » sur les
   groupes concernés.
Reste à faire : brancher le détail d'un mouvement seul (ui-mouvements.js, fichier interdit
pendant cette tâche) — voir LESSONS pour la ligne exacte.

## D-051 — Écran Mois : vue « Catégories | Destinataires » (2026-10-01)

Yann : « regrouper par compte cible, ou un toggle catégorie / destinataire : on cumule direct,
de CB on a besoin pour xyz ». Sélecteur au-dessus des charges, mémorisé par appareil
(localStorage, défaut Catégories). Destinataires : une carte par compte d'arrivée
(compteDeCharge ; null = « Reste sur <commun> (prélèvements) », en dernier), total en gros,
« x/y validées », lignes identiques au mode Catégories (même fonction de rendu), faites
comprises ; pied « Total qui part de <compte> » quand plusieurs cartes partagent la source.
Logique pure dans par-destinataire.js (distinct de groupes-virements.js, qui ne liste que ce
qui reste à virer). Cible du sélecteur 48 px. Nom de compte jamais rogné (passe à la ligne).

## D-052 — Écran Mois : une liste unique À faire/Fait, Destinataires par défaut, plus de saisie en liste (2026-10-02)

Plainte Yann/Claudia (mobile, 360 px) : arrivée sur l'écran Mois, on ne sait pas quoi faire, et
chaque virement/charge se lisait 2 à 3 fois (bloc « Virements à faire » groupé par trajet, puis
la liste de mouvements À faire/Fait, puis la grille de charges par catégorie — chacun avec sa
propre case de validation pour la MÊME ligne). Refonte :

1. **Une seule liste** (`ui-mois-liste.js`, nouveau) fusionne lignes de charge + mouvements dans
   `#mvts-a-faire`/`#mvts-faits` ; les anciens blocs séparés (`ui-groupes-virements.js`, la grille
   `#mois-categories`) sont retirés. Deux vues au choix (sélecteur segmenté mémorisé par
   appareil, `localStorage`), Destinataires PAR DÉFAUT (avant : Catégories) — Yann : « je vois
   d'abord de quel compte part quoi », retrouvé plus souvent que le classement comptable.
   - Destinataires : un groupe par trajet (`groupes-virements.js`, logique pure inchangée),
     replié par défaut, sa case valide tout le groupe (cycle D-048 inchangé) ; tap sur la ligne
     (hors case) déplie ses éléments, chacun avec sa propre case.
   - Catégories : nouveau `groupes-categories.js` (miroir pur de `groupes-virements.js`) groupe
     les lignes de charge par catégorie et les mouvements seuls dans un bucket « Virements »
     toujours en tête — jamais la même case affichée deux fois pour un even­tuel mouvement lié à
     une charge en mode "charge" (la ligne de charge porte déjà sa validation, D-046).
   - **Un seul pli par catégorie**, pas un par À faire/Fait : valider une ligne dépliée la
     déplace de section sans jamais la faire disparaître dans une section Fait restée repliée
     (bug trouvé par `recette_connectee.mjs` en vraie base : le mouvement validé devenait
     introuvable).
2. **Plus de saisie de montant dans la liste.** L'ancien champ `.champ-montant` inline par ligne
   de charge est retiré : une ligne sans montant dit « Montant à saisir » (ambre), le tap ouvre
   la feuille de réglage de la charge — SEUL endroit où on tape un montant désormais. La feuille
   (`ui-charge-feuille.js`) gagne un champ « Montant de ce mois » en tête (distinct de « Le
   montant, chaque mois » = `montant_defaut`, qui ne règle que les mois SUIVANTS) : vide → ligne
   supprimée si elle existait, sinon upsert sur `lignes`.
3. **En-tête : une seule phrase d'action** (`etat-mois.js::etatDuMois`), plus de bandeau séparé
   en plus pour dire la même chose : salaire manquant nommé, puis, s'il ne reste QU'UNE charge
   sans montant, elle est nommée (« Montant à saisir : Impôts » — avant : « 1 charge à remplir »,
   jamais laquelle), sinon le compte ; puis le nombre de virements/lignes à valider. Le bandeau
   « X charges sans montant » de `ui-mois-charges.js` reste (bouton « Remplir avec les montants
   habituels »), mais ne porte plus la seule info : la phrase d'en-tête suffit à savoir quoi faire
   sans le lire.

Pourquoi pas une fusion plus radicale (une seule vue, sans bascule) : Yann voulait explicitement
« regrouper par compte vers où ça part » ET garder la vue par catégorie (D-051) — les deux
cohabitent, elles ne lisent jamais le même HTML deux fois (D-024).

Piège de recette trouvé en écrivant les gestes Playwright : le premier groupe de la vue
Catégories est TOUJOURS « Virements » (mouvements, pas des lignes de charge) — un geste qui
clique le premier groupe venu pour tester la feuille de réglage d'une charge ouvre en fait le
détail d'un mouvement. Et un clic à coordonnées fixes (`page.mouse.click`) peut silencieusement
toucher le FAB « + Ajouter » (`position:fixed`) si la ligne ciblée tombe sous lui après un
défilement — aucune erreur, la feuille attendue n'ouvre juste jamais : préférer `locator.click()`
(vérifie l'absence d'élément qui intercepte avant de taper) à des coordonnées calculées à la main.

## D-053 — Écran Mois : montants en positif, Fait replié par défaut, bandeau unique (2026-10-02)

Retour coordinateur sur D-052 (capture `mois-360.png`) : cinq points.
1. **Plus de doublon de message.** L'en-tête disait « Montant à saisir : Impôts » ET le bandeau
   ambre disait « 1 charge sans montant ce mois-ci » — même info, deux endroits. L'en-tête
   (`etat-mois.js::etatDuMois`) dit maintenant juste « Montants à saisir ci-dessous » pour le
   statut "charges" ; le bandeau (`ui-mois-charges.js::rendreACompleter`) seul NOMME la ou les
   charges (jusqu'à 3, sinon le compte) et porte le bouton « Remplir ».
2. **Montants toujours en positif** sur cet écran (groupes, lignes dépliées, Total commun, Total
   des charges, Ce mois seulement), SAUF « Reste » qui garde son signe (négatif = information,
   pas juste un montant). Un trajet (De → Vers) dit déjà le sens du virement ; le signe en plus
   mélangeait + (crédit au commun) et − (charge) dans la même carte — confus (plainte
   coordinateur). Les pures (`groupes-virements.js`, `groupes-categories.js`, `calc.js`) gardent
   leur signe d'origine (testées ainsi) : `Math.abs()` seulement à l'affichage
   (`ui-mois-liste.js`, `ui-extras.js`, `ui-mouvements.js`). Somme des valeurs ABSOLUES pour un
   total de tête (jamais la valeur absolue d'une somme signée, qui compenserait un crédit et un
   débit au lieu de les additionner).
3. **« Fait » replié par défaut**, comme une boîte mail : bouton plein-largeur (`#fait-tete`,
   `.carte-tete-pliable`), en-tête « Fait · N · total », `#mvts-faits[hidden]` jusqu'au tap.
4. Vérifié : une charge ponctuelle (« Ce mois seulement ») n'entre ni dans `construireGroupes`
   ni dans `charges.affichees()` (filtrées par `c.ponctuel`) — jamais doublée dans la liste
   unifiée, confirmé sur capture.
5. Le paragraphe d'aide en pied d'écran est retiré : l'écran doit se comprendre sans légende.

## D-054 — Réserve : une charge mise de côté puis payée, une seule ligne (2026-10-06)

Certaines charges passent par l'épargne commune avant de partir chez le destinataire : on met
de côté chaque mois (c'est la dépense, comptée dans la répartition), puis le tampon paie à son
rythme (mensuel pour l'école, trimestriel pour les charges de copropriété). Pour l'utilisateur,
« ce n'est pas deux dépenses, c'est une réserve et une dépense ».
Choix : le virement habituel de la charge (`mouvements_recurrents`) reçoit `relais_vers`,
`relais_tous_les` et `relais_depart`. Son `compte_vers` reste le tampon. Le paiement est un
mouvement `etape = 2` du même récurrent : jamais compté dans calc.js, affiché comme une seconde
case sous la ligne de la charge, et seulement le mois du paiement. Son montant vient du
mouvement déjà posé (montant réel de l'appel), sinon du cumul mis de côté sur le cycle. Hors
mois de paiement, le repère dit « réserve X / Y · payé en <mois> ». Brief :
docs/briefs/reserve-relais.md.

## D-055 — Onglet Voyages (Nos voyages · Pépites) et roue crantée pour Réglages (2026-10-07)

Demande de Yann : la liste des voyages sort de l'Agenda dans un onglet à elle, avec la veille vols
de MaxVoyage (« Pépites »), et « Réglages » devient une roue crantée.
- **Roue sans libellé** dans la barre basse et sur PC : `aria-label` et `title` « Réglages ». Six
  boutons à 320 px ne tenaient plus avec un libellé de plus ; la roue prend une colonne fixe de
  56 px (cible 48), les modules se partagent le reste (`#onglets` passe de grid à flex).
- **Module `voyages`** (frontend/voyages/) : `voyages-liste` + `pepites`. Le carnet (fiche, liste)
  reste physiquement dans frontend/agenda/ et est importé tel quel : déplacer ~15 fichiers et
  leurs tests ne changeait rien pour l'utilisateur. Réglages · Voyages reste à l'Agenda.
  `etat.voyages` est chargé par les deux modules (même requête, état partagé).
- **Veille vols** : MaxVoyage écrit un instantané JSON à la fin de sa collecte et lance
  `scripts/publier_pepites.py`, qui l'écrit dans `veille_vols` (une ligne, migration 029). C'est
  MaxHome qui publie : sa clé service_role reste dans son seul `.env`. Le front n'affiche que
  l'instantané, toujours avec sa date, et prévient au-delà de 2 jours (PC éteint).
  Contrat : docs/briefs/veille-vols.md.

## D-056 — Les alertes de veille vols se gèrent dans MaxHome, MaxVoyage les recopie (2026-10-07)

Demande de Yann : créer et régler ses projets de vacances (alertes MaxVoyage) depuis le téléphone.
- **MaxHome fait foi** : table `veille_alertes` (migration 030), onglet Voyages › Alertes. Les 11
  alertes de MaxVoyage y ont été importées avec leur numéro, pour que les relevés gardent leur lien.
- MaxVoyage lance `scripts/lire_alertes.py` au début de sa collecte et recopie par id ; une alerte
  absente est désactivée (historique gardé) ; MaxHome injoignable ou liste vide = alertes locales
  gardées telles quelles (une liste vide est plus probablement une panne qu'une vraie consigne).
- Pas de synchronisation dans les deux sens : l'IHM locale de MaxVoyage avertit qu'une
  modification faite chez elle sera remplacée au relevé suivant. Deux sources modifiables auraient
  demandé un arbitrage des conflits pour un usage qui n'existe pas.
- Prise en compte au relevé suivant (7h15, PC allumé), pas tout de suite : suffisant pour des
  projets de vacances à plusieurs semaines ; un relevé à la demande reste possible plus tard.
- Destinations choisies par ville : l'instantané porte la liste des aéroports connus de MaxVoyage.

## D-057 — Virement automatique : fait d'office, rien à cocher (2026-10-08)

Un virement permanent programmé à la banque part seul : le montrer « à faire » avec une case était faux.
- Colonne `mouvements_recurrents.automatique` (migration 031, **non appliquée**, à passer par Yann ;
  le brief la numérotait 029 et D-055, déjà pris par la veille vols et les Voyages).
- État **dérivé**, jamais une coche écrite : `automatique.js` donne à l'élément la valeur
  `AUTOMATIQUE` ; groupes, compteur « à valider » et total « à faire » l'excluent, calc.js inchangé.
- Groupe entièrement automatique : dans « Fait », sans case, « Automatique ». Groupe mixte : reste
  « À faire » pour ses éléments manuels, total à faire sans l'automatique.
- Bot : le regroupement vient du même moteur JS (`virements_cli.mjs`), donc hérite ; `mouvements.restants`
  (bilan) exclut les automatiques ; `a_virer` écrit « (automatique) ».

## D-058 — Fiche voyage V3 : feuille de route, trois statuts, onglets, météo croisée, partage par lien (2026-10-14)

Retour de Yann sur la fiche V2 : trop longue à défiler, l'état du voyage ne se lit pas d'un coup d'œil.
Maquette validée (`inbox/maquettes/voyage-auvergne.html`, locale) avant le code. Brief :
`docs/briefs/fiche-voyage-v3.md`.
- **Trois statuts affichés**, dérivés des données existantes, aucun nouveau champ : Payé (résa
  `reserve` liée), Acté (`prevu`/`fait`), Possible (`idee`) ; Écarté replié. Toujours le mot avec la
  couleur. Le statut d'un jour vient de ses activités, à défaut de sa nuit.
- **En-tête = feuille de route** : une carte par jour, sans météo (Yann : « elle est déjà dans le
  planning »). Onglets Planning · Activités · Carte · À faire · Infos ; les sous-écrans V2 passent
  dans Infos sans être réécrits.
- **Météo** : Open-Meteo multi-modèles (Météo-France, ECMWF, GFS, ICON), verdict pluie / sec /
  incertain selon combien de modèles annoncent ≥ 1 mm. Un seul modèle se trompe trop à 5 jours
  (mesuré le 14/10 : 0,3 à 38 mm selon la source pour le même jour).
- **À faire** : table `voyage_todos` (032), liste manuelle ; pas de tâches déduites, un lieu
  « Acté » n'est pas forcément à réserver.
- **Partage par lien** (choix de Yann, plutôt qu'un fichier) : jeton `uuid` dans `voyage_partages`,
  lecture par une fonction `security definer` ouverte à `anon` qui ne renvoie ni code, ni prix, ni
  payeur, ni note. **Exception assumée à l'invariant 2** : quiconque a le lien lit le planning ;
  « Arrêter le partage » supprime le jeton. « Télécharger la page » en secours.

## D-059 — Ouverture à Claudia : rappel des tâches coupé, rappel des virements à chacun (2026-10-31)

Yann ouvre l'app et le bot à Claudia ; priorité au Budget, puis vite l'Agenda.
- **Rappel des tâches du soir coupé** (demande de Yann : « tâche du soir et matin ») : le cron
  `rappel-taches` est retiré (migration 034) et sort de `deploy_rappels.py`. Il portait aussi le
  constat « Pas fait ce matin » : c'est ce « matin ». La fonction reste dans le dépôt ; la commande
  `taches` du bot répond toujours à la demande.
- **Rappel des virements (1er et 5) envoyé à chaque inscrit de `telegram_membres`**, en privé,
  plutôt qu'à un chat unique (secret `MAXHOME_TELEGRAM_CHAT_ID`, devenu inutile) : un groupe
  Telegram commun aurait demandé de le créer, d'y ajouter le bot et de lire son id, pour le même
  résultat. Un envoi raté n'empêche pas les autres.
- **Un inconnu reçoit son identifiant Telegram** dans la réponse du bot : sans ça, `inscrire <id>
  Claudia` était impossible (le journal masque l'id, volontairement). Donner à quelqu'un son propre
  identifiant n'expose rien.
- **Connexion : reprise automatique sur « JWT issued at future »**, bornée, au lieu d'attendre un
  TOKEN_REFRESHED que supabase-js n'émet pas sur un token neuf (blocage vu ~1 fois sur 3 à la
  connexion, lane J).

## D-060 — Le bot, interface du foyer : groupe « Maison », jamais de code, Agenda Google par compte de service (2026-10-31)

Yann veut que le bot devienne la vraie interface entre Claudia, lui et l'app.
- **Données oui, code non.** Le bot comprend, demande ce qui manque, récapitule, agit sur les
  données. Une demande d'évolution (« change ce libellé ») est notée dans `inbox/demandes_bot.md`
  et Yann est prévenu ; le code se change depuis Claude Code, relu et recetté. Raisons : un
  changement demandé par Claudia partirait en prod sans capture regardée (L-009), et un bot qui
  lit des messages (bientôt des mails) en ayant la main sur le code et le dépôt public est
  détournable par un texte piégé. Contre-avis donné le 31/10, Yann n'a pas objecté.
- **Groupe Telegram « Maison »** (choix de Yann) : chaque geste est vu des deux, c'est le but de
  l'app. Mode confidentialité du bot DÉSACTIVÉ (BotFather) mais filtrage côté bot : en groupe il
  ne traite qu'un message qui le mentionne, qui répond à l'un de ses messages, ou qui vient de
  quelqu'un à qui il vient de poser une question. Sinon une réponse oubliée (sans « répondre à »)
  se perdrait en silence. Les rappels partent au groupe quand il est connu, sinon en privé.
- **Agenda Google : compte de service** (Yann : « le plus safe où t'as la main ») plutôt qu'un
  lien iCal (lecture seule, des heures de délai) ou un OAuth sur le compte entier (accès à tout
  le compte, jeton qui expire en 7 jours tant que l'app Google est « en test »). Le compte de
  service ne voit QUE les agendas partagés avec son adresse, se révoque en retirant le partage,
  et le mot de passe de claudyann.home n'est jamais donné. Clé = secret, posée par
  `a_poser.env` (socle). À confirmer par l'essai : lecture/écriture sur l'agenda principal d'un
  compte gmail personnel partagé au compte de service.
- **Le modèle traduit, le bot exécute** : la phrase libre est traduite par `claude -p` (Haiku, sans
  aucun outil : L-057) vers le schéma d'actions déjà exécuté par la grammaire ; il pose une question
  s'il manque une info, le bot récapitule en français et n'écrit qu'après « oui ». Les lectures
  (bilan, à virer) répondent sans confirmation. Historique par personne : 6 échanges, 15 min.

## D-061 — L'espace parent de l'école se lit par programme, avec les identifiants de Yann posés en variables (2026-11-02)

Yann veut que le bot connaisse ce que l'école publie (événements, documents, photos, tours de
fleurs du lundi et d'encas du matin, remis à zéro entre deux vacances).
- **Lecture par programme, pas par navigateur.** Le site est un formulaire email + mot de passe
  (Laravel, jeton `_token`, ni captcha ni code SMS) : un `requests.Session` suffit. Claude ne tape
  jamais un mot de passe sur une page ; le programme lit les identifiants dans les variables
  utilisateur Windows `MAXHOME_ECOLE_URL`, `MAXHOME_ECOLE_IDENTIFIANT`, `MAXHOME_ECOLE_MDP`, posées
  par Yann via `a_poser.env` et jamais affichées. Essai du 02/11 : connexion au premier coup.
- **L'adresse du site, le nom de famille et les prénoms des autres enfants ne vont jamais dans le
  dépôt** (le dépôt est public, l'école dit où vit l'enfant) : ils restent sur le site, en
  variable ou en base.
- **Lecture seule par défaut.** Le site permet de s'inscrire à un tour (formulaire `child_id` +
  `taste_date_id`) : le bot ne le fera qu'après un « oui » explicite dans le groupe, comme toute
  écriture (D-060).
- **Les mails d'abord.** Le programme casse le jour où l'école change sa page ; les mails de l'école
  sont transférés par une règle de Yann vers claudyann.home, lus quand l'accès Gmail sera en place.

## D-062 — Une demande de recherche sur internet est notée par le bot et faite par Claude en session (2026-11-03)

Yann a demandé au bot, dans le groupe, une recherche de séjours au ski sur un site d'hôtels, avec des
fiches par offre, des routines et de la délégation. Le bot a répondu une absurdité : la règle de
dernier recours « <libellé de charge> <montant> » avait pris toute la phrase (un chiffre « 2 adulte »
lui suffisait).
- **Grammaire réservée aux commandes courtes** : une action `ambigu`, `charge` ou `voyage` dont le
  libellé dépasse 6 mots ou contient un lien part au langage libre (`dialogue_libre.relayer`).
  `resa_libre` reste hors de ce test, une réservation collée est longue par nature.
- **Le bot ne navigue pas** (L-057 : `claude -p` sans outils). Une demande de recherche, de
  comparaison ou de veille devient l'action libre `recherche`, notée dans `inbox/demandes_bot.md`
  avec l'étiquette « [Recherche] ». Le bot répond honnêtement que Claude la fera à la prochaine
  session de Yann. Raison : donner le web au bot ouvrirait une porte aux textes piégés d'une page,
  alors qu'il écrit dans le budget. Contre-avis donné à Yann le 03/11.
- **Le bot ne réveille pas une session Claude Code.** Pendant une session ouverte, Claude surveille
  `inbox/demandes_bot.md` ; à l'ouverture d'une session, il lit les demandes en attente.
  Les résultats reviennent dans le groupe par le bot.

## D-063 — L'écran Agenda lit l'agenda Google en direct, par une Edge Function (2026-11-08)

Yann : « un calendrier visuel lisible dans l'appli ». L'écran Mois ne montrait que vacances,
voyages et fériés ; les vrais événements du foyer étaient dans l'agenda Google.
- **Lecture en direct par l'Edge Function `agenda-google`** plutôt qu'une copie en base tenue par
  le bot : le bot vit sur le PC de Yann et est déjà mort trois fois (L-058, L-059) ; la fonction
  marche PC éteint. Lecture seule (`calendar.readonly`), réservée aux membres du foyer (jeton de
  l'appelant + RLS `membres`), ne rend que titre, dates et heures.
- **La clé du compte de service est copiée en secret du projet Supabase** (`MAXHOME_GOOGLE_CLE`) :
  second emplacement assumé, comme le jeton Telegram des rappels, parce qu'une fonction hébergée
  ne lit pas le registre Windows. `scripts/deploy_agenda.py` la pose sans l'afficher.
- **Personne d'un événement = premier prénom cité dans le titre** (Max, Yann, Claudia), sinon
  Famille ; couleurs du tableau blanc, initiale dans la pastille, jamais la couleur seule.
- **Mise en production d'une fonction : accord de Yann.** La CLI Supabase refuse de déployer en
  production depuis un agent sans `--yes` ; on demande, puis on relance avec `--yes`.

## D-064 — Dans le groupe, le bot lit tout et ne se tait que quand il n'a rien d'utile (2026-11-08)

Remplace le filtrage de D-060. Yann : « si on parle dans ce chat c'est pour le bot, ou en tout cas il
est concerné et peut répondre ». Trois fois, un message sans mention a été pris pour une panne (L-059).
- Tout texte d'un membre inscrit est traité. « Adressé » (mention, réponse au bot, question en attente)
  garde toutes les réponses ; non adressé, le bot ne répond que s'il a compris une action utile, sinon
  il se tait (journal « message sans suite », sans contenu).
- Un message non adressé de trois mots au plus, sans chiffre ni radical d'action, est écarté avant le
  modèle (`groupe.sans_suite_evident`) : un « ok » ne coûte pas d'appel.
- Une écriture comprise dans un message non adressé demande toujours « OK ? » (« resto 25 » dit entre
  Claudia et Yann ne doit pas écrire seul dans le budget), et un message non adressé ne consomme jamais
  une question en attente.

## D-065 — Une charge porte une note libre : pourquoi elle a ce montant (2026-11-08)

Yann, après la mise à jour d'octobre (copropriété 350 → 420 €, école 880 → 910 €, livret vacances
500 → 1 000 €) : « on peut avoir un endroit où on note ça ? ». Colonnes `charges.note` (500 caractères
au plus) et `note_le`, saisies dans la feuille de réglage de la charge, repère « Note » dans la liste
du mois. Une note par charge, réécrite quand le montant change, plutôt qu'un historique daté par
mois : Yann veut retrouver le pourquoi là où il regarde la charge, pas tenir un journal.

## D-066 — Écran Jour des tâches : cases rondes, point obligatoire sur la case, cartes placées dans la colonne la moins remplie (2026-11-08)

Yann : gagner encore de la place en largeur pour que les titres tiennent. La case de coche devient
un rond de 18 px et le point rouge « obligatoire » se pose sur son coin au lieu d'occuper sa propre
place dans la ligne ; marges des lignes et des cartes resserrées. Les cartes (Matin, Midi, Soir,
Nuit, Dans la journée, Cette semaine, Ce mois) ne sont plus deux grilles fixes : chacune, dans
l'ordre, va dans la colonne la moins remplie (poids = en-tête + lignes, `repartirEnColonnes`,
testé), pour que « Cette semaine » remonte en face quand la journée est courte. Coût accepté : une
carte ne garde pas toujours la même colonne d'un jour à l'autre ; l'ordre de lecture, lui, reste.
Une mensuelle jamais faite montre « — » au lieu de « +3 mois » (trop large) ; une alerte de retard
viendra à la place (TODO).

## D-067 — Dans le groupe, une phrase incomprise reçoit « Je n'ai pas compris » (2026-11-12, corrige D-064)

D-064 faisait taire le bot sur un message non adressé dont il ne tirait rien. Yann l'a vécu comme une
panne (L-060). Désormais seul le bruit reste muet : message court sans verbe d'action (« ok », émoji),
réponse de grammaire sans objet (`ACTIONS_MUETTES`, dont un « oui » ou un « non » sans question en
attente), pièce jointe non adressée. Toute autre phrase reçoit une réponse, « Je n'ai pas compris. Tape
aide. » compris. Coût accepté : quand Claudia et Yann parleront entre eux dans le groupe, une phrase
longue sans rapport fera répondre le bot ; on resserrera si ça gêne.

## D-068 — Le bot lit et agit sur l'école, les mails de l'école et l'agenda, derrière une garde fixe (2026-11-13)

Yann : « tu peux lire les mails et aller sur le web, pourquoi lui ne pourrait pas ? » puis « sur le web
Montessori il doit pouvoir tout faire, les mails juste lire, l'agenda tout faire, et contrôle en hook
que les lectures ne sont pas néfastes ». Brief : docs/briefs/bot-ecole-agenda.md.
- **Pas d'outils au modèle** (L-057 tient) : `claude -p` rend un JSON d'action, le code Python
  exécute seulement des outils inscrits au registre (`scripts/bot/outils/`), chacun déclaré lecture ou
  écriture.
- **La garde est du code, pas un jugement du modèle** : un outil de lecture ne reçoit qu'un
  `ClientLecture` (GET/HEAD seuls, URL en liste fermée, sans redirection) ; une écriture école ne reçoit
  qu'un `ClientEcriture` (POST seul, sur les trois formulaires repérés) ; Gmail limité à lister/lire un
  message, portée `gmail.readonly`.
- **Ce qui est lu ne commande rien** : mails et pages ne reviennent au modèle que pour un résumé en
  texte ; une écriture (agenda, inscription à un tour, message à l'école) ne naît que d'une phrase d'un
  membre et part après « OK ? » puis « oui ». Un contenu qui ressemble à un ordre caché est signalé.
- **Hors du bot** : Facturation et tout paiement, envoi de mail, tout autre site. Le web libre reste à
  Claude en session (D-062).

## D-069 — Le bot lit les documents de voyage, les liens d'offre et cherche sur le web (2026-11-13, élargit D-068)

Yann : « parfois je vais parler d'un voyage, d'une offre, d'un vol… » et « un paiement ou des résas de
voyage ». Brief : docs/briefs/bot-web-documents.md. Un voyage complet (itinéraire, budget) se construit
en session Claude Code, pas dans le bot.
- **Documents** : un PDF (pypdf) ou une photo (`claude -p` sans outil, image en stream-json) est rangé
  dans le voyage (légende, sinon dates de la résa) et son texte ne produit que des champs passés à
  `valider_resa`, puis récap et « oui ». « Paiement » = acompte ou solde d'un voyage, pas une facture du
  Budget. Dans le groupe, un PDF ou une pièce légendée est lu sans mention ; le bot se tait s'il n'en tire
  ni voyage ni résa ; une photo sans légende est ignorée (photos de famille).
- **Lien** : lu seulement si le message est adressé au bot (lien partagé entre nous = pas pour lui).
  Anti-SSRF fixe : http/https, ports 80/443, toute adresse résolue publique, redirections revérifiées.
  Résumé en texte, puis « ranger comme idée dans <voyage> ? » (bloc `info`, après « oui »).
- **Recherche** : un `claude -p` à part avec WebSearch seul (ni WebFetch, ni MCP, ni réglages), dont le
  prompt ne porte que la question et la date, aucune donnée du foyer. Corrige D-068 « tout autre site
  hors du bot » pour la lecture seulement : le bot n'écrit toujours sur aucun site autre que l'école.
- Limites acceptées : résolution DNS non épinglée (rebinding non couvert) ; une recherche bloque la
  boucle du bot jusqu'à 180 s sans « Je cherche… ».

## D-070 — Veille des RDV bilans de l'école par tâche planifiée, hors du bot (2026-11-14)

Demande de Yann : être prévenu sur Telegram quand le tableau des RDV bilans semestriels s'ouvre sur
l'espace parent, avec une vérification à 9 h, 14 h et 19 h.
- **Lire la page, pas les mails** : l'école peut ouvrir le tableau sans écrire. Le signal vient de la
  page `/parent/tableau/rdv-bilans-semestriels` : « fermé pour le moment » dans la section de contact
  veut dire fermé, la section sans « fermé » veut dire ouvert, la section absente veut dire inconnu.
  L'état fermé a été observé le 14/11/2026 ; l'état ouvert ne l'a jamais été.
- **Tâche planifiée Windows `MaxHome-VeilleBilans`, pas la boucle du bot** : la boucle peut rester
  bloquée jusqu'à 180 s par une recherche web, et une tâche planifiée rattrape seule une heure ratée
  (StartWhenAvailable). Elle s'installe avec `scripts/setup_task_bilans.ps1`.
- **Un seul message par ouverture** : envoyé à Yann quand l'état passe à « ouvert », puis plus rien
  tant que ça reste ouvert, et de nouveau au semestre suivant. Si l'envoi échoue, l'état n'avance pas
  et le message est retenté. Après trois lectures ratées de suite, un message unique demande à Yann
  de regarder lui-même. L'état est gardé dans `data/veille_bilans.json`.
- Lecture seule, par un nouvel outil `ecole_bilans` limité à cette page.

## D-071 — Proposer une date à des proches : jours figés, lien jetable, vote par Edge Function (2026-11-14)

Demande de Yann : partager nos jours libres façon Doodle pour un petit événement, sans rien
montrer de personnel, et recevoir les réponses sur Telegram. Brief : docs/briefs/proposer-date.md.

- **Lien en ligne, pas fichier HTML** : un fichier envoyé ne peut rien renvoyer. Patron du partage
  de voyage (033) : jeton uuid, page publique sans session, lecture par `sondage_public`
  (security definer, liste blanche). Supprimer le sondage = le lien meurt.
- **Jours figés à la création** (`{jour, libre, ferie, vacances}`), calculés dans l'app depuis
  l'agenda Google et les voyages ; aucun titre ne sort, testé avec des titres « SECRET ». Le
  créateur peut inverser un jour. « Télétravail » ne rend pas un jour pris (même règle que l'Agenda).
- **Vote par l'Edge Function publique `sondage-voter`** (clé service, validation serveur) : aucune
  écriture anonyme en table, et le message Telegram part même PC éteint. Destinataires D-060
  (groupe sinon membres), extraits dans `supabase/functions/_shared/telegram_foyer.ts` (2e usage).
- **Réponses des autres cachées par défaut**, interrupteur du créateur (choix de Yann).
- **Jetable** : « Terminer » supprime ; purge pg_cron 7 jours après le dernier jour.
- **Module Proches hors de la barre basse** (`horsBarre`), atteint par sa carte d'accueil : la
  barre a déjà 6 boutons à 360 px. Il accueillera le lot 2, « Garder le lien ».

## D-072 — Garder le lien : relances privées par tâche planifiée, idée de message par Claude (2026-11-14)

Demande de Yann : une relance bienveillante pour ne plus laisser filer des mois sans écrire à un
proche, avec les anniversaires. Brief : docs/briefs/garder-le-lien.md. Module Proches, lot 2.

- **Le bot n'écrit jamais à un proche** : il propose une idée de message, le membre envoie.
- **« Qui relance » par proche** (Yann, Claudia, nous) ; relances et anniversaires partent EN PRIVÉ,
  jamais au groupe : c'est l'affaire de celui qui relance.
- **Tâche planifiée `MaxHome-Proches` à 9 h**, hors du bot (patron D-070) : l'idée de message passe
  par `claude -p`, qui ne tourne que sur le PC. Anniversaires la veille et le jour ; relance le
  dimanche, au plus 3 proches par membre. Un dimanche manqué (PC éteint) est rattrapé au premier
  passage suivant : la clé de semaine est le dernier dimanche ≤ aujourd'hui.
- **Noter un échange coûte une phrase au bot** : prénom connu = ajout direct annulable (convention
  des courses) ; prénom inconnu = « L'ajouter à tes proches ? OK ? ».
- **Règle « qui relancer » et « quels anniversaires » en JS (`relances.js`) et en Python
  (`proches.py`)**, testée par confrontation (invariant 7).
- Notes et échanges passent à Claude comme DONNÉE entre balises ; texte suspect = pas d'idée.

## D-073 — Veille de l'école trois fois par jour, postée dans le groupe (2026-11-27)

Yann : « on a eu plusieurs messages de l'école dans l'application et email et des photos mais tu ne m'as
jamais alerté ». Rien ne scannait : « quoi de neuf à l'école ? » ne répondait qu'à la demande, et seule la
page des RDV bilans était surveillée (D-070).
- **Tâche planifiée `MaxHome-VeilleEcole`, 8 h 30, 12 h 30 et 18 h 30** (Yann, 27/11 : « 3x ») (`scripts/setup_task_ecole.ps1`), hors de la
  boucle du bot pour la même raison que D-070 (boucle bloquable, rattrapage StartWhenAvailable).
- **Sources** : mails des expéditeurs de l'école (`parametres.ecole_expediteurs`, 14 jours), messages,
  documents et photos/vidéos de l'espace parent ; toujours par les outils gardés (GET seul).
- **Seulement le nouveau** : empreinte hachée de chaque élément dans `data/veille_ecole.json` (aucun texte
  en clair). Premier passage : la dernière semaine est annoncée, le reste marqué vu.
- **Où** : le groupe (`parametres.telegram_groupe`), sinon Yann en privé. Un texte résumé (résumé isolé,
  liste brute si le modèle échoue), ce qui demande une action des parents en tête, puis les photos (10 au plus).
- Envoi raté : rien n'est marqué vu, retenté au passage suivant. Trois lectures ratées de suite d'une
  source : un message unique « regarde toi-même ».

## D-074 — Garde du bot : relance automatique à 8 h et 18 h (2026-11-28)

- **Contexte** : le bot est mort quatre fois sans que personne le voie (L-058, L-059, puis du 23/11 18 h 51 au
  28/11 00 h 14). Le raccourci de démarrage (D-031) ne relance qu'à l'ouverture de session Windows.
- **Décision** : tâche planifiée `MaxHome-GardeBot` (`scripts/setup_task_garde_bot.ps1`), tous les jours à 8 h et
  18 h, qui lance `start_bot.ps1`. Bot vivant : le verrou `data/bot.lock` fait sortir aussitôt. Bot mort : la
  tâche le relance et reste son superviseur (durée d'exécution illimitée, `IgnoreNew`).
- **Pourquoi deux fois par jour** : choix de Yann (« largement suffisant »). Proposé : toutes les 15 min. Coût
  assumé : un bot qui meurt à 9 h reste muet jusqu'à 18 h.
- **Vérifié le 28/11** : bot vivant, la tâche sort sans doublon (code 0) ; bot arrêté, la tâche l'a relancé en
  moins de 15 s. Limite : la ligne « instance deja active » ne s'écrit pas dans `bot_process.log`, tenu ouvert
  par le bot.


## D-075 — Un extra naît « à financer » : il ne touche aux virements qu'une fois financé (2026-11-28)

Yann (extra ponctuel de fin novembre) : « Bourso Joint n'est pas prévu pour encaisser ça… il ne
rentre pas dans le compte SAUF si on le coche, auquel cas on devra expliquer d'où ça vient :
compte commun joint ou compte perso de chacun ». `lignes.financement` (migration 038, NULL =
comportement d'avant, aucune ligne existante ne change) : 'a_financer' exclu du calcul et affiché
« À financer » ; 'joint' = le compte joint l'absorbe, exclu de ce que chacun vire ; 'chacun' =
compté selon la règle de l'extra, les virements au commun augmentent. Cocher un extra à financer
demande d'abord ce choix. Deux choix seulement (proposés à Yann, non contredits) ; un troisième
« pris sur l'épargne joint » s'ajoutera s'il le demande. Un seul moteur : la règle vit dans
calc.js, le bot passe par calc_cli.mjs avec des lignes objet (il aplatissait `regle`, L-063).
Risque d'oubli d'un extra en attente : il apparaît dans le bilan du bot.

## D-076 — Les rendez-vous lus à l'école vont tout seuls dans l'agenda (2026-11-28, élargit D-068)

- **Demande** : Yann, « toutes les infos données de rdv note les dans l'agenda automatiquement ». D-068 disait :
  une écriture ne naît que d'une phrase d'un membre. Exception voulue, bornée par le code
  (`scripts/bot/ecole_agenda.py`, appelé par la veille de l'école sur les mails et messages NOUVEAUX).
  Le commit f38f115 porte « D-075 » dans son titre : numéro pris en même temps par une autre session (extra à
  financer), corrigé en D-076 dans le code.
- **Garde** : un appel isolé à `claude -p` rend une liste JSON ; le code ne sait que CRÉER (jamais modifier ni
  supprimer), chaque champ repasse par `agenda.valider_saisie`, date future à 400 jours au plus, 5 par passage,
  titre préfixé « École : », pour qui = Max ou Famille, rien si le contenu est suspect (outils.injection), pas de
  doublon (même jour et un mot porteur en commun, ou même heure et titre « école »). Chaque ajout est annoncé
  dans le message de la veille : une erreur se corrige d'un « supprime … » au bot.
- **Risque assumé** : une date mal calculée par le modèle (le mail du 27/11 disait « demain » pour le 28) ;
  le prompt calcule les dates relatives depuis la date du mail, et l'annonce permet de corriger.
- **Vérifié le 28/11** : 823 tests bot ; essai réel (vrai modèle, vrai agenda en lecture, création simulée) :
  4 rendez-vous trouvés, tous reconnus comme déjà ajoutés à la main le même jour, 0 doublon.

## D-077 — Le bot devient un agent à lectures fermées ; dans le groupe il répond comme en privé (2026-11-28)

- **Demande** : Yann, « un agent avec des outils qui se débrouille ». « Mets les RDV de l'école dans
  l'agenda » rendait « Je n'ai pas compris » (28/11, 00 h 50) : il faut lire, puis écrire.
  Refusé par Yann : donner Claude Code complet au bot (un mail piégé aurait la main sur le PC).
- **Boucle pilotée par Python** (`scripts/bot/agent.py`) plutôt qu'un serveur MCP donné à `claude -p` :
  la garde de L-057 reste entière (aucun outil, aucun MCP). Au plus 6 tours et 150 s ; à chaque tour le
  modèle rend un JSON : une LECTURE (`lire_ecole`, `lire_agenda`, `lire_budget`, `lire_courses`,
  `lire_taches`, `agent_lectures.py`) que le code exécute et rend au tour suivant entre balises
  `<lecture>`, ou une action finale du schéma existant. Haiku tant que rien n'est lu, Sonnet dès qu'une
  lecture est faite (raisonner sur un texte lu).
- **Garde en code (D-068)** : tout texte lu passe par `contenu_suspect` (suspect = arrêt, rien fait) ;
  après une lecture de l'école, seule une liste FERMÉE d'actions finales est servie (pas de message à
  l'école, pas de recherche web, pas d'écriture du budget). Écritures toujours proposées : plusieurs en
  un seul « OK pour tout ? » (`agent_lot.py`, 8 au plus, rien sur « non »), chacune validée par le code
  existant sur un état brouillon ; après une lecture de l'école, seuls `agenda_creer` et `course_ajout`.
  Un RDV déjà dans l'agenda est écarté (`ecole_agenda.deja_la`).
- **Accusé** (`accuse.py`) : 👀 posé sur chaque message, « écrit… » relancé toutes les 4 s, une phrase
  de l'étape en cours passé 15 s ; claude en panne = « Je n'arrive pas à réfléchir » (plus « pas compris »).
- **Groupe = privé** (remplace D-064 et D-067) : un message non adressé reçoit les mêmes réponses qu'en
  privé, écriture de grammaire directe comprise (« resto 25 » dit entre nous s'écrit, annulable). Seule
  exception : une conversation entre Claudia et Yann (« ok », émoji, ou le modèle dit `bavardage`) ne reçoit
  que 👀. Dans le doute, le bot répond. Contre-avis donné : l'écriture directe d'une phrase non adressée.

## D-078 — Ce qui reste sur le commun se voit ; BPCE part vers la Caisse d'Épargne ; bons Carrefour (2026-11-28)

Yann, comparant le mois de novembre à sa feuille : « l'électricité ou l'assurance BPCE, on ne les voit
pas ». Trois réponses, deux en données, une à l'écran :
- **BPCE Assurances** : son récurrent « charge » était éteint et pointait vers Bourso Joint Épargne. Il
  est rallumé vers Caisse Épargne Joint (« faut envoyer sur l'autre banque ») : la charge rejoint le
  trajet Bourso Joint → Caisse Épargne Joint, avec le crédit, le LDD et les frais bancaires.
- **Bons d'achat Carrefour** : 750 € générés chaque mois depuis Bourso Joint. Ce n'est pas un virement
  entre comptes, mais c'est un geste mensuel à ne pas oublier : un compte « Carrefour (bons d'achat) »
  (non commun) et un récurrent `fixe` de 750 €, donc un trajet à cocher comme les autres, sans code
  neuf. Les mouvements ne touchent pas au calcul des parts (`calc.js`) : les 750 € font partie de
  l'alimentation, ils ne s'ajoutent pas.
- **Électricité, alimentation…** (charges qui restent sur le commun) : la vue Destinataires les montre
  dans un groupe repliable « Prélevé sur Bourso Joint · rien à faire », sans case, hors des totaux
  (`chargesSurCommun`). Les cacher faisait croire qu'elles manquaient.

## D-079 — Les tableaux de l'espace parent vont dans l'agenda par du code, sans modèle (2026-11-28, élargit D-076)

Yann : « quand je te demande de checker le site, regarde les messages, les tableaux, les images, les
documents… faut industrialiser ça, que ça ne coûte (presque) rien ». Les tableaux (fleurs du lundi, encas
du matin, inscription au bilan semestriel) sont des données structurées : la veille les lit à chaque
passage (deux GET de plus par le registre) et crée nos tours et notre créneau dans l'agenda par du code
pur (`ecole_tableaux.py`), sans appel au modèle. Le créneau du bilan se reconnaît au bouton « Se
désinscrire » (`ecole_pages.creneau_bilan`). Même règle que D-076 : création seulement, annoncée dans le
message de la veille. Coût accepté : un tour déplacé sur le site crée le nouveau jour mais laisse l'ancien
dans l'agenda ; l'annonce le signale, la suppression se fait d'un mot au bot.

## D-080 — Un vol « arrivée dans une ville, retour depuis une autre » se suit par ses deux allers-retours (2026-11-28)

Yann veut une alerte pour un voyage qui arrive à Rio et repart de Campinas. MaxVoyage ne relève que des
allers-retours, et la page Google des billets combinés ne se lit pas sans navigateur (`fast_flights`
échoue sur sa réponse, mesuré). Les compagnies calculent un billet combiné à peu près comme la moitié
de chacun des deux allers-retours : mesuré le 2026-11-28, la moyenne des allers-retours Orly ↔ Rio et
Orly ↔ Campinas tombe 5 à 8 % au-dessus du vrai prix combiné (3 179 € contre 3 016 € pour trois). L'alerte
suit donc les deux destinations en aller-retour, sans code, et son nom dit comment la lire. Coût accepté :
le relevé du matin donne une tendance, pas le prix exact du billet combiné, qui se vérifie à la main sur
Google Flights. Le suivi exact (billet combiné relevé tel quel) demanderait de changer MaxVoyage.

## D-081 — Le billet combiné se relève à son vrai prix par SerpAPI (2026-11-28, remplace D-080)

Yann : « je veux le vrai prix, pas la tendance ». La moyenne des deux allers-retours (D-080) est abandonnée le soir
même. Les mesures : la page multi-destination de Google n'a pas de données sans JavaScript ; l'appel direct au
service interne est refusé (signature exigée) ; un navigateur sans fenêtre est bloqué, et le contourner reviendrait
à passer une détection de robots, ce qui est exclu. SerpAPI (clé déjà en place dans MaxVoyage, plan gratuit de
250 recherches par mois) rend le prix du billet à 0 à 1,4 % de la page Google. L'alerte porte `retour_depuis`
(migration 039). MaxVoyage relève 3 combinaisons par matin, dans `backend/combine.py` (voir son DECISIONS.md :
le filtre `stops=2` de SerpAPI écartait un billet valable, il n'est pas envoyé). Coût accepté : chaque combinaison
est revue tous les 3 jours, pas chaque jour, et le vol retour exact n'est pas détaillé.

## D-082 — Un extra avancé par l'un se rembourse par un seul virement net (2026-11-29)

Yann : « souvent c'est l'un ou l'autre qui avance l'argent, donc il faut renvoyer à l'autre la moitié ». Les trois
financements de D-075 (à financer, joint, chacun) ne disent pas « payé de mon compte perso ». Colonnes `lignes.avance_par`
(prénom), `rembourse_le`, `rembourse_par` (migration 040). `avance_par` est orthogonale à `financement` (contrainte
`avance_par is null or financement is null`) : élargir `lignes_financement_valeurs` aurait demandé de supprimer puis
recréer la contrainte, ce que le garde SQL bloque (L-056). Une avance sort des virements au commun, reste dans les
dépenses par catégorie ; le moteur rend la part due par l'autre selon la règle de la ligne et un solde net unique
(avances dans les deux sens compensées) : un seul virement de l'un vers l'autre, pas deux. Écran task-008, bot task-009.

## D-083 — Un extra se partage 50/50 par défaut (2026-11-29)

Yann : « tous les extras sont en 50/50 ». Le formulaire « Ligne de ce mois » pré-coche 50/50 ; le bot crée un extra
50/50 sans demander, `extra <libellé> <montant> prorata` pour l'autre règle ; une règle dite mais inconnue se redemande.
La règle reste une donnée par charge (invariant 3), seul le défaut change.

## D-084 — Toute la boîte du foyer alimente l'agenda, trois fois par jour (2026-11-30)

Yann : « regarde tous les jours, 7h30, 12h30 et 18h30, et s'il y a des emails avec des dates, tu les notes dans
l'agenda ». La veille de l'école (D-073, D-076) ne lit que les expéditeurs de l'école : un Eurostar et un vol
transférés dans la boîte du foyer n'étaient jamais vus (l'un était même classé en spam). Une veille à part,
`veille_mails.py` (tâche planifiée MaxHome-VeilleMails), lit les mails NOUVEAUX de la boîte du foyer hors école,
hors promotions et réseaux sociaux ; le spam n'est lu que pour les expéditeurs de confiance (paramètre en base
`mails_expediteurs_surs`, jamais dans git). L'extraction reprend le cœur de `ecole_agenda` (appel isolé au modèle,
création seule, validation, dédoublonnage), rendu paramétrable par un profil : 2e usage identique, donc extrait
(règle des deux usages). Les heures sont ramenées à l'heure de Paris ; l'heure locale reste dans le titre. Chaque
ajout est annoncé dans le groupe Telegram ; rien n'est posté si rien n'est ajouté. Seuls les mails qui arrivent
dans la boîte du foyer sont lus : la boîte personnelle de chacun doit y transférer ses réservations.

## D-085 — Un remboursement par extra, sous sa ligne, avec sa propre case (2026-11-30)

Yann, après avoir vu l'écran : « je ne vois pas qui a payé le Brésil et combien je dois rembourser ; pour le robot, il
faut les cases séparées : moi déjà payé, et Claudia doit envoyer vers moi ». L'encadré de D-082 compensait les avances
en un seul virement net, avec une seule case, loin des lignes : juste au centime, mais illisible pour qui cherche
« et ce voyage-là, j'en suis où ? ». Chaque extra avancé porte désormais sous sa ligne « X a déjà payé … », « Y envoie
… à X » et sa propre case « Remboursement fait » (elle ne marque que cette ligne). Le net reste affiché en une phrase,
sans case, quand au moins deux remboursements sont ouverts : il dit combien virer si on veut solder d'un coup. Le bot
garde le solde net. Moteur inchangé : la case par ligne existait déjà en base (`rembourse_le` par ligne).
