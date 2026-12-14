import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAccounts } from '../../../lib/accounts';
import { restartApp } from '../../../lib/navigation';
import { supabase } from '../../../lib/supabase';
import { MEMBER, meAnswers, renderApp } from '../../../test/renderApp';
import {
  ALEX,
  BIA,
  CAIO,
  DAVI,
  ELISA,
  logoutAnswers,
  logoutHeld,
  seedAccounts,
  seedSession,
  storedSession,
} from '../../../test/session';

// O jsdom não navega nem recarrega a página.
vi.mock('../../../lib/navigation', () => ({ restartApp: vi.fn() }));

beforeEach(() => vi.mocked(restartApp).mockClear());
afterEach(() => vi.restoreAllMocks());

async function openAsMember(path = '/p/atlas', title = 'Board', me: object = MEMBER) {
  seedSession();
  meAnswers(me);
  const app = renderApp(path);
  await screen.findByRole('heading', { level: 1, name: title });
  return app;
}

type App = Awaited<ReturnType<typeof openAsMember>>;

const avatar = () => screen.getByRole('button', { name: 'Alex Souza' });

async function openMenu(app: App) {
  await app.user.click(avatar());
  return screen.findByRole('menu', { name: 'Alex Souza' });
}

const item = (name: string | RegExp) => screen.getByRole('menuitem', { name });

const items = () => screen.getAllByRole('menuitem').map((node) => node.textContent);
const accountItems = () => screen.getAllByRole('menuitemradio');
const account = (name: string) => screen.getByRole('menuitemradio', { name: new RegExp(name) });

async function openWithAccounts(...accounts: Parameters<typeof seedAccounts>) {
  seedAccounts(...accounts);
  meAnswers(MEMBER);
  const app = renderApp('/p/atlas');
  await screen.findByRole('heading', { level: 1, name: 'Board' });
  await openMenu(app);
  return app;
}

/** No protótipo: o cliente da conta nova é criado dentro da ação. */
function watchGoogle() {
  const prototype = Object.getPrototypeOf(supabase.auth) as typeof supabase.auth;
  return vi
    .spyOn(prototype, 'signInWithOAuth')
    .mockResolvedValue({ data: { provider: 'google', url: 'x' }, error: null } as never);
}

describe('UserMenu', () => {
  it('o avatar é da pessoa: redondo, com as iniciais dela e o nome dela', async () => {
    await openAsMember();

    expect(avatar()).toHaveAttribute('aria-haspopup', 'menu');
    expect(avatar()).toHaveAttribute('aria-expanded', 'false');
    expect(avatar()).toHaveClass('rounded-full');
    expect(within(avatar()).getByText('AS')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Equipe Acme' })).not.toBeInTheDocument();
  });

  it('o menu diz quem é a pessoa e de qual equipe, e tem só as contas', async () => {
    const app = await openAsMember();

    const menu = await openMenu(app);

    // Com o menu aberto o resto da página sai da árvore acessível.
    expect(document.querySelector('[aria-haspopup="menu"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // Uma vez só: com uma conta não há um segundo bloco com os mesmos dados.
    expect(within(menu).getAllByText('Alex Souza')).toHaveLength(1);
    expect(within(menu).getAllByText('alex@acme.example')).toHaveLength(1);
    expect(within(menu).getByText('Equipe Acme')).toBeInTheDocument();
    // O endereço da equipe fica na Visão geral.
    expect(within(menu).queryByText('acme')).not.toBeInTheDocument();
    // O que é texto estático o leitor de tela lê como descrição do menu.
    expect(menu).toHaveAccessibleDescription(/alex@acme\.example.*Equipe Acme/);
    expect(items()).toEqual(['Adicionar conta', 'Sair']);
    expect(within(menu).queryByRole('menuitemradio')).not.toBeInTheDocument();
    // Nada de Membros, Conexões, Configurações ou troca de equipe.
    expect(within(menu).queryByRole('link')).not.toBeInTheDocument();
    expect(menu).not.toHaveTextContent(/Membros|Conexões|Configurações|Trocar|Criar nova|todas/);
    expect(screen.queryByRole('searchbox', { hidden: true })).not.toBeInTheDocument();
  });

  it.each([
    ['o nome de quem não tem nome na API', 'Sem nome'],
    ['um nome vazio', ''],
    ['o próprio e-mail como nome', 'alex@acme.example'],
  ])('conta sem nome (%s) usa o e-mail no lugar', async (_case, name) => {
    const app = await openAsMember('/p/atlas', 'Board', {
      ...MEMBER,
      user: { ...MEMBER.user, name },
    });
    const button = screen.getByRole('button', { name: 'alex@acme.example' });
    expect(within(button).getByText('al')).toHaveAttribute('aria-hidden', 'true');

    await app.user.click(button);
    const menu = await screen.findByRole('menu', { name: 'alex@acme.example' });

    expect(within(menu).getAllByText('alex@acme.example')).toHaveLength(1);
    expect(menu).not.toHaveTextContent('Sem nome');
  });

  it('Esc fecha, e o foco volta ao avatar', async () => {
    const app = await openAsMember();
    await openMenu(app);

    await app.user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(avatar()).toHaveFocus());
  });

  it('clique fora fecha, e o foco volta ao avatar', async () => {
    const app = await openAsMember();
    await openMenu(app);

    // Com o menu aberto o Radix desliga os cliques no resto da página (`pointer-events`), e é
    // no `body` que o clique de fora chega.
    await app.user.click(document.documentElement);

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(avatar()).toHaveFocus());
  });

  it('pelo teclado, Enter abre no primeiro item e Esc volta ao avatar', async () => {
    const app = await openAsMember();
    avatar().focus();

    await app.user.keyboard('{Enter}');

    await screen.findByRole('menu');
    await waitFor(() => expect(item('Adicionar conta')).toHaveFocus());
    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(avatar()).toHaveFocus());
  });

  it('Sair encerra a sessão e leva ao login', async () => {
    const logouts = logoutAnswers(204);
    const app = await openAsMember();
    await openMenu(app);

    await app.user.click(item('Sair'));

    expect(await screen.findByRole('button', { name: 'Continuar com Google' })).toBeInTheDocument();
    expect(app.path()).toBe('/login');
    expect(storedSession()).toBeNull();
    expect(logouts).toEqual(['local']);
  });

  it('mesmo com o servidor de login falhando, a pessoa sai', async () => {
    logoutAnswers(500);
    const app = await openAsMember();
    await openMenu(app);

    await app.user.click(item('Sair'));

    await waitFor(() => expect(app.path()).toBe('/login'));
  });
});

describe('UserMenu com várias contas', () => {
  it('marca a atual e oferece as outras, na ordem de entrada', async () => {
    seedAccounts(ALEX, BIA);
    // A atual é a segunda da lista: marcar não reordena.
    const list = readAccounts()!;
    localStorage.setItem(
      'env.contas',
      JSON.stringify({ ...list, accounts: [...list.accounts].reverse() }),
    );
    meAnswers(MEMBER);
    const app = renderApp('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    await openMenu(app);

    const group = screen.getByRole('group', { name: 'Contas' });
    const accounts = within(group).getAllByRole('menuitemradio');
    expect(accounts.map((node) => node.textContent)).toEqual([
      'Bia Limabia@acme.example',
      'Alex Souzaalex@acme.example',
    ]);
    expect(accounts[0]).toHaveAttribute('aria-checked', 'false');
    expect(accounts[1]).toHaveAttribute('aria-checked', 'true');
    // A marca não é só cor: um ícone, escondido do leitor de tela, que já lê o estado.
    const marks = accounts.map((node) => node.querySelector('svg'));
    expect(marks[0]).toBeNull();
    expect(marks[1]).toHaveAttribute('aria-hidden', 'true');
    expect(items()).toEqual(['Adicionar conta', 'Sair', 'Sair de todas as contas']);
  });

  it('conta sem nome ocupa uma linha só', async () => {
    await openWithAccounts(ALEX, { ...BIA, name: BIA.email });

    expect(accountItems()[1]).toHaveTextContent(/^bia@acme\.example$/);
  });

  it('escolher outra conta troca', async () => {
    const app = await openWithAccounts(ALEX, BIA);

    await app.user.click(account('Bia Lima'));

    expect(restartApp).toHaveBeenCalledWith('/');
    expect(readAccounts()?.current).toBe(BIA.storageKey);
  });

  it('escolher a atual só fecha o menu', async () => {
    const app = await openWithAccounts(ALEX, BIA);

    await app.user.click(account('Alex Souza'));

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(avatar()).toHaveFocus());
    expect(restartApp).not.toHaveBeenCalled();
    expect(readAccounts()?.current).toBe('env.auth');
  });

  it('pelo teclado, setas e Enter trocam', async () => {
    seedAccounts(ALEX, BIA);
    meAnswers(MEMBER);
    const app = renderApp('/p/atlas');
    await screen.findByRole('heading', { level: 1, name: 'Board' });
    avatar().focus();
    await app.user.keyboard('{Enter}');
    await waitFor(() => expect(account('Alex Souza')).toHaveFocus());

    await app.user.keyboard('{ArrowDown}');
    await waitFor(() => expect(account('Bia Lima')).toHaveFocus());
    await app.user.keyboard('{Enter}');

    expect(restartApp).toHaveBeenCalledWith('/');
    expect(readAccounts()?.current).toBe(BIA.storageKey);
  });

  it('Adicionar conta fecha o menu e vai ao Google', async () => {
    const google = watchGoogle();
    const app = await openWithAccounts(ALEX, BIA);

    await app.user.click(item('Adicionar conta'));

    await waitFor(() => expect(google).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(readAccounts()?.current).toBe('env.auth');
  });

  it('no limite, Adicionar conta fica desativado com o motivo', async () => {
    const google = watchGoogle();
    const app = await openWithAccounts(ALEX, BIA, CAIO, DAVI, ELISA);

    const add = item(/Adicionar conta/);
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toHaveTextContent('limite de 5 contas');
    // As setas pulam o item: o menu também conta o motivo.
    expect(screen.getByRole('menu')).toHaveAccessibleDescription(/Equipe Acme.*limite de 5 contas/);
    await app.user.click(add);
    expect(google).not.toHaveBeenCalled();
    expect(accountItems()).toHaveLength(5);
  });

  it('Sair de todas encerra as contas e vai ao login', async () => {
    const logouts = logoutAnswers(204);
    const app = await openWithAccounts(ALEX, BIA);

    await app.user.click(item('Sair de todas as contas'));

    await waitFor(() => expect(restartApp).toHaveBeenCalledWith('/login'));
    expect(logouts).toEqual(['local', 'local']);
    expect(readAccounts()?.accounts).toEqual([]);
  });

  it('sem armazenamento para a lista, o menu fica só com quem é e Sair', async () => {
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'env.contas') throw new DOMException('bloqueado');
      original.call(this, key, value);
    });
    const app = await openAsMember();
    const menu = await openMenu(app);

    expect(items()).toEqual(['Sair']);
    expect(within(menu).getByText('alex@acme.example')).toBeInTheDocument();
  });
});

describe('UserMenu saindo', () => {
  const announcement = () =>
    screen.getAllByRole('status', { hidden: true }).find((node) => node.matches('[aria-live]'));

  it.each([
    ['Sair', 'Sair de todas as contas', 1],
    ['Sair de todas as contas', 'Sair', 2],
  ])('em "%s", o menu espera sem aceitar outra ação de conta', async (chosen, other, requests) => {
    const logout = logoutHeld();
    const google = watchGoogle();
    const app = await openWithAccounts(ALEX, BIA);
    // Existe antes de ter texto, para o leitor de tela anunciar.
    expect(announcement()).toBeEmptyDOMElement();
    const chosenItem = () => item(new RegExp(`^${chosen}( ?saindo…)?$`));
    const otherItem = () => item(new RegExp(`^${other}$`));

    await app.user.click(chosenItem());

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(chosenItem()).toHaveFocus();
    expect(chosenItem()).toHaveAttribute('aria-disabled', 'true');
    // Sem `data-disabled`: o item continua no teclado.
    expect(chosenItem()).not.toHaveAttribute('data-disabled');
    expect(chosenItem()).toHaveTextContent('saindo…');
    expect(announcement()).toHaveTextContent('Saindo…');
    for (const node of [...accountItems(), item('Adicionar conta'), otherItem()]) {
      expect(node).toHaveAttribute('aria-disabled', 'true');
      expect(node).toHaveAttribute('data-disabled');
    }
    // As contas continuam as mesmas, mesmo com a lista já mudando.
    expect(accountItems()).toHaveLength(2);

    await app.user.keyboard('{Enter}');
    await app.user.click(chosenItem());
    await app.user.click(otherItem());
    await app.user.click(account('Bia Lima'));
    await app.user.click(item('Adicionar conta'));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    // Fechar não cancela, e reabrir mostra o mesmo estado.
    await app.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await openMenu(app);
    expect(chosenItem()).toHaveTextContent('saindo…');
    expect(accountItems()).toHaveLength(2);
    expect(otherItem()).toHaveAttribute('aria-disabled', 'true');
    expect(restartApp).not.toHaveBeenCalled();
    expect(google).not.toHaveBeenCalled();

    logout.release();

    await waitFor(() => expect(restartApp).toHaveBeenCalledTimes(1));
    expect(logout.scopes).toHaveLength(requests);
    // Até a recarga, nada volta a ficar ativo.
    expect(otherItem()).toHaveAttribute('aria-disabled', 'true');
  });
});
