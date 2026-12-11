import { describe, expect, it } from 'vitest';
import {
  aplicarObservacao,
  type DeployState,
  detectadoDiverge,
  type ObservedDeploy,
  restaurarDetectado,
  restoreServiceSchema,
  SAME_DEPLOY_WINDOW_MS,
} from '../index';

const T1 = '2026-12-08T10:00:00.000Z';
const T2 = '2026-12-08T11:00:00.000Z';
const T3 = '2026-12-08T12:00:00.000Z';
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

// `base` deslocada em `ms` (a janela do "mesmo deploy" é medida em minutos, não em horas).
const shifted = (base: string, ms: number): string => new Date(Date.parse(base) + ms).toISOString();
const MIN = 60_000;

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

  it('a janela do mesmo deploy é de 5 minutos', () => {
    expect(SAME_DEPLOY_WINDOW_MS).toBe(5 * MIN);
  });

  it('o aviso do mesmo commit, dentro da janela, passa a ser a fonte da leitura, sem mudar a data nem gerar mudança', () => {
    const read = aplicarObservacao(empty, deploy({ source: 'code', deployedAt: T2 }), 'api').state;
    const { state, changes } = aplicarObservacao(
      read,
      // Hora um pouco diferente (o aviso sem hora vale o minuto do recebimento) e commit abreviado.
      deploy({ source: 'pipeline', deployedAt: shifted(T2, 40_000), commit: SHA.slice(0, 7) }),
      'api',
    );
    expect(state).toMatchObject({ origin: 'pipeline', deployedAt: T2 });
    expect(state.detected).toMatchObject({ origin: 'pipeline', deployedAt: T2, commit: SHA });
    expect(changes).toEqual([]);
  });

  it('o aviso do mesmo commit sobre um manual só troca a fonte do detectado', () => {
    const manual: DeployState = { branch: 'feat/ACME-12', deployedAt: T1, origin: 'manual', detected: null };
    const read = aplicarObservacao(manual, deploy({ source: 'code' }), 'api').state;
    const { state } = aplicarObservacao(read, deploy({ deployedAt: shifted(T2, MIN) }), 'api');
    expect(state).toMatchObject({ branch: 'feat/ACME-12', origin: 'manual' });
    expect(state.detected?.origin).toBe('pipeline');
  });

  describe('o mesmo commit na mesma branch do detectado', () => {
    const detectedBy = (source: 'pipeline' | 'code'): DeployState =>
      aplicarObservacao(empty, deploy({ source, deployedAt: T2 }), 'api').state;

    it('da mesma fonte e posterior é deploy novo, com o fluxo completo', () => {
      for (const source of ['pipeline', 'code'] as const) {
        const { state, changes } = aplicarObservacao(
          detectedBy(source),
          deploy({ source, deployedAt: T3 }),
          'api',
        );
        expect(state).toEqual({
          branch: 'feat/ACME-30',
          deployedAt: T3,
          origin: source,
          detected: { branch: 'feat/ACME-30', deployedAt: T3, commit: SHA, origin: source },
        });
        expect(changes).toEqual([{ field: 'deployedAt', service: 'api', from: T2, to: T3 }]);
      }
    });

    it('da mesma fonte e com hora igual ou anterior é o mesmo deploy lido de novo', () => {
      for (const source of ['pipeline', 'code'] as const) {
        const current = detectedBy(source);
        for (const deployedAt of [T2, T1]) {
          const result = aplicarObservacao(current, deploy({ source, deployedAt }), 'api');
          expect(result.state).toBe(current);
          expect(result.changes).toEqual([]);
        }
      }
    });

    it('de outra fonte, a até 5 minutos (para mais ou para menos, no limite inclusive), é o mesmo deploy', () => {
      for (const offset of [-SAME_DEPLOY_WINDOW_MS, -MIN, MIN, SAME_DEPLOY_WINDOW_MS]) {
        // A leitura já contada; o aviso chega a poucos minutos dela: toma o lugar como fonte.
        const told = aplicarObservacao(
          detectedBy('code'),
          deploy({ source: 'pipeline', deployedAt: shifted(T2, offset) }),
          'api',
        );
        expect(told.state).toMatchObject({ origin: 'pipeline', deployedAt: T2 });
        expect(told.state.detected).toMatchObject({ origin: 'pipeline', deployedAt: T2 });
        expect(told.changes).toEqual([]);

        // O aviso já contado; a leitura do mesmo deploy nunca toma o lugar dele.
        const first = detectedBy('pipeline');
        const reread = aplicarObservacao(
          first,
          deploy({ source: 'code', deployedAt: shifted(T2, offset) }),
          'api',
        );
        expect(reread.state).toBe(first);
        expect(reread.changes).toEqual([]);
      }
    });

    it('de outra fonte, posterior e a mais de 5 minutos, é deploy novo', () => {
      const deployedAt = shifted(T2, SAME_DEPLOY_WINDOW_MS + 1000);
      const { state, changes } = aplicarObservacao(
        detectedBy('pipeline'),
        deploy({ source: 'code', deployedAt }),
        'api',
      );
      expect(state).toMatchObject({ deployedAt, origin: 'code' });
      expect(state.detected).toMatchObject({ deployedAt, origin: 'code' });
      expect(changes).toEqual([{ field: 'deployedAt', service: 'api', from: T2, to: deployedAt }]);
    });

    it('de outra fonte, anterior e a mais de 5 minutos, é um deploy antigo lido de novo', () => {
      const current = detectedBy('code');
      const result = aplicarObservacao(
        current,
        deploy({ source: 'pipeline', deployedAt: shifted(T2, -(SAME_DEPLOY_WINDOW_MS + 1000)) }),
        'api',
      );
      expect(result.state).toBe(current);
      expect(result.changes).toEqual([]);
    });

    it('com a branch apagada à mão, o redeploy idêntico e posterior devolve a branch', () => {
      const cleared: DeployState = {
        ...detectedBy('code'),
        branch: null,
        deployedAt: null,
        origin: 'manual',
      };
      const { state, changes } = aplicarObservacao(cleared, deploy({ source: 'code', deployedAt: T3 }), 'api');
      expect(state).toMatchObject({ branch: 'feat/ACME-30', deployedAt: T3, origin: 'code' });
      expect(changes).toEqual([
        { field: 'branch', service: 'api', from: null, to: 'feat/ACME-30' },
        { field: 'deployedAt', service: 'api', from: null, to: T3 },
      ]);
    });

    it('num manual com outra branch digitada, o redeploy só muda o detectado', () => {
      const manual: DeployState = {
        ...detectedBy('code'),
        branch: 'feat/ACME-12',
        deployedAt: T1,
        origin: 'manual',
      };
      const { state, changes } = aplicarObservacao(manual, deploy({ source: 'code', deployedAt: T3 }), 'api');
      expect(state).toMatchObject({ branch: 'feat/ACME-12', deployedAt: T1, origin: 'manual' });
      expect(state.detected).toMatchObject({ deployedAt: T3 });
      expect(changes).toEqual([]);
    });
  });

  it('o mesmo commit em outra branch, mais tarde, é deploy novo', () => {
    const told = aplicarObservacao(empty, deploy({ branch: 'develop', deployedAt: T2 }), 'api').state;
    const { state, changes } = aplicarObservacao(
      told,
      deploy({ branch: 'release/1.2', deployedAt: T3, source: 'code' }),
      'api',
    );
    expect(state).toMatchObject({ branch: 'release/1.2', deployedAt: T3, origin: 'code' });
    expect(changes.map((change) => change.field)).toEqual(['branch', 'deployedAt']);
  });

  it('branch maior que a edição aceita não é aplicada', () => {
    const result = aplicarObservacao(empty, deploy({ branch: 'x'.repeat(201) }), 'api');
    expect(result.state).toEqual(empty);
    expect(aplicarObservacao(empty, deploy({ branch: 'x'.repeat(200) }), 'api').state.branch).toHaveLength(200);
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
