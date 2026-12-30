// A liberação automática no painel Regras (fase 2, história 12).
import type { Rules, RulesStatuses } from '@env/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import {
  CODE_CONNECTION,
  DEFAULT_RULES,
  RULES_STATUSES_URL,
  settingsBackend,
  TRACKER_CONNECTION,
} from '../../../../test/settings';

const OK: RulesStatuses = {
  state: 'ok',
  statuses: ['A fazer', 'Concluído', 'Closed'],
  notFound: [],
};

const panel = () => screen.getByRole('region', { name: 'Regras' });

async function open(
  rules: Partial<Rules> = {},
  statuses?: RulesStatuses,
  role: 'admin' | 'member' = 'admin',
) {
  seedSession();
  meAnswers({ ...MEMBER, role });
  projectsBackend([ATLAS]);
  const backend = settingsBackend({
    rules: { ...DEFAULT_RULES, ...rules },
    ...(statuses ? { statuses } : {}),
  });
  const app = renderApp('/p/atlas/configuracoes/regras');
  await screen.findByRole('heading', { level: 1, name: 'Regras' });
  await within(panel()).findByRole('textbox', { name: 'Padrão do código do ticket na branch' });
  const rulesPanel = within(panel());
  return {
    ...app,
    backend,
    byStatus: () =>
      rulesPanel.getByRole('switch', { name: 'Liberar quando o ticket mudar de status' }),
    byMerge: () => rulesPanel.getByRole('switch', { name: 'Liberar quando o PR/MR for mesclado' }),
    saveKey: () => rulesPanel.getByRole('button', { name: 'Salvar chave' }),
    save: () => rulesPanel.getByRole('button', { name: 'Salvar liberação' }),
    rulesPanel,
  };
}

describe('liberação automática', () => {
  it('vem desligada, sem os chips de status e sem consultar a lista, mas com a chave à mostra', async () => {
    const app = await open();

    expect(app.byStatus()).not.toBeChecked();
    expect(app.byMerge()).not.toBeChecked();
    expect(
      app.rulesPanel.getByRole('textbox', { name: 'Chave do projeto no gerenciador de tarefas' }),
    ).toBeInTheDocument();
    expect(app.rulesPanel.queryByRole('group', { name: 'Status que liberam' })).toBeNull();
    expect(app.backend.reads.statuses).toBe(0);
  });

  it('salva a chave com o switch desligado: é como a lista de status passa a existir', async () => {
    const app = await open();

    await app.user.type(
      app.rulesPanel.getByRole('textbox', { name: 'Chave do projeto no gerenciador de tarefas' }),
      'ACME',
    );
    await app.user.click(app.saveKey());

    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toMatchObject({
      releaseOnStatus: false,
      trackerProjectKey: 'ACME',
      releaseStatuses: [],
    });
  });

  it('ligar pelo ticket mostra a chave, e com a chave salva traz os chips dos status', async () => {
    const app = await open(
      { releaseOnStatus: true, trackerProjectKey: 'ACME', releaseStatuses: ['Concluído'] },
      OK,
    );

    const group = await app.rulesPanel.findByRole('group', { name: 'Status que liberam' });
    const chips = within(group).getAllByRole('checkbox');
    expect(chips.map((chip) => chip.textContent)).toEqual(['A fazer', 'Concluído', 'Closed']);
    expect(within(group).getByRole('checkbox', { name: 'Concluído' })).toBeChecked();
    expect(within(group).getByRole('checkbox', { name: 'Closed' })).not.toBeChecked();
  });

  it('marcar chips e salvar manda os nomes exatos, na ordem em que foram marcados', async () => {
    const app = await open({ releaseOnStatus: true, trackerProjectKey: 'ACME' }, OK);
    const group = await app.rulesPanel.findByRole('group', { name: 'Status que liberam' });

    await app.user.click(within(group).getByRole('checkbox', { name: 'Closed' }));
    await app.user.click(within(group).getByRole('checkbox', { name: 'Concluído' }));
    await app.user.click(app.save());

    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toMatchObject({
      releaseOnStatus: true,
      trackerProjectKey: 'ACME',
      releaseStatuses: ['Closed', 'Concluído'],
    });
  });

  it('status escolhido que a plataforma não tem mais aparece como "não encontrado" e some ao desmarcar', async () => {
    const app = await open(
      { releaseOnStatus: true, trackerProjectKey: 'ACME', releaseStatuses: ['Entregue'] },
      { ...OK, notFound: ['Entregue'] },
    );
    const group = await app.rulesPanel.findByRole('group', { name: 'Status que liberam' });

    const missing = within(group).getByRole('checkbox', { name: /Entregue/ });
    expect(missing).toHaveTextContent('não encontrado');
    expect(missing).toBeChecked();
    expect(app.rulesPanel.getByText(/não existe mais na plataforma/)).toBeInTheDocument();

    await app.user.click(missing);

    expect(within(group).queryByRole('checkbox', { name: /Entregue/ })).toBeNull();
    expect(app.rulesPanel.queryByText(/não existe mais na plataforma/)).toBeNull();
  });

  it.each([
    // Sem link: sair daqui perderia o que não foi salvo.
    [
      'no_tracker',
      'Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.',
    ],
    ['no_key', 'Informe a chave do projeto para listar os status.'],
  ] as const)('sem lista (%s): diz o que falta, sem chips', async (state, text) => {
    const app = await open(
      { releaseOnStatus: true, trackerProjectKey: state === 'no_key' ? '' : 'ACME' },
      { state, statuses: [], notFound: [] },
    );

    expect(await app.rulesPanel.findByText(new RegExp(text))).toBeInTheDocument();
    expect(app.rulesPanel.queryByRole('checkbox')).toBeNull();
  });

  it('plataforma fora do ar: avisa que nada é liberado e deixa tentar de novo', async () => {
    const app = await open(
      { releaseOnStatus: true, trackerProjectKey: 'ACME', releaseStatuses: ['Concluído'] },
      { state: 'unavailable', statuses: [], notFound: [] },
    );

    expect(
      await app.rulesPanel.findByText(/Não foi possível listar os status/),
    ).toBeInTheDocument();
    // Sem a lista, o que está escolhido continua à vista.
    expect(
      within(app.rulesPanel.getByRole('group', { name: 'Escolhidos agora' })).getByRole(
        'checkbox',
        { name: 'Concluído' },
      ),
    ).toBeChecked();
    server.use(http.get(RULES_STATUSES_URL, () => HttpResponse.json(OK)));
    await app.user.click(app.rulesPanel.getByRole('button', { name: 'Tentar de novo' }));

    expect(
      await within(
        await app.rulesPanel.findByRole('group', { name: 'Status que liberam' }),
      ).findByRole('checkbox', { name: 'Concluído' }),
    ).toBeChecked();
  });

  it('chave só digitada na outra seção não muda a lista: vale a salva', async () => {
    const app = await open({ releaseOnStatus: true, trackerProjectKey: 'ACME' }, OK);
    await app.rulesPanel.findByRole('group', { name: 'Status que liberam' });

    const key = app.rulesPanel.getByRole('textbox', {
      name: 'Chave do projeto no gerenciador de tarefas',
    });
    await app.user.clear(key);
    await app.user.type(key, 'VEGA');

    const group = app.rulesPanel.getByRole('group', { name: 'Status que liberam' });
    expect(within(group).getAllByRole('checkbox')).toHaveLength(OK.statuses.length);
    expect(app.backend.reads.statuses).toBe(1);
  });

  it('o servidor recusa ligar sem status: o erro aparece junto dos chips', async () => {
    const app = await open({ releaseOnStatus: true, trackerProjectKey: 'ACME' }, OK);
    await app.rulesPanel.findByRole('group', { name: 'Status que liberam' });
    // Mexer em outra regra deixa o formulário alterado, e o schema recusa antes do envio.
    await app.user.click(app.byMerge());
    await app.user.click(app.save());

    expect(
      await app.rulesPanel.findByText('Escolha ao menos um status para liberar pelo ticket.'),
    ).toBeInTheDocument();
    expect(app.backend.writes).toHaveLength(0);
  });

  it('liberar pelo PR mesclado liga sozinho, sem chave nem lista', async () => {
    const app = await open();

    await app.user.click(app.byMerge());
    await app.user.click(app.save());

    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toMatchObject({
      releaseOnMerge: true,
      releaseOnStatus: false,
    });
    expect(app.backend.reads.statuses).toBe(0);
  });

  it('membro comum só vê: campos desativados, sem salvar e sem pedir a lista à plataforma', async () => {
    const app = await open(
      { releaseOnStatus: true, trackerProjectKey: 'ACME', releaseStatuses: ['Concluído'] },
      OK,
      'member',
    );

    expect(await app.rulesPanel.findByText(/Só administradores alteram as regras/)).toBeVisible();
    expect(app.byStatus()).toBeDisabled();
    expect(app.byMerge()).toBeDisabled();
    expect(app.rulesPanel.queryByRole('button', { name: /Salvar|Descartar/ })).toBeNull();
    expect(app.rulesPanel.getByRole('checkbox', { name: 'Concluído' })).toBeChecked();
    expect(app.backend.reads.statuses).toBe(0);
  });
});

describe('liberação por status sem a chave ou a conexão', () => {
  const NO_KEY = 'Salve a chave do projeto em “Projeto no gerenciador” para ligar.';
  const NO_TRACKER =
    'Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.';

  async function openWith(rules: Partial<Rules>, tracker: boolean) {
    seedSession();
    meAnswers({ ...MEMBER, role: 'admin' });
    projectsBackend([ATLAS]);
    const backend = settingsBackend({
      rules: { ...DEFAULT_RULES, ...rules },
      statuses: OK,
      connections: { code: CODE_CONNECTION, tracker: tracker ? TRACKER_CONNECTION : null },
    });
    const app = renderApp('/p/atlas/configuracoes/regras');
    await screen.findByRole('heading', { level: 2, name: 'Liberação automática' });
    const inside = (name: string) => within(screen.getByRole('region', { name }));
    return {
      ...app,
      backend,
      release: () => inside('Liberação automática'),
      key: () => inside('Projeto no gerenciador'),
      byStatus: () =>
        inside('Liberação automática').getByRole('switch', {
          name: 'Liberar quando o ticket mudar de status',
        }),
    };
  }

  /** Desativado sem sair do Tab, com o motivo lido junto. */
  const isLocked = (toggle: HTMLElement, reason: string) => {
    expect(toggle).toHaveAttribute('aria-disabled', 'true');
    expect(toggle).toBeEnabled();
    expect(toggle).toHaveAccessibleDescription(reason);
  };

  it('sem chave salva, fica desativado mesmo com a chave digitada; salva, liga e mostra os status', async () => {
    const app = await openWith({}, true);
    await waitFor(() => isLocked(app.byStatus(), NO_KEY));

    await app.user.click(app.byStatus());
    expect(app.byStatus()).not.toBeChecked();

    await app.user.type(app.key().getByRole('textbox'), 'ACME');
    isLocked(app.byStatus(), NO_KEY);

    await app.user.click(app.key().getByRole('button', { name: 'Salvar chave' }));

    await waitFor(() => expect(app.byStatus()).not.toHaveAttribute('aria-disabled'));
    expect(app.release().queryByText(NO_KEY)).not.toBeInTheDocument();
    await app.user.click(app.byStatus());
    const group = await app.release().findByRole('group', { name: 'Status que liberam' });
    expect(within(group).getAllByRole('checkbox')).toHaveLength(OK.statuses.length);
  });

  it.each([
    ['com a chave salva', { trackerProjectKey: 'ACME' }],
    ['sem a chave, vale o motivo da conexão', {}],
  ])('sem conexão de tarefas (%s), fica desativado com o motivo', async (_case, rules) => {
    const app = await openWith(rules, false);

    await waitFor(() => isLocked(app.byStatus(), NO_TRACKER));
    expect(app.release().queryByText(NO_KEY)).not.toBeInTheDocument();
  });

  it('já ligado num projeto que perdeu a conexão, continua podendo ser desligado', async () => {
    const app = await openWith(
      { releaseOnStatus: true, releaseStatuses: ['Concluído'], trackerProjectKey: 'ACME' },
      false,
    );
    await waitFor(() => expect(app.backend.reads.statuses).toBe(1));
    expect(app.byStatus()).not.toHaveAttribute('aria-disabled');

    await app.user.click(app.byStatus());

    expect(app.byStatus()).not.toBeChecked();
    // Ainda não salvo: dá para voltar atrás.
    expect(app.byStatus()).not.toHaveAttribute('aria-disabled');
    await app.user.click(app.release().getByRole('button', { name: 'Salvar liberação' }));
    await waitFor(() => expect(app.backend.writes).toHaveLength(1));
    expect(app.backend.writes[0]!.body).toMatchObject({ releaseOnStatus: false });
  });

  it('ligado sem salvar e a chave apagada na outra seção: a liberação diz por que não salva', async () => {
    const app = await openWith({ trackerProjectKey: 'ACME' }, true);
    await app.user.click(app.byStatus());
    await app.user.click(await app.release().findByRole('checkbox', { name: 'Concluído' }));
    await app.user.clear(app.key().getByRole('textbox'));
    await app.user.click(app.key().getByRole('button', { name: 'Salvar chave' }));
    await waitFor(() => expect(app.key().getByRole('status')).toHaveTextContent('Chave salva.'));

    await app.user.click(app.release().getByRole('button', { name: 'Salvar liberação' }));

    const banner = await app.release().findByRole('alert');
    expect(banner).toHaveTextContent('Não foi possível salvar a liberação');
    expect(banner).toHaveTextContent('Informe a chave do projeto para listar os status.');
    expect(app.backend.writes).toHaveLength(1);

    await app.user.click(app.byStatus());
    expect(app.release().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a faixa sobre a chave some quando a chave volta a ser salva', async () => {
    const app = await openWith({ trackerProjectKey: 'ACME' }, true);
    await app.user.click(app.byStatus());
    await app.user.click(await app.release().findByRole('checkbox', { name: 'Concluído' }));
    const key = app.key().getByRole('textbox');
    await app.user.clear(key);
    await app.user.click(app.key().getByRole('button', { name: 'Salvar chave' }));
    await waitFor(() => expect(app.key().getByRole('status')).toHaveTextContent('Chave salva.'));
    await app.user.click(app.release().getByRole('button', { name: 'Salvar liberação' }));
    await app.release().findByRole('alert');

    await app.user.type(key, 'ACME');
    await app.user.click(app.key().getByRole('button', { name: 'Salvar chave' }));

    await waitFor(() => expect(app.release().queryByRole('alert')).not.toBeInTheDocument());
    expect(app.byStatus()).toBeChecked();
  });

  it('membro não vê botões e o aviso aparece uma vez só', async () => {
    seedSession();
    meAnswers({ ...MEMBER, role: 'member' });
    projectsBackend([ATLAS]);
    settingsBackend();
    renderApp('/p/atlas/configuracoes/regras');

    expect(await screen.findAllByText(/Só administradores alteram as regras/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Salvar|Descartar/ })).toBeNull();
    expect(screen.queryByText(NO_KEY)).not.toBeInTheDocument();
  });
});
