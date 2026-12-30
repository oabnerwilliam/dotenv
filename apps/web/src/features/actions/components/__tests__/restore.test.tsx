// "Restaurar" no modal do ambiente: o serviço editado à mão volta ao deploy detectado.
import type { EnvironmentView, RestoreServiceInput } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BOARD_HYDRA,
  boardBackend,
  GENERATED_AT,
  SERVICE_SERVER,
  SERVICE_UI,
} from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

const RESTORE_URL =
  'http://localhost:3333/projects/:project/environments/:env/services/:service/restore';
const DETECTED_AT = '2026-11-29T11:55:00.000Z';
const LONG = 'feat/AC-1301-frete-gratis-para-pedidos-acima-de-cem-reais-em-todo-o-pais';

// Hydra com `server` em manual e um deploy detectado diferente; `ui` no automático.
const HYDRA: EnvironmentView = {
  ...BOARD_HYDRA,
  services: BOARD_HYDRA.services.map((service) => {
    if (service.serviceId === SERVICE_SERVER) {
      return {
        ...service,
        detected: { branch: LONG, deployedAt: DETECTED_AT, origin: 'pipeline' as const },
      };
    }
    if (service.serviceId === SERVICE_UI) {
      return {
        ...service,
        origin: 'code' as const,
        detected: {
          branch: service.branch ?? '',
          deployedAt: service.deployedAt ?? DETECTED_AT,
          origin: 'code' as const,
        },
      };
    }
    return service;
  }),
};

const RESTORED: EnvironmentView = {
  ...HYDRA,
  version: HYDRA.version + 1,
  services: HYDRA.services.map((service) =>
    service.serviceId === SERVICE_SERVER
      ? { ...service, branch: LONG, deployedAt: DETECTED_AT, origin: 'pipeline' as const }
      : service,
  ),
};

function restoreBackend() {
  const board = boardBackend([HYDRA]);
  const calls: { service: string; body: RestoreServiceInput }[] = [];
  let failure: { status: number; body: object } | null = null;
  let gate: Promise<void> | null = null;
  server.use(
    http.post(RESTORE_URL, async ({ params, request }) => {
      calls.push({
        service: String(params.service),
        body: (await request.json()) as RestoreServiceInput,
      });
      await gate;
      if (failure) return HttpResponse.json(failure.body, { status: failure.status });
      board.set([RESTORED]);
      return HttpResponse.json(RESTORED);
    }),
  );
  return {
    calls,
    fail(next: typeof failure) {
      failure = next;
    },
    hold() {
      let release = () => {};
      gate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        gate = null;
        release();
      };
    },
  };
}

function open() {
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  return renderApp('/p/atlas/ambientes/hydra');
}

const restoreButton = () => screen.findByRole('button', { name: 'Restaurar a branch de server' });
const rowOf = async (name: string) =>
  (await screen.findByRole('rowheader', { name })).closest('tr') as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(GENERATED_AT));
});
afterEach(() => {
  vi.useRealTimers();
  act(() => void 0);
});

describe('deploy detectado no modal do ambiente', () => {
  it('mostra o detectado só no serviço manual que diverge, com a fonte e a hora', async () => {
    restoreBackend();
    open();

    const server = within(await rowOf('server'));
    expect(server.getByText(/^Detectado/)).toBeInTheDocument();
    expect(server.getByText(LONG)).toBeInTheDocument();
    expect(server.getByText('Pipeline')).toBeInTheDocument();
    expect(server.getByText('há 5 min')).toBeInTheDocument();
    // `ui` segue os deploys (automático): nada a restaurar. `batch` não tem detectado.
    expect(within(await rowOf('ui')).queryByText(/^Detectado/)).toBeNull();
    expect(within(await rowOf('ui')).getByText('Código')).toBeInTheDocument();
    expect(within(await rowOf('batch')).queryByText(/^Detectado/)).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Restaurar/ })).toHaveLength(1);
  });

  it('Restaurar envia a versão vista, troca a linha e devolve o foco à linha do serviço', async () => {
    const api = restoreBackend();
    const app = open();

    await app.user.click(await restoreButton());

    await waitFor(() =>
      expect(api.calls).toEqual([{ service: SERVICE_SERVER, body: { version: HYDRA.version } }]),
    );
    const server = within(await rowOf('server'));
    await waitFor(() => expect(server.queryByText(/^Detectado/)).toBeNull());
    expect(server.getByText('Pipeline')).toBeInTheDocument();
    expect(server.queryByText('Manual')).toBeNull();
    await waitFor(() => expect(screen.getByRole('rowheader', { name: 'server' })).toHaveFocus());
  });

  it('enquanto envia, o botão fica desativado e o clique duplo manda um pedido só', async () => {
    const api = restoreBackend();
    const release = api.hold();
    const app = open();

    await app.user.dblClick(await restoreButton());

    const button = await restoreButton();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveTextContent('Restaurando…');
    release();
    await waitFor(() => expect(api.calls).toHaveLength(1));
  });

  it('o ambiente mudou por fora: avisa e o botão volta a valer', async () => {
    const api = restoreBackend();
    api.fail({ status: 409, body: { code: 'STATE_CHANGED', message: 'O ambiente mudou.' } });
    const app = open();

    await app.user.click(await restoreButton());

    expect(await screen.findByText('O ambiente mudou enquanto você decidia.')).toBeInTheDocument();
    expect(await restoreButton()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('falha do servidor aparece na linha, e dá para tentar de novo', async () => {
    const api = restoreBackend();
    api.fail({ status: 500, body: { code: 'INTERNAL', message: 'Erro interno.' } });
    const app = open();

    await app.user.click(await restoreButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível restaurar');
    api.fail(null);
    await app.user.click(await restoreButton());
    await waitFor(() => expect(api.calls).toHaveLength(2));
  });

  it('funciona só com o teclado', async () => {
    const api = restoreBackend();
    const app = open();
    (await restoreButton()).focus();

    await app.user.keyboard('{Enter}');

    await waitFor(() => expect(api.calls).toHaveLength(1));
  });
});
