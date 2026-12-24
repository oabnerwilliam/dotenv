import { describe, expect, it } from 'vitest';
import {
  branchDoPr,
  deployMarcaEmUso,
  mergeLibera,
  statusLibera,
  statusNaoEncontrados,
  type PullRequestState,
} from '../index';

const livre = {
  usage: 'free' as const,
  status: 'livre' as const,
  usageSince: '2026-12-01T10:00:00.000Z',
};

describe('deployMarcaEmUso', () => {
  const feature = {
    deployedAt: '2026-12-01T10:00:01.000Z',
    branch: 'feat/ACME-1',
    baseBranches: ['main'],
  };

  it('marca o ambiente livre quando o deploy de uma branch fora da base é depois de ele ficar livre', () => {
    expect(deployMarcaEmUso(livre, feature)).toBe(true);
  });

  it('não marca um deploy anterior ou do mesmo instante em que ficou livre', () => {
    expect(deployMarcaEmUso(livre, { ...feature, deployedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      false,
    );
    expect(deployMarcaEmUso(livre, { ...feature, deployedAt: '2026-11-30T10:00:00.000Z' })).toBe(
      false,
    );
  });

  it('só atua em ambiente livre: reservado, bloqueado ou em uso ficam como estão', () => {
    const deploy = { ...feature, deployedAt: '2026-12-02T10:00:00.000Z' };
    expect(deployMarcaEmUso({ ...livre, status: 'reservado' }, deploy)).toBe(false);
    expect(deployMarcaEmUso({ ...livre, status: 'bloqueado' }, deploy)).toBe(false);
    expect(deployMarcaEmUso({ ...livre, usage: 'in_use', status: 'uso' }, deploy)).toBe(false);
  });

  it('uma data ilegível não marca', () => {
    expect(deployMarcaEmUso(livre, { ...feature, deployedAt: 'ontem' })).toBe(false);
  });

  it('deploy na branch base não marca: é o ambiente voltando ao neutro', () => {
    expect(deployMarcaEmUso(livre, { ...feature, branch: 'main' })).toBe(false);
  });

  it('com várias bases, qualquer uma delas não marca', () => {
    const baseBranches = ['main', 'release/1.x'];
    expect(deployMarcaEmUso(livre, { ...feature, baseBranches, branch: 'main' })).toBe(false);
    expect(deployMarcaEmUso(livre, { ...feature, baseBranches, branch: 'release/1.x' })).toBe(
      false,
    );
    expect(deployMarcaEmUso(livre, { ...feature, baseBranches })).toBe(true);
  });

  it('compara o texto exato: Main não é a base main', () => {
    expect(deployMarcaEmUso(livre, { ...feature, branch: 'Main' })).toBe(true);
  });
});

describe('statusLibera', () => {
  const chosen = ['Concluído', 'Closed'];
  const available = ['A fazer', 'Concluído', 'Closed'];

  it('libera quando o status do ticket é um dos escolhidos e existe na plataforma', () => {
    expect(statusLibera('Concluído', chosen, available)).toBe(true);
  });

  it('compara o nome exato, sem trocar maiúsculas', () => {
    expect(statusLibera('concluído', chosen, available)).toBe(false);
  });

  it('não libera sem lista da plataforma (dúvida) nem com status removido dela', () => {
    expect(statusLibera('Concluído', chosen, null)).toBe(false);
    expect(statusLibera('Concluído', chosen, ['A fazer'])).toBe(false);
  });

  it('não libera sem status ou com status fora da escolha', () => {
    expect(statusLibera(null, chosen, available)).toBe(false);
    expect(statusLibera('A fazer', chosen, available)).toBe(false);
  });
});

describe('statusNaoEncontrados', () => {
  it('lista os escolhidos que a plataforma não tem mais', () => {
    expect(statusNaoEncontrados(['Concluído', 'Antigo'], ['Concluído'])).toEqual(['Antigo']);
  });

  it('sem lista da plataforma, não afirma nada', () => {
    expect(statusNaoEncontrados(['Concluído'], null)).toEqual([]);
  });
});

describe('mergeLibera', () => {
  const SINCE = '2026-12-01T10:00:00.000Z';
  const AFTER = '2026-12-02T10:00:00.000Z';
  const merged = (base: string, mergedAt: string | null = AFTER): PullRequestState => ({
    state: 'merged',
    baseBranch: base,
    mergedAt,
  });

  it('libera quando todo serviço fora da base tem PR mesclado na base dele, depois de o ambiente ficar em uso', () => {
    expect(
      mergeLibera(
        [
          { baseBranches: ['main'], pr: merged('main') },
          { baseBranches: ['develop'], pr: merged('develop') },
        ],
        SINCE,
      ),
    ).toBe(true);
  });

  it('não libera sem serviço a conferir', () => {
    expect(mergeLibera([], SINCE)).toBe(false);
  });

  it('não libera com PR aberto, fechado sem mesclar, ausente ou mesclado em outra branch', () => {
    const ok = { baseBranches: ['main'], pr: merged('main') };
    const other = (pr: PullRequestState | null) =>
      mergeLibera([ok, { baseBranches: ['main'], pr }], SINCE);
    expect(other({ state: 'open', baseBranch: 'main', mergedAt: null })).toBe(false);
    expect(other({ state: 'closed', baseBranch: 'main', mergedAt: null })).toBe(false);
    expect(other(null)).toBe(false);
    expect(other(merged('release'))).toBe(false);
  });

  it('aceita qualquer uma das bases do serviço', () => {
    expect(mergeLibera([{ baseBranches: ['main', 'master'], pr: merged('master') }], SINCE)).toBe(
      true,
    );
  });

  it('PR mesclado antes de o ambiente ficar em uso, sem data ou com data ilegível não libera', () => {
    const one = (mergedAt: string | null) =>
      mergeLibera([{ baseBranches: ['main'], pr: merged('main', mergedAt) }], SINCE);
    expect(one('2026-11-30T10:00:00.000Z')).toBe(false);
    expect(one(SINCE)).toBe(false);
    expect(one(null)).toBe(false);
    expect(one('ontem')).toBe(false);
  });

  it('uma data de início ilegível não libera', () => {
    expect(mergeLibera([{ baseBranches: ['main'], pr: merged('main') }], 'ontem')).toBe(false);
  });
});

describe('branchDoPr', () => {
  const service = (
    branch: string | null,
    origin: 'manual' | 'code' | 'pipeline',
    featureBranch: string | null = null,
  ) => ({ branch, origin, featureBranch });

  it('fora da base, pergunta pela branch visível, venha de onde vier', () => {
    for (const origin of ['manual', 'code', 'pipeline'] as const) {
      expect(branchDoPr(service('feat/ACME-2', origin, 'feat/ACME-1'), ['main'])).toBe(
        'feat/ACME-2',
      );
    }
  });

  it('na base vinda de um deploy, pergunta pela lembrada', () => {
    for (const origin of ['code', 'pipeline'] as const) {
      expect(branchDoPr(service('main', origin, 'feat/ACME-1'), ['main'])).toBe('feat/ACME-1');
    }
  });

  it('na base digitada à mão, não há o que perguntar', () => {
    expect(branchDoPr(service('main', 'manual', 'feat/ACME-1'), ['main'])).toBeNull();
  });

  it('sem lembrança, com a lembrada que virou base ou sem branch, não há o que perguntar', () => {
    expect(branchDoPr(service('main', 'code'), ['main'])).toBeNull();
    expect(branchDoPr(service('main', 'code', 'develop'), ['main', 'develop'])).toBeNull();
    expect(branchDoPr(service(null, 'code', 'feat/ACME-1'), ['main'])).toBeNull();
  });
});
