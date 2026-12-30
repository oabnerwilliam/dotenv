import type { Rules } from '@env/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ATLAS, projectsBackend, PROJECTS_URL } from '../../../../test/projects';
import { MEMBER, meAnswers, renderApp } from '../../../../test/renderApp';
import { server } from '../../../../test/server';
import { seedSession } from '../../../../test/session';
import { DEFAULT_RULES, RULES_URL, settingsBackend } from '../../../../test/settings';
import type { SettingsPageSlug } from '../../utils/types';

async function openPage(page: SettingsPageSlug = 'regras') {
  seedSession();
  meAnswers(MEMBER);
  const projects = projectsBackend([ATLAS]);
  const app = renderApp(`/p/atlas/configuracoes/${page}`);
  await screen.findByText(`~/projetos/atlas/configuracoes/${page}`);
  return { ...app, projects };
}

const panel = () => screen.getByRole('region', { name: 'Regras' });

/** Uma das três seções da página, pelo título. */
const section = (name: string) => within(screen.getByRole('region', { name }));

// A maior parte dos testes mexe na seção "Branches e reserva", que tem os três tipos de campo.
function controls() {
  const rules = section('Branches e reserva');
  return {
    consistency: rules.getByRole('switch', {
      name: 'Validar consistência de branch entre os serviços',
    }),
    pattern: rules.getByRole('textbox', { name: 'Padrão do código do ticket na branch' }),
    duration: rules.getByRole('combobox', { name: 'Prazo padrão da reserva' }),
    save: rules.getByRole('button', { name: 'Salvar branches e reserva' }),
    discard: rules.getByRole('button', { name: 'Descartar branches e reserva' }),
    status: rules.getByRole('status'),
    banner: () => rules.queryByRole('alert'),
  };
}

async function openRules() {
  const backend = settingsBackend();
  const app = await openPage();
  await within(panel()).findByRole('textbox', { name: 'Padrão do código do ticket na branch' });
  return { ...app, backend, ...controls() };
}

type App = Awaited<ReturnType<typeof openRules>>;

async function chooseDuration(app: App, name: string) {
  await app.user.click(app.duration);
  await app.user.click(await screen.findByRole('option', { name }));
}

/** Segura a resposta do `PUT` até o teste liberar. */
function saveHeld(backend: App['backend']) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const bodies: unknown[] = [];
  server.use(
    http.put(RULES_URL, async ({ request }) => {
      const body = (await request.json()) as Rules & { version: number };
      bodies.push(body);
      await gate;
      const { version, ...rules } = body;
      backend.set({ rules });
      return HttpResponse.json({ ...rules, version: version + 1, suggestedTicketRegex: null });
    }),
  );
  return { bodies, release: () => release() };
}

/** Desativados só por `aria-disabled`: `disabled` tiraria o foco do botão. */
const isOff = (...buttons: HTMLElement[]) => {
  for (const button of buttons) {
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toBeEnabled();
  }
};
const isOn = (...buttons: HTMLElement[]) => {
  for (const button of buttons) expect(button).toHaveAttribute('aria-disabled', 'false');
};

describe('RulesPanel: padrão sugerido', () => {
  const SUGGESTED = 'TAREFA-\\d+';
  const suggestion = () =>
    within(panel()).queryByRole('button', { name: 'Usar o padrão da plataforma' });

  it('sem conexão de tarefas, não sugere nada', async () => {
    await openRules();
    expect(suggestion()).not.toBeInTheDocument();
  });

  it('sugere o padrão da plataforma, preenche o campo sem salvar e some quando já é igual', async () => {
    const backend = settingsBackend({ suggestedTicketRegex: SUGGESTED });
    const app = await openPage();
    await within(panel()).findByRole('textbox', { name: 'Padrão do código do ticket na branch' });
    const controlsNow = controls();
    expect(within(panel()).getByText(SUGGESTED)).toBeInTheDocument();

    await app.user.click(suggestion()!);

    expect(controlsNow.pattern).toHaveValue(SUGGESTED);
    expect(suggestion()).not.toBeInTheDocument();
    // Nada foi gravado: ainda é preciso salvar.
    expect(backend.writes).toEqual([]);
    await app.user.click(controlsNow.save);
    await waitFor(() => expect(backend.writes).toHaveLength(1));
    expect(backend.writes[0]!.body).toMatchObject({ ticketRegex: SUGGESTED });
  });
});

describe('RulesPanel: outra pessoa gravou antes', () => {
  it('recusa sem perder o que foi digitado; Recarregar traz o atual e a gravação passa', async () => {
    const app = await openRules();
    await app.user.clear(app.pattern);
    await app.user.type(app.pattern, 'AC-\\d+');
    // Outra pessoa salvou as regras depois de a tela abrir.
    app.backend.set({ rules: { ...DEFAULT_RULES, defaultDuration: 'D3' } });

    await app.user.click(app.save);

    const banner = await within(panel()).findByRole('alert');
    expect(banner).toHaveTextContent('Outra pessoa alterou as regras');
    expect(banner).toHaveTextContent('Nada foi salvo');
    // O que foi digitado fica, e o prazo continua o de antes.
    expect(app.pattern).toHaveValue('AC-\\d+');
    expect(app.duration).toHaveTextContent('24 horas');
    const reload = within(banner).getByRole('button', { name: 'Recarregar' });
    expect(reload).toHaveFocus();

    await app.user.click(reload);

    await waitFor(() => expect(app.duration).toHaveTextContent('3 dias'));
    expect(app.pattern).toHaveValue('[A-Z]+-\\d+');
    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
    isOff(app.save, app.discard);

    await app.user.click(app.consistency);
    await app.user.click(app.save);

    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    // A primeira tentativa levou a versão antiga; a segunda, a que veio do Recarregar.
    expect(app.backend.writes.map(({ body }) => (body as { version: number }).version)).toEqual([
      0, 1,
    ]);
  });

  it('Descartar tira o aviso e volta ao que está salvo', async () => {
    const app = await openRules();
    await app.user.click(app.consistency);
    app.backend.set({ rules: { ...DEFAULT_RULES, defaultDuration: 'D3' } });
    await app.user.click(app.save);
    await within(panel()).findByRole('alert');

    await app.user.click(app.discard);

    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
    expect(app.consistency).toBeChecked();
  });

  it('duas gravações seguidas da mesma tela: a segunda leva a versão que a primeira criou', async () => {
    const app = await openRules();
    await app.user.click(app.consistency);
    await app.user.click(app.save);
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));

    await app.user.click(app.consistency);
    await app.user.click(app.save);

    await waitFor(() => expect(app.backend.writes).toHaveLength(2));
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
    expect(app.backend.writes.map(({ body }) => (body as { version: number }).version)).toEqual([
      0, 1,
    ]);
  });
});

describe('RulesPanel', () => {
  it('mostra as regras do projeto, com o título da subpágina', async () => {
    const app = await openRules();

    expect(app.consistency).toBeChecked();
    expect(app.pattern).toHaveValue('[A-Z]+-\\d+');
    expect(app.pattern).toHaveClass('font-mono');
    expect(app.pattern).toHaveAccessibleDescription(
      'Usado para achar o ticket quando as branches têm nomes diferentes',
    );
    expect(app.duration).toHaveTextContent('24 horas');
    expect(app.status).toBeEmptyDOMElement();
    expect(screen.queryByText(/chegam em breve/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Regras' })).toHaveAttribute(
      'tabindex',
      '-1',
    );

    await app.user.click(app.duration);
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      '4 horas',
      '24 horas',
      '3 dias',
      'Até liberar',
    ]);
  });

  it('sem mudança, Salvar e Descartar ficam desativados e nada é enviado', async () => {
    const app = await openRules();

    isOff(app.save, app.discard);
    await app.user.click(app.save);
    await app.user.click(app.discard);
    await app.user.type(app.pattern, '{Enter}');

    expect(app.backend.writes).toEqual([]);
  });

  it('alterar ativa os botões, e voltar à mão ao salvo desativa de novo', async () => {
    const app = await openRules();

    await app.user.click(app.consistency);
    await waitFor(() => isOn(app.save, app.discard));
    await app.user.click(app.consistency);

    await waitFor(() => isOff(app.save, app.discard));
  });

  it('Descartar volta ao salvo, limpa o erro e mantém o foco', async () => {
    const app = await openRules();
    await app.user.click(app.consistency);
    await app.user.clear(app.pattern);
    await app.user.click(app.save);
    await waitFor(() => expect(app.pattern).toHaveAttribute('aria-invalid', 'true'));
    await chooseDuration(app, '3 dias');

    await app.user.click(app.discard);

    expect(app.consistency).toBeChecked();
    expect(app.pattern).toHaveValue(DEFAULT_RULES.ticketRegex);
    expect(app.pattern).not.toHaveAttribute('aria-invalid');
    expect(app.duration).toHaveTextContent('24 horas');
    await waitFor(() => isOff(app.save, app.discard));
    expect(app.discard).toHaveFocus();
    expect(app.backend.writes).toEqual([]);
  });

  it('Salvar envia todas as regras e volta a desativar, com o foco no botão', async () => {
    const app = await openRules();
    await app.user.click(app.consistency);
    await app.user.clear(app.pattern);
    await app.user.type(app.pattern, '  AC-\\d+  ');
    await chooseDuration(app, 'Até liberar');

    await app.user.click(app.save);

    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(app.backend.writes).toEqual([
      {
        method: 'PUT',
        path: '/projects/atlas/rules',
        body: {
          ticketRegex: 'AC-\\d+',
          defaultDuration: 'UNTIL_RELEASED',
          validateConsistency: false,
          // A liberação automática vem desligada e vai junto.
          releaseOnStatus: false,
          releaseStatuses: [],
          releaseOnMerge: false,
          trackerProjectKey: '',
          // As automações vêm ligadas e vão junto.
          autoMarkInUse: true,
          autoFillTicket: true,
          autoFollowAssignee: true,
          version: 0,
        },
      },
    ]);
    // O campo passa a mostrar o que foi gravado, já aparado.
    expect(app.pattern).toHaveValue('AC-\\d+');
    expect(app.consistency).not.toBeChecked();
    expect(app.duration).toHaveTextContent('Até liberar');
    isOff(app.save, app.discard);
    expect(app.save).toHaveFocus();

    // A confirmação some na próxima alteração.
    await app.user.click(app.consistency);
    await waitFor(() => expect(app.status).toBeEmptyDOMElement());
  });

  it('dois envios no mesmo instante mandam um pedido só, avisando o envio', async () => {
    const app = await openRules();
    const held = saveHeld(app.backend);
    await app.user.type(app.pattern, 'x');

    await app.user.dblClick(app.save);
    await app.user.type(app.pattern, '{Enter}');

    await waitFor(() => expect(app.status).toHaveTextContent('Salvando as regras…'));
    isOff(app.save, app.discard);
    held.release();
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(held.bodies).toHaveLength(1);
  });

  it('o que muda durante o envio continua como alteração não salva', async () => {
    const app = await openRules();
    const held = saveHeld(app.backend);
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await waitFor(() => expect(held.bodies).toHaveLength(1));

    await app.user.type(app.pattern, 'y');
    held.release();

    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(app.pattern).toHaveValue('[A-Z]+-\\d+xy');
    isOn(app.save, app.discard);
    // Descartar volta ao que acabou de ser salvo.
    await app.user.click(app.discard);
    await waitFor(() => isOff(app.save, app.discard));
    expect(app.pattern).toHaveValue('[A-Z]+-\\d+x');
  });

  it.each([
    ['vazio', '', 'Informe o padrão do ticket.'],
    ['inválido', '(', 'Este padrão é inválido ou não é suportado.'],
    ['complexo demais', 'a{{1000}b{{1000}', 'Este padrão é complexo demais. Simplifique.'],
  ])('padrão %s aparece no campo, com o foco nele, sem enviar', async (_name, typed, message) => {
    const app = await openRules();
    await app.user.clear(app.pattern);
    if (typed) await app.user.type(app.pattern, typed);

    await app.user.click(app.save);

    await waitFor(() => expect(app.pattern).toHaveAttribute('aria-invalid', 'true'));
    expect(app.pattern).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(app.pattern).toHaveFocus();
    expect(app.backend.writes).toEqual([]);
  });

  it('padrão recusado pela API vai para o campo, com o foco, sem faixa', async () => {
    const app = await openRules();
    server.use(
      http.put(RULES_URL, () =>
        HttpResponse.json(
          {
            code: 'VALIDATION',
            message: 'Dados inválidos.',
            fields: { ticketRegex: 'Padrão recusado.' },
          },
          { status: 400 },
        ),
      ),
    );
    await app.user.type(app.pattern, 'x');

    await app.user.click(app.save);

    await waitFor(() =>
      expect(app.pattern).toHaveAccessibleDescription(expect.stringContaining('Padrão recusado.')),
    );
    expect(app.pattern).toHaveFocus();
    expect(app.banner()).not.toBeInTheDocument();
  });

  it('falha geral mostra a faixa, mantém o digitado e deixa tentar de novo', async () => {
    const app = await openRules();
    server.use(http.put(RULES_URL, () => HttpResponse.error(), { once: true }));
    await app.user.type(app.pattern, 'x');

    await app.user.click(app.save);

    await waitFor(() => expect(app.banner()).toBeInTheDocument());
    expect(app.banner()).toHaveTextContent('Não foi possível salvar as regras');
    expect(app.banner()).toHaveTextContent('Confira sua conexão e tente de novo.');
    expect(app.pattern).toHaveValue('[A-Z]+-\\d+x');
    expect(app.save).toHaveFocus();
    isOn(app.save, app.discard);

    await app.user.click(app.save);
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(app.banner()).not.toBeInTheDocument();
  });

  it('Descartar tira a faixa de falha', async () => {
    const app = await openRules();
    server.use(http.put(RULES_URL, () => HttpResponse.error()));
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await waitFor(() => expect(app.banner()).toBeInTheDocument());

    await app.user.click(app.discard);

    await waitFor(() => expect(app.banner()).not.toBeInTheDocument());
  });

  it('nova busca não sobrescreve o que está sendo editado', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    app.backend.set({ rules: { ...DEFAULT_RULES, defaultDuration: 'D3' } });

    await app.client.refetchQueries({ queryKey: ['rules'] });
    await waitFor(() => expect(app.backend.reads.rules).toBe(2));

    expect(app.pattern).toHaveValue('[A-Z]+-\\d+x');
    expect(app.duration).toHaveTextContent('24 horas');
    // Sem alteração, o formulário acompanha o que está salvo.
    await app.user.click(app.discard);
    await waitFor(() => expect(app.duration).toHaveTextContent('3 dias'));
    expect(app.pattern).toHaveValue(DEFAULT_RULES.ticketRegex);
    isOff(app.save, app.discard);
  });

  it('sem alteração, a nova busca atualiza o formulário', async () => {
    const app = await openRules();
    app.backend.set({ rules: { ...DEFAULT_RULES, ticketRegex: 'HY-\\d+' } });

    await app.client.refetchQueries({ queryKey: ['rules'] });

    await waitFor(() => expect(app.pattern).toHaveValue('HY-\\d+'));
    isOff(app.save, app.discard);
  });

  it('projeto que sumiu ao salvar leva a "Projeto não encontrado"', async () => {
    const app = await openRules();
    server.use(
      http.put(RULES_URL, () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Projeto não encontrado.' },
          { status: 404 },
        ),
      ),
    );
    app.projects.set([]);
    await app.user.type(app.pattern, 'x');

    await app.user.click(app.save);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Projeto não encontrado' }),
    ).toBeInTheDocument();
  });
});

describe('RulesPanel: seções', () => {
  const TITLES = [
    'Projeto no gerenciador',
    'Liberação automática',
    'Automações',
    'Branches e reserva',
  ];
  const keyField = () =>
    section('Projeto no gerenciador').getByRole('textbox', {
      name: 'Chave do projeto no gerenciador de tarefas',
    });
  const saveKey = () =>
    section('Projeto no gerenciador').getByRole('button', { name: 'Salvar chave' });
  const release = () => section('Liberação automática');
  const byMerge = () =>
    release().getByRole('switch', { name: 'Liberar quando o PR/MR for mesclado' });
  const saveRelease = () => release().getByRole('button', { name: 'Salvar liberação' });
  const bodies = (app: App) =>
    app.backend.writes.map(({ body }) => body as Rules & { version: number });

  it('mostra os quatro títulos, na ordem em que um depende do outro', async () => {
    await openRules();

    expect(
      within(panel())
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(TITLES);
  });

  it('salvar uma seção envia o que está salvo nas outras, sem perder o que se digitou nelas', async () => {
    const app = await openRules();
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');
    await app.user.click(byMerge());

    await app.user.click(saveRelease());

    await waitFor(() =>
      expect(release().getByRole('status')).toHaveTextContent('Liberação salva.'),
    );
    expect(bodies(app)).toEqual([{ ...DEFAULT_RULES, releaseOnMerge: true, version: 0 }]);
    expect(keyField()).toHaveValue('ACME');
    expect(app.pattern).toHaveValue(`${DEFAULT_RULES.ticketRegex}x`);
    isOn(saveKey(), app.save);
  });

  it('salvar outra seção em seguida leva a versão nova e o que a primeira salvou', async () => {
    const app = await openRules();
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');

    await app.user.click(saveKey());
    await waitFor(() =>
      expect(section('Projeto no gerenciador').getByRole('status')).toHaveTextContent(
        'Chave salva.',
      ),
    );
    await app.user.click(app.save);

    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(within(panel()).queryByRole('alert')).not.toBeInTheDocument();
    expect(bodies(app)[1]).toEqual({
      ...DEFAULT_RULES,
      trackerProjectKey: 'ACME',
      ticketRegex: `${DEFAULT_RULES.ticketRegex}x`,
      version: 1,
    });
  });

  it('com um envio em andamento, os botões das outras seções esperam', async () => {
    const app = await openRules();
    const held = saveHeld(app.backend);
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');

    await app.user.click(app.save);
    await waitFor(() => expect(app.status).toHaveTextContent('Salvando as regras…'));

    isOff(saveKey());
    await app.user.click(saveKey());
    await app.user.type(keyField(), '{Enter}');
    expect(section('Projeto no gerenciador').getByRole('status')).toBeEmptyDOMElement();
    held.release();
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));
    expect(held.bodies).toHaveLength(1);
    isOn(saveKey());
  });

  it('outro admin mudou o campo que está em edição: salvar outra seção não o sobrescreve', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    app.backend.set({ rules: { ...DEFAULT_RULES, ticketRegex: 'HY-\\d+' } });
    await app.client.refetchQueries({ queryKey: ['rules'] });
    await app.user.type(keyField(), 'ACME');
    await app.user.click(saveKey());
    await waitFor(() =>
      expect(section('Projeto no gerenciador').getByRole('status')).toHaveTextContent(
        'Chave salva.',
      ),
    );

    await app.user.click(app.save);

    const banner = await section('Branches e reserva').findByRole('alert');
    expect(banner).toHaveTextContent('Outra pessoa alterou as regras');
    expect(section('Projeto no gerenciador').queryByRole('alert')).not.toBeInTheDocument();
    await app.user.click(within(banner).getByRole('button', { name: 'Recarregar' }));
    await waitFor(() => expect(app.pattern).toHaveValue('HY-\\d+'));
    expect(keyField()).toHaveValue('ACME');
  });

  it('apagar a chave com a liberação por status salva como ligada é recusado no campo da chave', async () => {
    const backend = settingsBackend({
      rules: {
        ...DEFAULT_RULES,
        releaseOnStatus: true,
        releaseStatuses: ['Concluído'],
        trackerProjectKey: 'ACME',
      },
    });
    const app = await openPage();
    await within(panel()).findByRole('textbox', { name: 'Padrão do código do ticket na branch' });

    await app.user.clear(keyField());
    await app.user.click(saveKey());

    await waitFor(() => expect(keyField()).toHaveAttribute('aria-invalid', 'true'));
    expect(keyField()).toHaveAccessibleDescription(
      expect.stringContaining('Informe a chave do projeto para listar os status.'),
    );
    expect(keyField()).toHaveFocus();
    expect(backend.writes).toEqual([]);
  });

  const leave = (app: App) =>
    app.user.click(
      within(screen.getByRole('complementary', { name: 'Menu lateral' })).getByRole('link', {
        name: 'Serviços',
      }),
    );

  it('com duas seções alteradas, salvar uma não libera a saída', async () => {
    const app = await openRules();
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await waitFor(() => expect(app.status).toHaveTextContent('Regras salvas.'));

    await leave(app);

    expect(
      await screen.findByRole('alertdialog', { name: 'Descartar alterações?' }),
    ).toBeInTheDocument();
  });

  it('aviso aberto durante o envio de uma seção, com outra alterada: a saída não segue', async () => {
    const app = await openRules();
    const held = saveHeld(app.backend);
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await leave(app);
    await screen.findByRole('alertdialog', { name: 'Descartar alterações?' });

    held.release();

    await waitFor(() =>
      expect(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Descartar' }),
      ).not.toHaveAttribute('aria-disabled', 'true'),
    );
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
  });

  it('Descartar de uma seção não mexe no que se digitou nas outras', async () => {
    const app = await openRules();
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');

    await app.user.click(app.discard);

    expect(app.pattern).toHaveValue(DEFAULT_RULES.ticketRegex);
    expect(keyField()).toHaveValue('ACME');
    isOn(saveKey());
  });

  it('seção com o aviso de conflito não adota a versão que outra seção salvou', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    // Outra pessoa mudou um campo de outra seção.
    app.backend.set({ rules: { ...DEFAULT_RULES, releaseOnMerge: true } });
    await app.user.click(app.save);
    await section('Branches e reserva').findByRole('alert');
    await app.client.refetchQueries({ queryKey: ['rules'] });
    await app.user.type(keyField(), 'ACME');
    await app.user.click(saveKey());
    await waitFor(() =>
      expect(section('Projeto no gerenciador').getByRole('status')).toHaveTextContent(
        'Chave salva.',
      ),
    );

    await app.user.click(app.save);

    await waitFor(() => expect(app.backend.writes).toHaveLength(3));
    expect(bodies(app)[2]).toMatchObject({ version: 0 });
  });

  it('sem alteração, adotar a versão nova encerra o conflito antigo', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    app.backend.set({ rules: { ...DEFAULT_RULES, defaultDuration: 'D3' } });
    await app.user.click(app.save);
    await section('Branches e reserva').findByRole('alert');
    // A pessoa desfaz à mão, e a consulta traz o atual.
    await app.user.type(app.pattern, '{Backspace}');
    await app.client.refetchQueries({ queryKey: ['rules'] });
    await waitFor(() => expect(app.duration).toHaveTextContent('3 dias'));

    await app.user.type(app.pattern, 'y');

    expect(section('Branches e reserva').queryByRole('alert')).not.toBeInTheDocument();
    expect(app.pattern).toHaveFocus();
  });

  it('falha numa seção devolve a vez: as outras voltam a salvar', async () => {
    const app = await openRules();
    server.use(http.put(RULES_URL, () => HttpResponse.error(), { once: true }));
    await app.user.type(keyField(), 'ACME');
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await section('Branches e reserva').findByRole('alert');

    isOn(saveKey());
    await app.user.click(saveKey());

    await waitFor(() =>
      expect(section('Projeto no gerenciador').getByRole('status')).toHaveTextContent(
        'Chave salva.',
      ),
    );
  });

  it('sair com alteração em qualquer seção pergunta antes', async () => {
    const app = await openRules();
    await app.user.type(keyField(), 'ACME');

    await app.user.click(
      within(screen.getByRole('complementary', { name: 'Menu lateral' })).getByRole('link', {
        name: 'Serviços',
      }),
    );

    expect(
      await screen.findByRole('alertdialog', { name: 'Descartar alterações?' }),
    ).toBeInTheDocument();
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
  });
});

describe('RulesPanel: sair com alteração não salva', () => {
  const sidebar = () => screen.getByRole('complementary', { name: 'Menu lateral' });
  const servicesLink = () => within(sidebar()).getByRole('link', { name: 'Serviços' });
  const ask = () => screen.findByRole('alertdialog', { name: 'Descartar alterações?' });

  it('sem alteração, trocar de subpágina não pergunta', async () => {
    const app = await openRules();

    await app.user.click(servicesLink());

    await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('com alteração, pergunta; continuar fica na página, com o digitado e o foco no link', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');

    await app.user.click(servicesLink());

    const dialog = await ask();
    expect(dialog).toHaveTextContent('O que você alterou nas regras ainda não foi salvo');
    const keep = within(dialog).getByRole('button', { name: 'Continuar editando' });
    expect(keep).toHaveFocus();
    await app.user.click(keep);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
    expect(controls().pattern).toHaveValue(`${DEFAULT_RULES.ticketRegex}x`);
    expect(servicesLink()).toHaveFocus();
  });

  it('Esc no aviso também continua editando', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    await app.user.click(servicesLink());
    await ask();

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
  });

  it('Descartar segue para a subpágina, com o foco no subitem, sem gravar nada', async () => {
    const app = await openRules();
    await app.user.type(app.pattern, 'x');
    await app.user.click(servicesLink());

    await app.user.click(within(await ask()).getByRole('button', { name: 'Descartar' }));

    await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    expect(app.path()).toBe('/p/atlas/configuracoes/servicos');
    expect(servicesLink()).toHaveFocus();
    expect(app.backend.writes).toEqual([]);
  });

  it('pelo menu recolhido: continuar não deixa o foco preso ao título de quem foi recusado', async () => {
    const app = await openRules();
    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));
    await app.user.type(controls().pattern, 'x');
    const icon = within(sidebar()).getByRole('button', { name: 'Configurações' });

    await app.user.click(icon);
    await app.user.click(await screen.findByRole('menuitem', { name: 'Serviços' }));
    await app.user.click(within(await ask()).getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');
    // O item do painel sumiu: o foco vai ao título da página.
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Regras' })).toHaveFocus(),
    );

    // Desfeita a alteração, chegar a Serviços por outro caminho não rouba o foco para o título.
    await app.user.click(controls().discard);
    await act(() => app.router.navigate('/p/atlas/configuracoes/servicos'));
    await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    expect(screen.getByRole('heading', { level: 1, name: 'Serviços' })).not.toHaveFocus();
  });

  it('aviso aberto durante o envio: Descartar desativado; salvo, segue para a página', async () => {
    const app = await openRules();
    const held = saveHeld(app.backend);
    await app.user.type(app.pattern, 'x');
    await app.user.click(app.save);
    await app.user.click(servicesLink());

    const dialog = await ask();
    const discard = within(dialog).getByRole('button', { name: 'Descartar' });
    expect(discard).toHaveAttribute('aria-disabled', 'true');
    await app.user.click(discard);
    expect(app.path()).toBe('/p/atlas/configuracoes/regras');

    held.release();

    await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    expect(app.path()).toBe('/p/atlas/configuracoes/servicos');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(held.bodies).toHaveLength(1);
  });

  it('pelo menu recolhido: Descartar leva o foco ao título da subpágina', async () => {
    const app = await openRules();
    await app.user.click(within(sidebar()).getByRole('button', { name: 'Recolher menu lateral' }));
    await app.user.type(controls().pattern, 'x');

    await app.user.click(within(sidebar()).getByRole('button', { name: 'Configurações' }));
    await app.user.click(await screen.findByRole('menuitem', { name: 'Serviços' }));
    await app.user.click(within(await ask()).getByRole('button', { name: 'Descartar' }));

    const title = await screen.findByRole('heading', { level: 1, name: 'Serviços' });
    await waitFor(() => expect(title).toHaveFocus());
  });
});

describe.each([
  ['Ambientes', 'environments', 'os ambientes', [], 'ambientes'],
  ['Serviços', 'services', 'os serviços', [], 'servicos'],
  [
    'Regras',
    'rules',
    'as regras',
    { ...DEFAULT_RULES, version: 0, suggestedTicketRegex: null },
    'regras',
  ],
] as const)('estados do painel %s', (title, resource, subject, body, page) => {
  const url = `http://localhost:3333/projects/:project/${resource}`;
  const noun = subject.slice(3);
  const region = () => screen.getByRole('region', { name: title });
  const failure = (status = 500) =>
    HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status });

  it('carregando mostra o esqueleto, sem ações', async () => {
    server.use(http.get(url, () => new Promise<never>(() => {})));

    await openPage(page);

    const loading = within(region())
      .getAllByRole('status')
      .find((status) => status.getAttribute('aria-busy') === 'true');
    expect(loading).toHaveTextContent(`Carregando ${noun}`);
    expect(within(region()).queryByRole('button')).not.toBeInTheDocument();
  });

  it('falha sem dados oferece tentar de novo e, dando certo, foca o título', async () => {
    let broken = true;
    server.use(http.get(url, () => (broken ? failure() : HttpResponse.json(body))));
    const app = await openPage(page);

    const banner = await within(region()).findByRole('alert');
    expect(banner).toHaveTextContent(`Não foi possível carregar ${subject}`);
    expect(banner).toHaveTextContent('Confira sua conexão e tente de novo.');
    broken = false;
    await app.user.click(within(banner).getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(within(region()).queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: title })).toHaveFocus(),
    );
  });

  it('falha ao atualizar avisa e mantém o painel', async () => {
    const app = await openPage(page);
    await waitFor(() => expect(app.client.isFetching()).toBe(0));
    server.use(http.get(url, () => failure()));

    await app.client.refetchQueries({ queryKey: [resource] });

    const banner = await within(region()).findByRole('alert');
    expect(banner).toHaveTextContent(`Não foi possível atualizar ${subject}`);
    expect(banner).toHaveTextContent(
      'Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.',
    );
    expect(within(region()).queryByText(`Carregando ${noun}`)).not.toBeInTheDocument();
  });

  it('projeto que sumiu leva a "Projeto não encontrado"', async () => {
    seedSession();
    meAnswers(MEMBER);
    // A primeira lista ainda traz o projeto; as seguintes, não.
    let gone = false;
    server.use(
      http.get(PROJECTS_URL, () => HttpResponse.json(gone ? [] : [ATLAS])),
      http.get(url, () => {
        gone = true;
        return failure(404);
      }),
    );

    renderApp(`/p/atlas/configuracoes/${page}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Projeto não encontrado' }),
    ).toBeInTheDocument();
  });
});
