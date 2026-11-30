"""Lecture des mails de l'école dans la boîte Gmail du foyer (brief bot-ecole-agenda, lot 2).

Deux étages, volontairement séparés :
  - l'AUTHENTIFICATION (`session_gmail`) rafraîchit le jeton OAuth et vérifie la boîte. Ce sont des POST/GET
    d'identification, faits hors du client de lecture : ce n'est pas l'outil ;
  - l'OUTIL `ecole_mails` ne reçoit qu'un ClientLecture limité à `users/me/messages` (liste) et
    `users/me/messages/{id}` (lecture). Tout autre chemin Gmail (send, modify, trash, drafts, settings,
    pièces jointes...) lève EcritureBloquee.
Les variables Google viennent de variables_utilisateur.lire_variable ; aucune valeur n'est journalisée.
"""
import base64
import json
import re
from email.header import decode_header, make_header
from email.utils import parseaddr, parsedate_to_datetime
from html import unescape

import variables_utilisateur
from outils import registre

VAR_JETON = "MAXHOME_GOOGLE_JETON"
VAR_CLIENT = "MAXHOME_GOOGLE_OAUTH_CLIENT"
NOM_OUTIL = "ecole_mails"
NOM_BOITE = "boite_mails"
URL_MESSAGES = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
URL_PROFIL = "https://gmail.googleapis.com/gmail/v1/users/me/profile"
CHEMINS_AUTORISES = (
    re.compile(re.escape(URL_MESSAGES)),                       # lister
    re.compile(re.escape(URL_MESSAGES) + r"/[0-9a-f]{8,}"),    # lire un message (jamais /send, /trash...)
)
DELAI_S = 30
JOURS_DEFAUT = 30
MAILS_MAX = 5
TEXTE_MAX = 4000
# Liens de suivi retirés AVANT de couper : dans un billet, ils occupent les premiers milliers de caractères.
_RE_LIENS = re.compile(r"<https?://[^>]*>|https?://\S+|[\u200b\u200c\u200d\u034f]")
_RE_BALISES = re.compile(r"<(script|style)\b.*?</\1>|<[^>]+>", re.IGNORECASE | re.DOTALL)


class ErreurGmail(Exception):
    """Authentification, mauvaise boîte ou réponse Gmail en échec (jamais de valeur secrète dans le message)."""


# ---------- authentification (hors outil) ----------
def _client_oauth():
    brut = variables_utilisateur.lire_variable(VAR_CLIENT)
    if not brut:
        raise ErreurGmail(f"variable {VAR_CLIENT} absente")
    try:
        client = json.loads(brut)
        client = client.get("installed") or client.get("web") or client
        return client["client_id"], client["client_secret"], client["token_uri"]
    except (ValueError, KeyError, AttributeError) as exc:
        raise ErreurGmail(f"variable {VAR_CLIENT} illisible") from exc


def jeton_acces(http):
    """Access token frais, obtenu avec le jeton de rafraîchissement (`http` : le module requests ou équivalent)."""
    refresh = variables_utilisateur.lire_variable(VAR_JETON)
    if not refresh:
        raise ErreurGmail(f"variable {VAR_JETON} absente")
    client_id, secret, url = _client_oauth()
    r = http.post(url, data={"client_id": client_id, "client_secret": secret,
                             "refresh_token": refresh.strip(), "grant_type": "refresh_token"}, timeout=DELAI_S)
    if r.status_code != 200 or "access_token" not in r.json():
        raise ErreurGmail(f"jeton Google refusé (HTTP {r.status_code})")
    return r.json()["access_token"]


def session_gmail(boite_attendue, http=None):
    """Session authentifiée, après avoir vérifié que le compte est bien `boite_attendue`. Sinon ErreurGmail."""
    if not boite_attendue:
        raise ErreurGmail("boîte attendue inconnue (paramètre ecole_boite)")
    if http is None:
        import requests
        http = requests
    session = http.Session()
    session.headers["Authorization"] = f"Bearer {jeton_acces(http)}"
    r = session.get(URL_PROFIL, timeout=DELAI_S)
    if r.status_code != 200:
        raise ErreurGmail(f"profil Gmail illisible (HTTP {r.status_code})")
    if str(r.json().get("emailAddress", "")).lower() != boite_attendue.strip().lower():
        raise ErreurGmail("le jeton Google ne donne pas la boîte du foyer : lecture refusée")
    return session


# ---------- extraction d'un message ----------
def _decoder(valeur):
    try:
        return str(make_header(decode_header(valeur or ""))).strip()
    except (ValueError, LookupError):
        return (valeur or "").strip()


def _entete(message, nom):
    for h in message.get("payload", {}).get("headers", []):
        if h.get("name", "").lower() == nom:
            return _decoder(h.get("value"))
    return ""


def _date(message):
    try:
        return parsedate_to_datetime(_entete(message, "date")).strftime("%d/%m/%Y")
    except (TypeError, ValueError):
        return "date inconnue"


def _parties(payload):
    yield payload
    for sous in payload.get("parts", []) or []:
        yield from _parties(sous)


def _decoder_corps(partie):
    donnee = (partie.get("body") or {}).get("data")
    if not donnee:
        return ""
    return base64.urlsafe_b64decode(donnee + "=" * (-len(donnee) % 4)).decode("utf-8", errors="replace")


def _texte_brut(message):
    """Corps en texte : la partie text/plain, sinon la partie HTML sans balises, sinon l'extrait Gmail."""
    parties = list(_parties(message.get("payload", {})))
    for type_mime, nettoyer in (("text/plain", str), ("text/html", lambda h: unescape(_RE_BALISES.sub(" ", h)))):
        corps = " ".join(nettoyer(_decoder_corps(p)) for p in parties if p.get("mimeType") == type_mime)
        corps = " ".join(_RE_LIENS.sub(" ", corps).split())
        if corps:
            return corps[:TEXTE_MAX]
    return " ".join(unescape(message.get("snippet", "")).split())[:TEXTE_MAX]


def _resume_message(message):
    nom, _adresse = parseaddr(_entete(message, "from"))  # le nom affiché seulement, jamais l'adresse
    return {"id": str(message.get("id", "")), "date": _date(message), "de": nom or "École", "objet": _entete(message, "subject") or "(sans objet)",
            "texte": _texte_brut(message)}


# ---------- l'outil ----------
def _requete(expediteurs, jours):
    return f"from:({' OR '.join(expediteurs)}) newer_than:{int(jours)}d"


def _json(reponse):
    if reponse.status_code != 200:
        raise ErreurGmail(f"Gmail a répondu HTTP {reponse.status_code}")
    return reponse.json()


def requete_boite(jours, exclus, surs):
    """Requêtes Gmail de toute la boîte : la principale (sans corbeille, spam, promotions, réseaux sociaux, ni
    `exclus`) et, si `surs` n'est pas vide, une seconde pour récupérer ces expéditeurs sûrs classés en spam.
    Les adresses viennent de l'appelant."""
    principale = f"newer_than:{int(jours)}d -in:trash -in:spam -category:promotions -category:social"
    if exclus:
        principale += f" -from:({' OR '.join(exclus)})"
    requetes = [principale]
    if surs:
        requetes.append(f"in:spam newer_than:{int(jours)}d from:({' OR '.join(surs)})")
    return requetes


def _lire_requete(client, requete, maximum):
    liste = _json(client.get(URL_MESSAGES, params={"q": requete, "maxResults": maximum}, timeout=DELAI_S))
    mails = []
    for ref in liste.get("messages", []) or []:
        message = _json(client.get(f"{URL_MESSAGES}/{ref['id']}", params={"format": "full"}, timeout=DELAI_S))
        mails.append({**_resume_message(message), "id": ref["id"]})
    return mails


def ecole_mails(client, expediteurs, jours=JOURS_DEFAUT, maximum=MAILS_MAX):
    """Derniers mails des `expediteurs` : liste de {id, date, de, objet, texte}. Lecture seule (client gardé)."""
    if not expediteurs:
        return []
    return _lire_requete(client, _requete(expediteurs, jours), maximum)


def boite_mails(client, requete, maximum=MAILS_MAX):
    """Mails d'une requête Gmail quelconque : même format, même client gardé (mêmes chemins autorisés)."""
    return _lire_requete(client, requete, maximum)


def assurer_inscrit():
    """Inscrit l'outil au registre s'il n'y est pas (idempotent : appelé à chaque usage)."""
    for nom, fonction in ((NOM_OUTIL, ecole_mails), (NOM_BOITE, boite_mails)):
        if not registre.inscrit(nom):
            registre.inscrire(nom, registre.LECTURE, fonction, CHEMINS_AUTORISES)
