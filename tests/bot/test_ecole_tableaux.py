"""Tests hors ligne : les tableaux de l'espace parent vont dans l'agenda sans modèle. HTML et données FICTIFS."""
from datetime import date, datetime

import ecole_tableaux as et
import veille_ecole as ve
from outils import ecole_pages as pages

AUJ = date(2026, 11, 28)


def _table(jour, *lignes):
    corps = "".join(f'<tr><td class="first">{h}</td><td>{c}</td></tr>' for h, c in lignes)
    return f"<table><tr><th>{jour}</th><th></th></tr>{corps}</table>"


NOUS = '<button class="unregistration">Se désinscrire</button>'
LIBRE = '<button class="registration">Inscription</button>'


def _html(*tables):
    return f'<div class="section-contactform"><h2>RDV</h2>{"".join(tables)}</div>'


# ---------- #1 créneau de bilan ----------
def test_creneau_bilan_lu_sur_la_page():
    html = _html(_table("mercredi 09 décembre", ("9h", LIBRE), ("9h30", ""), ("13h30", NOUS)),
                 _table("jeudi 10 décembre", ("9h", NOUS)))
    assert pages.creneau_bilan(html, AUJ) == {"date": "2026-12-09", "heure": "13:30"}


def test_creneau_bilan_absent_sans_bouton_se_desinscrire():
    assert pages.creneau_bilan(_html(_table("mercredi 09 décembre", ("9h", LIBRE), ("9h30", ""))), AUJ) is None
    assert pages.creneau_bilan("<p>rien</p>", AUJ) is None


def test_creneau_bilan_annee_suivante():
    html = _html(_table("mercredi 13 janvier", ("10h", NOUS)))
    assert pages.creneau_bilan(html, AUJ) == {"date": "2027-01-13", "heure": "10:00"}


# ---------- #2 saisies ----------
def tour(jour, nous=False, libres=0, pris=0, aliment=""):
    return {"date": jour, "nous": nous, "libres": libres, "pris": pris, "aliment": aliment}


def test_saisies_des_trois_sortes():
    tours = {"fleurs": [tour("2026-12-07", nous=True), tour("2026-12-14", libres=1), tour("2026-12-21", pris=1),
                        tour("2026-11-23", nous=True), tour("2027-03-01", nous=True)],
             "encas": [tour("2026-12-02", nous=True, aliment="Pommes"), tour("2026-12-03", nous=True),
                       tour("2026-12-04", pris=2, aliment="Poires")]}
    saisies = et.saisies_tableaux(tours, {"etat": "ouvert", "creneau": {"date": "2026-12-09", "heure": "13:30"}}, AUJ)
    assert [(s["titre"], s["personne"], s["debut"], s["heure_debut"], s["heure_fin"]) for s in saisies] == [
        ("Max : fleurs du lundi à l'école", "Max", "2026-12-07", None, None),
        ("Max : encas du matin à apporter (pommes)", "Max", "2026-12-02", None, None),
        ("Max : encas du matin à apporter", "Max", "2026-12-03", None, None),
        ("École : bilan semestriel de Max", "Famille", "2026-12-09", "13:30", "14:00")]


def test_saisies_sans_creneau_ni_tour():
    assert et.saisies_tableaux({"fleurs": [], "encas": []}, {"etat": "ferme", "creneau": None}, AUJ) == []


# ---------- #3 synchronisation ----------
class Agenda:
    def __init__(self, existants=(), reponse="C'est ajouté à l'agenda."):
        self.existants, self.crees, self.reponse = list(existants), [], reponse

    def lire(self, debut, fin):
        return [e for e in self.existants if debut <= e["debut"] <= fin]

    def creer(self, **saisie):
        self.crees.append(saisie)
        return self.reponse


def _saisies():
    tours = {"fleurs": [tour("2026-12-07", nous=True)], "encas": []}
    return et.saisies_tableaux(tours, {"creneau": {"date": "2026-12-09", "heure": "13:30"}}, AUJ)


def test_synchronisation_ne_recree_pas_et_n_annonce_que_le_cree():
    existants = [{"titre": "Max : fleurs du lundi à l'école", "debut": "2026-12-07", "heure_debut": None}]
    agenda = Agenda(existants)
    lignes = et.synchroniser(_saisies(), agenda.lire, agenda.creer)
    assert [s["titre"] for s in agenda.crees] == ["École : bilan semestriel de Max"]
    assert lignes == ["• 09/12 13h30 : bilan semestriel de Max"]
    deja = Agenda([{"titre": "École : bilan semestriel de Max", "debut": "2026-12-09", "heure_debut": "13:30"}])
    assert len(et.synchroniser(_saisies(), deja.lire, deja.creer)) == 1 and len(deja.crees) == 1


def test_creation_refusee_pas_annoncee():
    agenda = Agenda(reponse="Rien n'a été fait : Google refuse.")
    assert et.synchroniser(_saisies(), agenda.lire, agenda.creer) == []


# ---------- #4 veille ----------
def _passage(tmp_path, tableaux, lancer=None):
    envoyes = []
    code = ve.passer(lambda: [], lambda: ([], [], [], None, None), envoyes.append, lambda f: None,
                     lancer or (lambda c, q: "Résumé."), lambda m, s, o: [], datetime(2026, 11, 28, 8, 30),
                     chemin_etat=tmp_path / "etat.json", tableaux=tableaux)
    return code, envoyes


def test_veille_annonce_les_tableaux_sans_nouveaute_ni_modele(tmp_path):
    def interdit(*_):
        raise AssertionError("aucun appel au modèle")
    code, envoyes = _passage(tmp_path, lambda: ["• 07/12 : Max : fleurs du lundi à l'école"], interdit)
    assert code == 0 and len(envoyes) == 1
    assert ve.AGENDA_TITRE in envoyes[0] and "fleurs du lundi" in envoyes[0]


def test_veille_tableaux_en_panne_n_empeche_pas_les_nouveautes(tmp_path):
    mail = {"id": "m1", "date": "27/11/2026", "de": "Mme Fictive", "objet": "Sortie", "texte": "Le 3/12."}
    envoyes = []

    def panne():
        raise RuntimeError("panne")
    code = ve.passer(lambda: [mail], lambda: ([], [], [], None, None), envoyes.append, lambda f: None,
                     lambda c, q: "Résumé.", lambda m, s, o: [], datetime(2026, 11, 28, 8, 30),
                     chemin_etat=tmp_path / "etat.json", tableaux=panne)
    assert code == 0 and len(envoyes) == 1 and "Résumé." in envoyes[0] and ve.AGENDA_TITRE not in envoyes[0]


def test_veille_tableaux_en_panne_code_zero(tmp_path):
    def panne():
        raise RuntimeError("espace parent indisponible")
    code, envoyes = _passage(tmp_path, panne)
    assert code == 0 and envoyes == []
