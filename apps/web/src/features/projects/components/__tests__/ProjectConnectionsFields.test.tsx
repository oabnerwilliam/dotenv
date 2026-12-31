import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { connectionsBackend, TAREFAS } from '../../../../test/connections';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import {
  CODE_CONNECTION,
  PROJECT_CONNECTIONS_URL,
  settingsBackend,
} from '../../../../test/settings';

async function openPanel(role: 'admin' | 'member' = 'admin', connections = connectionsBackend()) {
  const backend = settingsBackend();
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/projeto');
  const region = await screen.findByRole('region', { name: 'Projeto' });
  const panel = within(region);
  const code = await panel.findByRole('combobox', { name: 'Conexão de código' });
  const tracker = panel.getByRole('combobox', { name: 'Conexão de tarefas' });
  return { ...app, backend, connections, panel, code, tracker };
}

describe('Projeto: conexões', () => {
  it('mostra a conexão de código escolhida e "Nenhuma" nas tarefas, com o nome da plataforma', async () => {
    const app = await openPanel();

    await waitFor(() => expect(app.code).toHaveTextContent('Código da Acme'));
    expect(app.tracker).toHaveTextContent('Nenhuma');
    expect(app.panel.getByRole('link', { name: 'Gerenciar conexões' })).toHaveAttribute(
      'href',
      '/equipe/conexoes',
    );
  });

  it('cada lista traz só as conexões do tipo certo, com a plataforma', async () => {
    const app = await openPanel();

    await app.user.click(app.tracker);
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(options).toEqual(['Nenhuma', 'Tarefas do Atlas (Plataforma B)']);
  });

  it('admin escolhe e grava as duas escolhas juntas', async () => {
    let received: unknown;
    const app = await openPanel();
    server.use(
      http.put(PROJECT_CONNECTIONS_URL, async ({ request }) => {
        received = await request.json();
        // O servidor guarda a escolha: a releitura que a tela faz depois a devolve.
        const saved = {
          code: CODE_CONNECTION,
          tracker: {
            id: TAREFAS.id,
            name: TAREFAS.name,
            provider: TAREFAS.provider,
            providerName: TAREFAS.providerName,
          },
        };
        app.backend.set({ connections: saved });
        return HttpResponse.json(saved);
      }),
    );

    await app.user.click(app.tracker);
    await app.user.click(await screen.findByRole('option', { name: /Tarefas do Atlas/ }));

    await waitFor(() =>
      expect(app.panel.getByRole('status')).toHaveTextContent('Conexões salvas.'),
    );
    expect(received).toEqual({ codeConnectionId: 'c1', trackerConnectionId: 'c2' });
    expect(app.tracker).toHaveTextContent('Tarefas do Atlas');
  });

  it('mostra o erro da API sem trocar a escolha', async () => {
    const app = await openPanel();
    server.use(
      http.put(PROJECT_CONNECTIONS_URL, () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Conexão não encontrada.' },
          { status: 404 },
        ),
      ),
    );

    await app.user.click(app.tracker);
    await app.user.click(await screen.findByRole('option', { name: /Tarefas do Atlas/ }));

    const banner = await app.panel.findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível salvar as conexões');
    expect(banner).toHaveTextContent('Conexão não encontrada.');
    expect(app.tracker).toHaveTextContent('Nenhuma');
  });

  it('membro vê as escolhas sem poder trocá-las', async () => {
    const app = await openPanel('member');

    expect(app.code).toBeDisabled();
    expect(app.tracker).toBeDisabled();
    expect(app.panel.getByText(/Só admins escolhem/)).toBeInTheDocument();
  });

  it('sem conexões cadastradas, diz isso e leva à tela de conexões', async () => {
    const app = await openPanel('admin', connectionsBackend([]));

    await waitFor(() =>
      expect(app.panel.getByText(/Nenhuma conexão cadastrada na equipe/)).toBeInTheDocument(),
    );
    expect(app.panel.getByRole('link', { name: 'Gerenciar conexões' })).toBeInTheDocument();
  });
});
