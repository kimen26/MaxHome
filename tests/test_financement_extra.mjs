// Extra avancé par l'un (task-008) : options de la feuille, repère de ligne, choix -> champs de ligne.
import assert from "node:assert/strict";
import { calculer, euros } from "../frontend/budget/calc.js";
import { repereFinancement, optionsFinancement, champsDuChoix, choixCourant } from "../frontend/budget/financement-extra.js";

const membres = [{ prenom: "Claudia" }, { prenom: "Yann" }];
const revenus = { Claudia: 250000, Yann: 280000 };
const etat = { membres, revenus };
const charge = { id: 12, libelle: "Voyage", regle: "egales" };
const ligne = { montant_centimes: -287000, regle: null, financement: "a_financer", avance_par: null };

// AC1 : une option « Payé par <prénom> » par membre, le détail cite la part du moteur.
const options = optionsFinancement("egales", etat, { avecAFinancer: false, charge, ligne });
const avances = options.filter((o) => o.valeur.startsWith("avance:"));
assert.deepEqual(avances.map((o) => o.titre), ["Payé par Claudia", "Payé par Yann"]);
const attendu = calculer([charge], { 12: { ...ligne, avance_par: "Claudia" } }, revenus).remboursements[0];
assert.equal(attendu.part_centimes, 143500);
assert.equal(avances[0].detail, `Yann lui rend ${euros(attendu.part_centimes)}`);
assert.equal(avances[1].detail, `Claudia lui rend ${euros(attendu.part_centimes)}`);
assert.deepEqual(options.slice(0, 2).map((o) => o.valeur), ["joint", "chacun"], "les choix d'avant restent en tête");

// Sans charge ou sans montant de dépense : pas d'option d'avance (les appels d'avant ne changent pas).
assert.equal(optionsFinancement("egales", etat, { avecAFinancer: false }).length, 2);
assert.equal(optionsFinancement("egales", etat, { avecAFinancer: false, charge, ligne: { ...ligne, montant_centimes: 0 } }).length, 2);
// Règle perso : le moteur refuse l'avance, l'option n'est pas proposée.
assert.equal(optionsFinancement("perso", etat, { avecAFinancer: false, charge: { ...charge, regle: "perso" }, ligne }).length, 2);

// Repère : mots (« Payé par Claudia »), l'avance prime sur le financement.
assert.equal(repereFinancement(null, "Claudia").texte, "Payé par Claudia");
assert.equal(repereFinancement("a_financer", "Yann").texte, "Payé par Yann");
assert.equal(repereFinancement("joint").texte, "Payé par le compte joint");
assert.equal(repereFinancement(null), null);

// AC2 : traduction d'un choix en champs de ligne.
assert.deepEqual(champsDuChoix("avance:Claudia"), { avance_par: "Claudia", financement: null });
assert.deepEqual(champsDuChoix("joint"), { avance_par: null, financement: "joint" });
assert.deepEqual(champsDuChoix("a_financer"), { avance_par: null, financement: "a_financer" });
assert.equal(choixCourant({ avance_par: "Yann", financement: null }), "avance:Yann");
assert.equal(choixCourant({ avance_par: null, financement: "chacun" }), "chacun");
assert.equal(choixCourant(undefined), null);

console.log("test_financement_extra OK");
