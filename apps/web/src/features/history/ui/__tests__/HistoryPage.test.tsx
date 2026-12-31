import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boardBackend } from '../../../../test/board';
import { historyBackend, historyEvent } from '../../../../test/history';
import { membersBackend } from '../../../../test/members';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { seedSession } from '../../../../test/session';
import { HYDRA_ENV, settingsBackend, VEGA_ENV } from '../../../../test/settings';

// Quarta, 25 de novembro de 2026, 10:00 em Brasília (o fuso dos testes).
const NOW = new Date('2026-11-25T13:00:00.000Z');

const EVENTS = [
  historyEvent('e1', '2026-11-25T12:30:00.000Z', {
    type: 'blocked',
    data: { type: 'blocked', reason: 'db_migration', description: 'Rodando a migração' },
    environment: { slug: 'hydra', name: 'Hydra', status: 'bloqueado', archived: false },
  }),
  historyEvent('e2', '2026-11-25T11:00:00.000Z', {
    type: 'reserved',
    data: { type: 'reserved', expiresAt: null, ticketKey: 'AC-1301', note: null },
  }),
  historyEvent('e3', '2026-11-24T20:00:00.000Z', {
    environment: { slug: 'velho', name: 'Velho', status: null, archived: true },
  }),
];

function open(path = '/p/atlas/historico', events = EVENTS, pageSize = 50) {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  boardBackend();
  membersBackend();
  settingsBackend({ environments: [HYDRA_ENV, VEGA_ENV] });
  const history = historyBackend(events, pageSize);
  return { ...renderApp(path), history };
}

const title = () => screen.findByRole('heading', { level: 1, name: 'Histórico' });
// A nav também tem itens de lista: só os da região de eventos contam.
const rows = () => within(screen.getByRole('region', { name: 'Eventos' })).getAllByRole('listitem');
const filter = (name: string) => screen.getByRole('combobox', { name });

describe('tela de histórico', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lista os eventos agrupados por dia, com hora, ambiente, texto e origem', async () => {
    open();

    await title();
    const region = await screen.findByRole('region', { name: 'Eventos' });
    const today = within(region).getByRole('region', { name: 'Hoje · quarta, 25 nov' });
    const yesterday = within(region).getByRole('region', { name: 'Ontem · terça, 24 nov' });

    const [first, second] = within(today).getAllByRole('listitem');
    expect(first).toHaveTextContent(
      '09:30HydraBloqueado por Sofia Nunes · Migração de banco: Rodando a migraçãoManual',
    );
    expect(first?.querySelector('[data-status="bloqueado"]')).not.toBeNull();
    expect(second).toHaveTextContent('Reservado por Sofia Nunes · AC-1301');
    // Ambiente arquivado: sem ponto de status e com o aviso.
    const [archived] = within(yesterday).getAllByRole('listitem');
    expect(archived).toHaveTextContent('Velho');
    expect(archived).toHaveTextContent('arquivado');
    expect(archived?.querySelector('[data-status]')).toBeNull();
  });

  it('pede os últimos 7 dias, a partir da meia-noite local', async () => {
    const { history } = open();

    await screen.findByRole('region', { name: 'Eventos' });

    expect(history.last().get('from')).toBe('2026-11-19T03:00:00.000Z');
    expect(history.last().has('environment')).toBe(false);
    expect(history.last().has('type')).toBe(false);
    expect(filter('Período')).toHaveTextContent('7 dias');
  });

  it('lê os filtros do endereço', async () => {
    const { history } = open('/p/atlas/historico?ambiente=hydra&tipo=blocked&periodo=today');

    await title();
    await screen.findByRole('region', { name: 'Eventos' });

    expect(history.last().get('environment')).toBe('hydra');
    expect(history.last().get('type')).toBe('blocked');
    expect(history.last().get('from')).toBe('2026-11-25T03:00:00.000Z');
    expect(filter('Ambiente')).toHaveTextContent('Hydra');
    expect(filter('Tipo')).toHaveTextContent('Bloqueio');
    expect(filter('Período')).toHaveTextContent('Hoje');
  });

  it('valor desconhecido no endereço cai no padrão', async () => {
    const { history } = open('/p/atlas/historico?ambiente=Inv%C3%A1lido!&tipo=nada&periodo=1a');

    await screen.findByRole('region', { name: 'Eventos' });

    expect(history.last().has('environment')).toBe(false);
    expect(history.last().has('type')).toBe(false);
    expect(history.last().get('from')).toBe('2026-11-19T03:00:00.000Z');
    expect(filter('Tipo')).toHaveTextContent('Todos');
    expect(filter('Período')).toHaveTextContent('7 dias');
  });

  it('trocar um filtro grava no endereço e busca de novo', async () => {
    const { history, user, router } = open();
    await screen.findByRole('region', { name: 'Eventos' });

    await user.click(filter('Tipo'));
    await user.click(await screen.findByRole('option', { name: 'Bloqueio' }));

    await screen.findByRole('region', { name: 'Eventos' });
    expect(router.state.location.search).toBe('?tipo=blocked');
    expect(history.last().get('type')).toBe('blocked');
    expect(rows()).toHaveLength(1);

    await user.click(filter('Período'));
    await user.click(await screen.findByRole('option', { name: '30 dias' }));

    await screen.findByRole('region', { name: 'Eventos' });
    expect(router.state.location.search).toBe('?tipo=blocked&periodo=30d');
    expect(history.last().get('from')).toBe('2026-10-27T03:00:00.000Z');
  });

  it('o filtro de ambiente lista os ambientes ativos', async () => {
    const { user } = open();
    await screen.findByRole('region', { name: 'Eventos' });

    await user.click(filter('Ambiente'));

    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Todos', 'Hydra', 'Vega']);
  });

  describe('páginas', () => {
    it('"Carregar mais" traz a próxima; o dia dividido entre páginas é um grupo só', async () => {
      const { history, user } = open('/p/atlas/historico', EVENTS, 2);
      await screen.findByRole('region', { name: 'Eventos' });
      expect(rows()).toHaveLength(2);

      await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

      await vi.waitFor(() => expect(rows()).toHaveLength(3));
      expect(history.last().get('cursor')).toBe('2');
      // As duas primeiras são de hoje e a terceira de ontem; nenhum dia aparece duas vezes.
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'Hoje · quarta, 25 nov',
        'Ontem · terça, 24 nov',
      ]);
      expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
    });

    it('um dia que continua na página seguinte não ganha um segundo cabeçalho', async () => {
      const { user } = open('/p/atlas/historico', EVENTS, 1);
      await screen.findByRole('region', { name: 'Eventos' });

      await user.click(screen.getByRole('button', { name: 'Carregar mais' }));
      await vi.waitFor(() => expect(rows()).toHaveLength(2));

      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    });

    it('sem próxima página não há botão', async () => {
      open();
      await screen.findByRole('region', { name: 'Eventos' });

      expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
    });

    it('falha ao carregar mais: avisa, mantém a lista e deixa tentar de novo', async () => {
      const { history, user } = open('/p/atlas/historico', EVENTS, 2);
      await screen.findByRole('region', { name: 'Eventos' });
      history.fail();

      await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

      expect(await screen.findByText('Não foi possível carregar mais eventos')).toBeVisible();
      expect(rows()).toHaveLength(2);

      history.recover();
      await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

      await vi.waitFor(() => expect(rows()).toHaveLength(3));
    });
  });

  describe('estados', () => {
    it('carregando', async () => {
      const { history } = open();
      const release = history.hold();

      const loading = (await screen.findByText('Carregando o histórico')).closest(
        '[role="status"]',
      );
      expect(loading).toHaveAttribute('aria-busy', 'true');
      // Os filtros já estão na tela.
      expect(filter('Ambiente')).toBeVisible();

      release();
      await screen.findByRole('region', { name: 'Eventos' });
      expect(screen.queryByText('Carregando o histórico')).not.toBeInTheDocument();
    });

    it('vazio', async () => {
      open('/p/atlas/historico', []);

      expect(
        await screen.findByRole('heading', { name: 'Nenhum evento no período' }),
      ).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument();
    });

    it('filtro sem resultado: "Limpar filtros" volta a lista inteira', async () => {
      const { user, router } = open('/p/atlas/historico?ambiente=vega');

      expect(
        await screen.findByRole('heading', { name: 'Nenhum evento com esses filtros' }),
      ).toBeVisible();

      await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));

      await screen.findByRole('region', { name: 'Eventos' });
      expect(router.state.location.search).toBe('');
      expect(filter('Ambiente')).toHaveTextContent('Todos');
    });

    it('erro: tenta de novo', async () => {
      const { history, user } = open();
      history.fail();

      expect(await screen.findByText('Não foi possível carregar o histórico')).toBeVisible();
      // Os filtros continuam na tela, para o erro não prender a pessoa.
      expect(filter('Tipo')).toBeVisible();

      history.recover();
      await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

      expect(await screen.findByRole('region', { name: 'Eventos' })).toBeVisible();
    });
  });
});
