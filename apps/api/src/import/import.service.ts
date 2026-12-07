import {
  type EnvironmentImportInput,
  type EnvironmentImportResult,
  type EnvironmentSuggestions,
  environmentInputSchema,
  type ServiceImportResult,
} from '@env/shared';
import { Injectable, Logger } from '@nestjs/common';
import { ProviderError } from '../adapters/types';
import type { Member } from '../auth/request';
import { AppError } from '../common/app-error';
import { ConnectionsService } from '../connections/connections.service';
import { EnvironmentsService } from '../environments/environments.service';
import { ProjectServicesService } from '../project-services/project-services.service';
import { ProjectsService } from '../projects/projects.service';

// Quantas consultas à plataforma andam ao mesmo tempo e quanto cada uma pode levar: a lista é
// pedida por uma pessoa, na tela, mas a plataforma tem limite de requisições.
const CONCURRENCY = 3;
const READ_TIMEOUT_MS = 15_000;

const NO_CONNECTION = 'Este projeto ainda não tem uma conexão de código.';
const NO_REPOSITORY =
  'Nenhum serviço deste projeto tem repositório. Cadastre ou importe os serviços primeiro.';

const REASON_MESSAGE: Record<ProviderError['reason'], string> = {
  ok: 'Não foi possível ler os ambientes da plataforma.',
  invalid_credential: 'A plataforma recusou o token. Edite a conexão e cole um token válido.',
  no_access: 'O token não tem acesso aos ambientes dos repositórios.',
  rate_limited: 'A plataforma atingiu o limite de requisições. Tente de novo em alguns minutos.',
  unavailable: 'Não foi possível falar com a plataforma. Confira a conexão e tente de novo.',
};

// Importar é só ler da plataforma, pela conexão que o admin escolheu para o projeto, e cadastrar o
// que a pessoa confirmou. A equipe vem sempre de quem chama: `findOwned` resolve o projeto, e a
// conexão é buscada pela mesma equipe.
@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(
    private readonly projects: ProjectsService,
    private readonly connections: ConnectionsService,
    private readonly services: ProjectServicesService,
    private readonly environments: EnvironmentsService,
  ) {}

  /** Cadastra como serviços os repositórios escolhidos, com os dados que a plataforma informa. */
  async importServices(
    teamId: string,
    projectSlug: string,
    ids: string[],
  ): Promise<ServiceImportResult> {
    const { codeConnectionId } = await this.projects.findOwned(teamId, projectSlug);
    if (!codeConnectionId) throw new AppError('CONFLICT', NO_CONNECTION);

    // Os dados do repositório vêm da plataforma, nunca do corpo do pedido.
    const { repositories, complete } = await this.connections.listRepositories(
      teamId,
      codeConnectionId,
    );
    const byId = new Map(repositories.map((repository) => [repository.externalId, repository]));
    const chosen = ids.map((id) => byId.get(id));
    const missing = ids.filter((_, index) => !chosen[index]);
    if (missing.length > 0) {
      const list = missing.slice(0, 3).join(', ');
      throw new AppError(
        'VALIDATION',
        complete
          ? `A plataforma não lista ${missing.length === 1 ? 'este repositório' : 'estes repositórios'} para a conexão do projeto: ${list}.`
          : `Não foi possível confirmar na plataforma (a lista veio incompleta): ${list}. Cadastre o serviço à mão.`,
      );
    }
    return this.services.createFromRepositories(
      teamId,
      projectSlug,
      chosen.filter((repository) => repository !== undefined),
    );
  }

  /** Os ambientes que a plataforma tem nos repositórios dos serviços, sem repetir. */
  async suggestEnvironments(teamId: string, projectSlug: string): Promise<EnvironmentSuggestions> {
    const { codeConnectionId } = await this.projects.findOwned(teamId, projectSlug);
    if (!codeConnectionId) throw new AppError('CONFLICT', NO_CONNECTION);

    const services = (await this.services.list(teamId, projectSlug)).filter(
      (service) => service.repositoryExternalId,
    );
    if (services.length === 0) throw new AppError('CONFLICT', NO_REPOSITORY);

    // Um repositório pode ser de mais de um serviço: consulta uma vez só.
    const byRepository = new Map<string, string[]>();
    for (const service of services) {
      const id = service.repositoryExternalId as string;
      byRepository.set(id, [...(byRepository.get(id) ?? []), service.name]);
    }

    const { adapter, connection } = await this.connections.openCodeProvider(
      teamId,
      codeConnectionId,
    );
    const repositories = [...byRepository.keys()];
    const results: PromiseSettledResult<string[]>[] = [];
    for (let start = 0; start < repositories.length; start += CONCURRENCY) {
      const batch = repositories.slice(start, start + CONCURRENCY);
      results.push(
        ...(await Promise.allSettled(
          batch.map((repository) =>
            withTimeout(adapter.listEnvironments(connection, repository), READ_TIMEOUT_MS),
          ),
        )),
      );
    }

    const failed: string[] = [];
    const reasons: ProviderError['reason'][] = [];
    const found = new Map<string, { name: string; services: string[] }>();
    let ignored = 0;
    const seenIgnored = new Set<string>();
    results.forEach((result, index) => {
      const repository = repositories[index] as string;
      const serviceNames = byRepository.get(repository) as string[];
      if (result.status === 'rejected') {
        // Só o tipo do erro vai para o log: a mensagem de uma plataforma poderia citar o token.
        this.logger.warn(
          `Falha ao listar ambientes de um serviço do projeto ${projectSlug}: ${(result.reason as Error).name}.`,
        );
        failed.push(...serviceNames);
        reasons.push(result.reason instanceof ProviderError ? result.reason.reason : 'unavailable');
        return;
      }
      for (const raw of result.value) {
        const parsed = environmentInputSchema.shape.name.safeParse(raw);
        if (!parsed.success) {
          if (!seenIgnored.has(raw)) {
            seenIgnored.add(raw);
            ignored += 1;
          }
          continue;
        }
        const key = parsed.data.toLowerCase();
        const entry = found.get(key) ?? { name: parsed.data, services: [] };
        for (const name of serviceNames) {
          if (!entry.services.includes(name)) entry.services.push(name);
        }
        found.set(key, entry);
      }
    });

    // Tudo falhou: uma lista vazia diria "a plataforma não tem ambientes", o que não se sabe.
    if (failed.length === services.length) {
      throw new AppError('CONFLICT', REASON_MESSAGE[reasons[0] ?? 'unavailable']);
    }

    const existing = await this.environments.list(teamId, projectSlug);
    const imported = new Set(
      existing.flatMap((env) =>
        [env.name, env.pipelineEnvironment ?? ''].map((n) => n.toLowerCase()),
      ),
    );
    return {
      environments: [...found.entries()].map(([key, entry]) => ({
        ...entry,
        imported: imported.has(key),
      })),
      failed,
      ignored,
    };
  }

  /** Cadastra os ambientes que a pessoa confirmou, tudo ou nada. */
  async importEnvironments(
    actor: Member,
    projectSlug: string,
    input: EnvironmentImportInput,
  ): Promise<EnvironmentImportResult> {
    const created = await this.environments.createMany(actor, projectSlug, input.items);
    return { created };
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado.')), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
