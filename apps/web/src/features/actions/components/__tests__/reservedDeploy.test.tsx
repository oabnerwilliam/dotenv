// O aviso de deploy em ambiente reservado, no modal: "Está em uso" e "Foi engano".
import {
  type DismissDeployNoticeInput,
  type EnvironmentView,
  RESERVED_DEPLOY_NOTICE,
  type UseInput,
} from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_TEMP, boardBackend, GENERATED_AT } from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { DEFAULT_RULES, settingsBackend } from '../../../../test/settings';

const BASE = 'http://localhost:3333/projects/:project/environments/:env';
const DEPLOY = '2026-11-29T10:30:00.000Z';
// O `u1` do `MEMBER` sem ser admin. A reserva do `Temp` é de `u2`.
const PLAIN_MEMBER = { ...MEMBER, role: 'member' } as const;
const NOTICED: EnvironmentView = { ...BOARD_TEMP, reservedDeployAt: DEPLOY };

// Uma API que aceita as duas respostas ao aviso e anota o que recebeu.
function useBackend(environment: EnvironmentView = NOTICED) {
  const board = boardBackend([environment]);
  const used: UseInput[] = [];
  const dismissed: DismissDeployNoticeInput[] = [];
  let failure: { status: number; body: object } | null = null;
  const answer = (saved: EnvironmentView) => {
    if (failure) return HttpResponse.json(failure.body, { status: failure.status });
    board.set([saved]);
    return HttpResponse.json(saved);
  };
  server.use(
    http.post(`${BASE}/use`, async ({ request }) => {
      used.push((await request.json()) as UseInput);
      return answer({ ...environment, status: 'uso', reservation: null, reservedDeployAt: null });
    }),
    http.post(`${BASE}/deploy-notice/dismiss`, async ({ request }) => {
      dismissed.push((await request.json()) as DismissDeployNoticeInput);
      return answer({ ...environment, reservedDeployAt: null });
    }),
  );
  return {
    used,
    dismissed,
    board,
    fail(next: typeof failure) {
      failure = next;
    },
  };
}

function openModal(me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  projectsBackend([ATLAS]);
  settingsBackend({ rules: DEFAULT_RULES });
  return renderApp('/p/atlas/ambientes/temp');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => void 0);
});

const dialog = () => screen.findByRole('dialog', { name: /^Ambiente / });
const dismissButton = () => screen.findByRole('button', { name: 'Foi engano' });
const note = async () => within(await dialog()).queryByText(RESERVED_DEPLOY_NOTICE);

describe('aviso de deploy no modal', () => {
  it.each([
    ['quem reservou', PLAIN_MEMBER, 'u1', true],
    ['o admin', MEMBER, 'u2', true],
    ['outro membro', PLAIN_MEMBER, 'u2', false],
  ])('%s', async (_case, me, reservedBy, buttons) => {
    useBackend({
      ...NOTICED,
      reservation: {
        ...NOTICED.reservation!,
        by: { userId: reservedBy, name: 'Sofia N.', avatarUrl: null },
      },
    });
    openModal(me);

    const modal = within(await dialog());
    expect(await modal.findByText(RESERVED_DEPLOY_NOTICE)).toBeInTheDocument();
    expect(modal.getByText('Deploy em ambiente reservado')).toBeInTheDocument();
    // Os botões dependem de quem é a pessoa: espera o `/me` chegar.
    await modal.findByRole('button', { name: /^(Bloquear|Desbloquear)$/ });
    if (buttons) expect(await modal.findByRole('button', { name: 'Foi engano' })).toBeVisible();
    else expect(modal.queryByRole('button', { name: 'Foi engano' })).toBeNull();
    expect(modal.queryByRole('button', { name: 'Está em uso' }) !== null).toBe(buttons);
  });

  it('sem deploy sem resposta, não há aviso', async () => {
    useBackend(BOARD_TEMP);
    openModal();

    await screen.findByRole('button', { name: /^(Bloquear|Desbloquear)$/ });
    expect(await note()).toBeNull();
  });

  it('"Está em uso" usa o ambiente, e o aviso some', async () => {
    const api = useBackend();
    const app = openModal();

    await app.user.click(await screen.findByRole('button', { name: 'Está em uso' }));

    await waitFor(() =>
      expect(api.used).toEqual([
        { expectedReservationId: NOTICED.reservation?.id, version: NOTICED.version },
      ]),
    );
    await waitFor(async () => expect(await note()).toBeNull());
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
  });

  it('"Foi engano" envia a reserva e o deploy que viu; o aviso some e o foco vai ao "Fechar"', async () => {
    const api = useBackend();
    const app = openModal();

    await app.user.click(await dismissButton());

    await waitFor(() =>
      expect(api.dismissed).toEqual([
        { expectedReservationId: NOTICED.reservation?.id, deployAt: DEPLOY },
      ]),
    );
    await waitFor(async () => expect(await note()).toBeNull());
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(api.used).toHaveLength(0);
  });

  it('clique duplo envia uma vez só', async () => {
    const api = useBackend();
    const app = openModal();

    await app.user.dblClick(await dismissButton());

    await waitFor(() => expect(api.dismissed).toHaveLength(1));
  });

  it('falha: mostra o erro e o botão volta a valer', async () => {
    const api = useBackend();
    api.fail({ status: 500, body: { code: 'INTERNAL', message: 'Algo deu errado.' } });
    const app = openModal();

    await app.user.click(await dismissButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível dispensar o aviso: Algo deu errado.',
    );
    const button = await dismissButton();
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    await app.user.click(button);
    await waitFor(() => expect(api.dismissed).toHaveLength(2));
  });

  it('o ambiente mudou enquanto decidia: atualiza o board e avisa', async () => {
    const api = useBackend();
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = openModal();

    const button = await dismissButton();
    const reads = api.board.slugs.length;
    await app.user.click(button);

    expect(await screen.findByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
    await waitFor(() => expect(api.board.slugs.length).toBeGreaterThan(reads));
    expect(screen.queryByText(/Não foi possível dispensar/)).toBeNull();
  });
});
