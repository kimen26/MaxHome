// Écran « Mois » (budget.png, D-036 §4 ; refonte D-052). En-tête : mois + UNE phrase d'action
// (etat-mois.js), salaires Y/C + clé, trois chiffres, puis la liste unifiée « À faire » / « Fait »
// (ui-mois-liste.js : virements ET charges, chacun une seule fois, Destinataires par défaut),
// « Ce mois seulement » (ex-ajustements), FAB « + Ajouter » qui ouvre la feuille « Ligne de ce
// mois ». Les anciens blocs séparés (groupes de virements, liste de mouvements, grille de
// charges par catégorie, chacun avec sa propre case pour la même ligne) ont fusionné dans
// ui-mois-liste.js : ce fichier assemble, il ne redessine pas (D-024).

import { euros, versCentimes, montantTheorique } from "./calc.js";
import { $, $$, txt, toast, copier, montrerEcran, ouvrirFeuille, fermerFeuille, MOIS } from "../socle/ui-base.js";
import { enteteDetail, trajetComptes, choixDetaille, marquerChoix } from "../socle/blocs.js";
import { creerCheckList } from "../socle/blocs-checklist.js";
import { champ, select, membresOptions, lire } from "../socle/blocs-form.js";
import { creerUiMoisCharges } from "./ui-mois-charges.js";
import { creerUiRegularisations } from "./ui-regularisations.js";
import { creerUiExtras } from "./ui-extras.js";
import { FINANCEMENT_INITIAL } from "./financement-extra.js";
import { optionsRegle, detailRegle } from "./repartition.js";
import { etatDuMois } from "./etat-mois.js";
import { valeurCourante, prochaineValeur } from "./coche-ligne.js";
import { creerUiMoisListe } from "./ui-mois-liste.js";
import { htmlBlocLibelle, brancherBlocLibelle } from "./bloc-libelle-virement.js";

const ASIDE = "#detail-pc";
const SUGGESTIONS_AJOUT = ["Resto", "Vacances", "Cadeaux", "Santé"];

/** Occurrences du mois : une par récurrent actif, jamais purgées (un mois passé reste lisible). */
export const STRATEGIE_MOUVEMENTS = {
  existantes: (etat) => etat.mouvements,
  perimees: () => [],
  manquantes: (etat, existantes) => {
    const dejaLa = new Set(existantes.filter((m) => m.etape !== 2).map((m) => m.recurrent_id).filter(Boolean));
    return etat.recurrents.filter((r) => r.actif && !dejaLa.has(r.id)).map((r) => ({
      annee: etat.annee, mois: etat.mois, recurrent_id: r.id, titre: r.titre,
      compte_de: r.compte_de, compte_vers: r.compte_vers,
      montant_centimes: montantTheorique(r, etat) ?? 0, qui: r.qui,
    }));
  },
  creer: (api, lignes) => api.creerMouvements(lignes),
  supprimer: async () => {},
  poser: (etat, restantes, creees) => { etat.mouvements = [...restantes, ...creees]; },
};

export function creerUiMouvements(api, etat, cb) {
  const recurrentDe = (m) => etat.recurrents.find((r) => r.id === m.recurrent_id);
  const compte = (id) => etat.comptes.find((c) => c.id === id);
  const nomCompte = (id) => compte(id)?.nom ?? null;
  const trajet = (m) => (m.compte_de == null && m.qui && m.compte_vers != null
    ? `Compte de ${m.qui} → ${nomCompte(m.compte_vers) ?? "compte à définir"}`
    : trajetComptes(etat.comptes, m.compte_de, m.compte_vers));
  const detailCompte = (id) => {
    const c = compte(id);
    return c?.iban_masque ? `····${c.iban_masque}` : (c?.titulaire ?? "");
  };

  const cbCharges = { ...cb, rendreMois: () => rendre() };
  const charges = creerUiMoisCharges(api, etat, cbCharges);

  /** Montant affiché : figé quand le mouvement est fait, recalculé sinon. */
  const montantAffiche = (m) => {
    if (m.fait_le) return m.montant_centimes;
    const t = montantTheorique(recurrentDe(m), etat);
    return t === null ? m.montant_centimes : t;
  };

  const explication = (m) => {
    const r = recurrentDe(m);
    if (!r) return "Mouvement ponctuel, montant saisi à la main.";
    if (r.mode === "fixe") return "Montant fixe défini sur le mouvement récurrent.";
    if (r.mode === "charge") {
      const c = etat.charges.find((x) => x.id === r.charge_id);
      return `Suit la charge « ${c?.libelle ?? "?"} » du mois.`;
    }
    const pct = Math.round((etat.resultat.ratio[r.prenom_part] ?? 0) * 100);
    return `Calculé : part de ${r.prenom_part} (50/50 + prorata ${pct} %) après ajustements.`;
  };

  /** Virement permanent noté sur le compte cible : « 3000 le 2 », « 3 000,00 € ». */
  function permanent(m) {
    const note = compte(m.compte_vers)?.note;
    if (!note) return 0;
    const n = String(note).replace(/\s| | /g, "").match(/(\d+(?:[.,]\d{1,2})?)/);
    if (!n) return 0;
    return Math.round(Number(n[1].replace(",", ".")) * 100);
  }

  /** jj/mm d'une date ISO — utilisé par le détail d'un mouvement. */
  const jourMois = (iso) => {
    const date = new Date(iso);
    return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
  };

  // ---------- détail d'un mouvement (panneau PC / feuille mobile) ----------
  function htmlDetail(m) {
    const r = recurrentDe(m);
    const somme = montantAffiche(m);
    const perm = permanent(m);
    const aCopier = perm ? somme + perm : somme;
    const consigne = m.consigne ?? r?.consigne ?? "";
    const sousTitre = r
      ? `Récurrent · chaque mois${r.qui ? ` · ${r.qui}` : ""}`
      : `Ponctuel${m.qui ? ` · ${m.qui}` : ""}`;
    const [p1] = etat.membres.map((mb) => mb.prenom);
    return `<div class="detail" data-id="${m.id}">
      ${enteteDetail(m.titre, sousTitre)}
      <div class="detail-montant">
        <span class="mono grand">${euros(somme)}</span>
        <span class="sous">${txt(explication(m))}</span>
        ${m.fait_le ? `<span class="sous">Fait le ${jourMois(m.fait_le)}${m.fait_par ? ` par ${txt(m.fait_par)}` : ""}</span>` : ""}
      </div>
      <div class="detail-trajet">
        <div class="case-compte"><span class="etiquette">De</span>
          <span class="nom">${txt(nomCompte(m.compte_de) ?? "à définir")}</span>
          <span class="sous">${txt(detailCompte(m.compte_de))}</span></div>
        <span class="fleche">→</span>
        <div class="case-compte"><span class="etiquette">Vers</span>
          <span class="nom">${txt(nomCompte(m.compte_vers) ?? "à définir")}</span>
          <span class="sous">${txt(detailCompte(m.compte_vers))}</span></div>
      </div>
      ${htmlBlocLibelle(m, compte(m.compte_vers))}
      <div class="detail-consigne">
        <span class="etiquette">Consigne</span>
        <textarea class="champ" rows="3" data-consigne placeholder="Où faire le virement, quelle appli, quel libellé…">${txt(consigne)}</textarea>
      </div>
      ${perm ? `<div class="detail-permanent">
        <span>Montant déjà couvert par le permanent</span>
        <span class="mono">${euros(-perm)}</span></div>` : ""}
      <div class="detail-actions">
        <button class="btn" data-copier="${Math.abs(aCopier / 100).toFixed(2).replace(".", ",")}"
                title="Copier ${euros(aCopier)}">⧉</button>
        ${(() => {
          const suivant = prochaineValeur([null, ...etat.membres.map((mb) => mb.prenom)], valeurCourante(m));
          return `<button class="btn ${suivant === null ? "" : "btn-vert"} grandir" data-basculer>
            ${suivant === null ? "Annuler la validation" : `✓ Valider pour ${txt(suivant)}`}</button>`;
        })()}
      </div>
      ${r ? '<button class="btn-lien centre" data-vers-recurrents>Modifier le mouvement récurrent</button>' : ""}
    </div>`;
  }

  const liste = creerCheckList({
    ecran: "#ecran-mois", aside: ASIDE,
    trouver: (id) => etat.mouvements.find((m) => m.id === id),
    premier: () => null, // la liste unifiée choisit elle-même quoi afficher déplié ; pas d'ouverture d'office ici.
    htmlDetail, rendre, echec: cb.echec,
    brancherDetail: (m, racine, { fermer }) => {
      racine.querySelector("[data-copier]")?.addEventListener("click", (e) => copier(e.currentTarget.dataset.copier));
      racine.querySelector("[data-vers-recurrents]")?.addEventListener("click", () => { fermer(); montrerEcran("comptes"); });
      brancherBlocLibelle(racine, api, etat, cb, () => liste.ouvrirDetail?.(m.id));
      racine.querySelector("[data-consigne]")?.addEventListener("change", async (e) => {
        const valeur = e.target.value.trim() || null;
        try {
          await api.majMouvement(m.id, { consigne: valeur });
          m.consigne = valeur;
          toast("Enregistré.");
        } catch (err) { cb.echec(err); }
      });
    },
    basculer: {
      figer: (m) => montantAffiche(m),
      appliquer: (m, fige, options = {}) => {
        const courant = valeurCourante(m);
        const suivant = options.valeurCible !== undefined
          ? options.valeurCible : prochaineValeur([null, ...etat.membres.map((mb) => mb.prenom)], courant);
        const premiereCoche = courant === null && suivant !== null;
        m.fait_le = suivant === null ? null : (m.fait_le ?? options.dateCible ?? new Date().toISOString());
        m.fait_par = suivant;
        if (premiereCoche) m.montant_centimes = fige;
        return { fait_le: m.fait_le, montant_centimes: m.montant_centimes, fait_par: m.fait_par };
      },
      ecrire: (id, champs) => api.majMouvement(id, champs),
      message: (_m, avant) => (avant.fait_le && !_m.fait_le ? "Validation annulée." : `Validé pour ${_m.fait_par}.`),
    },
  });

  // ---------- liste unifiée « À faire » / « Fait » (ui-mois-liste.js, D-052) ----------
  const cbListe = {
    ...cb,
    rendreMois: () => rendre(),
    ouvrirReglagesCharge: (id) => charges.ouvrirReglages(id, { apres: () => rendre() }),
    ouvrirDetailMouvement: (id) => liste.ouvrirDetail(id),
    chargesAffichees: () => charges.affichees(),
    majEnTeteAFaire: (n, total) => {
      // Montants à déplacer : toujours en positif (un virement dont le trajet dit déjà le sens,
      // D-053) — un total en négatif + des lignes mêlant + et − dans la même carte dérouté Yann.
      $("#afaire-tete-total").textContent = n ? `${n} · ${euros(Math.abs(total))}` : "0";
    },
    majEnTeteFait: (n, total) => {
      $("#fait-tete-titre").textContent = `Fait · ${n}`;
      $("#fait-tete-total").textContent = n ? euros(Math.abs(total)) : "";
    },
  };
  const moisListe = creerUiMoisListe(api, etat, cbListe, { basculerMouvement: liste.basculer });

  // ---------- revenus (salaires + part de chacun au prorata) ----------
  function rendreSalaires() {
    $("#salaires").innerHTML = `${etat.membres.map((m) => `
      <label class="salaire-champ"><span class="salaire-prenom">${txt(m.prenom)}</span>
        <input class="champ champ-montant pos" inputmode="decimal" data-revenu="${txt(m.prenom)}"
               value="${etat.revenus[m.prenom] ? (etat.revenus[m.prenom] / 100).toFixed(2).replace(".", ",") : ""}"
               placeholder="0,00"></label>`).join("")}
      <span class="salaire-cle">Prorata : <strong>${txt(detailRegle("proport", etat))}</strong></span>`;
    for (const el of $$("#salaires [data-revenu]")) {
      el.addEventListener("change", async () => {
        const prenom = el.dataset.revenu;
        try {
          const v = el.value.trim() ? versCentimes(el.value) : 0;
          await api.majRevenu(etat.annee, etat.mois, prenom, v);
          etat.revenus[prenom] = v;
          cb.recalculer();
          rendre();
          toast("Enregistré.");
        } catch (e) { cb.echec(e); }
      });
    }
  }

  // ---------- « Ce mois seulement » : charges ponctuelles + régularisations (ui-extras.js) ----------
  const extras = creerUiExtras(api, etat, cb);
  const regularisations = creerUiRegularisations(api, etat, cb);

  function rendreExtras() {
    // Positif (D-053) comme le reste de l'écran : une ligne de ce mois sort du commun, en base
    // comme une charge (négatif), mais aucun signe ne s'affiche plus ici hors « Reste ».
    $("#ce-mois-tete-total").textContent = euros(Math.abs(extras.total()));
    $("#ajustements").innerHTML = extras.html() + regularisations.html();
    extras.brancher($("#ajustements"), rendre);
    regularisations.brancher($("#ajustements"), rendre);
  }

  // ---------- feuille « Ligne de ce mois » (FAB) ----------
  function formulaireLigneDuMois() {
    const mois = `${MOIS[etat.mois - 1][0].toUpperCase()}${MOIS[etat.mois - 1].slice(1)} ${etat.annee}`;
    ouvrirFeuille(`<form id="form-ligne-mois" class="pile">
      <div class="detail-tete"><h2>Ligne de ce mois</h2><span class="sous">${txt(mois)}</span></div>
      ${champ("titre", "", { requis: true, placeholder: "ex. Resto anniversaire" })}
      <div class="puces-suggestions">
        ${SUGGESTIONS_AJOUT.map((s) => `<button type="button" class="puce-suggestion cible44" data-suggestion="${txt(s)}">${txt(s)}</button>`).join("")}
      </div>
      <div class="ligne-mois-repartition">
        <label class="champ-label"><span class="etiquette">Montant</span>
          <input class="champ champ-montant" name="montant" inputmode="decimal" placeholder="0,00" required></label>
        <div data-regle-ajout><span class="etiquette">Répartition</span>
          ${choixDetaille(optionsRegle(etat, {}), "egales", { attr: "regle", etiquette: "Répartition" })}</div>
      </div>
      <button type="submit" class="btn btn-vert grandir">Ajouter au mois</button>
    </form>`);
    const form = $("#form-ligne-mois");
    for (const p of form.querySelectorAll("[data-suggestion]")) {
      p.addEventListener("click", () => { form.titre.value = p.dataset.suggestion; form.titre.focus(); });
    }
    let regleChoisie = "egales"; // un extra se partage 50/50 par défaut (Yann, 2026-11-29)
    for (const b of form.querySelectorAll("[data-regle-ajout] [data-regle]")) {
      b.addEventListener("click", () => { regleChoisie = b.dataset.regle; marquerChoix(b); });
    }
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      try {
        const v = lire(ev.target);
        const montant = Math.abs(versCentimes(v.montant));
        const charge = await api.creerCharge({
          libelle: v.titre, categorie: "Autre", regle: regleChoisie,
          ponctuel: true, actif: true, montant_defaut: null, defaut_dernier: false,
        });
        etat.charges.push(charge);
        // Un extra naît « à financer » : hors du calcul tant que personne n'a dit qui le paie.
        const ligne = { montant_centimes: -montant, regle: null, financement: FINANCEMENT_INITIAL };
        await api.majLigne(etat.annee, etat.mois, charge.id, ligne);
        etat.lignes[charge.id] = ligne;
        fermerFeuille();
        cb.recalculer();
        rendre();
        toast("Ligne ajoutée au mois.");
      } catch (e) { cb.echec(e); }
    });
  }

  // ---------- mouvement ponctuel (lien discret sous « À faire ») ----------
  function formulairePonctuel() {
    ouvrirFeuille(`<form id="form-ponctuel" class="pile">
      <h2>Mouvement ce mois seulement</h2>
      ${champ("titre", "Titre", { requis: true, placeholder: "ex. Régularisation eau" })}
      ${select("qui", "Qui", membresOptions(etat), null, { vide: "—" })}
      <button type="submit" class="btn btn-bleu grandir">Ajouter</button>
    </form>`);
    $("#form-ponctuel").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      try {
        const v = lire(ev.target);
        const [cree] = await api.creerMouvements([{
          annee: etat.annee, mois: etat.mois, recurrent_id: null,
          titre: v.titre, compte_de: null, compte_vers: null,
          montant_centimes: 0, qui: v.qui, consigne: null,
        }]);
        etat.mouvements.push(cree);
        fermerFeuille();
        rendre();
        toast("Mouvement ajouté.");
      } catch (e) { cb.echec(e); }
    });
  }

  // ---------- rendu ----------
  function rendre() {
    const r = etat.resultat;
    const statut = etatDuMois(etat);

    const commun = etat.comptes.find((c) => c.commun);
    $("#commun-mois").textContent = commun ? `Commun · ${commun.nom}` : "";

    const nomMois = `${MOIS[etat.mois - 1][0].toUpperCase()}${MOIS[etat.mois - 1].slice(1)} ${etat.annee}`;
    $("#titre-mois").textContent = nomMois;
    const cle = etat.membres.map((m) => Math.round((r.ratio[m.prenom] ?? 0) * 100)).join(" / ");
    // Phrase d'action unique en en-tête (D-052) : dit QUOI faire — salaire manquant, charge
    // précise à saisir, ou nombre de virements restants — jamais un bandeau séparé en plus.
    $("#sous-mois").textContent = statut.statut === "salaires" ? statut.phrase : `${statut.phrase} · clé ${cle}`;
    // Montants de l'écran Mois toujours en positif (D-053), seul « Reste » garde son signe (un
    // reste négatif EST l'information : ça dit qu'on a trop donné, pas juste un montant à payer).
    $("#total-charges-mois").textContent = euros(Math.abs(r.total));

    rendreSalaires();

    $("#chiffres-mois").innerHTML = `
      <div class="carte chiffre-carte"><span class="chiffre-etiquette">Total commun</span>
        <span class="mono chiffre-valeur">${euros(Math.abs(r.totalCommun))}</span></div>
      ${etat.membres.map((m) => `<div class="carte chiffre-carte"><span class="chiffre-etiquette">Reste ${txt(m.prenom)}</span>
        <span class="mono chiffre-valeur ${(r.reste[m.prenom] ?? 0) < 0 ? "accent-rouge" : "accent-vert"}">${euros(r.reste[m.prenom] ?? 0)}</span></div>`).join("")}`;

    moisListe.rendre();

    charges.rendre();
    rendreExtras();
  }

  $("#btn-mvt-ponctuel").addEventListener("click", formulairePonctuel);
  $("#fab-ajouter-mois").addEventListener("click", formulaireLigneDuMois);
  // « Fait » replié par défaut (D-053) : un tap sur l'en-tête bascule, state tenu ici (la carte
  // ne se redessine jamais toute seule, re.rendre() ne doit pas la rouvrir malgré elle).
  $("#fait-tete").addEventListener("click", () => {
    const ouvert = $("#fait-tete").getAttribute("aria-expanded") === "true";
    $("#fait-tete").setAttribute("aria-expanded", String(!ouvert));
    $("#mvts-faits").hidden = ouvert;
  });

  return { rendre, fermerDetail: liste.fermerDetail, fermerReglagesCharges: charges.fermerReglages,
    ouvrirReglagesCharge: charges.ouvrirReglages };
}
