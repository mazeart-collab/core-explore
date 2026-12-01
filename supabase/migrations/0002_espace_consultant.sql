-- CORE Explore : fonctions de l'espace consultant et de la liaison côté bénéficiaire (étape 6).
-- À exécuter une fois dans Supabase > SQL Editor, après 0001_comptes.sql.

begin;

-- Pour le bénéficiaire : son consultant actuel (liaison non close), avec le nom public.
create function public.mon_consultant()
returns table (nom_public text, statut public.statut_liaison, debut timestamptz, suivi_jusqu_au timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.nom_public, l.statut, l.debut, l.suivi_jusqu_au
  from public.liaisons l join public.consultants c on c.id = l.consultant_id
  where l.beneficiaire_id = (select auth.uid()) and l.statut <> 'close'
  order by l.debut desc limit 1;
$$;

-- Pour le consultant : ses bénéficiaires (liaisons non closes) et leur activité.
create function public.mes_beneficiaires()
returns table (
  beneficiaire_id uuid, nom text, statut public.statut_liaison, debut timestamptz, suivi_jusqu_au timestamptz,
  portrait_maj_le timestamptz, panier_maj_le timestamptz, analyses_ia_mois integer, quota_jour integer, quota_mois integer
)
language sql stable security definer set search_path = '' as $$
  select l.beneficiaire_id, p.nom, l.statut, l.debut, l.suivi_jusqu_au,
         po.maj_le, pa.maj_le,
         (select count(*)::int from public.usage_ia u
           where u.utilisateur_id = l.beneficiaire_id and u.cree_le >= date_trunc('month', now() at time zone 'Europe/Paris') at time zone 'Europe/Paris'),
         p.quota_jour, p.quota_mois
  from public.liaisons l
  join public.profils p on p.id = l.beneficiaire_id
  left join public.portraits po on po.beneficiaire_id = l.beneficiaire_id
  left join public.paniers pa on pa.beneficiaire_id = l.beneficiaire_id
  where l.consultant_id = (select auth.uid()) and l.statut <> 'close'
    and (l.statut <> 'suivi' or l.suivi_jusqu_au > now())
  order by greatest(po.maj_le, pa.maj_le, l.debut) desc nulls last;
$$;

revoke execute on function public.mon_consultant(), public.mes_beneficiaires() from public, anon;
grant execute on function public.mon_consultant(), public.mes_beneficiaires() to authenticated;

commit;
