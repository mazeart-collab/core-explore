-- Tests des règles d'accès des comptes. Lancer : bash supabase/tests/lancer.sh
\set ON_ERROR_STOP on
\set QUIET on

-- Fixtures (en administrateur)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'christina@test.fr'),
  ('00000000-0000-0000-0000-0000000000c2', 'autre.consultant@test.fr'),
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.fr'),
  ('00000000-0000-0000-0000-0000000000b2', 'b2@test.fr'),
  ('00000000-0000-0000-0000-0000000000b3', 'b3@test.fr');
select public.creer_consultant('christina@test.fr', 'Christina') as code_c1 \gset
select public.creer_consultant('autre.consultant@test.fr', 'Autre') as code_c2 \gset
insert into public.usage_ia (utilisateur_id, fonction, modele, tokens_entree, tokens_sortie)
  values ('00000000-0000-0000-0000-0000000000b1', 'analyser-pitch', 'claude-haiku-5-5', 5000, 500);

create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'ÉCHEC : %', msg; end if;
  raise notice 'ok : %', msg;
end $$;
grant execute on function pg_temp.ok(boolean, text) to anon, authenticated;
create function pg_temp.refuse(sql text, msg text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok : % (refusé : %)', msg, sqlerrm;
    return;
  end;
  raise exception 'ÉCHEC : % (aurait dû être refusé)', msg;
end $$;
grant execute on function pg_temp.refuse(text, text) to anon, authenticated;

select pg_temp.ok((select count(*) = 5 from public.profils), 'un profil créé à chaque inscription');
select pg_temp.ok(:'code_c1' ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$', 'code d''invitation au format XXXX-XXXX');

-- ── B1 se lie à Christina et remplit son portrait
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select pg_temp.ok(public.consultant_par_code(lower(:'code_c1')) = 'Christina', 'B1 voit le nom du consultant avant de se lier');
select public.rejoindre_consultant(:'code_c1');
insert into public.portraits (beneficiaire_id, donnees) values ('00000000-0000-0000-0000-0000000000b1', '{"aime":["soigner"]}');
insert into public.paniers (beneficiaire_id, donnees) values ('00000000-0000-0000-0000-0000000000b1', '{"favoris":{}}');
select pg_temp.ok((select count(*) = 0 from public.consultants), 'B1 ne lit pas la fiche (ni le code) du consultant');
select pg_temp.refuse($$update public.profils set role = 'admin' where id = auth.uid()$$, 'B1 ne peut pas changer son rôle');
select pg_temp.refuse($$select public.creer_consultant('b1@test.fr', 'Moi')$$, 'B1 ne peut pas se déclarer consultant');
select pg_temp.refuse($$insert into public.portraits (beneficiaire_id) values ('00000000-0000-0000-0000-0000000000b2')$$, 'B1 ne peut pas écrire le portrait de B2');
select pg_temp.refuse($$insert into public.usage_ia (utilisateur_id, fonction, modele) values (auth.uid(), 'x', 'x')$$, 'B1 ne peut pas écrire sa consommation IA');
select pg_temp.ok((select count(*) = 1 from public.usage_ia), 'B1 voit sa consommation IA');

-- ── B2 remplit son portrait, sans consultant
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', false);
insert into public.portraits (beneficiaire_id, donnees) values ('00000000-0000-0000-0000-0000000000b2', '{"aime":["construire"]}');
select pg_temp.ok((select count(*) = 1 from public.portraits), 'B2 ne voit que son portrait');
select pg_temp.ok((select count(*) = 0 from public.usage_ia), 'B2 ne voit pas la consommation de B1');

-- ── Christina voit B1, pas B2
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.ok((select array_agg(beneficiaire_id::text) = array['00000000-0000-0000-0000-0000000000b1'] from public.portraits), 'Christina voit le portrait de B1 seulement');
select pg_temp.ok((select count(*) = 1 from public.paniers), 'Christina voit le panier de B1');
select pg_temp.ok((select count(*) = 1 from public.usage_ia), 'Christina voit la consommation IA de B1');
update public.portraits set donnees = '{}' where beneficiaire_id = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.ok((select donnees <> '{}' from public.portraits), 'Christina ne peut pas modifier le portrait de B1');
select public.journaliser_consultation('00000000-0000-0000-0000-0000000000b1');
insert into public.notes_consultant (liaison_id, consultant_id, beneficiaire_id, texte)
  select id, consultant_id, beneficiaire_id, 'Séance 1' from public.liaisons where statut = 'active';
select pg_temp.refuse($$insert into public.notes_consultant (liaison_id, consultant_id, beneficiaire_id, texte)
  select id, '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b2', 'x' from public.liaisons limit 1$$,
  'Christina ne peut pas écrire de note sur B2');
select pg_temp.refuse($$select public.journaliser_consultation('00000000-0000-0000-0000-0000000000b2')$$, 'Christina ne peut pas ouvrir le dossier de B2');
select public.ajuster_quota('00000000-0000-0000-0000-0000000000b1', 20, 80);

-- ── L'autre consultant ne voit rien
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select pg_temp.ok((select count(*) = 0 from public.portraits), 'l''autre consultant ne voit aucun portrait');
select pg_temp.ok((select count(*) = 0 from public.notes_consultant), 'l''autre consultant ne voit pas les notes de Christina');
select pg_temp.refuse($$select public.ajuster_quota('00000000-0000-0000-0000-0000000000b1', 999, 999)$$, 'l''autre consultant ne peut pas changer le quota de B1');

-- ── Anonyme : aucun accès
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.refuse($$select * from public.portraits$$, 'un visiteur non connecté ne lit rien');

-- ── Clôture du bilan, puis accord de suivi
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.cloturer_bilan('00000000-0000-0000-0000-0000000000b1');
select pg_temp.ok((select count(*) = 0 from public.portraits), 'après clôture, Christina ne voit plus B1 en attendant sa réponse');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.repondre_cloture(true);
select pg_temp.ok((select statut = 'suivi' and suivi_jusqu_au > now() + interval '1094 days' from public.liaisons), 'B1 autorise le suivi pour 3 ans');
select pg_temp.ok((select count(*) = 1 from public.journal_acces), 'B1 voit le journal des consultations');
select pg_temp.ok((select quota_jour = 20 from public.profils where id = auth.uid()), 'le quota ajusté par Christina s''applique');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.ok((select count(*) = 1 from public.portraits), 'pendant le suivi, Christina revoit B1');
select pg_temp.ok((select count(*) = 1 from public.notes_consultant), 'pendant le suivi, Christina garde ses notes');

-- ── B1 retire son accord : accès coupé, notes supprimées
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.se_delier();
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.ok((select count(*) = 0 from public.portraits), 'après déliaison, Christina ne voit plus B1');
reset role;
select pg_temp.ok((select count(*) = 0 from public.notes_consultant), 'après déliaison, les notes de Christina sont supprimées');

-- ── B3 change de consultant
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b3', false);
select public.rejoindre_consultant(:'code_c1');
select public.rejoindre_consultant(:'code_c2');
select pg_temp.ok((select count(*) filter (where statut <> 'close') = 1 from public.liaisons), 'un seul consultant à la fois');

-- ── Refus de suivi
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select public.cloturer_bilan('00000000-0000-0000-0000-0000000000b3');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b3', false);
select public.repondre_cloture(false);
select pg_temp.ok((select bool_and(statut = 'close') from public.liaisons), 'sans accord de suivi, l''accès est fermé');

-- ── Nouveau code : l'ancien ne marche plus
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select public.regenerer_code_invitation() as nouveau_code \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', false);
select pg_temp.refuse(format('select public.rejoindre_consultant(%L)', :'code_c1'), 'l''ancien code ne fonctionne plus');
select pg_temp.ok(public.rejoindre_consultant(:'nouveau_code') = 'Christina', 'le nouveau code fonctionne');

-- ── Suppression de compte
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', false);
select public.supprimer_mon_compte();
reset role;
select pg_temp.ok((select count(*) = 0 from public.profils where id = '00000000-0000-0000-0000-0000000000b1'), 'le compte de B1 est supprimé');
select pg_temp.ok((select count(*) = 0 from public.portraits where beneficiaire_id = '00000000-0000-0000-0000-0000000000b1'), 'le portrait de B1 est supprimé');
select pg_temp.ok((select count(*) = 0 from public.journal_acces), 'le journal de B1 est supprimé');
select pg_temp.ok((select count(*) = 1 and bool_and(utilisateur_id is null) from public.usage_ia), 'la consommation IA de B1 est gardée, anonymisée');



-- ── Étape 6 : fonctions de l'espace consultant
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', false);
select pg_temp.ok((select nom_public = 'Christina' and statut = 'active' from public.mon_consultant()), 'B2 voit le nom de son consultant');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b3', false);
select pg_temp.ok((select count(*) = 0 from public.mon_consultant()), 'B3 (liaison close) n''a plus de consultant');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.ok((select array_agg(beneficiaire_id::text) = array['00000000-0000-0000-0000-0000000000b2'] from public.mes_beneficiaires()), 'Christina voit B2 dans sa liste, et seulement lui');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', false);
select pg_temp.ok((select count(*) = 0 from public.mes_beneficiaires()), 'l''autre consultant a une liste vide');
reset role;

\echo 'Tests de l''étape 6 passés.'
\echo 'Tous les tests sont passés.'
