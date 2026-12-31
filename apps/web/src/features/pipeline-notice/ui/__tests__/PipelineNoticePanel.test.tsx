import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import {
  HAS_TOKEN,
  IDENTITY_OFF,
  identityOn,
  NEW_TOKEN,
  noticeBackend,
  NOTICE_URL,
  OBSERVATIONS,
  SNIPPETS,
} from '../../../../test/pipelineNotice';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';

async function openPage(role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/deploys');
  await screen.findByRole('heading', { level: 1, name: 'Deploys' });
  return app;
}

const panel = () => screen.getByRole('region', { name: 'Deploys' });
const cards = () =>
  within(panel())
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent);
const card = (name: string) => within(within(panel()).getByRole('region', { name }));

describe('página Deploys', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sem token: explica, mostra o endereço, os avisos vazios e o botão de gerar', async () => {
    noticeBackend({ snippets: SNIPPETS });
    await openPage();

    const area = within(panel());
    expect(await area.findByText('https://api.acme.example/ingest/deploys')).toBeInTheDocument();
    expect(area.getByText(/Nenhum token gerado/)).toBeInTheDocument();
    expect(area.getByRole('button', { name: 'Gerar token' })).toBeEnabled();
    expect(area.queryByRole('button', { name: 'Gerar de novo' })).not.toBeInTheDocument();
    expect(await area.findByText(/Nenhum deploy registrado ainda/)).toBeInTheDocument();
    expect(area.getByRole('radio', { name: 'Plataforma A' })).toBeChecked();
  });

  it('com token: só o prefixo, "ainda não usado" e o botão de trocar', async () => {
    noticeBackend({ token: HAS_TOKEN });
    await openPage();

    const area = within(panel());
    expect(await area.findByText('envp_ab12…')).toBeInTheDocument();
    expect(area.getByText(/ainda não usado/)).toBeInTheDocument();
    expect(area.getByRole('button', { name: 'Gerar de novo' })).toBeEnabled();
    expect(area.queryByRole('button', { name: 'Gerar token' })).not.toBeInTheDocument();
  });

  it('lista os avisos, com o texto do pipeline e se casaram ou não', async () => {
    noticeBackend({ token: HAS_TOKEN, observations: OBSERVATIONS });
    await openPage();

    const list = await within(panel()).findByRole('list', { name: 'Deploys recentes' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(list).toBe(items[0]?.closest('ul'));
    expect(within(items[0]!).getByText('feat/ABC-12-frete')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Ambiente ligado')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Serviço ligado')).toBeInTheDocument();
    // O que não casou é dito em texto, não só por cor.
    expect(within(items[1]!).getByText('Ambiente sem correspondência')).toBeInTheDocument();
    expect(within(items[1]!).getByText('hml-2')).toBeInTheDocument();
  });

  it('admin gera o token: o valor aparece inteiro, uma vez, com o foco nele', async () => {
    const backend = noticeBackend();
    const { user } = await openPage();

    await user.click(await within(panel()).findByRole('button', { name: 'Gerar token' }));

    const box = await within(panel()).findByRole('group', { name: 'Token gerado. Copie agora.' });
    expect(within(box).getByText(NEW_TOKEN)).toBeInTheDocument();
    expect(box).toHaveFocus();
    expect(backend.calls.generate).toBe(1);
    // O estado volta do servidor: agora há token, só com o prefixo.
    expect(await within(panel()).findByText('envp_NNNN…')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: 'Gerar de novo' })).toBeInTheDocument();
  });

  it('o token novo não sobrevive à tela: ao reabrir, só o prefixo', async () => {
    noticeBackend();
    const { user, router } = await openPage();
    await user.click(await within(panel()).findByRole('button', { name: 'Gerar token' }));
    await within(panel()).findByText(NEW_TOKEN);

    // Sai da tela e volta.
    await user.click(screen.getAllByRole('link', { name: 'Board' })[0]!);
    await screen.findByRole('heading', { level: 1, name: /Atlas|Board/ });
    await act(() => router.navigate('/p/atlas/configuracoes/deploys'));
    await screen.findByRole('heading', { level: 1, name: 'Deploys' });

    expect(await within(panel()).findByText('envp_NNNN…')).toBeInTheDocument();
    expect(screen.queryByText(NEW_TOKEN)).not.toBeInTheDocument();
  });

  it('clique duplo em "Gerar token" envia um pedido só', async () => {
    const backend = noticeBackend();
    const { user } = await openPage();
    const button = await within(panel()).findByRole('button', { name: 'Gerar token' });

    await user.dblClick(button);
    await within(panel()).findByText(NEW_TOKEN);
    expect(backend.calls.generate).toBe(1);
  });

  it('copiar o token põe o valor na área de transferência e avisa', async () => {
    noticeBackend();
    const { user } = await openPage();
    await user.click(await within(panel()).findByRole('button', { name: 'Gerar token' }));
    await within(panel()).findByText(NEW_TOKEN);

    await user.click(within(panel()).getByRole('button', { name: 'Copiar token' }));
    expect(await navigator.clipboard.readText()).toBe(NEW_TOKEN);
    expect(await within(panel()).findByText('Copiado.')).toBeInTheDocument();
  });

  it('se o navegador não deixa copiar, diz o que fazer', async () => {
    noticeBackend({ token: HAS_TOKEN });
    const { user } = await openPage();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('negado'));

    await user.click(await within(panel()).findByRole('button', { name: 'Copiar trecho' }));
    expect(
      await within(panel()).findByText('Não foi possível copiar. Selecione o texto e copie à mão.'),
    ).toBeInTheDocument();
  });

  describe('trocar o token', () => {
    it('desistir não envia nada e devolve o foco ao botão', async () => {
      const backend = noticeBackend({ token: HAS_TOKEN });
      const { user } = await openPage();
      const open = await within(panel()).findByRole('button', { name: 'Gerar de novo' });

      await user.click(open);
      const dialog = await screen.findByRole('dialog', { name: 'Gerar um novo token?' });
      expect(within(dialog).getByText(/O token atual deixa de valer na hora/)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(backend.calls.generate).toBe(0);
      expect(open).toHaveFocus();
    });

    it('confirmar troca o token, fecha o modal e leva o foco ao valor novo', async () => {
      const backend = noticeBackend({ token: HAS_TOKEN });
      const { user } = await openPage();

      await user.click(await within(panel()).findByRole('button', { name: 'Gerar de novo' }));
      const dialog = await screen.findByRole('dialog', { name: 'Gerar um novo token?' });
      await user.click(within(dialog).getByRole('button', { name: 'Gerar novo token' }));

      const box = await within(panel()).findByRole('group', { name: 'Token gerado. Copie agora.' });
      expect(within(box).getByText(NEW_TOKEN)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await waitFor(() => expect(box).toHaveFocus());
      expect(backend.calls.generate).toBe(1);
      expect(backend.calls.generateBodies).toEqual([{ replace: true }]);
    });

    it('falha ao gerar: o modal fica aberto com o erro e dá para tentar de novo', async () => {
      noticeBackend({ token: HAS_TOKEN });
      server.use(
        http.post(`${NOTICE_URL}/token`, () =>
          HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
        ),
      );
      const { user } = await openPage();

      await user.click(await within(panel()).findByRole('button', { name: 'Gerar de novo' }));
      const dialog = await screen.findByRole('dialog', { name: 'Gerar um novo token?' });
      await user.click(within(dialog).getByRole('button', { name: 'Gerar novo token' }));

      expect(await within(dialog).findByText('Não foi possível gerar o token')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Gerar novo token' })).toBeEnabled();
    });
  });

  it('falha ao gerar o primeiro token: avisa e libera o botão', async () => {
    noticeBackend();
    server.use(
      http.post(`${NOTICE_URL}/token`, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      ),
    );
    const { user } = await openPage();

    const button = await within(panel()).findByRole('button', { name: 'Gerar token' });
    await user.click(button);

    expect(await within(panel()).findByText('Não foi possível gerar o token')).toBeInTheDocument();
    expect(button).toBeEnabled();
    expect(screen.queryByRole('group', { name: 'Token gerado. Copie agora.' })).toBeNull();
  });

  it('o primeiro token é pedido sem trocar: `replace` falso', async () => {
    const backend = noticeBackend();
    const { user } = await openPage();
    await user.click(await within(panel()).findByRole('button', { name: 'Gerar token' }));
    await within(panel()).findByRole('group', { name: 'Token gerado. Copie agora.' });
    expect(backend.calls.generateBodies).toEqual([{ replace: false }]);
  });

  it('outro admin gerou antes: a tela atualiza, avisa e passa a oferecer "Gerar de novo"', async () => {
    const backend = noticeBackend();
    server.use(
      http.post(`${NOTICE_URL}/token`, () => {
        // Entre abrir a tela e clicar, outro admin gerou o token.
        backend.data.token = HAS_TOKEN;
        return HttpResponse.json(
          { code: 'STATE_CHANGED', message: 'Outro administrador já gerou o token.' },
          { status: 409 },
        );
      }),
    );
    const { user } = await openPage();

    await user.click(await within(panel()).findByRole('button', { name: 'Gerar token' }));

    expect(await within(panel()).findByText('Outro administrador já gerou o token.')).toBeVisible();
    expect(await within(panel()).findByRole('button', { name: 'Gerar de novo' })).toBeEnabled();
    expect(within(panel()).queryByRole('button', { name: 'Gerar token' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Token gerado. Copie agora.' })).toBeNull();
  });

  it('três cards, cada um com o que é dele', async () => {
    noticeBackend({ token: HAS_TOKEN, observations: OBSERVATIONS });
    await openPage();
    await within(panel()).findByText('envp_ab12…');

    expect(cards()).toEqual([
      'Deploys recentes',
      'Como o pipeline se identifica',
      'Como configurar o pipeline',
    ]);
    const list = card('Deploys recentes');
    expect(await list.findByRole('list', { name: 'Deploys recentes' })).toBeInTheDocument();
    expect(list.getByText(/Guardamos os/)).toBeInTheDocument();
    const identity = card('Como o pipeline se identifica');
    expect(identity.getByText('https://api.acme.example/ingest/deploys')).toBeInTheDocument();
    expect(identity.getByRole('heading', { level: 3, name: 'Token' })).toBeInTheDocument();
    expect(identity.getByRole('button', { name: 'Gerar de novo' })).toBeInTheDocument();
    expect(identity.getByRole('region', { name: 'Repositórios autorizados' })).toBeInTheDocument();
    const setup = card('Como configurar o pipeline');
    expect(setup.getByRole('button', { name: 'Copiar trecho' })).toBeInTheDocument();
  });

  it('membro vê tudo, mas não gera o token nem autoriza repositório', async () => {
    noticeBackend({ token: HAS_TOKEN, observations: OBSERVATIONS, identity: identityOn() });
    await openPage('member');

    const area = within(panel());
    expect(await area.findByText('envp_ab12…')).toBeInTheDocument();
    expect(
      area.getByText(
        'Só administradores geram o token. Você pode ver o endereço, os deploys e os trechos.',
      ),
    ).toBeInTheDocument();
    expect(area.queryByRole('button', { name: /Gerar|Autorizar/ })).not.toBeInTheDocument();
    expect(cards()).toHaveLength(3);
    expect(await area.findAllByRole('listitem')).toHaveLength(2);
  });

  describe('trechos', () => {
    it('trocar a plataforma troca o trecho, que nunca é o token', async () => {
      noticeBackend({ token: HAS_TOKEN });
      const { user } = await openPage();

      const area = within(panel());
      expect(await area.findByLabelText('Trecho para Plataforma A')).toHaveTextContent('passo-a');
      await user.click(area.getByRole('radio', { name: 'Plataforma B' }));
      expect(area.getByLabelText('Trecho para Plataforma B')).toHaveTextContent('passo-b');
      expect(area.getByLabelText('Trecho para Plataforma B')).toHaveAttribute('tabindex', '0');
    });

    it('o texto de apoio vale para qualquer trecho: o segredo é só dos trechos que usam token', async () => {
      noticeBackend({ token: HAS_TOKEN });
      await openPage();

      const area = within(panel());
      const help = await area.findByText(/Nos trechos que usam token/);
      expect(help).toHaveTextContent('ENV_INGEST_TOKEN');
      expect(help).toHaveTextContent('NOME_DO_AMBIENTE');
      expect(help).toHaveTextContent('o trecho nunca leva o token');
      // Os trechos feitos para avisar sem token não mandam criar segredo nenhum.
      expect(help).toHaveTextContent(/sem token não precisam de segredo/);
    });

    it('"Copiar trecho" copia o trecho mostrado e avisa', async () => {
      noticeBackend({ token: HAS_TOKEN });
      const { user } = await openPage();
      const area = within(panel());

      await user.click(await area.findByRole('radio', { name: 'Plataforma B' }));
      await user.click(area.getByRole('button', { name: 'Copiar trecho' }));
      expect(await navigator.clipboard.readText()).toBe(SNIPPETS[1]!.code);
      expect(await area.findByText('Copiado.')).toBeInTheDocument();
    });

    it('sem trechos, o terceiro card não aparece', async () => {
      noticeBackend({ token: HAS_TOKEN, snippets: [] });
      await openPage();
      expect(await within(panel()).findByText('envp_ab12…')).toBeInTheDocument();
      expect(cards()).toEqual(['Deploys recentes', 'Como o pipeline se identifica']);
    });
  });

  describe('carregando e erro', () => {
    it('mostra o carregando e depois o conteúdo', async () => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      server.use(
        http.get(NOTICE_URL, async () => {
          await gate;
          return HttpResponse.json({
            token: HAS_TOKEN,
            endpoint: 'https://api.acme.example/ingest/deploys',
            reading: { available: false, services: [] },
            snippets: [],
            identity: IDENTITY_OFF,
          });
        }),
      );
      await openPage();

      expect(await within(panel()).findByText('Carregando deploys')).toBeInTheDocument();
      expect(cards()).toEqual([]);
      release();
      expect(await within(panel()).findByText('envp_ab12…')).toBeInTheDocument();
    });

    it('falha ao carregar: faixa com "Tentar de novo", que recarrega', async () => {
      let fail = true;
      server.use(
        http.get(NOTICE_URL, () =>
          fail
            ? HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 })
            : HttpResponse.json({
                token: HAS_TOKEN,
                endpoint: 'https://api.acme.example/ingest/deploys',
                reading: { available: false, services: [] },
                snippets: [],
                identity: IDENTITY_OFF,
              }),
        ),
      );
      const { user } = await openPage();

      expect(
        await within(panel()).findByText('Não foi possível carregar os deploys'),
      ).toBeInTheDocument();
      expect(cards()).toEqual([]);
      fail = false;
      await user.click(within(panel()).getByRole('button', { name: 'Tentar de novo' }));
      expect(await within(panel()).findByText('envp_ab12…')).toBeInTheDocument();
      // A caixa única virou os três cards: o foco que estava no botão vai ao título da página.
      expect(screen.getByRole('heading', { level: 1, name: 'Deploys' })).toHaveFocus();
    });
  });
});

describe('deploys recentes', () => {
  // Estava no teste da leitura do código, quando os dois painéis dividiam a página.
  it('cada linha diz de onde veio', async () => {
    noticeBackend({ token: HAS_TOKEN, observations: OBSERVATIONS });
    await openPage();

    const list = await screen.findByRole('list', { name: 'Deploys recentes' });
    const items = within(list).getAllByRole('listitem');
    expect(within(items[0]!).getByText('Aviso do pipeline')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Lido da plataforma')).toBeInTheDocument();
  });
});
