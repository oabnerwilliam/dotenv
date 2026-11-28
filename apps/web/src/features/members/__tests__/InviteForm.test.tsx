import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { INVITES_URL, membersBackend } from '../../../test/members';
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
    await waitFor(() => expect(form.submit).toBeEnabled());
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

  it('durante o envio o botão fica desativado e a situação é anunciada', async () => {
    const form = await openForm();
    server.use(http.post(INVITES_URL, () => new Promise<Response>(() => {})));
    await form.user.type(form.email, 'fabio@acme.example');

    await form.user.click(form.submit);

    await waitFor(() => expect(form.status).toHaveTextContent('Criando o convite…'));
    expect(form.submit).toBeDisabled();
    expect(form.email).toBeEnabled();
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
