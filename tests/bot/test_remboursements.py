"""Extra avancé par l'un (task-009, migration 040) : le bot passe `avance_par`/`rembourse_le` au moteur
(calc_cli.mjs -> calc.js) et dit qui rembourse qui dans le bilan et « à virer ». Données factices.
"""
import json
import logging
import subprocess
from datetime import date
from pathlib import Path

import bot as bot_mod
from mocks_lignes import DonneesFausseLignes

ANNEE, MOIS = date.today().year, date.today().month
TELEGRAM_ID = 6433455282
CALC_JS = Path(bot_mod.__file__).resolve().parent.parent.parent / "frontend" / "budget" / "calc.js"

CHARGES = [
    {"id": 1, "libelle": "Voyage", "categorie": "Loisirs", "regle": "egales", "ponctuel": True, "actif": True},
    {"id": 2, "libelle": "Robot", "categorie": "Maison", "regle": "egales", "ponctuel": True, "actif": True},
    {"id": 3, "libelle": "Lampe", "categorie": "Maison", "regle": "egales", "ponctuel": True, "actif": True},
    {"id": 4, "libelle": "Loyer", "categorie": "Logement", "regle": "egales", "ponctuel": False, "actif": True},
]
# (charge_id, montant, avance_par, rembourse_le) : Claudia avance 2 790 + 510, Yann avance 240 (avances croisées)
AVANCES = [(1, -210000, "Claudia", None), (2, -51000, "Claudia", None), (3, -24000, "Yann", None)]


def nouveau_bot(avances=AVANCES):
    b = bot_mod.Bot.__new__(bot_mod.Bot)
    b.log = logging.getLogger("test-remboursements")
    b.donnees = DonneesFausseLignes(charges=[dict(c) for c in CHARGES], comptes=[], recurrents=[])
    b.telegram = None
    b.charges = b.donnees.charges()
    b.membres = [m["prenom"] for m in b.donnees.membres()]
    b.etats = {}
    b.donnees.maj_revenu(ANNEE, MOIS, "Yann", 612000)
    b.donnees.maj_revenu(ANNEE, MOIS, "Claudia", 454611)
    b.donnees.maj_ligne(ANNEE, MOIS, 4, -80000)
    for cid, montant, par, rembourse in avances:
        b.donnees.maj_ligne(ANNEE, MOIS, cid, montant, avance_par=par, rembourse_le=rembourse)
    return b


def test_avance_par_arrive_au_moteur(monkeypatch):
    vus = []
    reel = bot_mod.calculer
    monkeypatch.setattr(bot_mod, "calculer", lambda c, l, r, a: vus.append(l) or reel(c, l, r, a))
    nouveau_bot().charger_r(ANNEE, MOIS)
    assert vus[0][1]["avance_par"] == "Claudia"
    assert vus[0][1]["rembourse_le"] is None
    assert vus[0][3]["avance_par"] == "Yann"
    assert vus[0][4]["avance_par"] is None


def test_bot_et_calculer_node_donnent_les_memes_chiffres():
    b = nouveau_bot()
    r, _, revenus = b.charger_r(ANNEE, MOIS)
    lignes_l, _ = b.donnees.mois(ANNEE, MOIS)
    lignes = {l["charge_id"]: {k: l[k] for k in ("montant_centimes", "regle", "financement", "avance_par",
                                                 "rembourse_le")} for l in lignes_l}
    script = (f"import {{calculer}} from {json.dumps(CALC_JS.as_uri())};"
              "const e=JSON.parse(process.argv[1]);"
              "const r=calculer(e.charges,e.lignes,e.revenus,[]);"
              "process.stdout.write(JSON.stringify({aVerser:r.aVerser,solde:r.soldeRemboursements}));")
    sortie = subprocess.run(["node", "--input-type=module", "-e", script,
                             json.dumps({"charges": b.charges, "lignes": lignes, "revenus": revenus})],
                            capture_output=True, text=True, encoding="utf-8", timeout=30, check=True)
    attendu = json.loads(sortie.stdout)
    assert r["aVerser"] == attendu["aVerser"]
    assert r["soldeRemboursements"] == attendu["solde"]
    assert attendu["solde"] == {"de": "Yann", "vers": "Claudia", "montant_centimes": 118500}


def test_bilan_dit_qui_rembourse_qui():
    rep = nouveau_bot().traiter_message(TELEGRAM_ID, "bilan")
    assert "Remboursement : Yann vire 1 185,00 € à Claudia" in rep
    for libelle in ("Voyage", "Robot", "Lampe"):
        assert libelle in rep


def test_bilan_sans_avance_sans_ligne_remboursement():
    rep = nouveau_bot(avances=[]).traiter_message(TELEGRAM_ID, "bilan")
    assert "Remboursement" not in rep


def test_a_virer_finit_par_la_phrase():
    rep = nouveau_bot().traiter_message(TELEGRAM_ID, "à virer")
    derniere = rep.splitlines()[-1]
    assert derniere.startswith("Remboursement : Yann vire 1 185,00 € à Claudia")


def test_ligne_remboursee_hors_de_la_phrase():
    avances = [(1, -210000, "Claudia", "2026-11-29"), (2, -51000, "Claudia", None)]
    rep = nouveau_bot(avances=avances).traiter_message(TELEGRAM_ID, "bilan")
    phrase = next(l for l in rep.splitlines() if l.startswith("Remboursement"))
    assert "Robot" in phrase and "Voyage" not in phrase
    assert "255,00 €" in phrase


def test_le_centime_d_arrondi_suit_l_ordre_des_membres_comme_l_app():
    """Revenus saisis Claudia d'abord : le bot les passe au moteur dans l'ordre des membres (Yann, Claudia),
    comme l'app ; le centime impair d'une avance tombe donc du même côté que sur l'écran."""
    b = nouveau_bot(avances=[(2, -9999, "Yann", None)])
    b.donnees._revenus[(ANNEE, MOIS)] = {"Claudia": 454611, "Yann": 612000}
    r, _, revenus = b.charger_r(ANNEE, MOIS)
    assert list(revenus) == ["Yann", "Claudia"]
    assert r["remboursements"] == [{"charge_id": 2, "payeur": "Yann", "doit": "Claudia", "part_centimes": 4999,
                                    "rembourse": False}]
