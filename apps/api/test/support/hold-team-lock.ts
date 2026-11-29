import { Client } from 'pg';

// Menor que o `statement_timeout` da API (2,5 s): quem está esperando a trava não pode ser
// cancelado pelo banco antes de ela ser solta.
const WAIT_LIMIT_MS = 2000;
const POLL_MS = 20;

type Requests<T extends unknown[]> = { [K in keyof T]: () => Promise<T[K]> };

// A mesma força de trava da API. Ela não bloqueia a conferência de chave estrangeira, então só
// para quem também pede a trava.
const LOCK_TEAM = 'SELECT 1 FROM "teams" WHERE "id" = $1 FOR NO KEY UPDATE';
const LOCK_PROJECT = 'SELECT 1 FROM "projects" WHERE "id" = $1 FOR NO KEY UPDATE';

/**
 * Faz uma disputa acontecer de verdade. Uma conexão à parte trava a linha da equipe, as
 * requisições são disparadas e, quando o banco mostra todas paradas esperando, a trava é solta.
 * Se o código não pedir a trava da equipe, elas não param e o teste falha.
 */
export function raceUnderTeamLock<T extends unknown[]>(
  teamId: string,
  requests: Requests<T>,
): Promise<T> {
  return raceUnderLock<T>(LOCK_TEAM, teamId, requests);
}

/** O mesmo, com a linha do projeto: para as escritas nas configurações dele. */
export function raceUnderProjectLock<T extends unknown[]>(
  projectId: string,
  requests: Requests<T>,
): Promise<T> {
  return raceUnderLock<T>(LOCK_PROJECT, projectId, requests);
}

async function raceUnderLock<T extends unknown[]>(
  lock: string,
  id: string,
  requests: Requests<T>,
): Promise<T> {
  // O ambiente de teste garante que o endereço é de um banco `_test` (`env.setup.ts`).
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  let running: Promise<unknown>[] = [];
  try {
    await client.query('BEGIN');
    await client.query(lock, [id]);

    running = requests.map((request) => request());
    // Observa as falhas desde já; quem as entrega é o `Promise.all` do fim.
    void Promise.allSettled(running);

    await waitUntilBlocked(client, running.length);
  } finally {
    // Encerrar a transação solta a trava, mesmo quando a espera falha.
    await client.query('ROLLBACK');
    await client.end();
  }
  return (await Promise.all(running)) as T;
}

async function waitUntilBlocked(client: Client, count: number): Promise<void> {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  let blocked = 0;
  while (Date.now() < deadline) {
    // Dentro de uma transação o Postgres guarda a primeira leitura das estatísticas.
    await client.query('SELECT pg_stat_clear_snapshot()');
    const { rows } = await client.query<{ blocked: number }>(
      `SELECT count(*)::int AS blocked FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    blocked = rows[0]?.blocked ?? 0;
    if (blocked >= count) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`Só ${blocked} de ${count} requisições pararam esperando a trava.`);
}
