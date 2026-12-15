import type { ErrorCode } from '@env/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  ALEX,
  BRUNO,
  CARLA,
  DAVI,
  ELISA,
  MEMBERS_URL,
  membersBackend,
} from '../../../test/members';
import { ME_URL, MEMBER, meAnswers, NO_TEAM_CLOSED, renderApp } from '../../../test/renderApp';
import { server } from '../../../test/server';
import { seedSession } from '../../../test/session';

const LAST_ADMIN = 'A equipe precisa de pelo menos um admin. Torne outra pessoa admin antes.';
const ACCEPTED = 'Este convite já foi aceito. A pessoa agora aparece entre os membros.';

const CANCEL_DAVI = 'Cancelar convite de davi@acme.example';
const REMOVE_BRUNO = 'Remover Bruno Lima (bruno@acme.example)';
const REMOVE_SELF = 'Remover Alex Souza (alex@acme.example)';
const PROMOTE_BRUNO = 'Tornar admin: Bruno Lima (bruno@acme.example)';
const DEMOTE_BRUNO = 'Tornar membro: Bruno Lima (bruno@acme.example)';
const DEMOTE_CARLA = 'Tornar membro: Carla Nunes (carla@acme.example)';
const DEMOTE_SELF = 'Tornar membro: Alex Souza (alex@acme.example)';

async function openPage() {
  seedSession();
  meAnswers(MEMBER);
  const backend = membersBackend();
  const app = renderApp('/equipe/membros');
  await screen.findByRole('list', { name: 'Pessoas na equipe' });
  return { ...app, backend };
}

type App = Awaited<ReturnType<typeof openPage>>;

const button = (name: string) => screen.getByRole('button', { name });
const heading = (name: string) => screen.getByRole('heading', { level: 2, name });
const people = () => heading('Pessoas na equipe');
const invites = () => heading('Convites pendentes');
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
/** O fechamento do modal mexe no foco num passo à parte: espera ele passar. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

async function openModal(app: App, trigger: string, title: string, confirmName = title) {
  await app.user.click(button(trigger));
  const dialog = await screen.findByRole('dialog', { name: title });
  const modal = within(dialog);
  return {
    dialog,
    modal,
    confirm: modal.getByRole('button', { name: confirmName }),
    status: modal.getByRole('status'),
    banner: () => modal.queryByRole('alert'),
  };
}

const cancelModal = (app: App) => openModal(app, CANCEL_DAVI, 'Cancelar convite');

const facts = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole('listitem')
    .map((item) => item.textContent);

/** A API recusa a gravação. `before` muda o mundo, como se outra pessoa tivesse agido. */
function refuse(
  method: 'patch' | 'delete',
  path: string,
  status: number,
  code: ErrorCode,
  message: string,
  before?: () => void,
) {
  server.use(
    http[method](`http://localhost:3333${path}`, () => {
      before?.();
      return HttpResponse.json({ code, message }, { status });
    }),
  );
}

/** Segura a resposta de uma gravação até o teste liberar. */
function hold(method: 'patch' | 'delete', path: string, body: object) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  server.use(
    http[method](`http://localhost:3333${path}`, async () => {
      await gate;
      return HttpResponse.json(body);
    }),
  );
  return () => release();
}

describe('ações de admin', () => {
  it('cada linha tem ações com nome que identifica a pessoa', async () => {
    await openPage();

    for (const name of [
      DEMOTE_SELF,
      REMOVE_SELF,
      PROMOTE_BRUNO,
      REMOVE_BRUNO,
      DEMOTE_CARLA,
      CANCEL_DAVI,
      'Cancelar convite de elisa@acme.example',
    ]) {
      expect(button(name)).toBeInTheDocument();
    }
  });
});

describe('cancelar convite', () => {
  it('pede confirmação antes de enviar, com o foco em "Fechar"', async () => {
    const app = await openPage();

    const { dialog, modal, confirm } = await cancelModal(app);

    expect(dialog).toHaveTextContent('Cancelar o convite de davi@acme.example?');
    expect(facts(dialog)).toEqual([
      'A pessoa não poderá entrar na equipe com este convite.',
      'Para liberar o acesso depois, convide de novo.',
    ]);
    expect(confirm).toBeEnabled();
    expect(modal.getByRole('button', { name: 'Manter convite' })).toBeInTheDocument();
    expect(modal.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
    await waitFor(() => expect(modal.getByRole('button', { name: 'Fechar' })).toHaveFocus());
    expect(app.backend.writes).toEqual([]);
  });

  it.each(['Escape', 'Manter convite', 'Fechar', 'clique fora'])(
    '%s não envia e devolve o foco ao botão',
    async (way) => {
      const app = await openPage();
      const { modal } = await cancelModal(app);

      if (way === 'Escape') await app.user.keyboard('{Escape}');
      else if (way === 'clique fora') {
        await app.user.click(document.querySelector('[data-scrim]')!);
      } else await app.user.click(modal.getByRole('button', { name: way }));

      await closed();
      await waitFor(() => expect(button(CANCEL_DAVI)).toHaveFocus());
      expect(app.backend.writes).toEqual([]);
    },
  );

  it('confirmar tira da lista e leva o foco ao título dos convites', async () => {
    const app = await openPage();
    const { confirm } = await cancelModal(app);

    await app.user.click(confirm);

    await closed();
    await waitFor(() => expect(screen.queryByText(DAVI.email)).not.toBeInTheDocument());
    await settle();
    expect(invites()).toHaveFocus();
    expect(app.backend.writes).toEqual([{ method: 'DELETE', path: '/invites/i1', body: null }]);
  });

  it('cancelar o último mostra "Nenhum convite pendente."', async () => {
    const app = await openPage();
    app.backend.set({ members: [ALEX], invites: [DAVI] });
    await app.client.invalidateQueries({ queryKey: ['members'] });
    await waitFor(() => expect(screen.queryByText(ELISA.email)).not.toBeInTheDocument());
    const { confirm } = await cancelModal(app);

    await app.user.click(confirm);

    expect(await screen.findByText('Nenhum convite pendente.')).toBeInTheDocument();
    await settle();
    expect(invites()).toHaveFocus();
  });

  it('durante o envio só o botão principal desativa e a situação é anunciada', async () => {
    const app = await openPage();
    hold('delete', '/invites/i1', DAVI);
    const { modal, confirm, status } = await cancelModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(status).toHaveTextContent('Cancelando o convite…'));
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleName('Cancelar convite');
    expect(modal.getByRole('button', { name: 'Manter convite' })).toBeEnabled();
  });

  it('fechar não cancela o pedido enviado, e o foco não se perde quando a linha some', async () => {
    const app = await openPage();
    const release = hold('delete', '/invites/i1', DAVI);
    const { modal, confirm } = await cancelModal(app);
    await app.user.click(confirm);
    await app.user.click(modal.getByRole('button', { name: 'Manter convite' }));
    await waitFor(() => expect(button(CANCEL_DAVI)).toHaveFocus());
    app.backend.set({ members: [ALEX, BRUNO, CARLA], invites: [ELISA] });

    release();

    await waitFor(() => expect(screen.queryByText(DAVI.email)).not.toBeInTheDocument());
    await waitFor(() => expect(invites()).toHaveFocus());
  });

  it('o sucesso de um pedido já fechado não fecha o modal aberto depois', async () => {
    const app = await openPage();
    const release = hold('delete', '/invites/i1', DAVI);
    const first = await cancelModal(app);
    await app.user.click(first.confirm);
    await app.user.keyboard('{Escape}');
    await closed();
    await openModal(app, REMOVE_BRUNO, 'Remover membro');
    app.backend.set({ members: [ALEX, BRUNO, CARLA], invites: [ELISA] });

    release();

    await waitFor(() => expect(screen.queryByText(DAVI.email)).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: 'Remover membro' })).toBeInTheDocument();
  });

  it('convite já aceito: faixa, lista atualizada, botão desativado e foco no título', async () => {
    const app = await openPage();
    refuse('delete', '/invites/i1', 409, 'STATE_CHANGED', ACCEPTED, () =>
      app.backend.set({
        members: [ALEX, BRUNO, CARLA, { ...BRUNO, id: 'm4', userId: 'u4', name: 'Davi Rocha' }],
        invites: [ELISA],
      }),
    );
    const { dialog, modal, confirm, banner } = await cancelModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível cancelar o convite');
    expect(banner()).toHaveTextContent(ACCEPTED);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: CANCEL_DAVI, hidden: true })).toBeNull(),
    );
    expect(screen.getByText('Davi Rocha')).toBeInTheDocument();
    expect(confirm).toBeDisabled();
    expect(dialog).toHaveTextContent('Cancelar o convite de davi@acme.example?');
    const keep = modal.getByRole('button', { name: 'Manter convite' });
    await waitFor(() => expect(keep).toHaveFocus());

    await app.user.click(keep);

    await closed();
    await settle();
    expect(invites()).toHaveFocus();
  });
});

describe('remover membro', () => {
  const removeModal = (app: App) => openModal(app, REMOVE_BRUNO, 'Remover membro');

  it('pede confirmação, e cancelar devolve o foco', async () => {
    const app = await openPage();

    const { dialog, modal, confirm } = await removeModal(app);

    expect(dialog).toHaveTextContent('Remover Bruno Lima (bruno@acme.example) da equipe?');
    expect(facts(dialog)).toEqual([
      'A pessoa perde o acesso na próxima ação no app.',
      'Um convite pendente para este e-mail também é cancelado.',
      'Para voltar, ela precisa de um novo convite.',
    ]);
    expect(confirm).toBeEnabled();
    expect(app.backend.writes).toEqual([]);

    await app.user.click(modal.getByRole('button', { name: 'Cancelar' }));

    await closed();
    await waitFor(() => expect(button(REMOVE_BRUNO)).toHaveFocus());
  });

  it('confirmar tira da lista e leva o foco ao título das pessoas', async () => {
    const app = await openPage();
    const { confirm } = await removeModal(app);

    await app.user.click(confirm);

    await closed();
    await waitFor(() => expect(screen.queryByText(BRUNO.email)).not.toBeInTheDocument());
    await settle();
    expect(people()).toHaveFocus();
    expect(app.backend.writes).toEqual([{ method: 'DELETE', path: '/members/m2', body: null }]);
  });

  it('tira também o convite pendente do mesmo e-mail', async () => {
    const app = await openPage();
    app.backend.set({
      members: [ALEX, BRUNO],
      invites: [{ ...DAVI, email: BRUNO.email }, ELISA],
    });
    await app.client.invalidateQueries({ queryKey: ['members'] });
    await screen.findByRole('button', { name: `Cancelar convite de ${BRUNO.email}` });
    const { confirm } = await removeModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(screen.queryByText(BRUNO.email)).not.toBeInTheDocument());
  });

  it('enviando, anuncia a situação', async () => {
    const app = await openPage();
    hold('delete', '/members/m2', BRUNO);
    const { confirm, status } = await removeModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(status).toHaveTextContent('Removendo o membro…'));
    expect(confirm).toBeDisabled();
  });

  it('sem resposta, a faixa pede para conferir a conexão e dá para tentar de novo', async () => {
    const app = await openPage();
    server.use(http.delete(`${MEMBERS_URL}/m2`, () => HttpResponse.error()));
    const { confirm, banner } = await removeModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível remover o membro');
    expect(banner()).toHaveTextContent('Confira sua conexão e tente de novo.');
    await waitFor(() => expect(confirm).toBeEnabled());
  });

  it('404 mostra a faixa, atualiza a lista e desativa o botão', async () => {
    const app = await openPage();
    refuse('delete', '/members/m2', 404, 'NOT_FOUND', 'Membro não encontrado.', () =>
      app.backend.set({ members: [ALEX, CARLA], invites: [] }),
    );
    const { dialog, confirm, banner } = await removeModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toHaveTextContent('Membro não encontrado.'));
    await waitFor(() => expect(screen.queryAllByText(CARLA.email)).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: REMOVE_BRUNO, hidden: true })).toBeNull(),
    );
    expect(confirm).toBeDisabled();
    expect(dialog).toHaveTextContent('Remover Bruno Lima (bruno@acme.example) da equipe?');

    await app.user.keyboard('{Escape}');

    await closed();
    await settle();
    expect(people()).toHaveFocus();
  });

  it('quem deixou de ser admin perde o modal e as ações, com o foco no título', async () => {
    const app = await openPage();
    refuse('delete', '/invites/i1', 403, 'FORBIDDEN', 'Só admins podem fazer isso.', () =>
      meAnswers({ ...MEMBER, role: 'member' }),
    );
    const { confirm } = await cancelModal(app);

    await app.user.click(confirm);

    await closed();
    await settle();
    expect(screen.queryByRole('button', { name: CANCEL_DAVI })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: REMOVE_BRUNO })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Convidar pessoa' })).not.toBeInTheDocument();
    expect(invites()).toHaveFocus();
  });

  it('quem perdeu o acesso vai à escolha de equipe', async () => {
    const app = await openPage();
    refuse('delete', '/members/m2', 403, 'NOT_INVITED', 'Você não faz parte da equipe.', () =>
      meAnswers(NO_TEAM_CLOSED),
    );
    const { confirm } = await removeModal(app);

    await app.user.click(confirm);

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    await settle();
    expect(title).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('quem perdeu o acesso vai à escolha de equipe mesmo se o /me falhar', async () => {
    const app = await openPage();
    refuse('delete', '/members/m2', 403, 'NOT_INVITED', 'Você não faz parte da equipe.', () =>
      meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500),
    );
    const { confirm } = await removeModal(app);

    await app.user.click(confirm);

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    await settle();
    expect(app.path()).toBe('/onboarding');
    expect(title).toHaveFocus();
    expect(screen.getByText(ALEX.email)).toBeInTheDocument();
    // Sem a casca: restam só os botões da tela.
    expect(screen.getAllByRole('button').map((item) => item.textContent)).toEqual([
      '>Criar equipe',
      'Entrar em equipe',
      'Sair',
    ]);
  });
});

describe('remover a si mesmo', () => {
  const selfModal = (app: App) =>
    openModal(app, REMOVE_SELF, 'Remover seu acesso', 'Remover meu acesso');

  it('tem texto próprio', async () => {
    const app = await openPage();

    const { dialog, modal } = await selfModal(app);

    expect(dialog).toHaveTextContent(
      'Remover o seu próprio acesso (alex@acme.example) à equipe Acme?',
    );
    expect(dialog).toHaveTextContent(
      'Você perde o acesso agora. Para voltar, um admin precisa convidar você de novo.',
    );
    expect(modal.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });

  it('confirmar leva à escolha de equipe, com o foco no título', async () => {
    const app = await openPage();
    server.use(
      http.delete(`${MEMBERS_URL}/m1`, () => {
        meAnswers(NO_TEAM_CLOSED);
        return HttpResponse.json(ALEX);
      }),
    );
    const { confirm } = await selfModal(app);

    await app.user.click(confirm);

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    expect(app.path()).toBe('/onboarding');
    await settle();
    expect(title).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('remover a si mesmo leva à escolha de equipe mesmo se o /me falhar', async () => {
    const app = await openPage();
    server.use(
      http.delete(`${MEMBERS_URL}/m1`, () => {
        meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
        return HttpResponse.json(ALEX);
      }),
    );
    const { confirm } = await selfModal(app);

    await app.user.click(confirm);

    const title = await screen.findByRole('heading', {
      level: 1,
      name: 'Você ainda não faz parte de uma equipe',
    });
    expect(app.path()).toBe('/onboarding');
    await settle();
    expect(title).toHaveFocus();
    expect(screen.getByText(ALEX.email)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').map((item) => item.textContent)).toEqual([
      '>Criar equipe',
      'Entrar em equipe',
      'Sair',
    ]);
  });

  it('um /me em andamento na hora da saída não devolve a casca', async () => {
    const app = await openPage();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let asked = false;
    server.use(
      http.get(ME_URL, async () => {
        asked = true;
        await gate;
        // A resposta antiga, pedida antes de a pessoa sair.
        return HttpResponse.json(MEMBER);
      }),
      http.delete(`${MEMBERS_URL}/m1`, () => {
        meAnswers({ code: 'INTERNAL', message: 'Erro interno.' }, 500);
        return HttpResponse.json(ALEX);
      }),
    );
    void app.client.refetchQueries({ queryKey: ['me'] });
    await waitFor(() => expect(asked).toBe(true));
    const { confirm } = await selfModal(app);

    await app.user.click(confirm);
    await waitFor(() => expect(app.path()).toBe('/onboarding'));
    release();
    await settle();

    expect(app.path()).toBe('/onboarding');
  });

  it('enviando, anuncia a situação', async () => {
    const app = await openPage();
    hold('delete', '/members/m1', ALEX);
    const { confirm, status } = await selfModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(status).toHaveTextContent('Removendo seu acesso…'));
    expect(confirm).toBeDisabled();
  });

  it('último admin: faixa no modal, que continua aberto com o botão ativo', async () => {
    const app = await openPage();
    refuse('delete', '/members/m1', 409, 'CONFLICT', LAST_ADMIN);
    const { confirm, banner } = await selfModal(app);

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível remover seu acesso');
    expect(banner()).toHaveTextContent(LAST_ADMIN);
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(screen.getByRole('dialog', { name: 'Remover seu acesso' })).toBeInTheDocument();
  });
});

describe('mudar papel', () => {
  it('tornar admin pede confirmação, atualiza a Tag e mantém o foco no mesmo botão', async () => {
    const app = await openPage();
    const trigger = button(PROMOTE_BRUNO);
    const { dialog, confirm } = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');
    expect(dialog).toHaveTextContent('Tornar Bruno Lima (bruno@acme.example) admin da equipe?');
    expect(facts(dialog)).toEqual([
      'Admins convidam pessoas, cancelam convites, removem membros e mudam papéis.',
    ]);
    expect(app.backend.writes).toEqual([]);

    await app.user.click(confirm);

    await closed();
    await waitFor(() => expect(trigger).toHaveAccessibleName(DEMOTE_BRUNO));
    await settle();
    expect(trigger).toHaveFocus();
    const row = trigger.closest('li')!;
    expect(within(row).getByText('Admin')).toBeInTheDocument();
    expect(within(row).queryByText('Membro')).not.toBeInTheDocument();
    expect(app.backend.writes).toEqual([
      { method: 'PATCH', path: '/members/m2', body: { role: 'admin' } },
    ]);
  });

  it('tornar outra pessoa membro explica o efeito', async () => {
    const app = await openPage();
    const trigger = button(DEMOTE_CARLA);

    const { dialog, confirm } = await openModal(app, DEMOTE_CARLA, 'Tornar membro');

    expect(dialog).toHaveTextContent('Tornar Carla Nunes (carla@acme.example) membro da equipe?');
    expect(facts(dialog)).toEqual([
      'A pessoa deixa de convidar, cancelar convites, remover membros e mudar papéis.',
      'Ela continua com acesso aos projetos.',
    ]);
    await app.user.click(confirm);

    await closed();
    await waitFor(() =>
      expect(trigger).toHaveAccessibleName('Tornar admin: Carla Nunes (carla@acme.example)'),
    );
    expect(app.backend.writes[0]?.body).toEqual({ role: 'member' });
  });

  it.each(['Escape', 'Cancelar'])('%s não envia e devolve o foco', async (way) => {
    const app = await openPage();
    const { modal } = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');

    if (way === 'Escape') await app.user.keyboard('{Escape}');
    else await app.user.click(modal.getByRole('button', { name: way }));

    await closed();
    await waitFor(() => expect(button(PROMOTE_BRUNO)).toHaveFocus());
    expect(app.backend.writes).toEqual([]);
  });

  it('enviando, anuncia a situação', async () => {
    const app = await openPage();
    hold('patch', '/members/m2', BRUNO);
    const { confirm, status } = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');

    await app.user.click(confirm);

    await waitFor(() => expect(status).toHaveTextContent('Mudando o papel…'));
    expect(confirm).toBeDisabled();
  });

  it('404 mostra a faixa, atualiza a lista e desativa o botão', async () => {
    const app = await openPage();
    refuse('patch', '/members/m2', 404, 'NOT_FOUND', 'Membro não encontrado.', () =>
      app.backend.set({ members: [ALEX, CARLA], invites: [] }),
    );
    const { confirm, banner } = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toHaveTextContent('Membro não encontrado.'));
    expect(banner()).toHaveTextContent('Não foi possível mudar o papel');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: PROMOTE_BRUNO, hidden: true })).toBeNull(),
    );
    expect(confirm).toBeDisabled();
  });

  it('rebaixar a si mesmo avisa, esconde as ações e leva o foco ao título das pessoas', async () => {
    const app = await openPage();
    server.use(
      http.patch(`${MEMBERS_URL}/m1`, () => {
        meAnswers({ ...MEMBER, role: 'member' });
        app.backend.set({ members: [{ ...ALEX, role: 'member' }, BRUNO, CARLA], invites: [] });
        return HttpResponse.json({ ...ALEX, role: 'member' });
      }),
    );
    const { dialog, confirm } = await openModal(app, DEMOTE_SELF, 'Tornar membro');
    expect(dialog).toHaveTextContent('Mudar o seu próprio papel (alex@acme.example) para membro?');
    expect(dialog).toHaveTextContent(
      'Você perde agora as ações de admin e não consegue desfazer sozinho. Outro admin precisa tornar você admin de novo.',
    );

    await app.user.click(confirm);

    await closed();
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Convidar pessoa' })).not.toBeInTheDocument(),
    );
    await settle();
    expect(screen.queryByRole('button', { name: REMOVE_BRUNO })).not.toBeInTheDocument();
    expect(people()).toHaveFocus();
  });

  it('rebaixar o último admin: faixa no modal, que continua aberto', async () => {
    const app = await openPage();
    refuse('patch', '/members/m1', 409, 'CONFLICT', LAST_ADMIN);
    const { confirm, banner } = await openModal(app, DEMOTE_SELF, 'Tornar membro');

    await app.user.click(confirm);

    await waitFor(() => expect(banner()).toBeInTheDocument());
    expect(banner()).toHaveTextContent('Não foi possível mudar o papel');
    expect(banner()).toHaveTextContent(LAST_ADMIN);
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(screen.getByRole('dialog', { name: 'Tornar membro' })).toBeInTheDocument();
  });

  it('reabrir começa sem a faixa', async () => {
    const app = await openPage();
    refuse('patch', '/members/m2', 500, 'INTERNAL', 'Erro interno.');
    const first = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');
    await app.user.click(first.confirm);
    await waitFor(() => expect(first.banner()).toBeInTheDocument());
    await app.user.keyboard('{Escape}');
    await closed();

    const again = await openModal(app, PROMOTE_BRUNO, 'Tornar admin');

    expect(again.banner()).not.toBeInTheDocument();
  });
});

describe('envio repetido', () => {
  const CONFIRMATIONS = [
    {
      action: 'cancelar convite',
      method: 'delete',
      path: '/invites/i1',
      open: (app: App) => cancelModal(app),
    },
    {
      action: 'remover',
      method: 'delete',
      path: '/members/m2',
      open: (app: App) => openModal(app, REMOVE_BRUNO, 'Remover membro'),
    },
    {
      action: 'remover a si mesmo',
      method: 'delete',
      path: '/members/m1',
      open: (app: App) => openModal(app, REMOVE_SELF, 'Remover seu acesso', 'Remover meu acesso'),
    },
    {
      action: 'mudar papel',
      method: 'patch',
      path: '/members/m2',
      open: (app: App) => openModal(app, PROMOTE_BRUNO, 'Tornar admin'),
    },
  ] as const;

  /** Conta os pedidos de gravação, que respondem com o que `respond` devolver. */
  function countWrites(
    method: 'patch' | 'delete',
    path: string,
    respond: () => Promise<Response> | Response,
  ) {
    const calls = { count: 0 };
    server.use(
      http[method](`http://localhost:3333${path}`, () => {
        calls.count += 1;
        return respond();
      }),
    );
    return calls;
  }

  it.each(CONFIRMATIONS)(
    'dois cliques seguidos em $action enviam um pedido só',
    async ({ method, path, open }) => {
      const app = await openPage();
      const calls = countWrites(method, path, () => new Promise<Response>(() => {}));
      const { confirm } = await open(app);

      // `fireEvent`: com `user.click`, o botão já poderia estar desativado no segundo clique.
      fireEvent.click(confirm);
      fireEvent.click(confirm);

      await waitFor(() => expect(confirm).toBeDisabled());
      // Folga para um segundo pedido, se houvesse, chegar à API.
      await settle();
      expect(calls.count).toBe(1);
    },
  );

  it.each(CONFIRMATIONS)(
    'depois de uma falha em $action, confirmar de novo envia outro pedido',
    async ({ method, path, open }) => {
      const app = await openPage();
      const calls = countWrites(method, path, () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'Erro interno.' }, { status: 500 }),
      );
      const { confirm, banner } = await open(app);
      await app.user.click(confirm);
      await waitFor(() => expect(banner()).toBeInTheDocument());
      await waitFor(() => expect(confirm).toBeEnabled());

      await app.user.click(confirm);

      await waitFor(() => expect(calls.count).toBe(2));
    },
  );
});

describe('atualização por fora', () => {
  it('se a linha do botão focado some, o foco vai ao título da seção', async () => {
    const app = await openPage();
    button(CANCEL_DAVI).focus();
    app.backend.set({ members: [ALEX, BRUNO, CARLA], invites: [ELISA] });

    await app.client.invalidateQueries({ queryKey: ['members'] });

    await waitFor(() => expect(screen.queryByText(DAVI.email)).not.toBeInTheDocument());
    await waitFor(() => expect(invites()).toHaveFocus());
    expect(app.backend.writes).toEqual([]);
  });
});
