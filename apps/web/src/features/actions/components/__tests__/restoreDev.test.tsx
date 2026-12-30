// "Restaurar" o Dev no modal do ambiente: o Dev editado à mão volta ao responsável do ticket.
import type { EnvironmentView, RestoreDevInput } from '@env/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { BOARD_HYDRA, boardBackend } from '../../../../test/board';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

const RESTORE_URL = 'http://localhost:3333/projects/:project/environments/:env/dev/restore';

// Hydra com o Dev trocado à mão; o responsável do ticket é outro.
const HYDRA: EnvironmentView = {
  ...BOARD_HYDRA,
  dev: { name: 'Bia Lima', origin: 'manual' },
  devDetected: 'Alex Souza',
};
const RESTORED: EnvironmentView = {
  ...HYDRA,
  version: HYDRA.version + 1,
  dev: { name: 'Alex Souza', origin: 'tracker' },
};

function backend(current: EnvironmentView = HYDRA) {
  const board = boardBackend([current]);
  const calls: RestoreDevInput[] = [];
  server.use(
    http.post(RESTORE_URL, async ({ request }) => {
      calls.push((await request.json()) as RestoreDevInput);
      board.set([RESTORED]);
      return HttpResponse.json(RESTORED);
    }),
  );
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  return { calls, app: renderApp('/p/atlas/ambientes/hydra') };
}

const restoreButton = () => screen.findByRole('button', { name: 'Restaurar o Dev do ticket' });

afterEach(() => act(() => void 0));

describe('Dev detectado no modal do ambiente', () => {
  it('mostra o responsável do ticket quando o Dev manual difere dele', async () => {
    backend();

    expect(await screen.findByText('Responsável do ticket')).toBeInTheDocument();
    expect(screen.getAllByText('Alex Souza').length).toBeGreaterThan(0);
    expect(screen.getByText('Tarefas')).toBeInTheDocument();
    expect(await restoreButton()).toBeInTheDocument();
  });

  it('não mostra nada quando o Dev já segue o ticket ou não há detectado', async () => {
    backend({ ...HYDRA, dev: { name: 'Alex Souza', origin: 'tracker' } });
    await screen.findByRole('dialog', { name: 'Ambiente Hydra' });
    expect(screen.queryByText('Responsável do ticket')).not.toBeInTheDocument();
  });

  it('sem detectado, não oferece Restaurar', async () => {
    backend({ ...HYDRA, devDetected: null });
    await screen.findByRole('dialog', { name: 'Ambiente Hydra' });
    expect(screen.queryByText('Responsável do ticket')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restaurar o Dev do ticket' })).toBeNull();
  });

  it('Restaurar envia a versão vista, troca o Dev e devolve o foco ao nome dele', async () => {
    const { calls, app } = backend();

    await app.user.click(await restoreButton());

    await waitFor(() => expect(calls).toEqual([{ version: HYDRA.version }]));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Restaurar o Dev do ticket' })).toBeNull(),
    );
    expect(screen.queryByText('Responsável do ticket')).not.toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-person="Dev"]')).toHaveFocus());
  });
});
