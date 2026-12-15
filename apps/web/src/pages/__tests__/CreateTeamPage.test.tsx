import { fireEvent, screen, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '../../lib/queryKeys';
import { supabase } from '../../lib/supabase';
import { projectsAnswers } from '../../test/projects';
import {
  ME_URL,
  MEMBER,
  meAnswers,
  NO_TEAM,
  NO_TEAM_CLOSED,
  renderApp,
} from '../../test/renderApp';
import { server } from '../../test/server';
import { logoutAnswers, seedSession, storedSession } from '../../test/session';

const TEAM_URL = 'http://localhost:3333/team';
/** Folga para um pedido, se houvesse, chegar à API. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Faz o `POST /team` responder e devolve os corpos recebidos. */
function teamAnswers(body: object, status = 201) {
  const received: unknown[] = [];
  server.use(
    http.post(TEAM_URL, async ({ request }) => {
      received.push(await request.json());
      return HttpResponse.json(body, { status });
    }),
  );
  return received;
}

/** Depois que a equipe existe, o `/me` não responde: só resta o que o POST devolveu. */
function meStopsAnswering() {
  server.use(
    http.get(ME_URL, async () => {
      await delay('infinite');
      return HttpResponse.json(NO_TEAM);
    }),
  );
}

async function openPage() {
  seedSession();
  const me = meAnswers(NO_TEAM);
  const app = renderApp('/onboarding/equipe');
  await screen.findByRole('heading', { level: 1, name: 'Crie a equipe' });
  const teamName = screen.getByRole('textbox', { name: 'Nome da equipe' });
  const address = screen.getByRole('textbox', { name: 'Endereço' });
  const project = screen.getByRole('textbox', { name: 'Primeiro projeto' });
  const submit = screen.getByRole('button', { name: 'Criar equipe' });
  return { ...app, me, teamName, address, project, submit };
}

async function openFilledPage() {
  const page = await openPage();
  await page.user.type(page.teamName, 'Acme');
  await page.user.type(page.project, 'Atlas');
  return page;
}

/**
 * A saída não termina e o token continua guardado (sem rede e com ele vencido): só a tela pode
 * barrar um envio.
 */
function signOutHangs() {
  vi.spyOn(supabase.auth, 'signOut').mockReturnValue(new Promise(() => {}));
}

describe('CreateTeamPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('começa vazia, com as dicas e as ações "Criar equipe" e "Sair"', async () => {
    const { teamName, address, project } = await openPage();

    for (const field of [teamName, address, project]) expect(field).toHaveValue('');
    expect(address).toHaveAccessibleDescription(
      'Letras minúsculas, números e hífens, de 2 a 40 caracteres.',
    );
    expect(address).toHaveClass('font-mono');
    expect(project).toHaveAccessibleDescription('Você pode adicionar outros depois.');
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '>Criar equipe',
      'Sair',
    ]);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('o endereço acompanha o nome até a pessoa editar', async () => {
    const { user, teamName, address } = await openPage();

    await user.type(teamName, 'Estúdio Órion');
    expect(address).toHaveValue('estudio-orion');

    await user.clear(address);
    await user.type(address, 'orion');
    await user.type(teamName, ' Dois');

    expect(address).toHaveValue('orion');
  });

  it('envia o slug do projeto derivado do nome e vai ao projeto', async () => {
    const { user, path, teamName, project } = await openPage();
    meStopsAnswering();
    const received = teamAnswers({ ...MEMBER, defaultProjectSlug: 'portal-vega' });
    projectsAnswers([{ id: 'p9', name: 'Portal Vega', slug: 'portal-vega' }]);

    await user.type(teamName, '  Acme ');
    await user.type(project, 'Portal Vega{Enter}');

    // Sem o `/me` responder, só a resposta do POST gravada no cache leva ao projeto.
    await waitFor(() => expect(path()).toBe('/p/portal-vega'));
    expect(received).toEqual([
      { name: 'Acme', slug: 'acme', project: { name: 'Portal Vega', slug: 'portal-vega' } },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument();
    expect(screen.getByText('~/projetos/portal-vega')).toBeInTheDocument();
  });

  it('durante o envio, só "Criar equipe" fica desativado e a situação é anunciada', async () => {
    const { user, submit } = await openFilledPage();
    let calls = 0;
    server.use(
      http.post(TEAM_URL, async () => {
        calls += 1;
        await delay('infinite');
        return HttpResponse.json(MEMBER);
      }),
    );

    await user.click(submit);

    // Desativado só por `aria-disabled`: `disabled` tiraria o foco do botão.
    await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'true'));
    expect(submit).not.toHaveAttribute('disabled');
    expect(submit).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(calls).toBe(1);
    expect(submit).toHaveAccessibleName('Criar equipe');
    expect(screen.getByRole('status')).toHaveTextContent('Criando a equipe…');
    expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled();
  });

  it('dois envios seguidos criam a equipe uma vez', async () => {
    const { submit } = await openFilledPage();
    let calls = 0;
    server.use(
      http.post(TEAM_URL, async () => {
        calls += 1;
        await delay('infinite');
        return HttpResponse.json(MEMBER);
      }),
    );

    // Sem esperar entre os dois: a tela ainda não mostrou que está enviando.
    fireEvent.click(submit);
    fireEvent.click(submit);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Criando a equipe…'));
    // Folga para um segundo pedido, se houvesse, chegar à API.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toBe(1);
  });

  it('formulário vazio mostra os erros, foca o primeiro campo e não chama a API', async () => {
    const { user, teamName, address, project, submit } = await openPage();

    await user.click(submit);

    await waitFor(() => expect(teamName).toHaveAccessibleDescription('Informe o nome da equipe.'));
    expect(teamName).toHaveAttribute('aria-invalid', 'true');
    expect(teamName).toHaveFocus();
    expect(address).toHaveAttribute('aria-invalid', 'true');
    expect(project).toHaveAccessibleDescription(
      'Você pode adicionar outros depois. Informe o nome do primeiro projeto.',
    );
  });

  const ADDRESS_FORMAT = 'Use letras minúsculas, números e hífens, sem hífen no começo ou no fim.';

  it.each([
    ['', 'Informe o endereço.'],
    ['Acme Corp', ADDRESS_FORMAT],
    ['-acme', ADDRESS_FORMAT],
  ])('endereço "%s" explica o problema', async (typed, message) => {
    const { user, address, submit } = await openFilledPage();
    await user.clear(address);
    if (typed) await user.type(address, typed);

    await user.click(submit);

    await waitFor(() => expect(address).toHaveAttribute('aria-invalid', 'true'));
    expect(address).toHaveAccessibleDescription(
      `Letras minúsculas, números e hífens, de 2 a 40 caracteres. ${message}`,
    );
    expect(address).toHaveFocus();
  });

  it('nome de projeto que não gera endereço válido mostra erro no campo', async () => {
    const { user, teamName, project, submit, path } = await openPage();
    await user.type(teamName, 'Acme');
    await user.type(project, '!!!');

    await user.click(submit);

    await waitFor(() => expect(project).toHaveAttribute('aria-invalid', 'true'));
    expect(project).toHaveAccessibleDescription(
      'Você pode adicionar outros depois. Use ao menos 2 letras ou números no nome do projeto.',
    );
    expect(project).toHaveFocus();
    expect(path()).toBe('/onboarding/equipe');

    // Corrigido o nome, o erro some sem precisar enviar.
    await user.clear(project);
    await user.type(project, 'Atlas');
    await waitFor(() => expect(project).not.toHaveAttribute('aria-invalid'));
  });

  it.each([
    ['slug', 'Endereço'],
    ['name', 'Nome da equipe'],
    ['project.name', 'Primeiro projeto'],
    ['project.slug', 'Primeiro projeto'],
  ])('fields.%s da API aparece no campo "%s", que recebe o foco', async (key, label) => {
    const { user, submit } = await openFilledPage();
    teamAnswers(
      { code: 'VALIDATION', message: 'Dados inválidos.', fields: { [key]: 'Recusado pela API.' } },
      400,
    );

    await user.click(submit);

    const field = screen.getByRole('textbox', { name: label });
    await waitFor(() => expect(field).toHaveAccessibleDescription(/Recusado pela API\.$/));
    expect(field).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.type(field, 'x');
    await waitFor(() => expect(field).not.toHaveAttribute('aria-invalid'));
  });

  it('409 mostra a faixa e consulta /me de novo', async () => {
    const { user, submit, me } = await openFilledPage();
    teamAnswers({ code: 'CONFLICT', message: 'A equipe já existe.' }, 409);

    await user.click(submit);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível criar a equipe');
    expect(alert).toHaveTextContent('A equipe já existe.');
    await waitFor(() => expect(me.count).toBe(2));
  });

  it('409 segue para a tela do estado que o /me devolver', async () => {
    const { user, submit, path } = await openFilledPage();
    teamAnswers({ code: 'CONFLICT', message: 'A equipe já existe.' }, 409);
    meAnswers(MEMBER);
    projectsAnswers([{ id: 'p1', name: 'Atlas', slug: 'atlas' }]);

    await user.click(submit);

    await waitFor(() => expect(path()).toBe('/p/atlas'));
  });

  it('409 de endereço em uso aparece no campo, com o foco, e os valores ficam', async () => {
    const { user, submit, address, teamName, project, path } = await openFilledPage();
    teamAnswers(
      {
        code: 'CONFLICT',
        message: 'Este endereço já está em uso.',
        fields: { slug: 'Este endereço já está em uso.' },
      },
      409,
    );

    await user.click(submit);

    await waitFor(() => expect(address).toHaveAttribute('aria-invalid', 'true'));
    expect(address).toHaveAccessibleDescription(/Este endereço já está em uso\.$/);
    expect(address).toHaveFocus();
    expect(teamName).toHaveValue('Acme');
    expect(address).toHaveValue('acme');
    expect(project).toHaveValue('Atlas');
    expect(path()).toBe('/onboarding/equipe');
  });

  it('passou do limite de equipes: a faixa traz a mensagem da API e os valores ficam', async () => {
    const { user, submit, teamName } = await openFilledPage();
    teamAnswers(
      { code: 'RATE_LIMITED', message: 'Você já criou o máximo de equipes permitido (3).' },
      429,
    );

    await user.click(submit);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Você já criou o máximo de equipes permitido (3).');
    expect(teamName).toHaveValue('Acme');
  });

  it('"Voltar" leva à escolha, sem enviar nada', async () => {
    const { user, path } = await openPage();
    const received = teamAnswers(MEMBER);

    await user.click(screen.getByRole('link', { name: 'Voltar' }));

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Você ainda não faz parte de uma equipe',
      }),
    ).toBeVisible();
    expect(path()).toBe('/onboarding');
    expect(received).toEqual([]);
  });

  it('durante o envio, "Voltar" fica desativado e não navega', async () => {
    const { user, submit, path } = await openFilledPage();
    server.use(
      http.post(TEAM_URL, async () => {
        await delay('infinite');
        return HttpResponse.json(MEMBER);
      }),
    );

    await user.click(submit);

    const back = await screen.findByRole('button', { name: 'Voltar' });
    expect(back).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('link', { name: 'Voltar' })).toBeNull();
    await user.click(back);
    expect(path()).toBe('/onboarding/equipe');
  });

  it('sem a criação liberada, o endereço direto leva à escolha', async () => {
    seedSession();
    meAnswers(NO_TEAM_CLOSED);

    const app = renderApp('/onboarding/equipe');

    await waitFor(() => expect(app.path()).toBe('/onboarding'));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Você ainda não faz parte de uma equipe',
      }),
    ).toBeVisible();
  });

  it('sem resposta da API, a faixa pede para conferir a conexão e os valores ficam', async () => {
    const { user, submit, teamName, project, me, path } = await openFilledPage();
    server.use(http.post(TEAM_URL, () => HttpResponse.error()));

    await user.click(submit);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Confira sua conexão e tente de novo.',
    );
    expect(teamName).toHaveValue('Acme');
    expect(project).toHaveValue('Atlas');
    await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'false'));
    expect(me.count).toBe(1);

    teamAnswers(MEMBER);
    meStopsAnswering();
    await user.click(submit);
    await waitFor(() => expect(path()).toBe('/p/atlas'));
  });

  it('criada a equipe pelo teclado, o foco vai ao título do projeto', async () => {
    const { user, teamName, project, path } = await openPage();
    meStopsAnswering();
    teamAnswers(MEMBER);

    await user.type(teamName, 'Acme');
    await user.type(project, 'Atlas{Enter}');

    const title = await screen.findByRole('heading', { level: 1, name: 'Board' });
    expect(path()).toBe('/p/atlas');
    await waitFor(() => expect(title).toHaveFocus());
  });

  it('sair durante o envio não grava a resposta no cache', async () => {
    const { user, submit, path, client } = await openFilledPage();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let asked = false;
    let answered = false;
    server.use(
      http.post(TEAM_URL, async () => {
        asked = true;
        await gate;
        answered = true;
        return HttpResponse.json(MEMBER, { status: 201 });
      }),
    );
    logoutAnswers(204);
    await user.click(submit);
    await waitFor(() => expect(asked).toBe(true));

    await user.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => expect(path()).toBe('/login'));
    release();
    await waitFor(() => expect(answered).toBe(true));
    // Folga para a resposta ser tratada.
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(client.getQueryData(queryKeys.me('user-alex'))).toBeUndefined();
    expect(path()).toBe('/login');
  });

  it('durante a saída, "Criar equipe" fica desativado e não envia', async () => {
    const { user, submit, project } = await openFilledPage();
    const received = teamAnswers(MEMBER);
    signOutHangs();
    expect(submit).toHaveAttribute('aria-disabled', 'false');

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(submit).toHaveAttribute('aria-disabled', 'true'));
    expect(submit).not.toHaveAttribute('disabled');
    await user.click(submit);
    await user.type(project, '{Enter}');
    await pause();
    expect(received).toEqual([]);
  });

  it('sair logo depois de enviar, antes de a validação terminar, não cria a equipe', async () => {
    const { submit } = await openFilledPage();
    const received = teamAnswers(MEMBER);
    signOutHangs();

    // Sem esperar entre os dois: a validação do formulário é assíncrona.
    fireEvent.click(submit);
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await pause();

    expect(received).toEqual([]);
  });

  it('"Sair" encerra a sessão sem enviar o formulário', async () => {
    const { user, path } = await openFilledPage();
    logoutAnswers(204);

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    await waitFor(() => expect(path()).toBe('/login'));
    expect(storedSession()).toBeNull();
  });
});
