import { type EnvironmentView, RESERVED_DEPLOY_NOTICE } from '@env/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataHora } from '../../../../lib/tempo';
import {
  BOARD_HOMOLOG,
  BOARD_HYDRA,
  BOARD_TEMP,
  BOARD_VEGA,
  boardServices,
  GENERATED_AT,
  SERVICE_SERVER,
} from '../../../../test/board';
import { EnvCard } from '../EnvCard';

function Address() {
  const { pathname, search } = useLocation();
  return <p data-testid="address">{pathname + search}</p>;
}

function open(env: EnvironmentView, { entry = '/p/atlas', actions = undefined as ReactNode } = {}) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      {/* O link do card é relativo à rota do board. */}
      <Routes>
        <Route path="/p/:projeto/*" element={<EnvCard env={env} actions={actions} />} />
      </Routes>
      <Address />
    </MemoryRouter>,
  );
  const card = within(screen.getByRole('article', { name: env.name }));
  return {
    card,
    /** O que está ao lado do rótulo; `null` se a linha não existe. */
    field: (label: string) => card.queryByText(`${label}:`)?.nextElementSibling ?? null,
    labels: () => card.queryAllByRole('term').map((term) => term.textContent),
  };
}

/** Sem ticket, branch, deploy nem pessoas. */
const EMPTY: EnvironmentView = {
  ...BOARD_VEGA,
  ticket: null,
  dev: null,
  qa: null,
  services: boardServices([null, null, null]),
  mainServiceId: null,
  lastDeployAt: null,
  consistency: null,
  ticketNotice: null,
};

describe('EnvCard', () => {
  beforeEach(() => {
    // Só o relógio é de mentira: "agora" é a hora da resposta fictícia da API.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(GENERATED_AT));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('livre: nome, tipo, status, branch, deploy e serviços, sem a linha do ticket', () => {
    const { card, field, labels } = open(BOARD_VEGA);

    expect(card.getByRole('heading', { level: 3, name: 'Vega' })).toBeInTheDocument();
    expect(card.getByText('Interno')).toBeInTheDocument();
    expect(labels()).toEqual(['Status:', 'Branch:', 'Deploy:', 'Serviços:']);
    expect(field('Status')).toHaveTextContent(/^Livre$/);
    expect(field('Branch')).toHaveTextContent('main');
    expect(field('Deploy')).toHaveTextContent('há 2 dias');
    expect(field('Serviços')).toHaveTextContent('3/3 alinhados');
    expect(card.queryByRole('list', { name: 'Pessoas' })).not.toBeInTheDocument();
  });

  it('o nome fica na caixa original, com as minúsculas só pela classe', () => {
    const { card } = open(BOARD_VEGA);

    expect(card.getByText('Vega')).toHaveClass('lowercase');
  });

  it('o status do card vai em data-status, que dá a cor', () => {
    open(BOARD_HYDRA);

    expect(screen.getByRole('article', { name: 'Hydra' })).toHaveAttribute('data-status', 'uso');
  });

  it('reservado: há quanto tempo, ticket e Dev', () => {
    const { card, field } = open(BOARD_TEMP);

    expect(field('Status')).toHaveTextContent('Reservado · há 3 horas');
    expect(field('Ticket')).toHaveTextContent('Ajuste de filtros · AC-1301');
    const people = card.getByRole('list', { name: 'Pessoas' });
    expect(people).toHaveTextContent('Dev');
    expect(people).toHaveTextContent('Sofia N.');
    expect(people).not.toHaveTextContent('QA');
  });

  it('com deploy sem resposta: mostra o aviso, sem botão', () => {
    const { card } = open({ ...BOARD_TEMP, reservedDeployAt: '2026-11-29T10:30:00.000Z' });

    expect(card.getByText(RESERVED_DEPLOY_NOTICE)).toBeInTheDocument();
    expect(card.queryByRole('button')).toBeNull();
  });

  it('sem deploy sem resposta, o card não avisa', () => {
    const { card } = open(BOARD_TEMP);

    expect(card.queryByText(RESERVED_DEPLOY_NOTICE)).toBeNull();
  });

  it('em uso: sem o tempo no status, com Dev e QA', () => {
    const { card, field } = open(BOARD_HYDRA);

    expect(field('Status')).toHaveTextContent(/^Em uso$/);
    expect(field('Ticket')).toHaveTextContent('Pagamento recorrente · AC-88');
    const [dev, qa] = within(card.getByRole('list', { name: 'Pessoas' })).getAllByRole('listitem');
    expect(dev).toHaveTextContent('Dev');
    expect(dev).toHaveTextContent('Caio F.');
    expect(qa).toHaveTextContent('QA');
    expect(qa).toHaveTextContent('Marina T.');
  });

  it('bloqueado: mostra a descrição, sem o motivo', () => {
    const { card, field } = open(BOARD_HOMOLOG);

    expect(field('Status')).toHaveTextContent(/^Bloqueado$/);
    const description = card.getByText('Migração de banco em andamento.');
    expect(description).toHaveTextContent('Bloqueio: Migração de banco em andamento.');
    expect(card.getByText('Bloqueio:')).toHaveClass('sr-only');
    expect(card.queryByText('Migração de banco')).not.toBeInTheDocument();
  });

  it('a descrição do bloqueio só aparece no status bloqueado', () => {
    const { card } = open({ ...BOARD_HOMOLOG, status: 'reservado' });

    expect(card.queryByText('Migração de banco em andamento.')).not.toBeInTheDocument();
  });

  it.each(['reservado', 'uso'] as const)(
    'campos vazios em %s mostram "—", com "Não informado" para o leitor de tela',
    (status) => {
      const { card, field } = open({ ...EMPTY, status });

      for (const label of ['Ticket', 'Branch', 'Deploy']) {
        expect(within(field(label) as HTMLElement).getByText('Não informado')).toHaveClass(
          'sr-only',
        );
        expect(within(field(label) as HTMLElement).getByText('—')).toHaveAttribute(
          'aria-hidden',
          'true',
        );
      }
      expect(field('Serviços')).toBeNull();
      expect(card.queryByRole('list', { name: 'Pessoas' })).not.toBeInTheDocument();
    },
  );

  it.each(['livre', 'bloqueado'] as const)('em %s sem ticket, a linha some', (status) => {
    const { labels } = open({ ...EMPTY, status });

    expect(labels()).toEqual(['Status:', 'Branch:', 'Deploy:']);
  });

  it.each(['livre', 'bloqueado'] as const)('em %s com ticket, a linha aparece', (status) => {
    const { field } = open({ ...BOARD_HYDRA, status });

    expect(field('Ticket')).toHaveTextContent('Pagamento recorrente · AC-88');
  });

  it.each([
    ['só a chave', { key: 'AC-7', title: null }, 'AC-7'],
    ['só o título', { key: null, title: 'Ajuste de filtros' }, 'Ajuste de filtros'],
  ])('ticket com %s não deixa o separador sobrando', (_case, ticket, expected) => {
    const { field } = open({
      ...BOARD_HYDRA,
      ticket: { ...ticket, status: null, origin: 'manual' },
    });

    expect(field('Ticket')?.textContent).toBe(expected);
  });

  it('ticket só com o status do ticket conta como vazio', () => {
    const { field } = open({
      ...BOARD_HYDRA,
      ticket: { key: null, title: null, status: 'Em teste', origin: 'manual' },
    });

    expect(field('Ticket')).toHaveTextContent('Não informado');
  });

  it('a branch é a do serviço principal, inteira no title', () => {
    const { field } = open({
      ...BOARD_HYDRA,
      services: boardServices(['main', 'feat/AC-88-recorrencia', null]),
      mainServiceId: SERVICE_SERVER,
    });

    expect(field('Branch')).toHaveTextContent('feat/AC-88-recorrencia');
    expect(field('Branch')?.firstElementChild).toHaveAttribute('title', 'feat/AC-88-recorrencia');
  });

  it('o deploy é um <time> relativo, com o dia e a hora no title', () => {
    const { field } = open(BOARD_HYDRA);

    const time = field('Deploy')?.querySelector('time');
    expect(time).toHaveTextContent('há 3 horas');
    expect(time).toHaveAttribute('datetime', BOARD_HYDRA.lastDeployAt);
    expect(time).toHaveAttribute(
      'title',
      dataHora(new Date(BOARD_HYDRA.lastDeployAt!), new Date(GENERATED_AT)),
    );
  });

  it('divergência nomeia os serviços no resumo e na frase', () => {
    const { card, field } = open(BOARD_HYDRA);

    expect(field('Serviços')).toHaveTextContent('2/3 · batch diverge');
    expect(card.getByText(/não combina com/)).toHaveTextContent(
      'O serviço batch está em main e não combina com feat/AC-88-recorrencia.',
    );
  });

  it('ticket das branches diferente do ambiente: uma linha curta, mesmo sem a validação', () => {
    const { card } = open({
      ...BOARD_HYDRA,
      consistency: null,
      ticketNotice: { kind: 'other', tickets: [{ key: 'AC-91', services: ['batch'] }] },
    });

    expect(card.getByText(/outro ticket/)).toHaveTextContent('Serviço em outro ticket: AC-91.');
  });

  it('sem aviso de ticket, nenhuma linha', () => {
    const { card } = open(BOARD_HYDRA);
    expect(card.queryByText(/outros? tickets?|tickets diferentes/)).not.toBeInTheDocument();
  });

  it('validação desligada não mostra o resumo nem a frase', () => {
    const { card, field } = open({ ...BOARD_HYDRA, consistency: null });

    expect(field('Serviços')).toBeNull();
    expect(card.queryByText(/combina/)).not.toBeInTheDocument();
  });

  it('o link do nome leva ao ambiente e mantém o destaque do endereço', async () => {
    const { card } = open(BOARD_VEGA, { entry: '/p/atlas?destaque=livre' });
    const link = card.getByRole('link', { name: 'Vega' });

    expect(link).toHaveAttribute('href', '/p/atlas/ambientes/vega?destaque=livre');
    // A área clicável é o card inteiro, e o link sozinho já tem 44px de altura.
    expect(link).toHaveClass('card-link', 'min-h-11');

    await userEvent.click(link);
    expect(screen.getByTestId('address')).toHaveTextContent(
      '/p/atlas/ambientes/vega?destaque=livre',
    );
  });

  it('botão em actions não abre o modal', async () => {
    const onClick = vi.fn();
    const { card } = open(BOARD_VEGA, {
      actions: (
        <button type="button" onClick={onClick}>
          Reservar ambiente
        </button>
      ),
    });
    const button = card.getByRole('button', { name: 'Reservar ambiente' });

    await userEvent.click(button);

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByTestId('address')).toHaveTextContent(/^\/p\/atlas$/);
    // Fica acima da área esticada do link.
    expect(button.parentElement).toHaveClass('card-action');
  });
});
