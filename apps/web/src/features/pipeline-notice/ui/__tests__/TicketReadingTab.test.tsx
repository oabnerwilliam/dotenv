import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import {
  TICKET_READING,
  TICKET_READING_OFF,
  TICKET_READING_URL,
  ticketReadingBackend,
} from '../../../../test/ticketReading';

async function openTasks(role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/leituras?leitura=tarefas');
  await screen.findByRole('heading', { level: 1, name: 'Leituras das conexões' });
  return app;
}

const panel = () => screen.findByRole('tabpanel', { name: 'Tarefas' });

describe('aba Tarefas das leituras das conexões', () => {
  afterEach(() => vi.restoreAllMocks());

  it('carregando mostra o esqueleto', async () => {
    server.use(http.get(TICKET_READING_URL, () => new Promise<never>(() => {})));
    await openTasks();

    const loading = within(await panel())
      .getAllByRole('status')
      .find((status) => status.getAttribute('aria-busy') === 'true');
    expect(loading).toHaveTextContent('Carregando leituras das tarefas');
  });

  it('falha sem dados oferece tentar de novo, e tentar de novo traz o estado', async () => {
    let fail = true;
    server.use(
      http.get(TICKET_READING_URL, () =>
        fail
          ? HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 })
          : HttpResponse.json(TICKET_READING),
      ),
    );
    const { user } = await openTasks();

    const banner = await within(await panel()).findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível carregar as leituras das tarefas');
    fail = false;
    await user.click(within(banner).getByRole('button', { name: 'Tentar de novo' }));

    expect(await within(await panel()).findByText('Lido')).toBeInTheDocument();
  });

  it('sem conexão de tarefas com leitura: explica o que fazer e não oferece o botão', async () => {
    ticketReadingBackend(TICKET_READING_OFF);
    await openTasks();

    const area = within(await panel());
    expect(await area.findByText(/ainda não lê os tickets/)).toBeInTheDocument();
    expect(area.getByRole('link', { name: 'Configurações > Projeto' })).toHaveAttribute(
      'href',
      '/p/atlas/configuracoes/projeto',
    );
    expect(area.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument();
  });

  it('nenhum ambiente segue um ticket: diz isso, sem status de leitura', async () => {
    ticketReadingBackend({ ...TICKET_READING, ticketCount: 0, status: 'pending', readAt: null });
    await openTasks();

    const area = within(await panel());
    expect(
      await area.findByText(/Nenhum ambiente segue um ticket do gerenciador/),
    ).toBeInTheDocument();
    expect(area.queryByText('Aguardando a primeira leitura')).not.toBeInTheDocument();
  });

  it('lido: nome da conexão, quantos tickets e quando', async () => {
    ticketReadingBackend(TICKET_READING);
    await openTasks();

    const item = within(await within(await panel()).findByRole('listitem'));
    expect(item.getByText('Tarefas da Acme')).toBeInTheDocument();
    expect(item.getByText('3 tickets acompanhados')).toBeInTheDocument();
    expect(item.getByText('Lido')).toBeInTheDocument();
    const time = item.getByText(/atrás|agora|há/i);
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-12-06T11:55:00.000Z');
  });

  it('um ticket só fica no singular', async () => {
    ticketReadingBackend({ ...TICKET_READING, ticketCount: 1 });
    await openTasks();

    expect(await within(await panel()).findByText('1 ticket acompanhado')).toBeInTheDocument();
  });

  it.each([
    ['invalid_credential', 'O gerenciador de tarefas recusou o token da conexão.'],
    ['no_access', 'O token não tem acesso aos tickets deste projeto.'],
    ['rate_limited', 'O gerenciador de tarefas atingiu o limite de requisições.'],
    ['unavailable', 'Não foi possível falar com o gerenciador de tarefas.'],
  ] as const)('falhou por %s: diz por quê, sem falar em repositório', async (reason, text) => {
    ticketReadingBackend({ ...TICKET_READING, status: 'error', reason });
    await openTasks();

    const item = within(await within(await panel()).findByRole('listitem'));
    expect(item.getByText('Falhou')).toBeInTheDocument();
    expect(item.getByText(text)).toBeInTheDocument();
    expect(item.queryByText(/reposit/i)).not.toBeInTheDocument();
  });

  it('ainda sem leitura: aguardando a primeira, sem hora', async () => {
    ticketReadingBackend({ ...TICKET_READING, status: 'pending', readAt: null });
    await openTasks();

    const item = within(await within(await panel()).findByRole('listitem'));
    expect(item.getByText('Aguardando a primeira leitura')).toBeInTheDocument();
    expect(item.queryByText(/atrás/)).not.toBeInTheDocument();
  });

  it('admin atualiza agora: um pedido só, mesmo no clique duplo, e a tela traz o novo estado', async () => {
    const backend = ticketReadingBackend({
      ...TICKET_READING,
      status: 'error',
      reason: 'no_access',
    });
    backend.refresh.next = { ...TICKET_READING, readAt: '2026-12-06T12:00:00.000Z' };
    const { user } = await openTasks();

    const button = await within(await panel()).findByRole('button', { name: 'Atualizar agora' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    await user.dblClick(button);

    await waitFor(() =>
      expect(within(screen.getByRole('tabpanel')).getByText('Lido')).toBeVisible(),
    );
    // Clique duplo: um pedido só.
    expect(backend.calls.refresh).toBe(1);
    expect(await within(await panel()).findByText('Leitura atualizada.')).toBeInTheDocument();
    expect(within(await panel()).getByRole('button', { name: 'Atualizar agora' })).toBeEnabled();
  });

  it('enquanto atualiza, o botão diz "Atualizando…", fica desativado e o ícone gira', async () => {
    ticketReadingBackend();
    server.use(http.post(`${TICKET_READING_URL}/refresh`, () => new Promise<never>(() => {})));
    const { user } = await openTasks();

    await user.click(await within(await panel()).findByRole('button', { name: 'Atualizar agora' }));

    const busy = await within(await panel()).findByRole('button', { name: 'Atualizando…' });
    expect(busy).toBeDisabled();
    expect(busy.querySelector('svg')).toHaveClass('animate-spin');
  });

  it('falha ao atualizar: avisa com a mensagem da API e libera o botão', async () => {
    const backend = ticketReadingBackend();
    backend.refresh.fail = true;
    const { user } = await openTasks();

    await user.click(await within(await panel()).findByRole('button', { name: 'Atualizar agora' }));

    expect(await screen.findByText('Não foi possível atualizar agora.')).toBeInTheDocument();
    expect(within(await panel()).getByRole('button', { name: 'Atualizar agora' })).toBeEnabled();
  });

  it('membro vê o estado, mas não o botão', async () => {
    ticketReadingBackend();
    await openTasks('member');

    const area = within(await panel());
    expect(await area.findByText('Lido')).toBeInTheDocument();
    expect(area.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument();
    expect(area.getByText(/Só administradores atualizam/)).toBeInTheDocument();
  });
});

describe('"Atualizar agora": prazo', () => {
  afterEach(() => vi.restoreAllMocks());

  // O servidor lê a plataforma por até 90 s antes de responder: os 30 s padrão cortariam a espera.
  it('espera 100 s', async () => {
    ticketReadingBackend();
    const { user } = await openTasks();
    const button = await within(await panel()).findByRole('button', { name: 'Atualizar agora' });
    const timers = vi.spyOn(globalThis, 'setTimeout');

    await user.click(button);
    await within(await panel()).findByText('Leitura atualizada.');

    expect(timers).toHaveBeenCalledWith(expect.any(Function), 100_000);
  });
});
