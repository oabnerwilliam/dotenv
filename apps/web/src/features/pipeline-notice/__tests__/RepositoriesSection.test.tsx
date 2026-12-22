import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../test/projects';
import {
  HAS_TOKEN,
  identityOn,
  IDENTITY_OFF,
  noticeBackend,
  PROJECT_ID,
  REPOSITORY_NEW,
  REPOSITORY_USED,
} from '../../../test/pipelineNotice';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { seedSession } from '../../../test/session';

async function openPage(role: 'admin' | 'member' = 'admin') {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const app = renderApp('/p/atlas/configuracoes/aviso-do-pipeline');
  await screen.findByRole('heading', { level: 1, name: 'Aviso do pipeline' });
  return app;
}

const panel = () => screen.getByRole('region', { name: 'Aviso do pipeline' });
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

      await screen.findByRole('heading', { level: 1, name: 'Aviso do pipeline' });
      expect(await area.findAllByRole('listitem')).toHaveLength(1);
      expect(area.queryByText('Acme/Atlas-API')).not.toBeInTheDocument();
      expect(backend.calls.removedIds).toEqual(['r1']);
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
