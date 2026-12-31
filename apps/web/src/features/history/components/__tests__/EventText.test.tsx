import type { EventView } from '@env/shared';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EventText } from '../EventText';

const view = (data: EventView['data'], actor: EventView['actor'] = { name: 'Sofia Nunes' }) =>
  ({
    id: 'e1',
    type: data.type,
    data,
    origin: 'manual',
    occurredAt: '2026-12-07T15:00:00.000Z',
    actor,
    environment: { slug: 'atlas', name: 'Atlas', status: 'livre', archived: false },
  }) satisfies EventView;

const text = (event: EventView) =>
  render(
    <p>
      <EventText event={event} />
    </p>,
  ).container;
const bold = (container: HTMLElement) =>
  [...container.querySelectorAll('b')].map((b) => b.textContent);
const mono = (container: HTMLElement) =>
  [...container.querySelectorAll('.font-mono')].map((span) => span.textContent);

describe('eventText', () => {
  it('criado e arquivado', () => {
    expect(text(view({ type: 'environment_created' })).textContent).toBe('Criado');
    expect(text(view({ type: 'environment_archived' })).textContent).toBe('Arquivado');
  });

  it('reservado: verbo em negrito, autor, ticket em mono e nota', () => {
    const container = text(
      view({ type: 'reserved', expiresAt: null, ticketKey: 'AC-1301', note: 'Teste do frete' }),
    );

    expect(container.textContent).toBe('Reservado por Sofia Nunes · AC-1301 · Teste do frete');
    expect(bold(container)).toEqual(['Reservado']);
    expect(mono(container)).toEqual(['AC-1301']);
  });

  it('reservado sem ticket nem nota', () => {
    const container = text(
      view({ type: 'reserved', expiresAt: null, ticketKey: null, note: null }),
    );

    expect(container.textContent).toBe('Reservado por Sofia Nunes');
  });

  it('liberado, de uma reserva ou do uso', () => {
    expect(text(view({ type: 'released', kind: 'reservation', note: null })).textContent).toBe(
      'Liberado por Sofia Nunes · reserva',
    );
    expect(text(view({ type: 'released', kind: 'usage', note: 'Acabou' })).textContent).toBe(
      'Liberado por Sofia Nunes · uso · Acabou',
    );
  });

  it('em uso, de um ambiente livre ou de uma reserva', () => {
    expect(text(view({ type: 'used', kind: 'free' })).textContent).toBe(
      'Marcado em uso por Sofia Nunes',
    );
    expect(text(view({ type: 'used', kind: 'reservation' })).textContent).toBe(
      'Marcado em uso por Sofia Nunes · reserva encerrada',
    );
  });

  it('expirado não tem autor: diz de quem era a reserva', () => {
    const container = text(
      view({ type: 'expired', reservedById: 'u1', reservedByName: 'Bruno Melo' }, null),
    );

    expect(container.textContent).toBe('Reserva expirada · era de Bruno Melo');
    expect(bold(container)).toEqual(['Reserva expirada']);
  });

  it('bloqueado traz o motivo e a descrição como foram escritos', () => {
    const container = text(
      view({ type: 'blocked', reason: 'db_migration', description: 'Rodando a migração 42' }),
    );

    expect(container.textContent).toBe(
      'Bloqueado por Sofia Nunes · Migração de banco: Rodando a migração 42',
    );
    expect(bold(container)).toEqual(['Bloqueado']);
  });

  it('desbloqueado', () => {
    const container = text(view({ type: 'unblocked' }));

    expect(container.textContent).toBe('Desbloqueado por Sofia Nunes');
    expect(bold(container)).toEqual(['Desbloqueado']);
  });

  it('editado: lista as mudanças, com branches, serviços e tickets em mono', () => {
    const container = text(
      view({
        type: 'edited',
        changes: [
          { field: 'ticketKey', from: null, to: 'AC-9' },
          { field: 'branch', service: 'ui', from: 'main', to: 'feat/AC-9-frete' },
          { field: 'branch', service: 'api', from: 'main', to: null },
          { field: 'dev', from: null, to: 'Pedro' },
          { field: 'usage', from: 'free', to: 'in_use' },
          { field: 'deployedAt', service: 'ui', from: null, to: '2026-12-07T10:00:00.000Z' },
        ],
      }),
    );

    expect(container.textContent).toBe(
      'Editado por Sofia Nunes · ticket AC-9 · branch de ui: feat/AC-9-frete · branch de api removida · dev Pedro · marcado em uso · data do deploy de ui',
    );
    expect(bold(container)).toEqual(['Editado']);
    expect(mono(container)).toEqual(['AC-9', 'ui', 'feat/AC-9-frete', 'api', 'ui']);
  });

  it('aviso de deploy dispensado, com quem dispensou', () => {
    const container = text(view({ type: 'deploy_notice_dismissed' }, { name: 'Ana' }));

    expect(container.textContent).toBe('Aviso de deploy dispensado por Ana');
    expect(bold(container)).toEqual(['Aviso de deploy dispensado']);
  });

  it('em uso com o ticket das branches: cita a chave', () => {
    const container = text(
      view({ type: 'used', kind: 'reservation', ticketKey: 'ACME-2' }, { name: 'Ana' }),
    );

    expect(container.textContent).toBe('Marcado em uso por Ana · reserva encerrada · ACME-2');
    expect(mono(container)).toEqual(['ACME-2']);
  });

  it('reserva expirada que ficou em uso: diz como ficou e o ticket das branches', () => {
    const data = { type: 'expired', reservedById: 'u1', reservedByName: 'Ana' } as const;

    const container = text(view({ ...data, outcome: 'in_use', ticketKey: 'ACME-2' }, null));
    expect(container.textContent).toBe(
      'Reserva expirada · era de Ana · ambiente ficou em uso · ACME-2',
    );
    expect(mono(container)).toEqual(['ACME-2']);

    // Eventos antigos e os que voltaram a livre: o texto de sempre.
    expect(text(view({ ...data, outcome: 'free' }, null)).textContent).toBe(
      'Reserva expirada · era de Ana',
    );
    expect(text(view(data, null)).textContent).toBe('Reserva expirada · era de Ana');
  });

  it('editado sem mudanças listadas é só o verbo', () => {
    expect(text(view({ type: 'edited', changes: [] })).textContent).toBe('Editado por Sofia Nunes');
  });
});
