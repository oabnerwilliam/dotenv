import type { SafeFetch, SafeResponse } from '../../../common/safe-fetch';
import { ProviderError } from '../../types';
import { GitHubCodeProvider } from '../github-code-provider';

const CONNECTION = { baseUrl: null, token: 'ghp_segredo_que_nunca_vaza' };
const REPO = 'acme/atlas-ui';

// Um GitHub de mentira: a resposta é escolhida pelo endereço pedido.
function fakeGitHub(answer: Partial<SafeResponse>) {
  const urls: string[] = [];
  const safeFetch: SafeFetch = async (url) => {
    urls.push(url);
    return { status: 200, headers: {}, body: '', ...answer };
  };
  return { provider: new GitHubCodeProvider(safeFetch), urls };
}

const json = (value: unknown) => ({ status: 200, headers: {}, body: JSON.stringify(value) });
const pull = (extra: object = {}) => ({
  number: 7,
  html_url: 'https://git.acme.example/acme/atlas-ui/pull/7',
  state: 'closed',
  merged_at: '2026-12-01T10:00:00Z',
  base: { ref: 'main' },
  ...extra,
});

describe('getPullRequest', () => {
  it('pede o PR mais recente da branch no repositório e conta o que foi mesclado', async () => {
    const { provider, urls } = fakeGitHub(json([pull()]));

    expect(await provider.getPullRequest(CONNECTION, REPO, 'feat/ACME-1-tela')).toEqual({
      state: 'merged',
      baseBranch: 'main',
      mergedAt: '2026-12-01T10:00:00.000Z',
      url: 'https://git.acme.example/acme/atlas-ui/pull/7',
    });
    const url = new URL(urls[0]!);
    expect(url.pathname).toBe('/repos/acme/atlas-ui/pulls');
    expect(url.searchParams.get('head')).toBe('acme:feat/ACME-1-tela');
    expect(url.searchParams.get('state')).toBe('all');
    expect(url.searchParams.get('per_page')).toBe('1');
  });

  it('aberto é aberto; fechado sem mesclar é fechado', async () => {
    const open = fakeGitHub(json([pull({ state: 'open', merged_at: null })]));
    expect((await open.provider.getPullRequest(CONNECTION, REPO, 'x'))?.state).toBe('open');
    const closed = fakeGitHub(json([pull({ merged_at: null })]));
    expect((await closed.provider.getPullRequest(CONNECTION, REPO, 'x'))?.state).toBe('closed');
  });

  it('sem PR, ou 404 (repositório fora do alcance do token), devolve nulo', async () => {
    expect(await fakeGitHub(json([])).provider.getPullRequest(CONNECTION, REPO, 'x')).toBeNull();
    expect(
      await fakeGitHub({ status: 404 }).provider.getPullRequest(CONNECTION, REPO, 'x'),
    ).toBeNull();
  });

  it('resposta fora do formato, ou PR sem a base, vira indisponível', async () => {
    await expect(
      fakeGitHub(json({ message: 'x' })).provider.getPullRequest(CONNECTION, REPO, 'x'),
    ).rejects.toMatchObject({ reason: 'unavailable' });
    await expect(
      fakeGitHub(json([pull({ base: {} })])).provider.getPullRequest(CONNECTION, REPO, 'x'),
    ).rejects.toMatchObject({ reason: 'unavailable' });
  });

  it('recusas da plataforma seguem o vocabulário da conexão', async () => {
    await expect(
      fakeGitHub({ status: 401 }).provider.getPullRequest(CONNECTION, REPO, 'x'),
    ).rejects.toMatchObject({ reason: 'invalid_credential' });
    await expect(
      fakeGitHub({ status: 429 }).provider.getPullRequest(CONNECTION, REPO, 'x'),
    ).rejects.toMatchObject({ reason: 'rate_limited' });
  });

  it('repositório fora do formato ou branch com caractere de controle nunca vai à plataforma', async () => {
    const { provider, urls } = fakeGitHub(json([]));
    await expect(provider.getPullRequest(CONNECTION, '../etc', 'x')).rejects.toBeInstanceOf(
      ProviderError,
    );
    await expect(provider.getPullRequest(CONNECTION, REPO, 'x\ny')).rejects.toBeInstanceOf(
      ProviderError,
    );
    expect(urls).toHaveLength(0);
  });
});
