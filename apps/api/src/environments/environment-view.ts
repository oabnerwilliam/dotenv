// Como um ambiente sai da API: o mesmo formato no board e nas ações sobre um ambiente.
import { analisarBranches, calcularStatus, type EnvironmentView } from '@env/shared';
import type { Prisma } from '../generated/prisma/client';

// O que `toView` precisa que a consulta traga junto com o ambiente.
export const ENVIRONMENT_VIEW_INCLUDE = {
  services: true,
} satisfies Prisma.EnvironmentInclude;

export type EnvironmentRow = Prisma.EnvironmentGetPayload<{
  include: typeof ENVIRONMENT_VIEW_INCLUDE;
}>;

export type ViewProject = {
  ticketRegex: string;
  validateConsistency: boolean;
  // Todos os serviços do projeto do ambiente, já na ordem.
  services: { id: string; name: string; baseBranch: string; order: number }[];
  // O extrator do padrão do projeto, criado uma vez para todos os ambientes da resposta: o mesmo
  // texto de branch se repete entre eles e não precisa ser lido de novo.
  extractTicket?: (texto: string) => string | null;
};

// Campo a campo: o que a tabela guardar a mais não vai junto na resposta.
export function toView(
  environment: EnvironmentRow,
  project: ViewProject,
  now: Date,
): EnvironmentView {
  // A lista parte dos serviços do projeto. Uma linha de `environment_services` que aponte para o
  // serviço de outro projeto não é procurada por ninguém, e some daqui.
  const rows = new Map(environment.services.map((row) => [row.serviceId, row]));
  const services = project.services.map((service) => {
    const row = rows.get(service.id);
    return {
      serviceId: service.id,
      name: service.name,
      baseBranch: service.baseBranch,
      order: service.order,
      branch: row?.branch || null,
      deployedAt: row?.deployedAt?.toISOString() ?? null,
      origin: row?.branchOrigin ?? ('manual' as const),
    };
  });

  // Roda mesmo com a validação desligada: é a análise que escolhe o serviço principal.
  const { principal, total, alinhados, divergentes } = analisarBranches({
    servicos: services.map((service) => ({
      nome: service.name,
      branch: service.branch,
      branchBase: service.baseBranch,
      ordem: service.order,
    })),
    regexTicket: project.ticketRegex,
    ticketDoAmbiente: environment.ticketKey,
    extrair: project.extractTicket,
  });

  // Datas no formato ISO, em UTC, ordenam como texto.
  const deploys = services.flatMap((service) => service.deployedAt ?? []).sort();

  const key = environment.ticketKey || null;
  const title = environment.ticketTitle || null;
  const jiraStatus = environment.ticketJiraStatus || null;

  return {
    id: environment.id,
    slug: environment.slug,
    name: environment.name,
    type: environment.type,
    githubEnvironment: environment.githubEnvironment,
    version: environment.version,
    // Ainda não há reserva nem bloqueio: o status e a data dele vêm só do uso.
    status: calcularStatus(
      { uso: environment.usage === 'free' ? 'livre' : 'uso', bloqueioAberto: false },
      now,
    ),
    statusSince: environment.usageSince.toISOString(),
    usage: environment.usage,
    ticket:
      key || title || jiraStatus
        ? { key, title, jiraStatus, origin: environment.ticketOrigin }
        : null,
    dev: person(environment.devName, environment.devOrigin),
    qa: person(environment.qaName, environment.qaOrigin),
    services,
    // O nome é único no projeto, então aponta um serviço só.
    mainServiceId: services.find((service) => service.name === principal)?.serviceId ?? null,
    lastDeployAt: deploys.at(-1) ?? null,
    consistency:
      project.validateConsistency && total > 0 ? { total, alinhados, divergentes } : null,
    reservation: null,
    block: null,
  };
}

function person(name: string | null, origin: EnvironmentRow['devOrigin']) {
  return name ? { name, origin } : null;
}
