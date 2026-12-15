// Os comandos do dump e da restauração, num lugar só: o `smoke:stack` os executa, e os testes exigem
// que o `dotenv-backup.sh` e o guia (docs/operacao/backup.md) digam exatamente os mesmos.
// São rodados dentro do contêiner `db`, com o compose (`exec -T db ...`).

/** O banco `postgres` inteiro: o schema `public` do app e o `auth` do login. Formato próprio (-Fc). */
export const PG_DUMP = ['pg_dump', '-U', 'postgres', '-Fc', 'postgres'];

/**
 * Num banco recém-criado pelo compose (que já tem o papel e o schema do login, do `01-auth.sql`).
 * `--clean --if-exists` troca o que já existe pelo do dump; parar no primeiro erro evita uma
 * restauração pela metade que pareça boa. Falta só o arquivo do dump, no fim.
 */
export const PG_RESTORE = [
  'pg_restore',
  ...['-U', 'postgres'],
  ...['-d', 'postgres'],
  ...['--clean', '--if-exists', '--exit-on-error'],
];

export const comoTexto = (comando) => comando.join(' ');
