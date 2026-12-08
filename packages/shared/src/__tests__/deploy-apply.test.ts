import { describe, expect, it } from 'vitest';
import {
  aplicarObservacao,
  type DeployState,
  detectadoDiverge,
  type ObservedDeploy,
  restaurarDetectado,
  restoreServiceSchema,
} from '../index';

const T1 = '2026-12-08T10:00:00.000Z';
const T2 = '2026-12-08T11:00:00.000Z';
const T3 = '2026-12-08T12:00:00.000Z';
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

const empty: DeployState = { branch: null, deployedAt: null, origin: 'manual', detected: null };

const deploy = (over: Partial<ObservedDeploy> = {}): ObservedDeploy => ({
  branch: 'feat/ACME-30',
  deployedAt: T2,
  commit: SHA,
  source: 'pipeline',
  ...over,
});

describe('aplicarObservacao', () => {
  it('serviço vazio recebe o deploy, com a origem da fonte', () => {
    const { state, changes } = aplicarObservacao(empty, deploy(), 'api');
    expect(state).toEqual({
      branch: 'feat/ACME-30',
      deployedAt: T2,
      origin: 'pipeline',
      detected: { branch: 'feat/ACME-30', deployedAt: T2, commit: SHA, origin: 'pipeline' },
    });
    expect(changes).toEqual([
      { field: 'branch', service: 'api', from: null, to: 'feat/ACME-30' },
      { field: 'deployedAt', service: 'api', from: null, to: T2 },
    ]);
  });

  it('no automático, cada deploy novo muda o visível', () => {
    const auto = aplicarObservacao(empty, deploy({ source: 'code' }), 'api').state;
    const { state, changes } = aplicarObservacao(
      auto,
      deploy({ branch: 'feat/ACME-31', deployedAt: T3, source: 'code', commit: 'ff' }),
      'api',
    );
    expect(state.branch).toBe('feat/ACME-31');
    expect(state.origin).toBe('code');
    expect(changes.map((change) => change.field)).toEqual(['branch', 'deployedAt']);
  });

  it('valor manual nunca é sobrescrito: só o detectado muda', () => {
    const manual: DeployState = { branch: 'feat/ACME-12', deployedAt: T1, origin: 'manual', detected: null };
    const { state, changes } = aplicarObservacao(manual, deploy(), 'api');
    expect(state).toMatchObject({ branch: 'feat/ACME-12', deployedAt: T1, origin: 'manual' });
    expect(state.detected?.branch).toBe('feat/ACME-30');
    expect(changes).toEqual([]);
  });

  it('manual só com data (sem branch) também é protegido', () => {
    const manual: DeployState = { branch: null, deployedAt: T1, origin: 'manual', detected: null };
    expect(aplicarObservacao(manual, deploy(), 'api').state.branch).toBeNull();
  });

  it('deploy da mesma branch que a manual volta ao automático', () => {
    const manual: DeployState = { branch: 'feat/ACME-30', deployedAt: T1, origin: 'manual', detected: null };
    const { state, changes } = aplicarObservacao(manual, deploy(), 'api');
    expect(state).toMatchObject({ branch: 'feat/ACME-30', deployedAt: T2, origin: 'pipeline' });
    expect(changes).toEqual([{ field: 'deployedAt', service: 'api', from: T1, to: T2 }]);
  });

  it('observação mais antiga que a detectada não muda nada', () => {
    const current = aplicarObservacao(empty, deploy({ deployedAt: T3 }), 'api').state;
    const result = aplicarObservacao(current, deploy({ branch: 'velha', deployedAt: T2 }), 'api');
    expect(result.state).toEqual(current);
    expect(result.changes).toEqual([]);
  });

  it('a mesma observação de novo não muda nada', () => {
    const current = aplicarObservacao(empty, deploy(), 'api').state;
    const result = aplicarObservacao(current, deploy(), 'api');
    expect(result.state).toEqual(current);
    expect(result.changes).toEqual([]);
  });

  it('o aviso substitui a leitura do mesmo commit, mesmo com hora anterior', () => {
    const read = aplicarObservacao(empty, deploy({ source: 'code', deployedAt: T3 }), 'api').state;
    const { state } = aplicarObservacao(
      read,
      deploy({ source: 'pipeline', deployedAt: T2, commit: SHA.slice(0, 7) }),
      'api',
    );
    expect(state.origin).toBe('pipeline');
    expect(state.detected).toMatchObject({ origin: 'pipeline', deployedAt: T2 });
  });

  it('a leitura não substitui o aviso do mesmo commit', () => {
    const told = aplicarObservacao(empty, deploy({ deployedAt: T2 }), 'api').state;
    const { state } = aplicarObservacao(told, deploy({ source: 'code', deployedAt: T2 }), 'api');
    expect(state.origin).toBe('pipeline');
  });

  it('o aviso sem commit não substitui uma leitura mais nova', () => {
    const read = aplicarObservacao(empty, deploy({ source: 'code', deployedAt: T3 }), 'api').state;
    const { state } = aplicarObservacao(read, deploy({ commit: null, deployedAt: T2 }), 'api');
    expect(state.origin).toBe('code');
  });
});

describe('restaurarDetectado', () => {
  it('volta ao detectado e passa a origem para a fonte', () => {
    const manual = aplicarObservacao(
      { branch: 'feat/ACME-12', deployedAt: T1, origin: 'manual', detected: null },
      deploy(),
      'api',
    ).state;
    const { state, changes } = restaurarDetectado(manual, 'api')!;
    expect(state).toMatchObject({ branch: 'feat/ACME-30', deployedAt: T2, origin: 'pipeline' });
    expect(changes).toEqual([
      { field: 'branch', service: 'api', from: 'feat/ACME-12', to: 'feat/ACME-30' },
      { field: 'deployedAt', service: 'api', from: T1, to: T2 },
    ]);
  });

  it('sem detectado, devolve null', () => {
    expect(restaurarDetectado(empty, 'api')).toBeNull();
  });
});

describe('detectadoDiverge', () => {
  const detected = { branch: 'feat/ACME-30', deployedAt: T2, origin: 'code' as const };

  it('manual diferente do detectado diverge', () => {
    expect(detectadoDiverge({ branch: 'feat/ACME-12', deployedAt: T2, origin: 'manual', detected })).toBe(
      true,
    );
  });

  it('manual igual ao detectado não diverge (datas pelo instante)', () => {
    expect(
      detectadoDiverge({
        branch: 'feat/ACME-30',
        deployedAt: '2026-12-08T11:00:00Z',
        origin: 'manual',
        detected,
      }),
    ).toBe(false);
  });

  it('automático e sem detectado não divergem', () => {
    expect(detectadoDiverge({ branch: 'x', deployedAt: T1, origin: 'code', detected })).toBe(false);
    expect(detectadoDiverge({ branch: 'x', deployedAt: T1, origin: 'manual', detected: null })).toBe(
      false,
    );
  });
});

describe('restoreServiceSchema', () => {
  it('exige a versão', () => {
    expect(restoreServiceSchema.safeParse({ version: 3 }).success).toBe(true);
    expect(restoreServiceSchema.safeParse({}).success).toBe(false);
  });
});
