// Dados que as telas ainda não sabem gravar (uso, ticket, Dev, QA e branches), inseridos direto
// no banco de testes. A equipe e o projeto são criados pela tela, antes.
import type { Client } from 'pg';
import { withTestDb } from './db';

export interface SeedService {
  name: string;
  /** Padrão: `main`. */
  baseBranch?: string;
}

export interface SeedEnvironment {
  /** Uma palavra de letras sem acento, números e hífens: o slug sai dele. */
  name: string;
  /** Padrão: `internal`. */
  type?: 'internal' | 'external' | 'base';
  /** Padrão: `free`. */
  usage?: 'free' | 'in_use';
  ticket?: { key: string; title: string; status?: string };
  dev?: string;
  qa?: string;
  /** Nome do serviço para a branch que está nele. Serviço fora daqui fica sem branch. */
  branches?: Record<string, string>;
  /** Há quantos minutos foi o deploy das branches. Padrão: 60. */
  deployedMinutesAgo?: number;
}

export interface SeedOptions {
  /** Slug de um projeto ativo. */
  project: string;
  /** Entram no fim da ordem do projeto. */
  services?: SeedService[];
  environments?: SeedEnvironment[];
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function findProject(client: Client, slug: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    'SELECT id FROM projects WHERE slug = $1 AND archived_at IS NULL',
    [slug],
  );
  // O banco de testes tem uma equipe só: mais de um seria um estado inesperado.
  if (rows.length !== 1) throw new Error(`seed: projeto "${slug}" não encontrado.`);
  return rows[0]!.id;
}

// Os ids saem daqui (`gen_random_uuid()`): o padrão `uuid` do Prisma não existe no banco.
async function insertService(client: Client, projectId: string, service: SeedService) {
  await client.query(
    `INSERT INTO services (id, project_id, name, base_branch, "order")
     SELECT gen_random_uuid(), $1::uuid, $2, $3, COALESCE(MAX("order") + 1, 0)
     FROM services WHERE project_id = $1::uuid`,
    [projectId, service.name, service.baseBranch ?? 'main'],
  );
}

async function insertEnvironment(client: Client, projectId: string, environment: SeedEnvironment) {
  const { name, type = 'internal', usage = 'free', ticket, dev, qa } = environment;
  const slug = name.toLowerCase();
  if (!SLUG.test(slug)) throw new Error(`seed: não sei montar o slug de "${name}".`);

  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO environments
       (id, project_id, name, slug, type, usage, ticket_key, ticket_title, ticket_status,
        dev_name, qa_name)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      projectId,
      name,
      slug,
      type,
      usage,
      ticket?.key ?? null,
      ticket?.title ?? null,
      ticket?.status ?? null,
      dev ?? null,
      qa ?? null,
    ],
  );

  const deployedAt = new Date(Date.now() - (environment.deployedMinutesAgo ?? 60) * 60_000);
  for (const [service, branch] of Object.entries(environment.branches ?? {})) {
    const inserted = await client.query(
      `INSERT INTO environment_services (environment_id, service_id, branch, deployed_at)
       SELECT $1, id, $2, $3 FROM services WHERE project_id = $4 AND name = $5`,
      [rows[0]!.id, branch, deployedAt, projectId, service],
    );
    if (inserted.rowCount !== 1) throw new Error(`seed: serviço "${service}" não encontrado.`);
  }
}

/** Insere serviços, ambientes e branches num projeto. Tudo ou nada. */
export async function seedProject({
  project,
  services = [],
  environments = [],
}: SeedOptions): Promise<void> {
  await withTestDb(async (client) => {
    await client.query('BEGIN');
    // Numa falha, a transação aberta é desfeita quando a conexão fecha.
    const projectId = await findProject(client, project);
    for (const service of services) await insertService(client, projectId, service);
    for (const environment of environments) {
      await insertEnvironment(client, projectId, environment);
    }
    await client.query('COMMIT');
  });
}

/**
 * Os ambientes passam a estar no uso atual há uma hora. Um aviso sem `deployedAt` vale o começo do
 * minuto: num ambiente criado agora ele seria "anterior" à liberação e não o marcaria "em uso".
 */
export async function ageEnvironments(): Promise<void> {
  await withTestDb(async (client) => {
    await client.query(`UPDATE environments SET usage_since = now() - interval '1 hour'`);
  });
}

/** Como se outra pessoa arquivasse o ambiente. */
export async function archiveEnvironment(project: string, slug: string): Promise<void> {
  await withTestDb(async (client) => {
    const projectId = await findProject(client, project);
    const { rowCount } = await client.query(
      'UPDATE environments SET archived_at = now() WHERE project_id = $1 AND slug = $2',
      [projectId, slug],
    );
    if (rowCount !== 1) throw new Error(`seed: ambiente "${slug}" não encontrado.`);
  });
}

/** Como se outra pessoa arquivasse o projeto. */
export async function archiveProject(slug: string): Promise<void> {
  await withTestDb(async (client) => {
    const projectId = await findProject(client, slug);
    await client.query('UPDATE projects SET archived_at = now() WHERE id = $1', [projectId]);
  });
}

/** O que `editEnvironmentBehindTheScenes` sabe mudar: uma coluna de texto do ambiente. */
export interface BehindTheScenesPatch {
  dev?: string | null;
  qa?: string | null;
  ticketTitle?: string | null;
}

const PATCH_COLUMNS: Record<keyof BehindTheScenesPatch, string> = {
  dev: 'dev_name',
  qa: 'qa_name',
  ticketTitle: 'ticket_title',
};

/**
 * Como se outra pessoa salvasse uma edição antes: muda as colunas e sobe a `version` em um, que é
 * o que a rota de edição faz. O formulário que já estava aberto continua com a versão antiga.
 */
export async function editEnvironmentBehindTheScenes(
  project: string,
  slug: string,
  patch: BehindTheScenesPatch,
): Promise<void> {
  const entries = Object.entries(patch) as [keyof BehindTheScenesPatch, string | null][];
  const sets = entries.map(([key], index) => `${PATCH_COLUMNS[key]} = $${index + 3}`);

  await withTestDb(async (client) => {
    const projectId = await findProject(client, project);
    const { rowCount } = await client.query(
      `UPDATE environments SET ${[...sets, 'version = version + 1'].join(', ')}
       WHERE project_id = $1 AND slug = $2`,
      [projectId, slug, ...entries.map(([, value]) => value)],
    );
    if (rowCount !== 1) throw new Error(`seed: ambiente "${slug}" não encontrado.`);
  });
}

/** Os dados dos eventos `edited` de um ambiente, do mais antigo ao mais novo. */
export async function editedEvents(project: string, slug: string): Promise<unknown[]> {
  let found: unknown[] = [];
  await withTestDb(async (client) => {
    const projectId = await findProject(client, project);
    const { rows } = await client.query<{ data: unknown }>(
      `SELECT e.data FROM events e
       JOIN environments env ON env.id = e.environment_id
       WHERE e.project_id = $1 AND env.slug = $2 AND e.type = 'edited'
       ORDER BY e.occurred_at, e.id`,
      [projectId, slug],
    );
    found = rows.map((row) => row.data);
  });
  return found;
}
