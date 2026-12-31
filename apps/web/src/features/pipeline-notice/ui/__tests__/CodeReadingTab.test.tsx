import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { NOTICE_URL, noticeBackend, READING, READING_OFF } from '../../../../test/pipelineNotice';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

async function openPage(role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/leituras');
  await screen.findByRole('heading', { level: 1, name: 'Leituras das conexões' });
  return app;
}

const panel = () => screen.findByRole('tabpanel', { name: 'Código' });

describe('aba Código das leituras das conexões', () => {
  afterEach(() => vi.restoreAllMocks());

  // Na subpágina própria, o painel mostra o carregando e a falha da consulta (antes ficavam com o
  // painel do aviso, na mesma página).
  it('carregando mostra o esqueleto, com o título da subpágina', async () => {
    server.use(http.get(NOTICE_URL, () => new Promise<never>(() => {})));
    await openPage();

    const loading = within(await panel())
      .getAllByRole('status')
      .find((status) => status.getAttribute('aria-busy') === 'true');
    expect(loading).toHaveTextContent('Carregando leituras do código');
  });

  it('falha sem dados oferece tentar de novo', async () => {
    server.use(
      http.get(NOTICE_URL, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    await openPage();

    const banner = await within(await panel()).findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível carregar as leituras do código');
    expect(within(banner).getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('sem conexão com leitura: explica o que fazer e não oferece o botão', async () => {
    noticeBackend({ reading: READING_OFF });
    await openPage();

    const area = within(await panel());
    expect(area.getByText(/ainda não lê os deploys/)).toBeInTheDocument();
    expect(area.getByRole('link', { name: 'Configurações > Projeto' })).toHaveAttribute(
      'href',
      '/p/atlas/configuracoes/projeto',
    );
    expect(area.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument();
  });

  it('nenhum serviço com repositório: leva a Configurações > Serviços', async () => {
    noticeBackend({ reading: { ...READING, services: [] } });
    await openPage();

    const area = within(await panel());
    expect(
      area.getByText(/Nenhum serviço do projeto tem repositório informado/),
    ).toBeInTheDocument();
    expect(area.getByRole('link', { name: 'Configurações > Serviços' })).toHaveAttribute(
      'href',
      '/p/atlas/configuracoes/servicos',
    );
  });

  it('cada serviço diz, em texto, se foi lido, se falhou (e por quê) ou se espera a primeira leitura', async () => {
    noticeBackend({ reading: READING });
    await openPage();

    const items = within(await panel()).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]!).getByText('acme/atlas-server')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Lido')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Falhou')).toBeInTheDocument();
    expect(
      within(items[1]!).getByText('A plataforma atingiu o limite de requisições.'),
    ).toBeInTheDocument();
    expect(within(items[2]!).getByText('Aguardando a primeira leitura')).toBeInTheDocument();
  });

  it('admin atualiza agora: o botão trava durante o pedido, e a tela mostra o novo estado', async () => {
    const backend = noticeBackend({ reading: READING });
    backend.refresh.next = {
      available: true,
      services: READING.services.map((service) => ({
        ...service,
        status: 'ok',
        reason: null,
        readAt: '2026-12-06T12:00:00.000Z',
      })),
    };
    const { user } = await openPage();

    const button = within(await panel()).getByRole('button', { name: 'Atualizar agora' });
    await user.dblClick(button);

    await waitFor(() =>
      expect(
        within(screen.getByRole('tabpanel', { name: 'Código' })).getAllByText('Lido'),
      ).toHaveLength(3),
    );
    // Clique duplo: um pedido só.
    expect(backend.calls.refresh).toBe(1);
    expect(within(await panel()).getByText('Leitura atualizada.')).toBeInTheDocument();
  });

  it('falha ao atualizar: avisa com a mensagem da API e libera o botão', async () => {
    const backend = noticeBackend({ reading: READING });
    backend.refresh.fail = true;
    const { user } = await openPage();

    await user.click(within(await panel()).getByRole('button', { name: 'Atualizar agora' }));

    expect(await screen.findByText('Não foi possível atualizar agora.')).toBeInTheDocument();
    expect(within(await panel()).getByRole('button', { name: 'Atualizar agora' })).toBeEnabled();
  });

  it('diz o que a regra do merge liberou', async () => {
    const backend = noticeBackend({ reading: READING });
    backend.refresh.released = ['hom-01', 'hom-02'];
    const { user } = await openPage();

    await user.click(within(await panel()).getByRole('button', { name: 'Atualizar agora' }));

    const line = (
      await within(await panel()).findByText('Leitura atualizada.', { exact: false })
    ).closest('[role="status"]');
    expect(line).toHaveTextContent('Leitura atualizada. hom-01 e hom-02 liberados.');
    expect(within(await panel()).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('avisa quando os PRs não foram conferidos', async () => {
    const backend = noticeBackend({ reading: READING });
    backend.refresh.failed = ['merge'];
    const { user } = await openPage();

    await user.click(within(await panel()).getByRole('button', { name: 'Atualizar agora' }));

    expect(await within(await panel()).findByRole('alert')).toHaveTextContent(
      'Não foi possível conferir os PRs mesclados. Na dúvida, nada é liberado.',
    );
  });

  it('membro vê o estado, mas não o botão', async () => {
    noticeBackend({ reading: READING });
    await openPage('member');

    const area = within(await panel());
    expect(area.getAllByRole('listitem')).toHaveLength(3);
    expect(area.queryByRole('button', { name: 'Atualizar agora' })).not.toBeInTheDocument();
    expect(area.getByText(/Só administradores atualizam/)).toBeInTheDocument();
  });
});

describe('"Atualizar agora": prazo', () => {
  afterEach(() => vi.restoreAllMocks());

  // O servidor lê a plataforma por até 90 s antes de responder: os 30 s padrão cortariam a espera.
  it('espera 100 s', async () => {
    noticeBackend({ reading: READING });
    const { user } = await openPage();
    const button = await within(await panel()).findByRole('button', { name: 'Atualizar agora' });
    const timers = vi.spyOn(globalThis, 'setTimeout');

    await user.click(button);
    await within(await panel()).findByText('Leitura atualizada.');

    expect(timers).toHaveBeenCalledWith(expect.any(Function), 100_000);
  });
});
