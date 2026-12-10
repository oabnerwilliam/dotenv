import { describe, expect, it } from 'vitest';
import {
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
  it('marca o ambiente livre quando o deploy é depois de ele ficar livre', () => {
    expect(deployMarcaEmUso(livre, '2026-12-01T10:00:01.000Z')).toBe(true);
  });

  it('não marca um deploy anterior ou do mesmo instante em que ficou livre', () => {
    expect(deployMarcaEmUso(livre, '2026-12-01T10:00:00.000Z')).toBe(false);
    expect(deployMarcaEmUso(livre, '2026-11-30T10:00:00.000Z')).toBe(false);
  });

  it('só atua em ambiente livre: reservado, bloqueado ou em uso ficam como estão', () => {
    const deployedAt = '2026-12-02T10:00:00.000Z';
    expect(deployMarcaEmUso({ ...livre, status: 'reservado' }, deployedAt)).toBe(false);
    expect(deployMarcaEmUso({ ...livre, status: 'bloqueado' }, deployedAt)).toBe(false);
    expect(deployMarcaEmUso({ ...livre, usage: 'in_use', status: 'uso' }, deployedAt)).toBe(false);
  });

  it('uma data ilegível não marca', () => {
    expect(deployMarcaEmUso(livre, 'ontem')).toBe(false);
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
