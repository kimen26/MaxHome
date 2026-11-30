"""Veille des mails du foyer trois fois par jour (tâche planifiée MaxHome-VeilleMails, D-084) : les dates trouvées
dans les mails NOUVEAUX de la boîte sont notées dans l'agenda, et ce qui a été ajouté est annoncé dans le groupe
Telegram du foyer (repli : Yann en privé). Rien d'ajouté = rien posté.

Lecture seule de la boîte (registre, client GET seul : outils.gmail) ; l'agenda est en CRÉATION seulement (D-076) par
`ecole_agenda.ajouter` avec le profil PROFIL_MAILS (le modèle est isolé, le texte lu est une donnée : L-057).
Les mails de l'école (paramètre ecole_expediteurs) sont exclus : la veille de l'école les traite déjà.
L'état local data/veille_mails.json = {"vus": [empreintes], "verifie": ISO} ; une empreinte est un hachage court de
l'id Gmail (jamais un texte ou une adresse en clair). Seuls les mails des JOURS derniers jours sont lus.
Un mail n'est marqué vu qu'après un envoi réussi (ou s'il n'y avait rien à annoncer).
Sortie : 0 = passage fait (ou Gmail illisible : journalisé, rien marqué vu), 2 = envoi Telegram impossible.
trois fois par jour : python scripts/bot/veille_mails.py
"""
import logging
import logging.handlers
import sys
from datetime import datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RACINE / "scripts"))
sys.path.insert(0, str(RACINE / "scripts" / "bot"))

import veille_ecole  # noqa: E402  (empreinte, état, destination : mêmes que la veille de l'école)

DATA = RACINE / "data"
FICHIER_ETAT = DATA / "veille_mails.json"
FICHIER_JOURNAL = DATA / "veille_mails.log"
CLE_SURS = "mails_expediteurs_surs"   # adresses séparées par des virgules ; absent = aucune
JOURS = 7
MAILS_MAX = 15
VUS_MAX = 600
TITRE = "Ajouté à l'agenda depuis les mails :"
ERREUR = "Une erreur ? Dis au bot « supprime … de l'agenda »."
DELAI_MODELE_S = 240   # 15 billets d'un coup : le délai par défaut (60 s) ne suffit pas

log = logging.getLogger("veille_mails")


# ---------- pur ----------
def cle(mail):
    return veille_ecole.empreinte("boite", mail["id"])


def nouveaux(etat, mails):
    """(mails pas encore vus, liste des empreintes vues mise à jour). Pur."""
    deja = list(etat.get("vus") or [])
    connus = set(deja)
    neufs = [m for m in mails if cle(m) not in connus]
    return neufs, list(dict.fromkeys(deja + [cle(m) for m in neufs]))[-VUS_MAX:]


def bloc(mail):
    """Texte d'un mail pour l'extraction (donnée lue, jamais un ordre)."""
    return f"Mail du {mail['date']} de {mail['de']}\nObjet : {mail['objet']}\n{mail['texte']}"


def annonce(lignes):
    return "\n".join([TITRE, *lignes, ERREUR])


class ModeleMuet(RuntimeError):
    """Le modèle n'a rien rendu : les mails ne sont pas marqués vus, ils seront relus au passage suivant."""


def lancer_ou_lever(lancer):
    """`lancer` (texte ou None) qui lève ModeleMuet au lieu de rendre None : un échec n'est pas « rien trouvé »."""
    def appel(prompt):
        sortie = lancer(prompt)
        if sortie is None:
            raise ModeleMuet("aucune réponse du modèle")
        return sortie
    return appel


# ---------- bords : lecture ----------
def lire_parametres(donnees):
    """(boîte attendue, expéditeurs de l'école à exclure, expéditeurs sûrs)."""
    import ecole
    return (donnees.parametre(ecole.CLE_BOITE), ecole.lire_expediteurs(donnees.parametre(ecole.CLE_EXPEDITEURS)),
            ecole.lire_expediteurs(donnees.parametre(CLE_SURS)))


def lire_mails(donnees, http=None):
    """Mails récents de la boîte (sans doublon), ou None si illisibles."""
    import outils
    from outils import gmail
    boite, exclus, surs = lire_parametres(donnees)
    gmail.assurer_inscrit()
    try:
        session = gmail.session_gmail(boite, http)
        lus = {}
        for requete in gmail.requete_boite(JOURS, exclus, surs):
            for mail in outils.executer_lecture(gmail.NOM_BOITE, session=session, requete=requete, maximum=MAILS_MAX):
                lus.setdefault(mail["id"], mail)
        return list(lus.values())
    except Exception as exc:
        log.error("boîte mail illisible (%s)", type(exc).__name__)
        return None


# ---------- un passage ----------
def passer(lire, agender, envoyer, maintenant, chemin_etat=FICHIER_ETAT):
    """Un passage complet. `lire()` rend les mails (ou None), `agender(blocs)` rend les lignes ajoutées à l'agenda,
    `envoyer(texte)` poste au foyer. Retourne le code de sortie."""
    etat = veille_ecole.lire_etat(chemin_etat)
    mails = lire()
    if mails is None:
        return 0
    neufs, vus = nouveaux(etat, mails)
    lignes = []
    if neufs:
        try:
            lignes = agender([bloc(m) for m in neufs])
        except Exception as exc:  # rien n'est marqué vu : retenté au prochain passage
            log.error("agenda impossible (%s)", type(exc).__name__)
            return 0
    if lignes:
        try:
            envoyer(annonce(lignes))
        except Exception as exc:
            log.error("envoi Telegram impossible (%s)", type(exc).__name__)
            return 2
    veille_ecole.ecrire_etat(chemin_etat, {"vus": vus, "verifie": maintenant.isoformat(timespec="seconds")})
    log.info("mails lus : %d ; nouveaux : %d ; ajoutés à l'agenda : %d", len(mails), len(neufs), len(lignes))
    return 0


def configurer_journal():
    DATA.mkdir(exist_ok=True)
    log.setLevel(logging.INFO)
    handler = logging.handlers.RotatingFileHandler(FICHIER_JOURNAL, maxBytes=500_000, backupCount=2, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    log.addHandler(handler)
    log.addHandler(logging.StreamHandler(sys.stdout))
    for h in log.handlers:  # les outils journalisent sous « bot » : même fichier
        logging.getLogger("bot").addHandler(h)


def main():
    import claude_cli
    import ecole_agenda
    import outils
    from outils import agenda
    from donnees import Donnees
    from provision import cles, lit_env
    from telegram import Telegram
    configurer_journal()
    env = lit_env()
    ref = env["SUPABASE_REF"]
    _, service_role = cles(ref, env["SUPABASE_PAT"])
    donnees = Donnees(ref, service_role)
    telegram = Telegram(env["MAXHOME_TELEGRAM_BOT_TOKEN"])

    def agender(blocs):
        agenda.assurer_inscrit()

        def lire_agenda(debut, fin):
            return outils.executer_lecture(agenda.NOM_LIRE, session=agenda.ouvrir_session(), debut=debut, fin=fin)
        lancer = lancer_ou_lever(lambda prompt: claude_cli.lancer(prompt, timeout=DELAI_MODELE_S))
        return ecole_agenda.ajouter(blocs, lancer, lire_agenda, agenda.agenda_creer,
                                    datetime.now().date(), profil=ecole_agenda.PROFIL_MAILS)
    return passer(lambda: lire_mails(donnees), agender,
                  lambda texte: telegram.envoyer(veille_ecole.destination(donnees), texte), datetime.now())


if __name__ == "__main__":
    sys.exit(main())
