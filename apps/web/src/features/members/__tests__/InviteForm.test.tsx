import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { ALEX, INVITES_URL, membersBackend } from '../../../test/members';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';

const NOTICE = 'Nenhum e-mail é enviado; avise a pessoa.';

async function openForm() {
  seedSession();
  meAnswers(MEMBER);
  const backend = membersBackend();
  const app = renderApp('/equipe/membros');
  const panel = within(await screen.findByRole('region', { name: 'Convidar pessoa' }));
  return {
    ...app,
    backend,
    panel,
    email: panel.getByRole('textbox', { name: 'E-mail' }),
    role: panel.getByRole('combobox', { name: 'Papel' }),
    submit: panel.getByRole('button', { name: 'Convidar' }),
    status: panel.getByRole('status'),
    banner: () => panel.queryByRole('alert'),
  };
}

type Form = Awaited<ReturnType<typeof openForm>>;

async function choose(form: Form, option: string) {
  form.role.focus();
  await form.user.keyboard('{Enter}');
  await form.user.click(await screen.findByRole('option', { name: option }));
}

const refusal = (status: number, body: object) =>
  server.use(http.post(INVITES_URL, () => HttpResponse.json(body, { status })));

describe('InviteForm', () => {
  it('começa vazio, com o papel "Membro", e explica como a pessoa entra', async () => {
    const form = await openForm();

    expect(form.email).toHaveValue('');
    expect(form.email).toHaveAttribute('type', 'email');
    expect(form.email).toHaveAttribute('autocomplete', 'off');
    expect(form.email).toHaveAttribute('autocapitalize', 'none');
    expect(form.email).toHaveAttribute('spellcheck', 'false');
    expect(form.email).not.toHaveFocus();
    expect(form.role).toHaveTextContent('Membro');
    expect(
      form.panel.getByText(
        'A pessoa entra na equipe no primeiro login com o Google, usando o e-mail convidado.',
      ),
    ).toBeInTheDocument();
    expect(form.status).toBeEmptyDOMElement();
  });

  it('diz que nenhum e-mail é enviado, também na descrição do campo', async () => {
    const form = await openForm();

    expect(form.panel.getByText(NOTICE)).toBeInTheDocument();
    expect(form.email).toHaveAccessibleDescription(NOTICE);
  });

  it('admin convida, envia o e-mail normalizado e vê o pendente', async () => {
    const form = await openForm();
    await choose(form, 'Admin');

    await form.user.type(form.email, '  Fabio@Acme.Example ');
    await form.user.click(form.submit);

    const pending = screen.getByRole('list', { name: 'Convites pendentes' });
    expect(await within(pending).findByText('fabio@acme.example')).toBeInTheDocument();
    expect(form.backend.writes).toEqual([
      { method: 'POST', path: '/invites', body: { email: 'fabio@acme.example', role: 'admin' } },
    ]);
    await waitFor(() =>
      expect(form.status).toHaveTextContent(`Convite criado para fabio@acme.example. ${NOTICE}`),
    );
    expect(form.email).toHaveValue('');
    expect(form.role).toHaveTextContent('Membro');
    await waitFor(() => expect(form.email).toHaveFocus());
  });

  it('Enter no campo envia, e a confirmação some no envio seguinte', async () => {
    const form = await openForm();
    await form.user.type(form.email, 'fabio@acme.example{Enter}');
    await waitFor(() => expect(form.status).toHaveTextContent('Convite criado para'));

    await form.user.click(form.submit);

    expect(await form.panel.findByText('Informe o e-mail.')).toBeInTheDocument();
    await waitFor(() => expect(form.status).toBeEmptyDOMElement());
    expect(form.backend.writes).toHaveLength(1);
  });

  it.each([
    ['', 'Informe o e-mail.'],
    ['fabio@', 'Informe um e-mail válido.'],
    [`${'a'.repeat(250)}@acme.example`, 'O e-mail pode ter no máximo 254 caracteres.'],
  ])('e-mail inválido mostra erro sem chamar a API (%#)', async (typed, message) => {
    const form = await openForm();
    if (typed) await form.user.type(form.email, typed);

    await form.user.click(form.submit);

    expect(await form.panel.findByText(message)).toBeInTheDocument();
    expect(form.email).toHaveAttribute('aria-invalid', 'true');
    expect(form.email).toHaveAccessibleDescription(`${NOTICE} ${message}`);
    expect(form.email).toHaveFocus();
    expect(form.backend.writes).toEqual([]);
  });

  it.each([
    'Essa pessoa já faz parte da equipe.',
    'Já existe um convite pendente para este e-mail.',
  ])('409 aparece no campo E-mail: %s', async (message) => {
    const form = await openForm();
    refusal(409, { code: 'CONFLICT', message, fields: { email: message } });
    await form.user.type(form.email, 'bruno@acme.example');

    await form.user.click(form.submit);

    expect(await form.panel.findByText(message)).toBeInTheDocument();
    expect(form.email).toHaveAccessibleDescription(`${NOTICE} ${message}`);
    expect(form.email).toHaveValue('bruno@acme.example');
    await waitFor(() => expect(form.email).toHaveFocus());
    expect(form.banner()).not.toBeInTheDocument();
  });

  it('erro só do papel aparece no Select, que recebe o foco', async () => {
    const form = await openForm();
    refusal(400, {
      code: 'VALIDATION',
      message: 'Dados inválidos.',
      fields: { role: 'Escolha o papel.' },
    });
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    expect(await form.panel.findByText('Escolha o papel.')).toBeInTheDocument();
    await waitFor(() => expect(form.role).toHaveFocus());
    expect(form.role).toHaveAccessibleDescription('Escolha o papel.');
    expect(form.banner()).not.toBeInTheDocument();
  });

  it('erro sem campo aparece em faixa e mantém o digitado', async () => {
    const form = await openForm();
    refusal(500, { code: 'INTERNAL', message: 'Erro interno.' });
    await choose(form, 'Admin');
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    await waitFor(() => expect(form.banner()).toBeInTheDocument());
    expect(form.banner()).toHaveTextContent('Não foi possível criar o convite');
    expect(form.banner()).toHaveTextContent('Erro interno.');
    expect(form.email).toHaveValue('fabio@acme.example');
    expect(form.role).toHaveTextContent('Admin');
    await waitFor(() => expect(form.submit).toHaveAttribute('aria-disabled', 'false'));
    await waitFor(() => expect(form.email).toHaveFocus());
  });

  it('sem resposta, a faixa pede para conferir a conexão', async () => {
    const form = await openForm();
    server.use(http.post(INVITES_URL, () => HttpResponse.error()));
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    await waitFor(() =>
      expect(form.banner()).toHaveTextContent('Confira sua conexão e tente de novo.'),
    );
  });

  it('durante o envio o botão fica desativado sem perder o foco, e a situação é anunciada', async () => {
    const form = await openForm();
    server.use(http.post(INVITES_URL, () => new Promise<Response>(() => {})));
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
    expect(form.submit).toHaveAttribute('aria-disabled', 'true');
    expect(form.submit).not.toHaveAttribute('disabled');
    expect(form.submit).toHaveFocus();
    expect(form.email).toBeEnabled();
  });

  it('durante o envio, nem o botão nem o Enter enviam de novo', async () => {
    const form = await openForm();
    let calls = 0;
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(INVITES_URL, async () => {
        calls += 1;
        await gate;
        return HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 });
      }),
    );
    await form.user.type(form.email, 'fabio@acme.example');
    await form.user.click(form.submit);
    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));

    await form.user.click(form.submit);
    await form.user.type(form.email, '{Enter}');
    // Nem um e-mail inválido enviado no meio do caminho interrompe o primeiro envio.
    await form.user.clear(form.email);
    await form.user.type(form.email, '{Enter}');

    expect(form.status).toHaveTextContent('Criando o convite…');
    expect(calls).toBe(1);

    release();
    // O campo foi apagado durante o envio: o aviso diz de qual e-mail é a falha.
    await waitFor(() =>
      expect(form.banner()).toHaveTextContent(
        'O convite para fabio@acme.example falhou. Erro interno.',
      ),
    );
    expect(form.email).not.toHaveAttribute('aria-invalid');
    await waitFor(() => expect(form.email).toHaveFocus());
    await waitFor(() => expect(form.submit).toHaveAttribute('aria-disabled', 'false'));

    // Terminado o envio, dá para tentar outra vez.
    await form.user.type(form.email, 'fabio@acme.example{Enter}');
    await waitFor(() => expect(calls).toBe(2));
  });

  /** Segura o primeiro `POST` até `release()` e anota os corpos recebidos. */
  function holdInvite() {
    const sent: unknown[] = [];
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(INVITES_URL, async ({ request }) => {
        const { email, role } = (await request.json()) as { email: string; role: string };
        sent.push({ email, role });
        await gate;
        const invite = { id: `novo-${email}`, email, role, createdAt: '2026-11-28T12:00:00.000Z' };
        return HttpResponse.json(invite, { status: 201 });
      }),
    );
    return { sent, release: () => release() };
  }

  it('o que foi digitado durante o envio fica depois do sucesso', async () => {
    const form = await openForm();
    const api = holdInvite();
    await choose(form, 'Admin');
    await form.user.type(form.email, 'fabio@acme.example');
    await form.user.click(form.submit);
    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
    await form.user.clear(form.email);
    await form.user.type(form.email, 'gabi@acme.example');

    api.release();

    await waitFor(() =>
      expect(form.status).toHaveTextContent('Convite criado para fabio@acme.example.'),
    );
    await waitFor(() => expect(form.role).toHaveTextContent('Membro'));
    expect(form.email).toHaveValue('gabi@acme.example');
    expect(form.email).not.toHaveAttribute('aria-invalid');
    await waitFor(() => expect(form.email).toHaveFocus());
    await waitFor(() => expect(form.submit).toHaveAttribute('aria-disabled', 'false'));

    await form.user.click(form.submit);

    await waitFor(() =>
      expect(form.status).toHaveTextContent('Convite criado para gabi@acme.example.'),
    );
    expect(api.sent).toEqual([
      { email: 'fabio@acme.example', role: 'admin' },
      { email: 'gabi@acme.example', role: 'member' },
    ]);
    await waitFor(() => expect(form.email).toHaveValue(''));
  });

  const TAKEN = 'Essa pessoa já faz parte da equipe.';
  const internal = () =>
    HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 });

  it.each([
    [
      '409 com o erro no campo',
      () =>
        HttpResponse.json(
          { code: 'CONFLICT', message: TAKEN, fields: { email: TAKEN } },
          { status: 409 },
        ),
      TAKEN,
      'gabi@acme.example',
    ],
    ['500', internal, 'Erro interno.', 'gabi@acme.example'],
    [
      'sem resposta',
      () => HttpResponse.error(),
      'Confira sua conexão e tente de novo.',
      'gabi@acme.example',
    ],
    ['texto pela metade', internal, 'Erro interno.', 'gabi@'],
  ])(
    'falha com outro e-mail digitado avisa acima do botão, sem marcar o campo (%s)',
    async (_case, respond, reason, typed) => {
      const form = await openForm();
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      server.use(
        http.post(INVITES_URL, async () => {
          await gate;
          return respond();
        }),
      );
      await choose(form, 'Admin');
      await form.user.type(form.email, '  Fabio@Acme.Example');
      await form.user.click(form.submit);
      await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
      await form.user.clear(form.email);
      await form.user.type(form.email, typed);

      release();

      await waitFor(() => expect(form.banner()).toBeInTheDocument());
      expect(form.banner()).toHaveTextContent('Não foi possível criar o convite');
      // O e-mail como foi enviado, já normalizado.
      expect(form.banner()).toHaveTextContent(
        `O convite para fabio@acme.example falhou. ${reason}`,
      );
      await waitFor(() => expect(form.email).not.toHaveAttribute('aria-invalid'));
      expect(form.email).toHaveAccessibleDescription(NOTICE);
      expect(form.email).toHaveValue(typed);
      expect(form.role).toHaveTextContent('Admin');
      await waitFor(() => expect(form.email).toHaveFocus());
    },
  );

  it('depois do aviso, o próximo envio vale para o texto novo e o aviso some', async () => {
    const form = await openForm();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.post(INVITES_URL, async () => {
        await gate;
        return internal();
      }),
    );
    await form.user.type(form.email, 'fabio@acme.example');
    await form.user.click(form.submit);
    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
    await form.user.clear(form.email);
    await form.user.type(form.email, 'gabi@acme.example');
    release();
    await waitFor(() => expect(form.banner()).toBeInTheDocument());
    await waitFor(() => expect(form.submit).toHaveAttribute('aria-disabled', 'false'));
    const api = holdInvite();

    await form.user.click(form.submit);

    await waitFor(() => expect(form.banner()).not.toBeInTheDocument());
    api.release();
    await waitFor(() =>
      expect(form.status).toHaveTextContent('Convite criado para gabi@acme.example.'),
    );
    // O campo não mudou desde o envio: o sucesso o limpa.
    await waitFor(() => expect(form.email).toHaveValue(''));
  });

  it('um e-mail pela metade fica sem erro depois do sucesso', async () => {
    const form = await openForm();
    const api = holdInvite();
    await form.user.type(form.email, 'fabio@acme.example');
    await form.user.click(form.submit);
    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
    // Já houve um envio: o formulário valida enquanto a pessoa digita.
    await form.user.clear(form.email);
    await form.user.type(form.email, 'gabi@');
    await waitFor(() => expect(form.email).toHaveAttribute('aria-invalid', 'true'));

    api.release();

    await waitFor(() => expect(form.status).toHaveTextContent('Convite criado para'));
    await waitFor(() => expect(form.email).not.toHaveAttribute('aria-invalid'));
    expect(form.email).toHaveValue('gabi@');
    expect(form.panel.queryByText('Informe um e-mail válido.')).not.toBeInTheDocument();
    // Volta a "não enviado": o erro só reaparece no próximo envio.
    await form.user.type(form.email, 'acme');
    expect(form.email).not.toHaveAttribute('aria-invalid');
  });

  it('depois de um 403, a lista mostra o papel atual', async () => {
    const form = await openForm();
    server.use(
      http.post(INVITES_URL, () => {
        // Outra admin rebaixou a pessoa: o `/me` e a lista já respondem diferente.
        meAnswers({ ...MEMBER, role: 'member' });
        form.backend.set({ members: [{ ...ALEX, role: 'member' }], invites: [] });
        return HttpResponse.json(
          { code: 'FORBIDDEN', message: 'Só admins podem fazer isso.' },
          { status: 403 },
        );
      }),
    );
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    const people = screen.getByRole('list', { name: 'Pessoas na equipe' });
    expect(await within(people).findByText('Membro')).toBeInTheDocument();
    expect(within(people).queryByText('Admin')).not.toBeInTheDocument();
  });

  it('quem deixou de ser admin perde o formulário, e o foco vai à lista de pessoas', async () => {
    const form = await openForm();
    server.use(
      http.post(INVITES_URL, () => {
        meAnswers({ ...MEMBER, role: 'member' });
        return HttpResponse.json(
          { code: 'FORBIDDEN', message: 'Só admins podem fazer isso.' },
          { status: 403 },
        );
      }),
    );
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Convidar pessoa' })).not.toBeInTheDocument(),
    );
    const title = screen.getByRole('heading', { level: 2, name: 'Pessoas na equipe' });
    await waitFor(() => expect(title).toHaveFocus());
  });
});
