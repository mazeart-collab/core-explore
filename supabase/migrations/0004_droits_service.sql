-- CORE Explore : droits du rôle serveur (service_role), utilisé par /api/analyser-pitch pour les quotas.
-- Certains projets Supabase récents n'accordent plus automatiquement les droits sur les nouvelles tables :
-- sans ces lignes, le contrôle des quotas échoue (503) et l'analyse par IA bascule en local.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
