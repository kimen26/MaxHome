-- Alertes de vols : ville de retour differente de la destination (billet combine, ex. arrivee Rio, retour Campinas).
-- NULL = retour depuis la destination, comme avant (toutes les alertes existantes ne changent pas).
-- Idempotent, sans aucun drop : rejouable sans effet. MaxHome fait foi (D-056) ; lire_alertes.py (select=*) la transmet.
alter table veille_alertes add column if not exists retour_depuis text[] null;
