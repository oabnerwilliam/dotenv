import type { RepositoryList } from '@env/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import {
  HAS_TOKEN,
  identityOn,
  IDENTITY_OFF,
  noticeBackend,
  PROJECT_ID,
  REPOSITORY_NEW,
  REPOSITORY_USED,
} from '../../../../test/pipelineNotice';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { PROJECT_CONNECTIONS_URL, REPOSITORIES, REPOSITORIES_URL } from '../../../../test/settings';

async function openPage(role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/deploys');
  await screen.findByRole('heading', { level: 1, name: 'Deploys' });
  return app;
}

const panel = () => screen.getByRole('region', { name: 'Deploys' });
const section = async () =>
  within(await within(panel()).findByRole('region', { name: 'Repositórios autorizados' }));

describe('Repositórios autorizados', () => {
  it('sem nenhum: explica, mostra o identificador do projeto e o formulário', async () => {
    noticeBackend({ token: HAS_TOKEN, identity: identityOn() });
    await openPage();

    const area = await section();
    expect(area.getByText(/Avisos sem token/)).toBeInTheDocument();
    expect(area.getByText(PROJECT_ID)).toBeInTheDocument();
    expect(area.getByText(/Nenhum repositório autorizado/)).toBeInTheDocument();
    expect(area.getByRole('textbox', { name: 'Repositório' })).toBeEnabled();
    expect(area.getByRole('button', { name: 'Autorizar repositório' })).toBeEnabled();
    // Com uma plataforma só, não há o que escolher.
    expect(area.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('lista os repositórios, com o estado dito em texto', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_NEW, REPOSITORY_USED]) });
    await openPage();

    const area = await section();
    const items = area.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('Acme/Atlas-API')).toBeInTheDocument();
    expect(within(items[0]!).getByText('Aguardando o primeiro aviso')).toBeInTheDocument();
    expect(within(items[0]!).getByText('ainda não usado')).toBeInTheDocument();
    expect(within(items[1]!).getByText('Confirmado')).toBeInTheDocument();
    expect(within(items[1]!).getByText(/usado há/)).toBeInTheDocument();
  });

  it('o admin autoriza um repositório: ele aparece e o campo esvazia', async () => {
    const backend = noticeBackend({ identity: identityOn() });
    const { user } = await openPage();
    const area = await section();

    await user.type(area.getByRole('textbox', { name: 'Repositório' }), 'Acme/Atlas-API');
    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));

    expect(await area.findByText('Aguardando o primeiro aviso')).toBeInTheDocument();
    expect(area.getByText('Acme/Atlas-API')).toBeInTheDocument();
    expect(backend.calls.addBodies).toEqual([{ provider: 'a', name: 'Acme/Atlas-API' }]);
    expect(area.getByRole('textbox', { name: 'Repositório' })).toHaveValue('');
  });

  it('campo vazio: o erro aparece no campo, sem chamar a API', async () => {
    const backend = noticeBackend({ identity: identityOn() });
    const { user } = await openPage();
    const area = await section();

    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));

    const field = area.getByRole('textbox', { name: 'Repositório' });
    expect(await area.findByText('Informe o repositório.')).toBeInTheDocument();
    expect(field).toBeInvalid();
    expect(field).toHaveFocus();
    expect(backend.calls.add).toBe(0);
  });

  it('o erro do servidor aparece no campo, em português', async () => {
    const backend = noticeBackend({ identity: identityOn([REPOSITORY_NEW]) });
    const message = 'Este repositório já está autorizado neste projeto.';
    backend.addFailure.current = {
      status: 409,
      body: { code: 'CONFLICT', message, fields: { name: message } },
    };
    const { user } = await openPage();
    const area = await section();

    await user.type(area.getByRole('textbox', { name: 'Repositório' }), 'acme/atlas-api');
    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));

    expect(await area.findByText(message)).toBeInTheDocument();
    expect(area.getByRole('textbox', { name: 'Repositório' })).toBeInvalid();
    // O que foi digitado fica, para a pessoa corrigir.
    expect(area.getByRole('textbox', { name: 'Repositório' })).toHaveValue('acme/atlas-api');
  });

  it('clique duplo em "Autorizar repositório" envia um pedido só', async () => {
    const backend = noticeBackend({ identity: identityOn() });
    const { user } = await openPage();
    const area = await section();

    await user.type(area.getByRole('textbox', { name: 'Repositório' }), 'Acme/Atlas-API');
    await user.dblClick(area.getByRole('button', { name: 'Autorizar repositório' }));

    await area.findByText('Aguardando o primeiro aviso');
    expect(backend.calls.add).toBe(1);
  });

  it('com mais de uma plataforma, o formulário deixa escolher', async () => {
    noticeBackend({
      identity: identityOn(
        [],
        [
          { id: 'a', label: 'Plataforma A' },
          { id: 'b', label: 'Plataforma B' },
        ],
      ),
    });
    await openPage();

    const area = await section();
    expect(area.getByRole('combobox', { name: 'Plataforma' })).toBeInTheDocument();
  });

  describe('remover', () => {
    it('pede confirmação e só então chama a API', async () => {
      const backend = noticeBackend({ identity: identityOn([REPOSITORY_NEW, REPOSITORY_USED]) });
      const { user } = await openPage();
      const area = await section();

      await user.click(area.getByRole('button', { name: 'Remover Acme/Atlas-API' }));

      const dialog = await screen.findByRole('dialog', { name: 'Remover o repositório?' });
      expect(backend.calls.remove).toBe(0);
      expect(
        within(dialog).getByText(/deixa de poder avisar o projeto, na hora/),
      ).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Remover repositório' }));

      await screen.findByRole('heading', { level: 1, name: 'Deploys' });
      expect(await area.findAllByRole('listitem')).toHaveLength(1);
      expect(area.queryByText('Acme/Atlas-API')).not.toBeInTheDocument();
      expect(backend.calls.removedIds).toEqual(['r1']);
      // O botão sumiu com a linha: o foco vai ao título da seção.
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Repositórios autorizados' })).toHaveFocus(),
      );
    });

    it('cancelar não envia nada e devolve o foco ao botão', async () => {
      const backend = noticeBackend({ identity: identityOn([REPOSITORY_NEW]) });
      const { user } = await openPage();
      const area = await section();
      const open = area.getByRole('button', { name: 'Remover Acme/Atlas-API' });

      await user.click(open);
      await user.click(await screen.findByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(open).toHaveFocus();
      expect(backend.calls.remove).toBe(0);
    });
  });

  it('o membro vê a lista e o identificador, sem formulário nem "Remover"', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_NEW]) });
    await openPage('member');

    const area = await section();
    expect(area.getByText('Acme/Atlas-API')).toBeInTheDocument();
    expect(area.getByText(PROJECT_ID)).toBeInTheDocument();
    expect(area.queryByRole('textbox')).not.toBeInTheDocument();
    expect(area.queryByRole('button', { name: /Remover/ })).not.toBeInTheDocument();
    expect(area.getByText(/Só administradores autorizam ou removem/)).toBeInTheDocument();
  });

  it('explica que, depois de Confirmado, o identificador do projeto pode sair do workflow', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_USED]) });
    await openPage('member');

    const area = await section();
    expect(
      area.getByText(/Depois do primeiro aviso, quando o repositório aparece como Confirmado/),
    ).toBeInTheDocument();
    expect(area.getByText(/só neste projeto/)).toBeInTheDocument();
  });

  it('indisponível: só o aviso, sem lista nem formulário', async () => {
    noticeBackend({ identity: IDENTITY_OFF });
    await openPage();

    const area = await section();
    expect(
      area.getByText(/administrador do servidor precisa definir o endereço público/),
    ).toBeInTheDocument();
    expect(area.queryByRole('textbox')).not.toBeInTheDocument();
    expect(area.queryByRole('list')).not.toBeInTheDocument();
    expect(area.queryByText(PROJECT_ID)).not.toBeInTheDocument();
    expect(area.queryByText(/pode sair do workflow/)).not.toBeInTheDocument();
  });

  it('copia o identificador do projeto e avisa', async () => {
    noticeBackend({ identity: identityOn() });
    const { user } = await openPage();
    const area = await section();

    await user.click(area.getByRole('button', { name: 'Copiar identificador' }));

    expect(await navigator.clipboard.readText()).toBe(PROJECT_ID);
    expect(await area.findByText('Copiado.')).toBeInTheDocument();
  });

  it('nenhum texto de marca na seção', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_NEW, REPOSITORY_USED]) });
    await openPage();

    await section();
    const region = within(panel()).getByRole('region', { name: 'Repositórios autorizados' });
    // A varredura de neutralidade proíbe o nome das marcas até aqui; o padrão as parte em pedaços.
    expect(region.textContent).not.toMatch(/git(hub|lab)|bit(bucket)|az(ure)/i);
  });
});

describe('Escolher da conexão', () => {
  /**
   * A conexão de código do projeto (`null` em `provider`: nenhuma), como ela está na equipe e o que
   * a lista de repositórios dela responde. `baseUrl` preenchido é uma instalação própria.
   */
  function codeConnection({
    provider = 'a',
    baseUrl = null,
    list = REPOSITORIES,
  }: { provider?: string | null; baseUrl?: string | null; list?: RepositoryList | null } = {}) {
    const reads = { project: 0, team: 0, repositories: 0 };
    const ref = { id: 'c1', name: 'Código da Acme', provider, providerName: 'Plataforma A' };
    server.use(
      http.get(PROJECT_CONNECTIONS_URL, () => {
        reads.project += 1;
        return HttpResponse.json({ code: provider ? ref : null, tracker: null });
      }),
      http.get('http://localhost:3333/connections', () => {
        reads.team += 1;
        return HttpResponse.json([
          { ...ref, kind: 'code', baseUrl, state: 'ok', lastCheckedAt: null },
        ]);
      }),
      http.get(REPOSITORIES_URL, () => {
        reads.repositories += 1;
        return list
          ? HttpResponse.json(list)
          : HttpResponse.json(
              { code: 'CONFLICT', message: 'A plataforma atingiu o limite de requisições.' },
              { status: 409 },
            );
      }),
    );
    return reads;
  }

  type Area = Awaited<ReturnType<typeof section>>;
  const picker = (area: Area) => area.findByRole('combobox', { name: 'Escolher da conexão' });
  const noPicker = (area: Area) =>
    expect(area.queryByRole('combobox', { name: 'Escolher da conexão' })).not.toBeInTheDocument();
  const nameField = (area: Area) => area.getByRole('textbox', { name: 'Repositório' });
  /** Espera as buscas saírem e terminarem: antes disso, "não aparece" não prova nada. */
  const settled = (app: Awaited<ReturnType<typeof openPage>>, started: () => boolean) =>
    waitFor(() => {
      expect(started()).toBe(true);
      expect(app.client.isFetching()).toBe(0);
    });
  const TWO_PLATFORMS = [
    { id: 'a', label: 'Plataforma A' },
    { id: 'b', label: 'Plataforma B' },
  ];

  async function choosePlatform(
    user: Awaited<ReturnType<typeof openPage>>['user'],
    area: Area,
    name: string,
  ) {
    await user.click(area.getByRole('combobox', { name: 'Plataforma' }));
    await user.click(await screen.findByRole('option', { name }));
  }

  it('escolher um repositório preenche o campo, sem autorizar sozinho', async () => {
    const backend = noticeBackend({ identity: identityOn() });
    codeConnection();
    const { user } = await openPage();
    const area = await section();

    await user.click(await picker(area));
    await user.click(await screen.findByRole('option', { name: 'acme/atlas-server' }));

    expect(nameField(area)).toHaveValue('acme/atlas-server');
    expect(backend.calls.add).toBe(0);

    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));
    await area.findByText('Aguardando o primeiro aviso');
    expect(backend.calls.addBodies).toEqual([{ provider: 'a', name: 'acme/atlas-server' }]);
  });

  it('escolher apaga o erro que o campo mostrava', async () => {
    noticeBackend({ identity: identityOn() });
    codeConnection();
    const { user } = await openPage();
    const area = await section();
    const list = await picker(area);

    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));
    await area.findByText('Informe o repositório.');
    await user.click(list);
    await user.click(await screen.findByRole('option', { name: 'acme/atlas-ui' }));

    expect(area.queryByText('Informe o repositório.')).not.toBeInTheDocument();
    expect(nameField(area)).toBeValid();
  });

  it('não oferece o que já está autorizado, sem diferenciar maiúsculas', async () => {
    // `REPOSITORY_USED` é 'Acme/Atlas-UI'; a conexão o chama de 'acme/atlas-ui'.
    noticeBackend({ identity: identityOn([REPOSITORY_USED]) });
    codeConnection();
    const { user } = await openPage();
    const area = await section();

    await user.click(await picker(area));

    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'acme/atlas-server',
      'acme/atlas-batch',
    ]);
  });

  it('só aparece quando a conexão é da plataforma escolhida', async () => {
    noticeBackend({ identity: identityOn([], TWO_PLATFORMS) });
    codeConnection({ provider: 'b' });
    const { user } = await openPage();
    const area = await section();

    await choosePlatform(user, area, 'Plataforma B');
    expect(await picker(area)).toBeInTheDocument();

    await choosePlatform(user, area, 'Plataforma A');
    noPicker(area);
  });

  it('o mesmo nome autorizado em outra plataforma continua sendo oferecido', async () => {
    // `REPOSITORY_USED` é 'Acme/Atlas-UI' na plataforma `a`; a conexão é da `b`.
    noticeBackend({ identity: identityOn([REPOSITORY_USED], TWO_PLATFORMS) });
    codeConnection({ provider: 'b' });
    const { user } = await openPage();
    const area = await section();

    await choosePlatform(user, area, 'Plataforma B');
    await user.click(await picker(area));

    expect(await screen.findAllByRole('option')).toHaveLength(3);
  });

  it('sem conexão de código, não aparece', async () => {
    noticeBackend({ identity: identityOn() });
    const reads = codeConnection({ provider: null });
    const app = await openPage();
    const area = await section();

    await settled(app, () => reads.project > 0);
    noPicker(area);
    expect(reads.repositories).toBe(0);
  });

  it('conexão de instalação própria: não aparece, porque o job de lá não se identifica', async () => {
    noticeBackend({ identity: identityOn() });
    const reads = codeConnection({ baseUrl: 'https://code.acme.example' });
    const app = await openPage();
    const area = await section();

    await settled(app, () => reads.team > 0);
    noPicker(area);
    expect(area.queryByRole('note')).not.toBeInTheDocument();
    expect(nameField(area)).toBeEnabled();
    // A lista nem é pedida à instalação da empresa.
    expect(reads.repositories).toBe(0);
  });

  it('sem saber o endereço da conexão, não oferece nada e o campo segue funcionando', async () => {
    noticeBackend({ identity: identityOn() });
    const reads = codeConnection();
    server.use(
      http.get('http://localhost:3333/connections', () => {
        reads.team += 1;
        return HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 });
      }),
    );
    const app = await openPage();
    const area = await section();

    await settled(app, () => reads.team > 0);
    noPicker(area);
    expect(nameField(area)).toBeEnabled();
    expect(reads.repositories).toBe(0);
  });

  it('com tudo já autorizado, não mostra uma lista vazia', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_USED]) });
    const reads = codeConnection({
      list: { repositories: REPOSITORIES.repositories.slice(0, 1), complete: true },
    });
    const app = await openPage();
    const area = await section();

    await settled(app, () => reads.team > 0 && reads.repositories > 0);
    noPicker(area);
  });

  it('escolher não apaga o aviso de que o envio foi recusado', async () => {
    const backend = noticeBackend({ identity: identityOn() });
    const message = 'O projeto já tem 10 repositórios autorizados.';
    backend.addFailure.current = { status: 409, body: { code: 'CONFLICT', message } };
    codeConnection();
    const { user } = await openPage();
    const area = await section();
    const list = await picker(area);

    await user.type(nameField(area), 'acme/outro');
    await user.click(area.getByRole('button', { name: 'Autorizar repositório' }));
    await area.findByText(message);
    await user.click(list);
    await user.click(await screen.findByRole('option', { name: 'acme/atlas-ui' }));

    expect(area.getByText(message)).toBeInTheDocument();
  });

  it('lista que não vem: diz para digitar, e o campo segue funcionando', async () => {
    noticeBackend({ identity: identityOn() });
    codeConnection({ list: null });
    await openPage();
    const area = await section();

    expect(await area.findByRole('note')).toHaveTextContent(
      'Não foi possível ler a lista da conexão agora. Digite o repositório.',
    );
    noPicker(area);
    expect(nameField(area)).toBeEnabled();
  });

  it('lista incompleta: avisa que dá para digitar o que faltar', async () => {
    noticeBackend({ identity: identityOn() });
    codeConnection({ list: { ...REPOSITORIES, complete: false } });
    await openPage();
    const area = await section();

    expect(await area.findByRole('note')).toHaveTextContent(
      'Há mais repositórios do que os listados. Se não achar o seu, digite.',
    );
    expect(await picker(area)).toBeInTheDocument();
  });

  it('o membro não pede a lista', async () => {
    noticeBackend({ identity: identityOn([REPOSITORY_NEW]) });
    const reads = codeConnection();
    const app = await openPage('member');
    const area = await section();

    await area.findByText(/Só administradores autorizam ou removem/);
    await settled(app, () => true);
    noPicker(area);
    expect(reads.repositories).toBe(0);
  });
});
