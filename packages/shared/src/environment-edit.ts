// Edição manual de um ambiente: o corpo que a API recebe e as duas regras puras que o servidor
// e o formulário compartilham (o que o "agora" decide e o que mudou).
import { z } from 'zod';
import type { EnvironmentView } from './board';
import { APPLIED_BRANCH_MAX } from './deploy-apply';
import type { Change } from './events';
import { SERVICE_LIMIT } from './settings';
import { optionalTextSchema } from './text';
import { TICKET_LINK_NEEDS_KEY } from './ticket-search';

const deployedAtSchema = z.iso.datetime({ error: 'Data de deploy inválida.' }).nullable();

// Corpo de `PATCH environments/:env/details`: o ambiente inteiro, não só o que mudou. A `version`
// é a que o formulário viu ao abrir.
export const editEnvironmentSchema = z.object({
  version: z.number({ error: 'Informe a versão.' }).int().min(0),
  usage: z.enum(['free', 'in_use'], { error: 'Escolha o uso.' }),
  // `linked`: o ticket foi escolhido na busca e segue o gerenciador. A API lê título e status na
  // plataforma e não confia nos enviados.
  ticket: z
    .object({
      key: optionalTextSchema('A chave do ticket', 40),
      title: optionalTextSchema('O título do ticket', 200),
      status: optionalTextSchema('O status do ticket', 40),
      linked: z.boolean().default(false),
    })
    .refine((ticket) => !ticket.linked || ticket.key !== null, {
      path: ['key'],
      message: TICKET_LINK_NEEDS_KEY,
    }),
  devName: optionalTextSchema('O nome do Dev', 80),
  qaName: optionalTextSchema('O nome do QA', 80),
  services: z
    .array(
      z.object({
        serviceId: z.guid('Identificador de serviço inválido.'),
        branch: optionalTextSchema('A branch', APPLIED_BRANCH_MAX),
        deployedAt: deployedAtSchema,
      }),
    )
    .max(SERVICE_LIMIT, `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`)
    .refine(
      (services) => new Set(services.map((service) => service.serviceId)).size === services.length,
      'A lista de serviços tem itens repetidos.',
    ),
});

export type EditEnvironment = z.infer<typeof editEnvironmentSchema>;

// Vazio e `null` são o mesmo valor.
const blank = (value: string | null | undefined): string | null => value || null;

// Datas comparadas pelo instante, não pelo texto (`…Z` e `….000Z` são o mesmo momento).
const instant = (value: string | null): number | null => (value ? Date.parse(value) : null);

const iso = (value: string | null): string | null => (value ? new Date(value).toISOString() : null);

/**
 * Acerta a data de deploy de cada serviço antes de comparar:
 * - branch apagada leva a data a `null`, mesmo que ela tenha sido enviada;
 * - branch que mudou e data igual à gravada (ou as duas vazias) quer dizer "deploy novo": vale
 *   `now`;
 * - nos demais casos vale a data enviada.
 * Serviço que `before` não conhece fica como veio (a API já o recusou).
 */
export function resolveDeploys(
  before: EnvironmentView,
  input: EditEnvironment,
  now: Date,
): EditEnvironment {
  const current = new Map(before.services.map((service) => [service.serviceId, service]));
  return {
    ...input,
    services: input.services.map((sent) => {
      const saved = current.get(sent.serviceId);
      if (!saved) return sent;
      const branch = blank(sent.branch);
      if (!branch) return { ...sent, deployedAt: null };
      const branchChanged = branch !== blank(saved.branch);
      const sameDate = instant(sent.deployedAt) === instant(saved.deployedAt);
      return branchChanged && sameDate ? { ...sent, deployedAt: now.toISOString() } : sent;
    }),
  };
}

/**
 * Apagar o ticket (chave e título) leva o status junto. O modal edita o status num campo à parte, e
 * ele sobraria sozinho: para o deploy, um status ainda é um ticket (`ticketParaPreencher`), e o
 * ambiente nunca mais receberia o da branch. O status digitado num ambiente sem ticket fica.
 */
export function dropOrphanStatus(before: EnvironmentView, input: EditEnvironment): EditEnvironment {
  const had = blank(before.ticket?.key) || blank(before.ticket?.title);
  if (!had || blank(input.ticket.key) || blank(input.ticket.title)) return input;
  return { ...input, ticket: { ...input.ticket, status: null } };
}

/**
 * O que mudou de `before` para `input`, na ordem: uso, ticket (chave, título, status), Dev, QA e,
 * por serviço na ordem do projeto, branch e depois data. Sem mudança devolve `[]`.
 */
export function diffEnvironment(before: EnvironmentView, input: EditEnvironment): Change[] {
  const changes: Change[] = [];
  const push = (change: Change) => {
    if (change.from !== change.to) changes.push(change);
  };

  push({ field: 'usage', from: before.usage, to: input.usage });
  push({ field: 'ticketKey', from: blank(before.ticket?.key), to: blank(input.ticket.key) });
  push({ field: 'ticketTitle', from: blank(before.ticket?.title), to: blank(input.ticket.title) });
  push({
    field: 'ticketStatus',
    from: blank(before.ticket?.status),
    to: blank(input.ticket.status),
  });
  push({ field: 'dev', from: blank(before.dev?.name), to: blank(input.devName) });
  push({ field: 'qa', from: blank(before.qa?.name), to: blank(input.qaName) });

  const sent = new Map(input.services.map((service) => [service.serviceId, service]));
  for (const saved of [...before.services].sort((a, b) => a.order - b.order)) {
    const next = sent.get(saved.serviceId);
    if (!next) continue;
    const service = saved.name;
    push({ field: 'branch', service, from: blank(saved.branch), to: blank(next.branch) });
    if (instant(saved.deployedAt) !== instant(next.deployedAt)) {
      push({ field: 'deployedAt', service, from: iso(saved.deployedAt), to: iso(next.deployedAt) });
    }
  }
  return changes;
}
