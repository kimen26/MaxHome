// Accès Supabase — aucune logique UI ici.

/** Erreur d'une Edge Function : le message en français que la fonction a écrit (`erreur`), pas le
 *  « non-2xx status code » générique du client. Repli sur l'erreur d'origine si le corps est illisible. */
export async function erreurDeFonction(error) {
  try {
    const corps = await error?.context?.json?.();
    if (typeof corps?.erreur === "string" && corps.erreur) return new Error(corps.erreur);
  } catch { /* corps absent ou pas du JSON : on garde l'erreur d'origine */ }
  return error;
}

export function creerApi(sb) {
  const filtre = (q, annee, mois) => q.eq("annee", annee).eq("mois", mois);
  const rendre = ({ data, error }) => { if (error) throw error; return data; };
  const ecrireAgenda = async (corps) => {
    const { data, error } = await sb.functions.invoke("agenda-google", { body: corps });
    if (error) throw await erreurDeFonction(error);
    return data;
  };

  return {
    auth: {
      connecter: (email, password) => sb.auth.signInWithPassword({ email, password }),
      deconnecter: () => sb.auth.signOut(),
      surChangement: (cb) => sb.auth.onAuthStateChange(cb),
      async prenomCourant(membres) {
        const { data } = await sb.auth.getUser();
        const email = data?.user?.email;
        return membres.find((m) => m.email === email)?.prenom ?? null;
      },
    },

    membres: () => sb.from("membres").select("prenom,email,ordre").order("ordre").then(rendre),
    charges: () => sb.from("charges").select("*").order("ordre").order("id").then(rendre),
    comptes: () => sb.from("comptes").select("*").order("id").then(rendre),
    recurrents: () => sb.from("mouvements_recurrents").select("*").order("ordre").order("id").then(rendre),

    async mois(annee, mois) {
      const [lignes, revenus, ajustements, mouvements] = await Promise.all([
        filtre(sb.from("lignes").select("charge_id,montant_centimes,regle,financement,avance_par,rembourse_le,rembourse_par,fait_le,fait_par"), annee, mois).then(rendre),
        filtre(sb.from("revenus").select("prenom,montant_centimes"), annee, mois).then(rendre),
        filtre(sb.from("ajustements").select("*"), annee, mois).then(rendre),
        filtre(sb.from("mouvements").select("*").order("id"), annee, mois).then(rendre),
      ]);
      return { lignes, revenus, ajustements, mouvements };
    },

    /** Lignes et revenus sur une plage de mois, pour les statistiques. */
    async plage(debut, fin) {
      const cle = (a, m) => a * 12 + (m - 1);
      const dans = (q) => q.gte("annee", debut[0]).lte("annee", fin[0]);
      const [lignes, revenus] = await Promise.all([
        dans(sb.from("lignes").select("annee,mois,charge_id,montant_centimes,regle,financement,avance_par,rembourse_le")).then(rendre),
        dans(sb.from("revenus").select("annee,mois,prenom,montant_centimes")).then(rendre),
      ]);
      const garde = (r) => cle(r.annee, r.mois) >= cle(...debut) && cle(r.annee, r.mois) <= cle(...fin);
      return { lignes: lignes.filter(garde), revenus: revenus.filter(garde) };
    },

    /** Dernier montant non nul saisi pour une charge, tous mois confondus (préaffichage). */
    async derniersMontants() {
      const data = await sb.from("lignes").select("charge_id,montant_centimes,annee,mois")
        .neq("montant_centimes", 0).order("annee", { ascending: false }).order("mois", { ascending: false }).then(rendre);
      const out = {};
      for (const l of data) if (out[l.charge_id] === undefined) out[l.charge_id] = l.montant_centimes;
      return out;
    },

    majRevenu: (annee, mois, prenom, montant_centimes) =>
      sb.from("revenus").upsert({ annee, mois, prenom, montant_centimes }).then(rendre),

    majLigne: (annee, mois, charge_id, champs) =>
      sb.from("lignes").upsert({ annee, mois, charge_id, ...champs }).then(rendre),

    /** Plusieurs lignes d'un mois en une requête : [{ charge_id, montant_centimes }]. */
    majLignes: (annee, mois, lignes) =>
      sb.from("lignes").upsert(lignes.map((l) => ({ annee, mois, ...l }))).then(rendre),

    supprimerLigne: (annee, mois, charge_id) =>
      filtre(sb.from("lignes").delete(), annee, mois).eq("charge_id", charge_id).then(rendre),

    majCharge: (id, champs) => sb.from("charges").update(champs).eq("id", id).then(rendre),
    creerCharge: (champs) => sb.from("charges").insert(champs).select().single().then(rendre),

    creerAjustement: (champs) => sb.from("ajustements").insert(champs).select().single().then(rendre),
    supprimerAjustement: (id) => sb.from("ajustements").delete().eq("id", id).then(rendre),

    creerCompte: (champs) => sb.from("comptes").insert(champs).select().single().then(rendre),
    majCompte: (id, champs) => sb.from("comptes").update(champs).eq("id", id).then(rendre),
    supprimerCompte: (id) => sb.from("comptes").delete().eq("id", id).then(rendre),

    creerRecurrent: (champs) => sb.from("mouvements_recurrents").insert(champs).select().single().then(rendre),
    majRecurrent: (id, champs) => sb.from("mouvements_recurrents").update(champs).eq("id", id).then(rendre),
    supprimerRecurrent: (id) => sb.from("mouvements_recurrents").delete().eq("id", id).then(rendre),

    // ---------- module Courses ----------
    rayons: () => sb.from("courses_rayons").select("*").order("ordre").then(rendre),
    courses: () => sb.from("courses").select("*").order("ajoute_le").then(rendre),
    creerCourse: (champs) => sb.from("courses").insert(champs).select().single().then(rendre),
    majCourse: (id, champs) => sb.from("courses").update(champs).eq("id", id).then(rendre),
    supprimerCourses: (ids) => sb.from("courses").delete().in("id", ids).then(rendre),

    /** Échange l'`ordre` de deux groupes (Réglages · Magasin) : une seule paire à la fois. */
    async echangerOrdreRayons(rayonA, rayonB) {
      await Promise.all([
        sb.from("courses_rayons").update({ ordre: rayonB.ordre }).eq("nom", rayonA.nom).then(rendre),
        sb.from("courses_rayons").update({ ordre: rayonA.ordre }).eq("nom", rayonB.nom).then(rendre),
      ]);
    },

    repas: () => sb.from("repas").select("*").eq("actif", true).order("ordre").then(rendre),
    repasIngredients: () => sb.from("repas_ingredients").select("*").then(rendre),
    classiques: () => sb.from("courses_classiques").select("*").order("fois", { ascending: false }).then(rendre),
    /** Alimenté uniquement par « Vider le panier » : upsert qui incrémente `fois`. */
    async classerCommeClassique(article) {
      const existant = await sb.from("courses_classiques").select("fois").eq("libelle", article.libelle)
        .maybeSingle().then(rendre);
      // `.select().single()` est indispensable : sans lui, un upsert PostgREST renvoie `null`,
      // et l'appelant (viderPanier) poussait ce null dans `etat.classiques` — le rendu suivant
      // plantait alors sur `c.libelle`. Une écriture dont on réutilise le résultat doit le rendre.
      return sb.from("courses_classiques").upsert({
        libelle: article.libelle, quantite: article.quantite, rayon: article.rayon,
        fois: (existant?.fois ?? 0) + 1, dernier_le: new Date().toISOString(),
      }).select().single().then(rendre);
    },

    // ---------- module Agenda ----------
    voyages: () => sb.from("voyages").select("*").order("debut").order("id").then(rendre),
    creerVoyage: (champs) => sb.from("voyages").insert(champs).select().single().then(rendre),
    majVoyage: (id, champs) => sb.from("voyages").update(champs).eq("id", id).then(rendre),
    supprimerVoyage: (id) => sb.from("voyages").delete().eq("id", id).then(rendre),
    parametres: () => sb.from("parametres").select("*").then(rendre),
    /** Une ligne par clé ; `.select().single()` obligatoire, l'appelant réutilise la ligne (L-025). */
    majParametre: (cle, valeur) => sb.from("parametres").upsert({ cle, valeur }).select().single().then(rendre),

    // ---------- module Agenda : carnet de voyage ----------
    // À faire d'un voyage (migration 032) : texte, détail, lien ; fait_le/fait_par = coché.
    voyageTodos: (voyageId) => sb.from("voyage_todos").select("*").eq("voyage_id", voyageId).order("ordre").order("id").then(rendre),
    creerTodo: (champs) => sb.from("voyage_todos").insert(champs).select().single().then(rendre),
    majTodo: (id, champs) => sb.from("voyage_todos").update(champs).eq("id", id).select().single().then(rendre),
    supprimerTodo: (id) => sb.from("voyage_todos").delete().eq("id", id).then(rendre),
    // Partage par lien (migration 033). `lirePartage` → la ligne { jeton, … } ou null ; un seul
    // jeton par voyage (unique), donc « créer » ne se rappelle qu'après un null.
    lirePartage: (voyageId) => sb.from("voyage_partages").select("*").eq("voyage_id", voyageId).maybeSingle().then(rendre),
    creerPartage: (voyageId, creePar) => sb.from("voyage_partages").insert({ voyage_id: voyageId, cree_par: creePar }).select().single().then(rendre),
    supprimerPartage: (voyageId) => sb.from("voyage_partages").delete().eq("voyage_id", voyageId).then(rendre),
    /** Page PUBLIQUE (aucune session) : le voyage partagé { voyage, lieux, resas, blocs }, ou null si
     *  le jeton est inconnu ou supprimé. Liste blanche de champs côté SQL. */
    voyagePartage: (jeton) => sb.rpc("voyage_partage", { p_jeton: jeton }).then(rendre),
    voyageLieux: (voyageId) => sb.from("voyage_lieux").select("*").eq("voyage_id", voyageId).order("jour").order("ordre").order("id").then(rendre),
    creerLieu: (champs) => sb.from("voyage_lieux").insert(champs).select().single().then(rendre),
    majLieu: (id, champs) => sb.from("voyage_lieux").update(champs).eq("id", id).then(rendre),
    /** Supprime le lieu puis, s'il avait une photo, l'objet du bucket — jamais l'inverse : un
     *  objet orphelin (lieu déjà parti) ne gêne personne, l'inverse laisserait un lieu sans
     *  photo visible pendant que l'objet reste facturé pour rien. `lieu` complet requis (pas
     *  seulement l'id) : c'est la seule façon de savoir s'il y a un objet à retirer. */
    async supprimerLieu(lieu) {
      await sb.from("voyage_lieux").delete().eq("id", lieu.id).then(rendre);
      if (lieu.photo_chemin) await sb.storage.from("voyages").remove([lieu.photo_chemin]);
    },
    /** Dépose la photo d'un lieu : upload puis `photo_chemin` ; si l'update échoue, retire
     *  l'objet déjà uploadé (même logique que `deposerPiece`, jamais d'objet orphelin). Si le
     *  lieu avait déjà une photo, l'ancien objet n'est retiré qu'APRÈS l'update réussi — un
     *  échec ne doit jamais laisser le lieu sans aucune photo valide. */
    async deposerPhotoLieu(lieu, fichier) {
      const extension = fichier.name.includes(".") ? fichier.name.split(".").pop() : "bin";
      const chemin = `${lieu.voyage_id}/lieux/${crypto.randomUUID()}.${extension}`;
      const { error: erreurUpload } = await sb.storage.from("voyages").upload(chemin, fichier, { contentType: fichier.type });
      if (erreurUpload) throw erreurUpload;
      try {
        const maj = await sb.from("voyage_lieux").update({ photo_chemin: chemin }).eq("id", lieu.id).select().single().then(rendre);
        if (lieu.photo_chemin) await sb.storage.from("voyages").remove([lieu.photo_chemin]);
        return maj;
      } catch (erreur) {
        await sb.storage.from("voyages").remove([chemin]);
        throw erreur;
      }
    },
    /** Retire la photo d'un lieu : objet du bucket puis `photo_chemin` à null. */
    async retirerPhotoLieu(lieu) {
      if (lieu.photo_chemin) await sb.storage.from("voyages").remove([lieu.photo_chemin]);
      return sb.from("voyage_lieux").update({ photo_chemin: null }).eq("id", lieu.id).select().single().then(rendre);
    },
    /** URLs signées (1 h) de plusieurs photos en un seul appel — un rendu de la section Lieux
     *  ne doit jamais faire une requête par lieu. `{ chemin: url }`, chemins introuvables omis
     *  (hors ligne ou objet manquant : l'appelant retombe sur le bandeau catégorie). */
    async urlsPhotos(chemins) {
      if (!chemins.length) return {};
      const { data, error } = await sb.storage.from("voyages").createSignedUrls(chemins, 3600);
      if (error) throw error;
      return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
    },

    /** `voyage_id` de chaque lieu et résa (+ champs de budget des résas et les enveloppes) et le
     *  bloc résumé de chaque voyage, tous voyages confondus : de quoi compter « n résas · n
     *  lieux », calculer la barre de budget totale (carnet.js::budgetParPoste) ET montrer un
     *  avant-goût du résumé sur chaque carte de la liste des voyages, sans charger le détail
     *  complet de chaque voyage (D-047 §V2 point 7, relecture point 4). */
    /** Dernier instantané de la veille vols MaxVoyage (ligne unique, null si jamais publié). */
    veilleVols: () => sb.from("veille_vols").select("genere_le,contenu").maybeSingle().then(rendre),
    veilleAlertes: () => sb.from("veille_alertes").select("*").order("id").then(rendre),
    creerAlerte: (champs) => sb.from("veille_alertes").insert(champs).select().single().then(rendre),
    majAlerte: (id, champs) => sb.from("veille_alertes").update(champs).eq("id", id).then(rendre),
    supprimerAlerte: (id) => sb.from("veille_alertes").delete().eq("id", id).then(rendre),

    /** Événements de l'agenda Google du foyer (Edge Function agenda-google, lecture seule) :
     *  `[{ id, titre, debut, fin, heureDebut, heureFin }]`, dates AAAA-MM-JJ, `fin` inclusive. */
    agendaGoogle: async (debut, fin) => {
      const r = rendre(await sb.functions.invoke("agenda-google", { body: { debut, fin } }));
      return r?.evenements ?? [];
    },
    /** Écritures dans l'agenda Google du foyer (même Edge Function, `action` dans le corps).
     *  `saisie` : { titre, personne, debut, fin, heureDebut, heureFin } (voir saisie-evenement.js). */
    creerEvenement: async (saisie) => (await ecrireAgenda({ action: "creer", ...saisie })).evenement,
    modifierEvenement: async (id, saisie) => (await ecrireAgenda({ action: "modifier", id, ...saisie })).evenement,
    supprimerEvenement: (id) => ecrireAgenda({ action: "supprimer", id }),
    async voyageCompteurs() {
      const [lieux, resas, enveloppes, resumes] = await Promise.all([
        sb.from("voyage_lieux").select("voyage_id").then(rendre),
        sb.from("voyage_resas").select("voyage_id,type,poste,prix_centimes,statut").then(rendre),
        sb.from("voyage_enveloppes").select("voyage_id,poste,prevu_centimes").then(rendre),
        sb.from("voyage_blocs").select("voyage_id,type,texte").eq("type", "resume").then(rendre),
      ]);
      return { lieux, resas, enveloppes, resumes };
    },

    voyageResas: (voyageId) => sb.from("voyage_resas").select("*").eq("voyage_id", voyageId).order("debut").order("id").then(rendre),
    creerResa: (champs) => sb.from("voyage_resas").insert(champs).select().single().then(rendre),
    majResa: (id, champs) => sb.from("voyage_resas").update(champs).eq("id", id).then(rendre),
    supprimerResa: (id) => sb.from("voyage_resas").delete().eq("id", id).then(rendre),

    voyagePieces: (voyageId) => sb.from("voyage_pieces").select("*").eq("voyage_id", voyageId).order("cree_le").then(rendre),
    /** Dépose un fichier dans le bucket privé `voyages` puis sa ligne ; si l'insert échoue,
     *  retire l'objet déjà uploadé pour ne jamais laisser un fichier orphelin (cause racine,
     *  pas de fuite silencieuse). Chemin : <voyage_id>/<uuid>.<extension>. */
    async deposerPiece(voyageId, fichier, resaId) {
      const extension = fichier.name.includes(".") ? fichier.name.split(".").pop() : "bin";
      const chemin = `${voyageId}/${crypto.randomUUID()}.${extension}`;
      const { error: erreurUpload } = await sb.storage.from("voyages").upload(chemin, fichier, { contentType: fichier.type });
      if (erreurUpload) throw erreurUpload;
      try {
        return await sb.from("voyage_pieces").insert({
          voyage_id: voyageId, resa_id: resaId ?? null, nom: fichier.name, chemin,
          type_mime: fichier.type, taille: fichier.size,
        }).select().single().then(rendre);
      } catch (erreur) {
        await sb.storage.from("voyages").remove([chemin]);
        throw erreur;
      }
    },
    /** URL signée, courte (1 h) : le bucket est privé, jamais d'URL publique (D-045). */
    async urlPiece(chemin) {
      const { data, error } = await sb.storage.from("voyages").createSignedUrl(chemin, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    async supprimerPiece(piece) {
      const { error } = await sb.storage.from("voyages").remove([piece.chemin]);
      if (error) throw error;
      return sb.from("voyage_pieces").delete().eq("id", piece.id).then(rendre);
    },
    /** Écrit le topo (résumé markdown léger) et horodate la réécriture. */
    majTopo: (voyageId, topo) => sb.from("voyages").update({ topo, topo_le: new Date().toISOString() }).eq("id", voyageId).then(rendre),

    // ---------- module Agenda : carnet de voyage V2 (blocs, budget — D-047) ----------
    voyageBlocs: (voyageId) => sb.from("voyage_blocs").select("*").eq("voyage_id", voyageId).order("ordre").order("id").then(rendre),
    creerBloc: (champs) => sb.from("voyage_blocs").insert(champs).select().single().then(rendre),
    majBloc: (id, champs) => sb.from("voyage_blocs").update({ ...champs, maj_le: new Date().toISOString() }).eq("id", id).select().single().then(rendre),
    supprimerBloc: (id) => sb.from("voyage_blocs").delete().eq("id", id).then(rendre),
    /** Échange l'`ordre` de deux blocs (monter/descendre) : une seule paire à la fois. */
    async echangerOrdreBlocs(a, b) {
      await Promise.all([
        sb.from("voyage_blocs").update({ ordre: b.ordre }).eq("id", a.id).then(rendre),
        sb.from("voyage_blocs").update({ ordre: a.ordre }).eq("id", b.id).then(rendre),
      ]);
    },

    voyageEnveloppes: (voyageId) => sb.from("voyage_enveloppes").select("*").eq("voyage_id", voyageId).then(rendre),
    /** Cadre le budget d'un poste. `prevuCentimes` à 0 ou null efface l'enveloppe (poste sans
     *  ligne cadrée) plutôt que de garder une ligne à 0 qui laisserait croire à un cadrage fait. */
    async fixerEnveloppe(voyageId, poste, prevuCentimes) {
      if (!prevuCentimes) return sb.from("voyage_enveloppes").delete().eq("voyage_id", voyageId).eq("poste", poste).then(rendre);
      return sb.from("voyage_enveloppes").upsert(
        { voyage_id: voyageId, poste, prevu_centimes: prevuCentimes },
        { onConflict: "voyage_id,poste" },
      ).select().single().then(rendre);
    },

    /** Bascule le statut d'une résa/dépense : case cochée = « fait » (reserve), décochée =
     *  a_reserver. Un tap, écriture immédiate (D-047). */
    cocherResa: (id, fait) => sb.from("voyage_resas").update({ statut: fait ? "reserve" : "a_reserver" }).eq("id", id).select().single().then(rendre),

    // ---------- module Proches : sondages « Proposer une date » (docs/briefs/proposer-date.md) ----------
    /** Sondages avec leurs votes (deux requêtes, assemblées ici), le plus récent d'abord. */
    async sondages() {
      const [sondages, votes] = await Promise.all([
        sb.from("sondages").select("*").order("cree_le", { ascending: false }).then(rendre),
        sb.from("sondage_votes").select("sondage_id,prenom,jours,vote_le").order("vote_le").then(rendre),
      ]);
      return sondages.map((s) => ({ ...s, votes: votes.filter((v) => v.sondage_id === s.id) }));
    },
    creerSondage: (champs) => sb.from("sondages").insert(champs).select().single().then(rendre),
    majSondage: (id, champs) => sb.from("sondages").update(champs).eq("id", id).select().single().then(rendre),
    /** Terminer : les votes partent en cascade, le lien public meurt. */
    supprimerSondage: (id) => sb.from("sondages").delete().eq("id", id).then(rendre),

    // ---------- module Proches : « Garder le lien » (docs/briefs/garder-le-lien.md) ----------
    /** Proches (prénom croissant) et leurs échanges (récents d'abord), deux requêtes. */
    async proches() {
      const [proches, echanges] = await Promise.all([
        sb.from("proches").select("*").order("prenom").then(rendre),
        sb.from("proche_echanges").select("*").order("le", { ascending: false }).order("id", { ascending: false }).then(rendre),
      ]);
      return { proches, echanges };
    },
    creerProche: (champs) => sb.from("proches").insert(champs).select().single().then(rendre),
    majProche: (id, champs) => sb.from("proches").update(champs).eq("id", id).select().single().then(rendre),
    /** Les échanges partent en cascade. */
    supprimerProche: (id) => sb.from("proches").delete().eq("id", id).then(rendre),
    creerEchange: (champs) => sb.from("proche_echanges").insert(champs).select().single().then(rendre),
    supprimerEchange: (id) => sb.from("proche_echanges").delete().eq("id", id).then(rendre),

    // ---------- module Tâches ----------
    tachesRec: () => sb.from("taches_recurrentes").select("*").order("ordre").order("id").then(rendre),
    /** Tâches non faites (quelle que soit leur date) et tâches depuis `depuis` (AAAA-MM-JJ). */
    taches: (depuis) => sb.from("taches").select("*").or(`fait_le.is.null,echeance.gte.${depuis}`).order("id").then(rendre),
    creerTaches: (lignes) => sb.from("taches").insert(lignes).select().then(rendre),
    supprimerTaches: (ids) => sb.from("taches").delete().in("id", ids).then(rendre),
    majTache: (id, champs) => sb.from("taches").update(champs).eq("id", id).select().single().then(rendre),
    creerTacheRec: (champs) => sb.from("taches_recurrentes").insert(champs).select().single().then(rendre),
    majTacheRec: (id, champs) => sb.from("taches_recurrentes").update(champs).eq("id", id).then(rendre),

    creerMouvements: (lignes) => sb.from("mouvements").insert(lignes).select().then(rendre),
    majMouvement: (id, champs) => sb.from("mouvements").update(champs).eq("id", id).select().single().then(rendre),
    supprimerMouvement: (id) => sb.from("mouvements").delete().eq("id", id).then(rendre),
  };
}
