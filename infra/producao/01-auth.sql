-- Roda uma vez, na criação do banco. É o que o GoTrue exige encontrar antes de subir (o mesmo do
-- `hack/init_postgres.sql` do supabase/auth): um papel dele, um schema dele e o `search_path`.
-- O app continua no schema `public`, com o usuário `postgres`.
\getenv senha AUTH_DB_PASSWORD
CREATE ROLE supabase_auth_admin NOINHERIT CREATEROLE LOGIN NOREPLICATION PASSWORD :'senha';
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
GRANT CREATE ON DATABASE postgres TO supabase_auth_admin;
ALTER ROLE supabase_auth_admin SET search_path = 'auth';
