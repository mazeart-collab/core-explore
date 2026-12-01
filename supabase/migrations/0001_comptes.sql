-- CORE Explore : comptes bénéficiaire / consultant (étape 2 du plan du 01/12/2026)
-- À exécuter une seule fois dans Supabase > SQL Editor > New query > Run.
-- Les règles d'accès (Row Level Security) sont appliquées par la base elle-même :
-- un bénéficiaire ne voit que ses données, un consultant uniquement celles de ses bénéficiaires liés.

begin;

-- ───────────────────────── Types ─────────────────────────
create type public.role_compte as enum ('beneficiaire', 'consultant', 'admin');
-- active : bilan en cours ; cloture_demandee : le consultant a clôturé, le bénéficiaire doit choisir ;
-- suivi : le bénéficiaire a autorisé par écrit l'accès pour le suivi (3 ans max, R6313-7) ; close : terminée.
create type public.statut_liaison as enum ('active', 'cloture_demandee', 'suivi', 'close');

-- ───────────────────────── Tables ─────────────────────────
create table public.profils (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.role_compte not null default 'beneficiaire',
  nom text check (char_length(nom) <= 120),
  conditions_acceptees_le timestamptz,
  quota_jour integer check (quota_jour >= 0),   -- null : valeur par défaut de l'appli
  quota_mois integer check (quota_mois >= 0),
  derniere_connexion timestamptz not null default now(),
  cree_le timestamptz not null default now()
);

create table public.consultants (
  id uuid primary key references public.profils (id) on delete cascade,
  nom_public text not null check (char_length(nom_public) between 2 and 120),
  code_invitation text not null unique,
  code_cree_le timestamptz not null default now()
);

create table public.liaisons (
  id bigint generated always as identity primary key,
  beneficiaire_id uuid not null references public.profils (id) on delete cascade,
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  statut public.statut_liaison not null default 'active',
  debut timestamptz not null default now(),
  consentement_le timestamptz not null,          -- accord du bénéficiaire pour le partage
  cloture_demandee_le timestamptz,
  suivi_autorise_le timestamptz,                 -- accord écrit pour le suivi
  suivi_jusqu_au timestamptz,
  fin timestamptz
);
-- Un seul consultant à la fois par bénéficiaire.
create unique index liaisons_une_ouverte_par_beneficiaire
  on public.liaisons (beneficiaire_id) where statut <> 'close';
create index liaisons_consultant on public.liaisons (consultant_id) where statut <> 'close';

create table public.portraits (
  beneficiaire_id uuid primary key references public.profils (id) on delete cascade,
  donnees jsonb not null default '{}'::jsonb,
  maj_le timestamptz not null default now()
);

create table public.paniers (
  beneficiaire_id uuid primary key references public.profils (id) on delete cascade,
  donnees jsonb not null default '{}'::jsonb,
  maj_le timestamptz not null default now()
);

create table public.notes_consultant (
  id bigint generated always as identity primary key,
  liaison_id bigint not null references public.liaisons (id) on delete cascade,
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  beneficiaire_id uuid not null references public.profils (id) on delete cascade,
  texte text not null check (char_length(texte) <= 20000),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

-- Une ligne par appel à Claude. Jamais le texte envoyé.
create table public.usage_ia (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references public.profils (id) on delete set null,
  cree_le timestamptz not null default now(),
  fonction text not null,
  modele text not null,
  tokens_entree integer not null default 0,
  tokens_sortie integer not null default 0,
  cout_usd numeric(10, 6) not null default 0
);
create index usage_ia_utilisateur_date on public.usage_ia (utilisateur_id, cree_le);

create table public.journal_acces (
  id bigint generated always as identity primary key,
  consultant_id uuid not null references public.consultants (id) on delete cascade,
  beneficiaire_id uuid not null references public.profils (id) on delete cascade,
  action text not null default 'consultation',
  cree_le timestamptz not null default now()
);
create index journal_acces_beneficiaire on public.journal_acces (beneficiaire_id, cree_le);

-- ───────────────────────── Fonctions d'aide ─────────────────────────
-- Le consultant connecté a-t-il accès aux données de ce bénéficiaire ?
create function public.est_consultant_de(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.liaisons l
    where l.beneficiaire_id = b
      and l.consultant_id = (select auth.uid())
      and (l.statut = 'active' or (l.statut = 'suivi' and l.suivi_jusqu_au > now()))
  );
$$;

create function public.mon_role() returns public.role_compte
language sql stable security definer set search_path = '' as $$
  select role from public.profils where id = (select auth.uid());
$$;

-- Code lisible à l'oral : 4 + 4 caractères sans 0/O ni 1/I/L.
create function public.nouveau_code_invitation() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
      if i = 4 then code := code || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.consultants c where c.code_invitation = code);
  end loop;
  return code;
end;
$$;

-- Profil créé automatiquement à l'inscription (rôle bénéficiaire).
create function public.creer_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profils (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger a_l_inscription after insert on auth.users
  for each row execute function public.creer_profil();

-- ───────────────────────── Actions (appelées par l'appli) ─────────────────────────
-- Nom du consultant correspondant à un code, pour l'afficher avant le consentement.
create function public.consultant_par_code(code text) returns text
language sql stable security definer set search_path = '' as $$
  select c.nom_public from public.consultants c
  where c.code_invitation = upper(trim(code)) and (select auth.uid()) is not null;
$$;

-- Le bénéficiaire se lie à un consultant (consentement donné au moment de l'appel).
-- Une éventuelle liaison précédente est fermée et les notes de l'ancien consultant supprimées.
create function public.rejoindre_consultant(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := (select auth.uid());
  c public.consultants;
begin
  if moi is null then raise exception 'Connexion requise'; end if;
  select * into c from public.consultants where code_invitation = upper(trim(code));
  if c.id is null then raise exception 'Code inconnu'; end if;
  if c.id = moi then raise exception 'Impossible de se lier à soi-même'; end if;
  if exists (select 1 from public.liaisons where beneficiaire_id = moi and consultant_id = c.id and statut = 'active') then
    return c.nom_public;
  end if;
  perform public._fermer_liaisons(moi);
  insert into public.liaisons (beneficiaire_id, consultant_id, consentement_le) values (moi, c.id, now());
  return c.nom_public;
end;
$$;

-- Ferme les liaisons ouvertes d'un bénéficiaire et supprime les notes associées (usage interne).
create function public._fermer_liaisons(b uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.notes_consultant n using public.liaisons l
    where n.liaison_id = l.id and l.beneficiaire_id = b and l.statut <> 'close';
  update public.liaisons set statut = 'close', fin = now()
    where beneficiaire_id = b and statut <> 'close';
$$;

-- Le bénéficiaire se délie (effet immédiat, notes supprimées).
create function public.se_delier() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Connexion requise'; end if;
  perform public._fermer_liaisons((select auth.uid()));
end;
$$;

-- Le consultant clôture le bilan : son accès est suspendu jusqu'au choix du bénéficiaire.
create function public.cloturer_bilan(b uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.liaisons set statut = 'cloture_demandee', cloture_demandee_le = now()
    where beneficiaire_id = b and consultant_id = (select auth.uid()) and statut = 'active';
  if not found then raise exception 'Aucun bilan en cours avec ce bénéficiaire'; end if;
end;
$$;

-- Le bénéficiaire répond à la clôture : accord écrit pour le suivi (3 ans max) ou fin de l'accès.
create function public.repondre_cloture(autoriser_suivi boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := (select auth.uid());
begin
  if moi is null then raise exception 'Connexion requise'; end if;
  if autoriser_suivi then
    update public.liaisons
      set statut = 'suivi', suivi_autorise_le = now(), suivi_jusqu_au = now() + interval '3 years'
      where beneficiaire_id = moi and statut = 'cloture_demandee';
    if not found then raise exception 'Aucune clôture en attente'; end if;
  else
    perform public._fermer_liaisons(moi);
  end if;
end;
$$;

-- Le consultant obtient un nouveau code (l'ancien cesse de fonctionner, les liaisons restent).
create function public.regenerer_code_invitation() returns text
language plpgsql security definer set search_path = '' as $$
declare
  nouveau text := public.nouveau_code_invitation();
begin
  update public.consultants set code_invitation = nouveau, code_cree_le = now()
    where id = (select auth.uid());
  if not found then raise exception 'Réservé aux consultants'; end if;
  return nouveau;
end;
$$;

-- Le consultant ouvre le dossier d'un bénéficiaire : la consultation est journalisée.
create function public.journaliser_consultation(b uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_consultant_de(b) then raise exception 'Accès refusé'; end if;
  insert into public.journal_acces (consultant_id, beneficiaire_id) values ((select auth.uid()), b);
end;
$$;

-- Le consultant ajuste le quota IA d'un de ses bénéficiaires.
create function public.ajuster_quota(b uuid, par_jour integer, par_mois integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_consultant_de(b) then raise exception 'Accès refusé'; end if;
  update public.profils set quota_jour = par_jour, quota_mois = par_mois where id = b;
end;
$$;

-- Suppression du compte par son titulaire : tout part en cascade, l'usage IA est anonymisé.
create function public.supprimer_mon_compte() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Connexion requise'; end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

-- Réservé à l'administrateur (exécuté dans l'éditeur SQL de Supabase) :
-- select public.creer_consultant('christina@exemple.fr', 'Christina X');
create function public.creer_consultant(email_compte text, nom text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  code text;
begin
  select id into uid from auth.users where lower(email) = lower(trim(email_compte));
  if uid is null then raise exception 'Aucun compte avec cet e-mail : la personne doit d''abord se connecter une fois'; end if;
  update public.profils set role = 'consultant' where id = uid and role = 'beneficiaire';
  insert into public.consultants (id, nom_public, code_invitation)
    values (uid, nom, public.nouveau_code_invitation())
    on conflict (id) do update set nom_public = excluded.nom_public
    returning code_invitation into code;
  return code;
end;
$$;

-- ───────────────────────── Droits ─────────────────────────
-- Par défaut Supabase donne tous les droits aux rôles anon/authenticated : on repart de zéro.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select, update (nom, conditions_acceptees_le, derniere_connexion) on public.profils to authenticated;
grant select on public.consultants, public.liaisons, public.usage_ia, public.journal_acces to authenticated;
grant select, insert, update, delete on public.portraits, public.paniers, public.notes_consultant to authenticated;

grant execute on function
  public.est_consultant_de(uuid), public.mon_role(), public.consultant_par_code(text),
  public.rejoindre_consultant(text), public.se_delier(), public.cloturer_bilan(uuid),
  public.repondre_cloture(boolean), public.regenerer_code_invitation(),
  public.journaliser_consultation(uuid), public.ajuster_quota(uuid, integer, integer),
  public.supprimer_mon_compte()
  to authenticated;
-- creer_consultant, _fermer_liaisons, nouveau_code_invitation, creer_profil : pas d'accès depuis l'appli.

-- ───────────────────────── Règles d'accès (RLS) ─────────────────────────
alter table public.profils enable row level security;
alter table public.consultants enable row level security;
alter table public.liaisons enable row level security;
alter table public.portraits enable row level security;
alter table public.paniers enable row level security;
alter table public.notes_consultant enable row level security;
alter table public.usage_ia enable row level security;
alter table public.journal_acces enable row level security;

create policy "profil : soi-même ou son consultant" on public.profils for select to authenticated
  using (id = (select auth.uid()) or public.est_consultant_de(id));
create policy "profil : modifier le sien" on public.profils for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "consultant : sa propre fiche" on public.consultants for select to authenticated
  using (id = (select auth.uid()));

create policy "liaisons : les siennes" on public.liaisons for select to authenticated
  using (beneficiaire_id = (select auth.uid()) or consultant_id = (select auth.uid()));

create policy "portrait : lecture" on public.portraits for select to authenticated
  using (beneficiaire_id = (select auth.uid()) or public.est_consultant_de(beneficiaire_id));
create policy "portrait : écriture par le bénéficiaire" on public.portraits for all to authenticated
  using (beneficiaire_id = (select auth.uid())) with check (beneficiaire_id = (select auth.uid()));

create policy "panier : lecture" on public.paniers for select to authenticated
  using (beneficiaire_id = (select auth.uid()) or public.est_consultant_de(beneficiaire_id));
create policy "panier : écriture par le bénéficiaire" on public.paniers for all to authenticated
  using (beneficiaire_id = (select auth.uid())) with check (beneficiaire_id = (select auth.uid()));

create policy "notes : le consultant auteur, liaison ouverte" on public.notes_consultant for all to authenticated
  using (consultant_id = (select auth.uid()) and public.est_consultant_de(beneficiaire_id))
  with check (
    consultant_id = (select auth.uid()) and public.est_consultant_de(beneficiaire_id)
    and exists (select 1 from public.liaisons l where l.id = liaison_id
                and l.beneficiaire_id = notes_consultant.beneficiaire_id and l.consultant_id = (select auth.uid()))
  );

create policy "usage IA : le sien ou celui de ses bénéficiaires" on public.usage_ia for select to authenticated
  using (utilisateur_id = (select auth.uid()) or public.est_consultant_de(utilisateur_id));

create policy "journal : les deux personnes concernées" on public.journal_acces for select to authenticated
  using (beneficiaire_id = (select auth.uid()) or consultant_id = (select auth.uid()));

commit;
