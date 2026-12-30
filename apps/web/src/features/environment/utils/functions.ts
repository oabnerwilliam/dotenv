import {
  type canRelease,
  type canUse,
  editEnvironmentSchema,
  needsDevToUse,
  USE_NEEDS_DEV,
  type EnvironmentView,
} from '@env/shared';
import type { useMember } from '../../../lib/auth';
import { ApiError, WRITE_TIMEOUT_MESSAGE } from '../../../lib/api';
import { isVersionConflict } from '../../../lib/mutations';
import { dataHora } from '../../../lib/tempo';
import type { EnvAction } from '../../actions/utils/types';
import { NO_BRANCH, SAVE_FAILED, SAVED } from './constants';
import type {
  EditValues,
  FieldChange,
  FieldId,
  InlineEdits,
  SaveDeps,
  SaveOutcome,
  TicketValue,
} from './types';

/**
 * O ambiente como corpo do envio, antes de o schema aparar os textos e trocar o vazio por `null`:
 * texto vazio onde não há valor, e a `version` junto (é ela que a API confere ao salvar). Os
 * serviços seguem a ordem do projeto; a data fica em ISO UTC.
 */
export const toEditValues = (environment: EnvironmentView): EditValues => ({
  version: environment.version,
  usage: environment.usage,
  ticket: {
    key: environment.ticket?.key ?? '',
    title: environment.ticket?.title ?? '',
    status: environment.ticket?.status ?? '',
    // Segue o gerenciador: a tela mostra o ticket ligado, sem campos para digitar.
    linked: environment.ticket?.origin === 'tracker' && !!environment.ticket.key,
  },
  devName: environment.dev?.name ?? '',
  qaName: environment.qa?.name ?? '',
  services: [...environment.services]
    .sort((a, b) => a.order - b.order)
    .map((service) => ({
      serviceId: service.serviceId,
      branch: service.branch ?? '',
      deployedAt: service.deployedAt,
    })),
});

/** O valor como o editor o mostra: texto vazio onde não há valor, e `null` na data vazia. */
export const readField = (environment: EnvironmentView, field: FieldId): unknown => {
  const values = toEditValues(environment);
  switch (field.kind) {
    case 'dev':
      return values.devName;
    case 'qa':
      return values.qaName;
    case 'usage':
      return values.usage;
    case 'ticket':
      return values.ticket;
    case 'ticketStatus':
      return values.ticket.status;
    default: {
      const service = values.services.find((item) => item.serviceId === field.serviceId);
      if (field.kind === 'branch') return service?.branch ?? '';
      return service?.deployedAt ?? null;
    }
  }
};

export const writeField = (values: EditValues, field: FieldId, next: unknown): EditValues => {
  switch (field.kind) {
    case 'dev':
      return { ...values, devName: next as string };
    case 'qa':
      return { ...values, qaName: next as string };
    case 'usage':
      return { ...values, usage: next as EditValues['usage'] };
    case 'ticket': {
      const ticket = next as TicketValue;
      // O status é outro campo. Só o ticket escolhido na busca leva o dele.
      const status = ticket.linked ? ticket.status : values.ticket.status;
      return { ...values, ticket: { ...ticket, status } };
    }
    case 'ticketStatus':
      return { ...values, ticket: { ...values.ticket, status: next as string } };
    default:
      return {
        ...values,
        services: values.services.map((service) =>
          service.serviceId === field.serviceId ? { ...service, [field.kind]: next } : service,
        ),
      };
  }
};

// A API apara os textos, e vazio e `null` são o mesmo valor.
const text = (value: unknown) => ((value as string | null | undefined) ?? '').trim();

const instant = (value: unknown) => (value ? Date.parse(value as string) : null);

export const sameValue = (field: FieldId, a: unknown, b: unknown): boolean => {
  if (field.kind === 'deployedAt') return instant(a) === instant(b);
  if (field.kind === 'ticket') {
    const [first, second] = [a as TicketValue, b as TicketValue];
    return (
      text(first.key) === text(second.key) &&
      text(first.title) === text(second.title) &&
      Boolean(first.linked) === Boolean(second.linked)
    );
  }
  return text(a) === text(b);
};

export const failed = (message: string): SaveOutcome => ({ status: 'failed', message });

/** O texto que o campo mostra: o do próprio campo, o do prazo ou o da recusa. */
export const failureMessage = (error: unknown): string => {
  if (!(error instanceof ApiError)) return SAVE_FAILED;
  const [fieldMessage] = Object.values(error.fields ?? {});
  if (fieldMessage) return fieldMessage;
  if (error.message === WRITE_TIMEOUT_MESSAGE) return error.message;
  return error.status >= 400 && error.status < 500 ? error.message : SAVE_FAILED;
};

/**
 * Grava um campo sobre o ambiente `current`: confere a disputa no campo, e não na versão da
 * abertura (que sobe a cada deploy e a cada leitura do gerenciador), e monta o corpo inteiro com
 * um só campo trocado.
 */
export const attemptSave = async (
  deps: SaveDeps,
  current: EnvironmentView,
  change: FieldChange,
  retried = false,
): Promise<SaveOutcome> => {
  const { field, seen, next } = change;
  const now = readField(current, field);
  if (sameValue(field, now, next)) return SAVED;
  // Outra pessoa apagou a branch com a data aberta: a API descartaria a data e diria que salvou.
  if (
    field.kind === 'deployedAt' &&
    next !== null &&
    !readField(current, { kind: 'branch', serviceId: field.serviceId })
  ) {
    return failed(NO_BRANCH);
  }
  if (!sameValue(field, now, seen)) return { status: 'taken', current: now };

  const parsed = editEnvironmentSchema.safeParse(writeField(toEditValues(current), field, next));
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? SAVE_FAILED);
  // Depende do ambiente gravado, e por isso o schema não sabe. A API repete a conferência.
  if (needsDevToUse(current.usage, parsed.data.usage, parsed.data.devName)) {
    return failed(USE_NEEDS_DEV);
  }

  try {
    // Antes de terminar: o próximo da fila monta o corpo com isto.
    deps.store(await deps.send(parsed.data));
    return SAVED;
  } catch (error) {
    // O board estava atrasado: busca de novo, confere o campo outra vez e reenvia uma vez só.
    if (!retried && isVersionConflict(error)) {
      const fresh = await deps.reload();
      if (fresh) return attemptSave(deps, fresh, change, true);
    }
    throw error;
  }
};

/** A pessoa pode fazer isto neste ambiente? Sem `/me` carregado, ainda não. */
export const memberMay = (
  rule: typeof canRelease | typeof canUse,
  environment: EnvironmentView,
  member: ReturnType<typeof useMember>,
): boolean => Boolean(member && rule(environment, { userId: member.user.id, role: member.role }));

/** A ação do endereço vale agora? */
export const isActionAllowed = (
  action: EnvAction | null,
  status: EnvironmentView['status'],
  mayRelease: boolean,
): boolean => {
  if (action === 'reservar') return status === 'livre';
  if (action === 'liberar') return mayRelease;
  if (action === 'bloquear') return status !== 'bloqueado';
  return true;
};

export const dateLabel = (date: string, now: Date) => dataHora(new Date(date), now);

export const describeTicket = ({ title, key }: TicketValue) =>
  [title, key].filter(Boolean).join(' · ');

/** O que a seção "Ligado a" mostra do ticket e da branch de referência. */
export const linkedTo = ({ ticket, services, mainServiceId }: EnvironmentView) => ({
  reference: services.find(({ serviceId }) => serviceId === mainServiceId),
  ticketOrigin: ticket?.origin ?? ('manual' as const),
  hasTicket: Boolean(ticket?.key || ticket?.title),
  // Ligado ao gerenciador, o status vem de lá.
  tracked: ticket?.origin === 'tracker' && Boolean(ticket.key),
});

/** O controle do editor aberto. O ticket ligado não tem campo de texto: é o "Digitar à mão". */
export const fieldControl = (box: HTMLElement | null): HTMLElement | null =>
  box?.querySelector<HTMLElement>('input, select, textarea') ??
  box?.querySelector<HTMLElement>('button') ??
  null;

/** Onde não há campo editável, não há o que salvar antes de agir. */
export const nothingOpenSettle: InlineEdits['settle'] = async (seen) => seen;

export const noop = () => {};
