// Como um ambiente sai da API: o mesmo formato no board e nas ações sobre um ambiente.
import {
  analisarBranches,
  avisoDeTicket,
  calcularStatus,
  createTicketExtractor,
  deployDuringReservation,
  type EnvironmentView,
  ticketsDasBranches,
} from '@env/shared';
import type { Prisma } from '../generated/prisma/client';
import { toDeployState } from './deploy-state';

// O que `toView` precisa que a consulta traga junto com o ambiente.
export const ENVIRONMENT_VIEW_INCLUDE = {
  services: true,
  // A reserva aberta (no máximo uma, garantido pelo índice único parcial).
  reservations: {
    where: { endedAt: null },
    include: { user: { select: { id: true, name: true, avatarUrl: true } } },
    take: 1,
  },
  // O bloqueio aberto (no máximo um, também garantido pelo índice único parcial).
  blocks: {
    where: { endedAt: null },
    include: { user: { select: { id: true, name: true, avatarUrl: true } } },
    take: 1,
  },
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
    const state = toDeployState(rows.get(service.id));
    return {
      serviceId: service.id,
      name: service.name,
      baseBranch: service.baseBranch,
      order: service.order,
      branch: state.branch,
      deployedAt: state.deployedAt,
      origin: state.origin,
      // O commit fica na API: a tela mostra só branch, data e fonte.
      detected: state.detected
        ? {
            branch: state.detected.branch,
            deployedAt: state.detected.deployedAt,
            origin: state.detected.origin,
          }
        : null,
    };
  });

  const extractTicket = project.extractTicket ?? createTicketExtractor(project.ticketRegex);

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
    extrair: extractTicket,
  });

  // Datas no formato ISO, em UTC, ordenam como texto.
  const deploys = services.flatMap((service) => service.deployedAt ?? []).sort();

  const key = environment.ticketKey || null;
  const title = environment.ticketTitle || null;
  const ticketStatus = environment.ticketStatus || null;
  // O ticket das branches que não combina com o do ambiente (história 19). Como a branch, vale
  // mesmo com a validação de consistência desligada: é sobre o ticket, não sobre as branches.
  const ticketNotice = avisoDeTicket(
    { key, title, status: ticketStatus },
    ticketsDasBranches(
      services.map((service) => ({
        nome: service.name,
        branch: service.branch,
        branchBase: service.baseBranch,
      })),
      extractTicket,
    ),
  );

  // Uma reserva que já passou do prazo e ainda não foi encerrada (quem lê encerra antes) não vale.
  const open = environment.reservations[0];
  const reservation =
    open && (open.expiresAt === null || open.expiresAt > now)
      ? {
          id: open.id,
          by: { userId: open.user.id, name: open.user.name, avatarUrl: open.user.avatarUrl },
          expiresAt: open.expiresAt?.toISOString() ?? null,
          note: open.note,
          createdAt: open.createdAt.toISOString(),
        }
      : null;
  const openBlock = environment.blocks[0];
  const block = openBlock
    ? {
        id: openBlock.id,
        by: {
          userId: openBlock.user.id,
          name: openBlock.user.name,
          avatarUrl: openBlock.user.avatarUrl,
        },
        reason: openBlock.reason,
        description: openBlock.description,
        forecast: openBlock.forecast?.toISOString() ?? null,
        createdAt: openBlock.createdAt.toISOString(),
      }
    : null;
  const envStatus = calcularStatus(
    {
      uso: environment.usage === 'free' ? 'livre' : 'uso',
      reservaAberta: reservation ? { expiraEm: open?.expiresAt ?? null } : undefined,
      bloqueioAberto: block !== null,
    },
    now,
  );

  // O aviso de deploy em ambiente reservado só aparece com o status exibido reservado: bloqueado
  // com reserva por baixo não avisa.
  const reservedDeploy =
    envStatus === 'reservado' && open
      ? deployDuringReservation(services, {
          reservedAt: open.createdAt,
          dismissedAt: open.deployNoticeDismissedAt,
          expiresAt: open.expiresAt,
        })
      : null;

  return {
    id: environment.id,
    slug: environment.slug,
    name: environment.name,
    type: environment.type,
    pipelineEnvironment: environment.pipelineEnvironment,
    version: environment.version,
    status: envStatus,
    // Desde quando o ambiente está assim: o bloqueio ou a reserva, quando é ele que manda; senão
    // o uso.
    statusSince:
      envStatus === 'bloqueado' && block
        ? block.createdAt
        : envStatus === 'reservado' && reservation
          ? reservation.createdAt
          : environment.usageSince.toISOString(),
    usage: environment.usage,
    ticket:
      key || title || ticketStatus
        ? { key, title, status: ticketStatus, origin: environment.ticketOrigin }
        : null,
    dev: person(environment.devName, environment.devOrigin),
    devDetected: environment.devDetected,
    qa: person(environment.qaName, environment.qaOrigin),
    services,
    // O nome é único no projeto, então aponta um serviço só.
    mainServiceId: services.find((service) => service.name === principal)?.serviceId ?? null,
    lastDeployAt: deploys.at(-1) ?? null,
    consistency:
      project.validateConsistency && total > 0 ? { total, alinhados, divergentes } : null,
    ticketNotice,
    reservation,
    reservedDeployAt: reservedDeploy?.deployedAt ?? null,
    block,
  };
}

function person(name: string | null, origin: EnvironmentRow['devOrigin']) {
  return name ? { name, origin } : null;
}
