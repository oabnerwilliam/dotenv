import { ENVIRONMENT_LIMIT, SERVICE_LIMIT, type Environment, type Service } from '@env/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { HYDRA_ENV, settingsBackend, UI } from '../../../../test/settings';

const BASE = 'http://localhost:3333/projects/:project/import';

const created = (name: string, order: number): Service => ({
  id: `novo-${name}`,
  name,
  repositoryExternalId: `acme/${name}`,
  repositoryUrl: `https://git.acme.example/acme/${name}`,
  baseBranch: 'main',
  order,
  version: 0,
});

async function openPanel(
  page: 'ambientes' | 'servicos',
  settings: Parameters<typeof settingsBackend>[0] = {},
) {
  const backend = settingsBackend(settings);
  seedSession();
  meAnswers(MEMBER);
  projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/configuracoes/${page}`);
  await screen.findByRole('button', {
    name: page === 'servicos' ? 'Novo serviço' : 'Novo ambiente',
  });
  return { ...app, backend };
}

const importButton = (panel: string) =>
  within(screen.getByRole('region', { name: panel })).queryByRole('button', {
    name: 'Importar da plataforma',
  });

describe('importar serviços', () => {
  async function openModal(
    settings: Parameters<typeof settingsBackend>[0] = {},
    // Depois do backend de mentira: o último `server.use` vale.
    override: () => void = () => {},
  ) {
    const app = await openPanel('servicos', settings);
    override();
    await app.user.click(importButton('Serviços')!);
    const dialog = await screen.findByRole('dialog', { name: 'Importar serviços da plataforma' });
    return { app, dialog, modal: within(dialog) };
  }

  it('sem conexão de código não há o botão', async () => {
    await openPanel('servicos', { connections: { code: null, tracker: null } });
    expect(importButton('Serviços')).not.toBeInTheDocument();
  });

  it('lista os repositórios sem nada marcado e desativa os que já são serviços', async () => {
    const { modal } = await openModal({ services: [UI] });
    const boxes = await modal.findAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    expect(modal.getByRole('checkbox', { name: /atlas-ui/ })).toBeChecked();
    expect(modal.getByRole('checkbox', { name: /atlas-ui/ })).toBeDisabled();
    expect(modal.getByText('Já é um serviço do projeto')).toBeInTheDocument();
    expect(modal.getByRole('checkbox', { name: /atlas-server/ })).not.toBeChecked();
    expect(modal.getByText('0 de 2 selecionados')).toBeInTheDocument();
    // Nada marcado: o botão não envia, mas continua focável.
    expect(modal.getByRole('button', { name: 'Importar serviços' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('importa só os marcados e fecha com a lista atualizada', async () => {
    let services: Service[] = [UI];
    const sent: unknown[] = [];
    const { app, modal } = await openModal({ services: [UI] }, () =>
      server.use(
        http.get('http://localhost:3333/projects/:project/services', () =>
          HttpResponse.json(services),
        ),
        http.post(`${BASE}/services`, async ({ request }) => {
          sent.push(await request.json());
          services = [...services, created('atlas-server', 1), created('atlas-batch', 2)];
          return HttpResponse.json({ created: services.slice(1), skipped: [] }, { status: 201 });
        }),
      ),
    );
    await app.user.click(await modal.findByRole('checkbox', { name: /atlas-server/ }));
    await app.user.click(modal.getByRole('checkbox', { name: /atlas-batch/ }));
    await app.user.click(modal.getByRole('button', { name: 'Importar 2 serviços' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([{ repositories: ['acme/atlas-server', 'acme/atlas-batch'] }]);
    const list = within(screen.getByRole('region', { name: 'Serviços' })).getByRole('list', {
      name: 'Serviços',
    });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(3));
  });

  it('não envia sem seleção', async () => {
    let calls = 0;
    server.use(
      http.post(`${BASE}/services`, () => {
        calls += 1;
        return HttpResponse.json({ created: [], skipped: [] }, { status: 201 });
      }),
    );
    const { app, modal } = await openModal();
    await app.user.click(await modal.findByRole('button', { name: 'Importar serviços' }));
    expect(calls).toBe(0);
  });

  it('passar do limite desmarca nada sozinho: avisa quantos tirar e não envia', async () => {
    const full = Array.from({ length: SERVICE_LIMIT - 1 }, (_, i) => ({
      ...UI,
      id: `s${i}`,
      name: `s${i}`,
      repositoryExternalId: null,
    }));
    const { app, modal } = await openModal({ services: full });
    await app.user.click(await modal.findByRole('checkbox', { name: /atlas-ui/ }));
    await app.user.click(modal.getByRole('checkbox', { name: /atlas-server/ }));
    expect(modal.getByText(/Desmarque 1\./)).toBeInTheDocument();
    expect(modal.getByRole('button', { name: 'Importar 2 serviços' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('a plataforma não respondeu: mostra o erro e deixa tentar de novo', async () => {
    const { modal } = await openModal({ repositories: null });
    expect(await modal.findByText('Não foi possível ler os repositórios')).toBeInTheDocument();
    expect(modal.getByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
    expect(modal.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('a recusa da API na gravação aparece no modal, que continua aberto', async () => {
    server.use(
      http.post(`${BASE}/services`, () =>
        HttpResponse.json(
          { code: 'VALIDATION', message: 'Um projeto pode ter no máximo 50 serviços.' },
          { status: 400 },
        ),
      ),
    );
    const { app, modal } = await openModal();
    await app.user.click(await modal.findByRole('checkbox', { name: /atlas-ui/ }));
    await app.user.click(modal.getByRole('button', { name: 'Importar 1 serviço' }));
    expect(await modal.findByRole('alert')).toHaveTextContent('no máximo 50 serviços');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('importar ambientes', () => {
  const suggestions = {
    environments: [
      { name: 'homolog', services: ['ui', 'server'], imported: false },
      { name: 'sandbox', services: ['server'], imported: false },
      { name: 'Hydra', services: ['ui'], imported: true },
    ],
    failed: [] as string[],
    ignored: 0,
  };

  async function openModal(
    answer: () => Response = () => HttpResponse.json(suggestions),
    environments: Environment[] = [HYDRA_ENV],
  ) {
    server.use(http.get(`${BASE}/environments`, answer));
    const app = await openPanel('ambientes', { environments });
    await app.user.click(importButton('Ambientes')!);
    const dialog = await screen.findByRole('dialog', { name: 'Importar ambientes da plataforma' });
    return { app, dialog, modal: within(dialog) };
  }

  it('lista os ambientes sem nada marcado e mostra os já cadastrados desativados', async () => {
    const { modal } = await openModal();
    expect(await modal.findByRole('checkbox', { name: /homolog/ })).not.toBeChecked();
    expect(modal.getByRole('checkbox', { name: /Hydra/ })).toBeDisabled();
    expect(modal.getByText(/Já cadastrado/)).toBeInTheDocument();
    expect(modal.getByRole('combobox', { name: 'Tipo de homolog' })).toHaveTextContent('Interno');
    // O já cadastrado não tem tipo para escolher.
    expect(modal.queryByRole('combobox', { name: 'Tipo de Hydra' })).not.toBeInTheDocument();
  });

  it('envia os marcados com o tipo escolhido em cada linha', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(`${BASE}/environments`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ created: [] }, { status: 201 });
      }),
    );
    const { app, modal } = await openModal();
    await app.user.click(await modal.findByRole('checkbox', { name: /homolog/ }));
    await app.user.click(modal.getByRole('checkbox', { name: /sandbox/ }));
    await app.user.click(modal.getByRole('combobox', { name: 'Tipo de sandbox' }));
    await app.user.click(await screen.findByRole('option', { name: 'Externo' }));
    await app.user.click(modal.getByRole('button', { name: 'Importar 2 ambientes' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      items: [
        { name: 'homolog', type: 'internal', pipelineEnvironment: 'homolog' },
        { name: 'sandbox', type: 'external', pipelineEnvironment: 'sandbox' },
      ],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('serviço que não respondeu e nomes ignorados são avisados', async () => {
    const { modal } = await openModal(() =>
      HttpResponse.json({ ...suggestions, failed: ['server'], ignored: 2 }),
    );
    expect(await modal.findByText(/Sem resposta da plataforma para: server/)).toBeInTheDocument();
    expect(modal.getByText(/2 nomes da plataforma não servem/)).toBeInTheDocument();
  });

  it('erro da API vira faixa com a mensagem e "Tentar de novo"', async () => {
    const { modal } = await openModal(() =>
      HttpResponse.json(
        { code: 'CONFLICT', message: 'Nenhum serviço deste projeto tem repositório.' },
        { status: 409 },
      ),
    );
    expect(await modal.findByRole('alert')).toHaveTextContent('Nenhum serviço deste projeto');
    expect(modal.getByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
  });

  it('o limite de ambientes bloqueia o botão de importar', async () => {
    const full = Array.from({ length: ENVIRONMENT_LIMIT }, (_, i) => ({
      ...HYDRA_ENV,
      id: `e${i}`,
      slug: `e${i}`,
      name: `E${i}`,
    }));
    const app = await openPanel('ambientes', { environments: full });
    expect(importButton('Ambientes')).toHaveAttribute('aria-disabled', 'true');
    await app.user.click(importButton('Ambientes')!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('sugestão de ambientes: prazo', () => {
  afterEach(() => vi.restoreAllMocks());

  // A API lê os repositórios em lotes de 3, com até 15 s cada: os 30 s padrão cortariam a resposta
  // parcial de um projeto com vários serviços.
  it('espera 100 s', async () => {
    const { user } = await openPanel('ambientes');
    const timers = vi.spyOn(globalThis, 'setTimeout');

    await user.click(importButton('Ambientes')!);
    await screen.findByRole('dialog', { name: 'Importar ambientes da plataforma' });

    await waitFor(() => expect(timers).toHaveBeenCalledWith(expect.any(Function), 100_000));
  });
});
