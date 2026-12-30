// A busca de ticket no modal Reservar: digitar, escolher com o teclado ou o mouse, desfazer.
import type { EnvironmentView, ReserveInput } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_VEGA, boardBackend, GENERATED_AT } from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { settingsBackend } from '../../../../test/settings';
import { ticketsBackend, WITH_TRACKER } from '../../../../test/tickets';

const BASE = 'http://localhost:3333/projects/:project/environments/:env';

function reserveBackend(failure: { status: number; body: object } | null = null) {
  boardBackend([BOARD_VEGA]);
  const sent: ReserveInput[] = [];
  server.use(
    http.post(`${BASE}/reservation`, async ({ request }) => {
      sent.push((await request.json()) as ReserveInput);
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      const saved: EnvironmentView = { ...BOARD_VEGA, status: 'reservado', version: 2 };
      return HttpResponse.json(saved);
    }),
  );
  return sent;
}

async function openReserve(connections: object = WITH_TRACKER) {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  settingsBackend({ connections: connections as never });
  const app = renderApp('/p/atlas/ambientes/vega?acao=reservar');
  const dialog = await screen.findByRole('dialog', { name: 'Reservar Vega' });
  return { app, dialog };
}

const confirm = (dialog: HTMLElement) =>
  within(dialog).getByRole('button', { name: /Confirmar reserva/ });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => void 0);
});

describe('busca de ticket ao reservar', () => {
  it('sem conexão de tarefas o campo é texto simples', async () => {
    reserveBackend();
    const api = ticketsBackend();
    const { app, dialog } = await openReserve({ code: null, tracker: null });

    await app.user.type(within(dialog).getByLabelText('Ticket (opcional)'), 'AC-12');

    expect(within(dialog).queryByRole('combobox')).toBeNull();
    expect(within(dialog).getByRole('textbox', { name: 'Ticket (opcional)' })).toHaveValue('AC-12');
    expect(api.queries).toEqual([]);
  });

  it('só com o teclado: busca, desce, escolhe e envia o ticket ligado', async () => {
    const sent = reserveBackend();
    const api = ticketsBackend();
    const { app, dialog } = await openReserve();
    const combo = await within(dialog).findByRole('combobox', { name: 'Ticket (opcional)' });

    await app.user.type(combo, 'AC-123');
    const list = await within(dialog).findByRole('listbox', { name: 'Tickets encontrados' });
    expect(await within(list).findAllByRole('option')).toHaveLength(2);
    expect(combo).toHaveAttribute('aria-expanded', 'true');
    // Uma busca só, depois da espera: não uma por tecla.
    expect(api.queries).toEqual(['AC-123']);

    await app.user.keyboard('{ArrowDown}{ArrowDown}');
    expect(combo).toHaveAttribute(
      'aria-activedescendant',
      within(list).getByRole('option', { name: /AC-1236/ }).id,
    );
    await app.user.keyboard('{Enter}');

    // O modal continua aberto, agora com o ticket ligado, e o foco não se perde.
    const group = within(dialog).getByRole('group', { name: 'Ticket (opcional)' });
    expect(within(group).getByRole('button', { name: 'Digitar à mão' })).toHaveFocus();
    expect(within(group).getByText('AC-1236')).toBeInTheDocument();
    expect(within(group).getByText('Em andamento')).toBeInTheDocument();
    expect(within(group).getByText('Checkout: cupom de desconto')).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Título do ticket (opcional)')).toBeNull();

    await app.user.click(confirm(dialog));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      ticketKey: 'AC-1236',
      ticketTitle: 'Checkout: cupom de desconto',
      ticketLinked: true,
    });
  });

  it('clicar numa opção escolhe', async () => {
    reserveBackend();
    ticketsBackend();
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'checkout');
    await app.user.click(await within(dialog).findByRole('option', { name: /AC-1234/ }));

    expect(
      within(within(dialog).getByRole('group', { name: 'Ticket (opcional)' })).getByText('AC-1234'),
    ).toBeInTheDocument();
  });

  it('Esc fecha só a lista; outro Esc fecha o modal', async () => {
    reserveBackend();
    ticketsBackend();
    const { app, dialog } = await openReserve();
    const combo = await within(dialog).findByRole('combobox');

    await app.user.type(combo, 'AC-12');
    await within(dialog).findAllByRole('option');
    await app.user.keyboard('{Escape}');

    expect(combo).toHaveAttribute('aria-expanded', 'false');
    expect(combo).toHaveValue('AC-12');
    expect(screen.getByRole('dialog', { name: 'Reservar Vega' })).toBeInTheDocument();

    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reservar Vega' })).toBeNull());
  });

  it('sem resultado avisa e a chave digitada vale, como ticket manual', async () => {
    const sent = reserveBackend();
    ticketsBackend();
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'AC-9999');
    expect(
      await within(dialog).findByText(/Nenhum ticket encontrado para “AC-9999”/, {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument();

    await app.user.click(confirm(dialog));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ ticketKey: 'AC-9999', ticketLinked: false });
  });

  it('falha da busca avisa e o campo segue valendo', async () => {
    reserveBackend();
    ticketsBackend([], { failure: true });
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'AC-12');

    expect(
      await within(dialog).findByText(/Não foi possível buscar no gerenciador de tarefas/, {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Título do ticket (opcional)')).toBeEnabled();
  });

  it('plataforma sem busca: o campo vira texto simples sem perder o foco', async () => {
    reserveBackend();
    ticketsBackend([], { available: false });
    const { app, dialog } = await openReserve();
    const input = await within(dialog).findByRole('combobox');

    await app.user.type(input, 'AC-12');
    await waitFor(() => expect(within(dialog).queryByRole('combobox')).toBeNull());

    expect(input).toHaveFocus();
    expect(input).toHaveValue('AC-12');
  });

  it('plataforma sem busca: continuar digitando não traz a busca de volta nem pede de novo', async () => {
    reserveBackend();
    const api = ticketsBackend([], { available: false });
    const { app, dialog } = await openReserve();
    const input = await within(dialog).findByRole('combobox');
    await app.user.type(input, 'AC-12');
    await waitFor(() => expect(within(dialog).queryByRole('combobox')).toBeNull());

    for (const char of '345') {
      await app.user.type(input, char);
      expect(within(dialog).queryByRole('combobox')).toBeNull();
    }
    // Passa a espera da busca: nada é pedido de novo.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    expect(api.queries).toEqual(['AC-12']);
  });

  it('erro do servidor no ticket ligado leva o foco a "Digitar à mão"', async () => {
    const message = 'Este ticket não foi encontrado no gerenciador de tarefas.';
    reserveBackend({
      status: 400,
      body: { code: 'VALIDATION', message, fields: { ticketKey: message } },
    });
    ticketsBackend();
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'AC-1234');
    await app.user.click(await within(dialog).findByRole('option', { name: /AC-1234/ }));
    await app.user.click(confirm(dialog));

    const group = await within(dialog).findByRole('group', { name: 'Ticket (opcional)' });
    expect(await within(group).findByText(message)).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: 'Digitar à mão' })).toHaveFocus();
  });

  it('"Digitar à mão" desfaz a ligação, mantém o texto e devolve o foco ao campo', async () => {
    const sent = reserveBackend();
    ticketsBackend();
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'AC-1234');
    await app.user.click(await within(dialog).findByRole('option', { name: /AC-1234/ }));
    await app.user.click(within(dialog).getByRole('button', { name: 'Digitar à mão' }));

    const combo = within(dialog).getByRole('combobox', { name: 'Ticket (opcional)' });
    expect(combo).toHaveFocus();
    expect(combo).toHaveValue('AC-1234');
    expect(within(dialog).getByLabelText('Título do ticket (opcional)')).toHaveValue(
      'Nova tela de checkout',
    );

    await app.user.click(confirm(dialog));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ ticketKey: 'AC-1234', ticketLinked: false });
  });

  it('ticket que a plataforma não tem: o erro aparece no ticket', async () => {
    const message = 'Este ticket não foi encontrado no gerenciador de tarefas.';
    reserveBackend({
      status: 400,
      body: { code: 'VALIDATION', message, fields: { ticketKey: message } },
    });
    ticketsBackend();
    const { app, dialog } = await openReserve();

    await app.user.type(await within(dialog).findByRole('combobox'), 'AC-1234');
    await app.user.click(await within(dialog).findByRole('option', { name: /AC-1234/ }));
    await app.user.click(confirm(dialog));

    const group = await within(dialog).findByRole('group', { name: 'Ticket (opcional)' });
    expect(await within(group).findByText(message)).toBeInTheDocument();
  });
});
