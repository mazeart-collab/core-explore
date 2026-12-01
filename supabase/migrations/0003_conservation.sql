-- CORE Explore : durées de conservation (étape 7, décisions du 01/12/2026).
-- À exécuter une fois dans Supabase > SQL Editor, après 0002.
-- - Compte supprimé après 24 mois sans connexion, et seulement 30 jours après l'e-mail de rappel
--   (tant que les rappels ne sont pas envoyés, rien n'est supprimé).
-- - Clôture sans réponse du bénéficiaire pendant 30 jours : accès fermé et notes supprimées (R6313-7).
-- - Fin de la période de suivi (3 ans) : accès fermé et notes supprimées.

begin;

alter table public.profils add column rappel_suppression_envoye_le timestamptz;

-- Toute connexion annule un rappel déjà envoyé.
create function public.annuler_rappel() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.derniere_connexion is distinct from old.derniere_connexion then
    new.rappel_suppression_envoye_le := null;
  end if;
  return new;
end;
$$;
create trigger connexion_annule_rappel before update of derniere_connexion on public.profils
  for each row execute function public.annuler_rappel();

-- Comptes à prévenir (23 mois sans connexion, pas encore prévenus) : lu par l'envoi des rappels.
create function public.comptes_a_prevenir()
returns table (id uuid, email text, derniere_connexion timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.derniere_connexion
  from public.profils p join auth.users u on u.id = p.id
  where p.derniere_connexion < now() - interval '23 months' and p.rappel_suppression_envoye_le is null;
$$;

create function public.marquer_rappel_envoye(compte uuid) returns void
language sql security definer set search_path = '' as $$
  update public.profils set rappel_suppression_envoye_le = now() where id = compte;
$$;

-- Ménage quotidien. Renvoie le nombre de comptes supprimés et de liaisons fermées.
create function public.menage_quotidien() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  nb_comptes int;
  nb_liaisons int;
begin
  with a_fermer as (
    select id from public.liaisons
    where (statut = 'cloture_demandee' and cloture_demandee_le < now() - interval '30 days')
       or (statut = 'suivi' and suivi_jusqu_au < now())
  ), notes as (
    delete from public.notes_consultant where liaison_id in (select id from a_fermer)
  )
  update public.liaisons set statut = 'close', fin = now() where id in (select id from a_fermer);
  get diagnostics nb_liaisons = row_count;

  delete from auth.users u using public.profils p
  where p.id = u.id
    and p.derniere_connexion < now() - interval '24 months'
    and p.rappel_suppression_envoye_le < now() - interval '30 days';
  get diagnostics nb_comptes = row_count;

  return jsonb_build_object('comptes_supprimes', nb_comptes, 'liaisons_fermees', nb_liaisons);
end;
$$;

revoke execute on function public.annuler_rappel(), public.comptes_a_prevenir(), public.marquer_rappel_envoye(uuid), public.menage_quotidien()
  from public, anon, authenticated;

commit;

-- Planification chaque nuit à 3 h (UTC) avec pg_cron, disponible sur Supabase.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('menage-quotidien', '0 3 * * *', 'select public.menage_quotidien()');
  end if;
end $$;
