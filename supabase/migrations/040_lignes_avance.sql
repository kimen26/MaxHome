-- Extra avance par l'un : un membre paie de son compte perso, l'autre lui doit sa part.
--   avance_par    : prenom du membre qui a avance l'argent (NULL = pas une avance)
--   rembourse_le  : quand le remboursement a ete fait (NULL = reste du)
--   rembourse_par : qui l'a coche
-- Une avance sort des virements au commun mais reste dans les depenses par categorie.
-- On n'elargit PAS `lignes_financement_valeurs` (il faudrait un drop, L-056) : avance_par est orthogonale,
-- et une ligne avancee n'a pas de financement (contrainte ci-dessous).
-- Regle de calcul : frontend/budget/calc.js (calculer : remboursements, soldeRemboursements).
-- Idempotent, sans aucun drop (L-056) : rejouable sans effet.
-- RLS : la policy `lignes_rw` est par LIGNE, elle couvre les colonnes neuves sans rien changer.

alter table lignes add column if not exists avance_par text;
alter table lignes add column if not exists rembourse_le timestamptz;
alter table lignes add column if not exists rembourse_par text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lignes_avance_sans_financement') then
    alter table lignes add constraint lignes_avance_sans_financement
      check (avance_par is null or financement is null);
  end if;
end $$;

comment on column lignes.avance_par is
  'Prenom du membre qui a avance la depense de son compte perso ; NULL = pas une avance.';
comment on column lignes.rembourse_le is
  'Moment ou l''autre membre a rembourse sa part de l''avance ; NULL = reste du.';
comment on column lignes.rembourse_par is
  'Qui a coche le remboursement.';
