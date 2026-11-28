"""Les tableaux de l'espace parent vont dans l'agenda du foyer, sans aucun appel au modèle (D-076, code pur).

Trois sortes d'événements, tous créés (jamais modifiés ni supprimés) et annoncés dans le message de la veille :
- notre tour de fleurs du lundi : « Max : fleurs du lundi à l'école », journée entière, pour Max ;
- notre tour d'encas du matin : « Max : encas du matin à apporter (aliment) », journée entière, pour Max ;
- notre créneau de bilan semestriel : « École : bilan semestriel de Max », 30 min, pour la Famille.
Le cœur (`saisies_tableaux`, `synchroniser`) est pur : pages, agenda et date sont injectés.
"""
import logging
from datetime import date, datetime, timedelta

import ecole_agenda
from outils import agenda

log = logging.getLogger("veille_ecole")

HORIZON_JOURS = 60
DUREE_BILAN_MIN = 30
TITRE_FLEURS = "Max : fleurs du lundi à l'école"
TITRE_ENCAS = "Max : encas du matin à apporter"
TITRE_BILAN = ecole_agenda.PREFIXE + "bilan semestriel de Max"


def _titre_encas(aliment):
    return f"{TITRE_ENCAS} ({aliment.strip().lower()})" if aliment and aliment.strip() else TITRE_ENCAS


def _saisie(titre, jour, personne, heure_debut=None, heure_fin=None):
    return agenda.valider_saisie({"titre": titre, "debut": jour, "heure_debut": heure_debut,
                                  "heure_fin": heure_fin, "personne": personne})


def _fin_bilan(heure):
    return (datetime.strptime(heure, "%H:%M") + timedelta(minutes=DUREE_BILAN_MIN)).strftime("%H:%M")


def saisies_tableaux(tours, bilans, aujourdhui):
    """Sorties de `ecole_tours` et `ecole_bilans` -> saisies validées (nos tours et notre créneau, à venir, dans
    l'horizon). Pur."""
    limite = aujourdhui + timedelta(days=HORIZON_JOURS)

    def a_venir(jour):
        return aujourdhui <= date.fromisoformat(jour) <= limite
    tours = tours or {}
    saisies = [_saisie(TITRE_FLEURS, t["date"], "Max") for t in tours.get("fleurs", [])
               if t["nous"] and a_venir(t["date"])]
    saisies += [_saisie(_titre_encas(t.get("aliment")), t["date"], "Max") for t in tours.get("encas", [])
                if t["nous"] and a_venir(t["date"])]
    creneau = (bilans or {}).get("creneau")
    if creneau and a_venir(creneau["date"]):
        saisies.append(_saisie(TITRE_BILAN, creneau["date"], "Famille", creneau["heure"],
                               _fin_bilan(creneau["heure"])))
    return saisies


def synchroniser(saisies, lire_agenda, creer):
    """Crée ce qui manque dans l'agenda ; rend les lignes annoncées (seulement ce qui a été créé)."""
    if not saisies:
        return []
    existants = lire_agenda(min(s["debut"] for s in saisies), max(s["debut"] for s in saisies))
    lignes = []
    for s in saisies:
        if ecole_agenda.deja_la(s, existants):
            continue
        reponse = creer(**s)
        if isinstance(reponse, str) and reponse.startswith("Rien n'a été fait"):
            log.error("tableaux de l'école : création refusée")
            continue
        existants = existants + [s]
        lignes.append(ecole_agenda.ligne(s))
    log.info("tableaux de l'école : %d voulu(s), %d ajouté(s)", len(saisies), len(lignes))
    return lignes
