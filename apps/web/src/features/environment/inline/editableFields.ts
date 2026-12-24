// Um campo editável do modal do ambiente: como lê-lo, trocá-lo no corpo do envio e comparar dois
// valores (história 30). A API recebe o ambiente inteiro; aqui se troca um dado só.
import type { EnvironmentView } from '@env/shared';
import { toEditValues, type EditValues } from '../editValues';

export type FieldId =
  | { kind: 'ticket' | 'ticketStatus' | 'dev' | 'qa' | 'usage' }
  | { kind: 'branch' | 'deployedAt'; serviceId: string };

export type TicketValue = EditValues['ticket'];

/** O valor como o editor o mostra: texto vazio onde não há valor, e `null` na data vazia. */
export function readField(environment: EnvironmentView, field: FieldId): unknown {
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
}

export function writeField(values: EditValues, field: FieldId, next: unknown): EditValues {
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
}

// A API apara os textos, e vazio e `null` são o mesmo valor.
const text = (value: unknown) => ((value as string | null | undefined) ?? '').trim();

const instant = (value: unknown) => (value ? Date.parse(value as string) : null);

export function sameValue(field: FieldId, a: unknown, b: unknown): boolean {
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
}
