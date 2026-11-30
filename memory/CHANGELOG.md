# CHANGELOG
_Se remplit à la release, en vidant les lanes terminées de TODO.md._

## 2026-11-30 — Chaque extra avancé dit qui a payé et qui doit combien
- Sous un extra payé par l'un de vous : « Claudia a déjà payé … », « Yann envoie … à Claudia », et sa propre case
  « Remboursement fait », qui ne coche que cet extra. Le virement unique qui solde tout reste écrit en bas.
- Le bot et l'écran donnent le même montant au centime près.

## 2026-11-30 — Les billets reçus par mail arrivent tout seuls dans l'agenda
- À 7h30, 12h30 et 18h30, le bot lit toute la boîte du foyer : trains, vols, hébergements et rendez-vous datés vont
  dans l'agenda, avec un message dans le groupe. L'heure locale et le numéro du vol ou du train sont dans le titre.
- Un billet de l'un de vous trois classé en spam est lu quand même.

## 2026-11-29 — Qui rembourse qui se voit d'un coup d'œil
- Un extra peut être « Payé par Claudia » ou « Payé par Yann » : il ne gonfle plus les virements au commun, et
  l'encadré « Remboursements entre vous » dit en une phrase qui vire combien à qui, avec une case « Remboursement fait ».
- Le bot le dit aussi, dans le bilan et dans « à virer ».
- Un extra se partage 50/50 par défaut ; le prorata se demande.

## 2026-11-28 — Le billet « arrivée Rio, retour Campinas » est suivi à son vrai prix
- Une alerte de vols peut revenir d'une autre ville que sa destination ; Pépites l'affiche « retour depuis Campinas »
  et le digest du matin a une ligne « Billets combinés » avec le prix réel du billet (relevé SerpAPI).

## 2026-11-28 — La veille de l'école lit aussi les tableaux
- Nos tours de fleurs et d'encas, et notre créneau de bilan semestriel, arrivent tout seuls dans l'agenda
  dès qu'ils sont sur l'espace parent, annoncés dans le message de la veille.
## 2026-11-28 — Ce qui reste sur le compte commun se voit
- Budget · Mois : sous les virements à faire, « Prélevé sur Bourso Joint · rien à faire » montre
  l'électricité, l'alimentation et les autres prélèvements, sans case à cocher.
- L'assurance BPCE part vers la Caisse d'Épargne Joint avec le crédit, et les bons d'achat Carrefour
  (750 € par mois depuis Bourso Joint) sont à cocher chaque mois.
## 2026-11-28 — Le bot se débrouille, accuse réception, et parle pareil partout
- Le bot met 👀 sur chaque message dès qu'il l'a lu, affiche « écrit… » tant qu'il travaille, et dit
  ce qu'il fait si ça dure (« Je lis les mails de l'école… »).
- Il enchaîne seul : « mets les RDV de l'école dans l'agenda » lit les mails et l'espace parent, regarde
  l'agenda, puis propose les rendez-vous manquants d'un seul « OK pour tout ? ».
- Dans le groupe, il répond comme en privé, même sans être mentionné. Quand Claudia et Yann se parlent
  entre eux, il met seulement 👀.
## 2026-11-28 — Extras à financer, libellé dans le tiroir
- Un extra du mois arrive « À financer » : il ne change pas les virements tant qu'on n'a pas dit
  d'où vient l'argent. En le cochant, on choisit « Le compte joint l'absorbe » ou « Chacun ajoute
  ce mois-ci ». Le bilan du bot rappelle les extras encore à financer. (Migration 038 à appliquer.)
- En ouvrant une charge (École, Feuillantines…), on voit à qui elle est payée au bout du compte et
  le libellé à mettre sur le virement, avec un bouton Copier.
## 2026-10-31 — Ouverture à Claudia
- Plus de rappel Telegram des tâches le soir.
- Le rappel des virements du 1er et du 5 arrive à chacun de nous deux, dès qu'on est inscrit au bot.
- Quelqu'un que le bot ne connaît pas reçoit son numéro, à donner à Yann pour l'inscription.
- La connexion ne reste plus bloquée sur « Connexion en cours de validation… » : l'app réessaie seule.

## 2026-10-08 — Virement automatique
- Un virement permanent programmé à la banque se marque « automatique » dans Récurrents : il
  reste compté, mais il est directement dans « Fait », sans case à cocher, et ne gonfle plus
  le « à valider ». (Migration 031 à appliquer.)

## 2026-10-07 — Onglet Voyages et pépites de vols
- Un onglet **Voyages** : nos voyages (le carnet de chacun) et **Pépites**, les prix de vols
  relevés chaque matin par MaxVoyage autour de nos vacances, avec les bons plans repérés dans la
  presse. Toucher une offre ouvre les vols sur Google Flights.
- Réglages s'ouvre par la roue crantée, en bas à droite.
- Voyages › **Alertes** : on crée, modifie ou met en pause depuis le téléphone ce que MaxVoyage
  surveille (période, nuits, destinations par ville, prix d'un bon plan). Relevé le lendemain matin.

## 2026-09-22 — Agenda et aide à la saisie
- Un quatrième onglet **Agenda** : le calendrier du mois avec nos voyages, les vacances
  scolaires de notre zone et les jours fériés ; la liste des prochaines vacances par zone.
- Les voyages se saisissent dans Réglages · Voyages ; les quatre déjà prévus y sont.
- Dans Courses, les derniers articles achetés s'affichent sous la ligne d'ajout et se
  filtrent en tapant : un tap les remet dans la liste, dans le bon rayon.

## 2026-09-24 — Réglages des tâches plus clairs
- Réglages · Tâches range les tâches par thème (Max, Cuisine, Ménage…), avec leur rythme en
  clair : « 2×/j », « 3×/sem. », « 1×/mois ».
- Une tâche peut avoir des parts différentes pour chacun (« Part spé. »).
- Toute tâche peut se cocher « à deux » : chacun prend ses parts, ou ⅔ · ⅓ s'il en a fait moins.
- L'explication du barème s'ouvre avec le « ? » en haut de l'écran.

## 2026-09-28 — Les tâches se règlent au temps
- Dans Réglages · Tâches, on donne le temps d'une tâche : 5 minutes = 1 part, sans calcul.
- Une tâche du quotidien dit ses moments : matin, midi, soir, nuit, tous les jours, en semaine
  ou le week-end. L'écran Jour a ses cartes Midi et Nuit quand il en faut.
- Les grosses tâches ont leurs étapes (lessive, Roborock, débarrasser) : un tap coche tout, le
  détail les coche une à une.
- « Faire à manger » se coche en réchauffé, commandé ou cuisiné : les parts suivent.
- Une tâche répétable a son « +1 » : un biberon de plus se compte sans rien ressaisir.
