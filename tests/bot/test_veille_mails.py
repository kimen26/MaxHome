"""Tests hors ligne de la veille des mails du foyer (D-084). Données fictives : aucune adresse ni nom réels."""
from datetime import datetime
from pathlib import Path

import pytest

import veille_mails as vm
from outils import registre

MAINTENANT = datetime(2026, 11, 30, 12, 30)
SCRIPT = Path(vm.__file__)


@pytest.fixture(autouse=True)
def registre_propre():
    avant = dict(registre._OUTILS)
    yield
    registre._OUTILS.clear()
    registre._OUTILS.update(avant)


def mail(id_, objet="Trajet de test"):
    return {"id": id_, "date": "29/11/2026", "de": "Quelqu'un Fictif", "objet": objet, "texte": "Rendez-vous le 12/12."}


class Recorder:
    def __init__(self, lignes=("• 12/12 Trajet de test",), echec_envoi=False):
        self.lignes, self.echec_envoi, self.blocs, self.envois = list(lignes), echec_envoi, [], []

    def agender(self, blocs):
        self.blocs.append(blocs)
        return self.lignes

    def envoyer(self, texte):
        if self.echec_envoi:
            raise RuntimeError("telegram")
        self.envois.append(texte)


def passage(tmp_path, mails, rec, lire=None):
    return vm.passer(lire or (lambda: mails), rec.agender, rec.envoyer, MAINTENANT, tmp_path / "etat.json")


def test_deux_mails_un_ajout_un_message_puis_rien_en_double(tmp_path):
    rec = Recorder()
    mails = [mail("a1"), mail("a2", "Sans date")]
    assert passage(tmp_path, mails, rec) == 0
    assert len(rec.blocs) == 1 and len(rec.blocs[0]) == 2
    assert len(rec.envois) == 1 and rec.envois[0].startswith("Ajouté à l'agenda depuis les mails :")
    assert "supprime … de l'agenda" in rec.envois[0]
    assert passage(tmp_path, mails, rec) == 0
    assert len(rec.blocs) == 1 and len(rec.envois) == 1  # rien relu, rien reposté


def test_etat_sans_texte_en_clair_et_borne(tmp_path):
    rec = Recorder()
    passage(tmp_path, [mail(f"id{i}") for i in range(700)], rec)
    contenu = (tmp_path / "etat.json").read_text(encoding="utf-8")
    assert "Trajet" not in contenu and "id1" not in contenu
    assert len(vm.veille_ecole.lire_etat(tmp_path / "etat.json")["vus"]) == vm.VUS_MAX


def test_aucun_ajout_aucun_message_mais_mails_vus(tmp_path):
    rec = Recorder(lignes=())
    assert passage(tmp_path, [mail("a1")], rec) == 0
    assert rec.envois == []
    assert len(vm.veille_ecole.lire_etat(tmp_path / "etat.json")["vus"]) == 1


def test_envoi_en_echec_sortie_2_et_etat_inchange(tmp_path):
    assert passage(tmp_path, [mail("a1")], Recorder(echec_envoi=True)) == 2
    assert not (tmp_path / "etat.json").exists()


def test_gmail_en_echec_sortie_0_et_etat_inchange(tmp_path):
    rec = Recorder()
    assert passage(tmp_path, None, rec, lire=lambda: None) == 0
    assert rec.blocs == [] and rec.envois == [] and not (tmp_path / "etat.json").exists()


def test_agenda_en_echec_rien_marque_vu(tmp_path):
    rec = Recorder()
    rec.agender = lambda blocs: (_ for _ in ()).throw(RuntimeError("agenda"))
    assert passage(tmp_path, [mail("a1")], rec) == 0
    assert rec.envois == [] and not (tmp_path / "etat.json").exists()


# ---------- lecture ----------
class Donnees:
    def __init__(self, **valeurs):
        self.valeurs = valeurs

    def parametre(self, cle):
        return self.valeurs.get(cle)


def brancher(monkeypatch, retour):
    """Remplace session et lecture : rend les requêtes posées, `retour` = mails par requête."""
    from outils import gmail
    import outils
    requetes = []
    monkeypatch.setattr(gmail, "assurer_inscrit", lambda: None)
    monkeypatch.setattr(gmail, "session_gmail", lambda boite, http=None: "session")

    def lecture(nom, **args):
        requetes.append(args["requete"])
        return retour[len(requetes) - 1]
    monkeypatch.setattr(outils, "executer_lecture", lecture)
    return requetes


def test_expediteurs_ecole_exclus_et_surs_en_seconde_requete(monkeypatch):
    requetes = brancher(monkeypatch, [[mail("a1")], [mail("a1"), mail("s1")]])
    donnees = Donnees(ecole_boite="foyer@example.org", ecole_expediteurs="ecole.example.org",
                      mails_expediteurs_surs="ami@example.org, autre@example.org")
    mails = vm.lire_mails(donnees)
    assert "-from:(ecole.example.org)" in requetes[0]
    assert "in:spam" in requetes[1] and "ami@example.org OR autre@example.org" in requetes[1]
    assert [m["id"] for m in mails] == ["a1", "s1"]  # doublon écarté


def test_parametre_surs_absent_pas_de_requete_spam(monkeypatch):
    requetes = brancher(monkeypatch, [[]])
    assert vm.lire_mails(Donnees(ecole_boite="foyer@example.org", ecole_expediteurs="ecole.example.org")) == []
    assert len(requetes) == 1 and "in:spam" not in requetes[0].replace("-in:spam", "")


def test_lecture_en_echec_rend_none(monkeypatch):
    from outils import gmail
    monkeypatch.setattr(gmail, "assurer_inscrit", lambda: None)
    monkeypatch.setattr(gmail, "session_gmail", lambda boite, http=None: (_ for _ in ()).throw(RuntimeError("x")))
    assert vm.lire_mails(Donnees(ecole_boite="foyer@example.org")) is None


def test_les_fichiers_restent_courts():
    assert len(SCRIPT.read_text(encoding="utf-8").splitlines()) < 400


def test_un_modele_muet_ne_marque_aucun_mail_vu(tmp_path):
    import pytest
    muet = vm.lancer_ou_lever(lambda prompt: None)
    with pytest.raises(vm.ModeleMuet):
        muet("prompt")
    assert vm.lancer_ou_lever(lambda prompt: "[]")("prompt") == "[]"
