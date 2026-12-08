import {
  type RepositoryRef,
  SERVICE_LIMIT,
  type Service,
  type ServiceInput,
  serviceInputSchema,
  type ServiceUpdate,
} from '@env/shared';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AppError } from '../common/app-error';
import { lockProject } from '../common/lock-project';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';

// Campo a campo: o que a tabela guardar a mais não vai junto na resposta.
const RESPONSE_FIELDS = {
  id: true,
  name: true,
  repositoryExternalId: true,
  repositoryUrl: true,
  baseBranch: true,
  order: true,
  version: true,
} satisfies Prisma.ServiceSelect;

const BY_ORDER = [
  { order: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ServiceOrderByWithRelationInput[];

const NAME_TAKEN = 'Já existe um serviço com este nome.';
const VERSION_CONFLICT = 'Outra pessoa alterou este serviço.';

const uuid = z.guid();

// O `teamId` de quem chama resolve o projeto (`findOwned`), e toda consulta de serviço filtra pelo
// `projectId` obtido: é a barreira entre equipes e entre projetos.
@Injectable()
export class ProjectServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
  ) {}

  async list(teamId: string, slug: string): Promise<Service[]> {
    const { id: projectId } = await this.projects.findOwned(teamId, slug);
    return this.prisma.service.findMany({
      where: { projectId },
      orderBy: BY_ORDER,
      select: RESPONSE_FIELDS,
    });
  }

  /** O serviço novo entra no fim da ordem. */
  async create(teamId: string, slug: string, input: ServiceInput): Promise<Service> {
    return this.write(teamId, slug, async (tx, projectId) => {
      const { _count, _max } = await tx.service.aggregate({
        where: { projectId },
        _count: true,
        _max: { order: true },
      });
      if (_count >= SERVICE_LIMIT) {
        // Sem `fields`: não há campo do formulário que resolva.
        throw new AppError(
          'VALIDATION',
          `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`,
        );
      }
      await assertNameFree(tx, projectId, input.name);

      return tx.service.create({
        data: { ...input, projectId, order: (_max.order ?? -1) + 1 },
        select: RESPONSE_FIELDS,
      });
    });
  }

  /**
   * Cria um serviço por repositório da plataforma, no fim da ordem: tudo ou nada. Quem já é
   * serviço (mesmo repositório) volta em `skipped`. Os dados vêm da plataforma, e passam pelas
   * mesmas regras do cadastro manual.
   */
  async createFromRepositories(
    teamId: string,
    slug: string,
    repositories: RepositoryRef[],
  ): Promise<{ created: Service[]; skipped: string[] }> {
    return this.write(teamId, slug, async (tx, projectId) => {
      const existing = await tx.service.findMany({
        where: { projectId },
        select: { name: true, repositoryExternalId: true },
      });
      // A plataforma não diferencia maiúsculas nos caminhos (a tela também compara assim).
      const known = new Set(existing.map((service) => service.repositoryExternalId?.toLowerCase()));
      const skipped = repositories
        .filter((r) => known.has(r.externalId.toLowerCase()))
        .map((r) => r.externalId);
      const fresh = repositories.filter((r) => !known.has(r.externalId.toLowerCase()));

      if (existing.length + fresh.length > SERVICE_LIMIT) {
        // Sem `fields`: não há campo do formulário que resolva.
        throw new AppError(
          'VALIDATION',
          `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`,
        );
      }

      const usedNames = new Set(existing.map((service) => service.name.toLowerCase()));
      const { _max } = await tx.service.aggregate({ where: { projectId }, _max: { order: true } });
      let order = (_max.order ?? -1) + 1;

      const created: Service[] = [];
      for (const repository of fresh) {
        const input = parseImported(repository, usedNames);
        usedNames.add(input.name.toLowerCase());
        created.push(
          await tx.service.create({
            data: { ...input, projectId, order },
            select: RESPONSE_FIELDS,
          }),
        );
        order += 1;
      }
      return { created, skipped };
    });
  }

  /**
   * Edita o serviço se `version` for a que a pessoa viu; senão responde 409, mesmo que ela não
   * mude nada. Mudar a ordem não conta como edição.
   */
  async update(teamId: string, slug: string, id: string, input: ServiceUpdate): Promise<Service> {
    assertId(id);
    const { version, ...fields } = input;

    return this.write(teamId, slug, async (tx, projectId) => {
      const current = await findService(tx, projectId, id);
      // Com o projeto travado, ninguém grava entre esta conferência e a gravação abaixo.
      if (current.version !== version) throw new AppError('VERSION_CONFLICT', VERSION_CONFLICT);
      await assertNameFree(tx, projectId, fields.name, id);

      // Outro repositório começa a leitura de deploys do zero: o ponto onde o anterior parou não
      // vale para ele.
      const otherRepository = current.repositoryExternalId !== (fields.repositoryExternalId ?? null);
      const data = { ...fields, version: { increment: 1 } };
      const [updated] = await tx.service.updateManyAndReturn({
        where: { id, projectId, version },
        data: otherRepository
          ? { ...data, deploysTriedAt: null, deploysSyncedAt: null, deploysError: null }
          : data,
        select: RESPONSE_FIELDS,
      });
      if (!updated) throw serviceNotFound();
      return updated;
    });
  }

  /** Apaga o serviço. As branches registradas dele somem em cascata, pelo banco. */
  async remove(teamId: string, slug: string, id: string): Promise<Service> {
    assertId(id);

    return this.write(teamId, slug, async (tx, projectId) => {
      const service = await findService(tx, projectId, id);
      await tx.service.deleteMany({ where: { id, projectId } });
      return service;
    });
  }

  /** `ids` é a lista inteira na ordem desejada. */
  async reorder(teamId: string, slug: string, ids: string[]): Promise<Service[]> {
    return this.write(teamId, slug, async (tx, projectId) => {
      const current = await tx.service.findMany({ where: { projectId }, select: { id: true } });
      const known = new Set(current.map((service) => service.id));
      // O schema já recusou repetidos: mesmo tamanho e todos conhecidos é o mesmo conjunto.
      if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
        throw new AppError('STATE_CHANGED', 'A lista de serviços mudou. Confira e tente de novo.');
      }

      for (const [order, id] of ids.entries()) {
        await tx.service.updateMany({ where: { id, projectId }, data: { order } });
      }
      return tx.service.findMany({
        where: { projectId },
        orderBy: BY_ORDER,
        select: RESPONSE_FIELDS,
      });
    });
  }

  // Toda escrita é uma transação com o projeto travado: as conferências e a gravação valem juntas.
  private async write<T>(
    teamId: string,
    slug: string,
    work: (tx: Prisma.TransactionClient, projectId: string) => Promise<T>,
  ): Promise<T> {
    const { id: projectId } = await this.projects.findOwned(teamId, slug);
    return this.prisma.$transaction(async (tx) => {
      await lockProject(tx, teamId, projectId);
      return work(tx, projectId);
    });
  }
}

// O id vem da URL. O que não é um UUID nem chega ao banco (viraria erro 500).
function assertId(id: string): void {
  if (!uuid.safeParse(id).success) throw serviceNotFound();
}

async function findService(
  tx: Prisma.TransactionClient,
  projectId: string,
  id: string,
): Promise<Service> {
  const service = await tx.service.findFirst({
    where: { id, projectId },
    select: RESPONSE_FIELDS,
  });
  if (!service) throw serviceNotFound();
  return service;
}

/** `exceptId` é o serviço em edição, que pode mudar a caixa do próprio nome. */
async function assertNameFree(
  tx: Prisma.TransactionClient,
  projectId: string,
  name: string,
  exceptId: string | null = null,
): Promise<void> {
  // SQL próprio, com a mesma conta do índice único. O `mode: 'insensitive'` do Prisma usa `ILIKE`,
  // em que `%` e `_` são curingas. Tudo vai como parâmetro.
  const taken = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM "services"
    WHERE "project_id" = ${projectId}::uuid
      AND lower("name") = lower(${name})
      AND "id" IS DISTINCT FROM ${exceptId}::uuid
    LIMIT 1
  `;
  if (taken.length > 0) throw new AppError('CONFLICT', NAME_TAKEN, { name: NAME_TAKEN });
}

const NAME_MAX = 40;

/**
 * O serviço que um repositório da plataforma vira. O nome é o do repositório, cortado e, se já
 * existe, seguido de ` 2`, ` 3`...; o resto passa pelas regras do cadastro manual, e o que a
 * plataforma trouxer fora delas recusa tudo, dizendo qual repositório.
 */
function parseImported(repository: RepositoryRef, usedNames: Set<string>): ServiceInput {
  let name = repository.name.trim().slice(0, NAME_MAX).trim();
  for (let n = 2; usedNames.has(name.toLowerCase()); n += 1) {
    const suffix = ` ${n}`;
    name = `${repository.name
      .trim()
      .slice(0, NAME_MAX - suffix.length)
      .trim()}${suffix}`;
  }
  const parsed = serviceInputSchema.safeParse({
    name,
    repositoryExternalId: repository.externalId,
    repositoryUrl: repository.url,
    baseBranch: repository.defaultBranch,
  });
  if (!parsed.success) {
    throw new AppError(
      'VALIDATION',
      `O repositório ${repository.externalId.slice(0, 80)} tem dados que o .env não aceita (${parsed.error.issues[0]?.message ?? 'inválidos'}).`,
    );
  }
  return parsed.data;
}

function serviceNotFound(): AppError {
  return new AppError('NOT_FOUND', 'Serviço não encontrado.');
}
