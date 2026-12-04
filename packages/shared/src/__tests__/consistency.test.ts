import { describe, expect, it } from 'vitest';
import { analisarBranches, BRANCH_MAX } from '../index';

// O padrão de fábrica de um projeto (o `@default` do banco).
const DEFAULT = String.raw`[A-Z]+-\d+`;

type Entrada = Parameters<typeof analisarBranches>[0];
type Servico = Entrada['servicos'][number];

const NOMES = ['web', 'api', 'worker', 'batch'];

function servico(nome: string, ordem: number, branch: string | null, branchBase = 'main'): Servico {
  return { nome, ordem, branch, branchBase };
}

// Um serviço para cada branch, na ordem de `NOMES`, todos com a base `main`.
function servicos(...branches: (string | null)[]): Servico[] {
  return branches.map((branch, ordem) => servico(NOMES[ordem]!, ordem, branch));
}

function analisar(lista: Servico[], extra: Partial<Entrada> = {}) {
  return analisarBranches({
    servicos: lista,
    regexTicket: DEFAULT,
    ticketDoAmbiente: null,
    ...extra,
  });
}

describe('analisarBranches', () => {
  it('quatro iguais ficam alinhados', () => {
    const branch = 'feat/atl-12-filtros';

    expect(analisar(servicos(branch, branch, branch, branch))).toEqual({
      total: 4,
      alinhados: 4,
      divergentes: [],
      principal: 'web',
    });
  });

  it('nomes diferentes com o mesmo ticket alinham', () => {
    expect(analisar(servicos('feat/atl-12-tela', 'fix/ATL-12-rota'))).toEqual({
      total: 2,
      alinhados: 2,
      divergentes: [],
      principal: 'web',
    });
  });

  // `web` e `worker` não têm nada em comum, mas os dois combinam com `api`: o primeiro pelo
  // ticket e o segundo por estarem ambos na própria base.
  it('branches com nomes diferentes e o mesmo ticket formam um grupo, em qualquer ordem', () => {
    const lista = [
      servico('web', 0, 'fix/atl-12-tela'),
      servico('api', 1, 'release/atl-12'),
      servico('worker', 2, 'atl-12'),
      servico('batch', 3, 'solta'),
    ];

    expect(analisar(lista)).toMatchObject({ alinhados: 3, divergentes: ['batch'] });
    // A mesma união quando o elo chega por último.
    const invertida = lista.map((item) => ({ ...item, ordem: 10 - item.ordem }));
    expect(analisar(invertida)).toMatchObject({ alinhados: 3, divergentes: ['batch'] });
  });

  it('main e master nas próprias bases alinham', () => {
    const lista = [servico('web', 0, 'main', 'main'), servico('api', 1, 'master', 'master')];

    expect(analisar(lista)).toEqual({
      total: 2,
      alinhados: 2,
      divergentes: [],
      principal: 'web',
    });
  });

  it('uma feature e dois na própria base: a base é neutra e o principal é a feature', () => {
    const lista = [
      servico('web', 0, 'feat/atl-12-x', 'main'),
      servico('api', 1, 'main', 'main'),
      servico('worker', 2, 'master', 'master'),
    ];

    expect(analisar(lista)).toEqual({
      total: 3,
      alinhados: 3,
      divergentes: [],
      principal: 'web',
    });
  });

  it('três na feature e batch na base: batch é neutro, 4/4', () => {
    const branch = 'feat/atl-12-filtros';

    expect(analisar(servicos(branch, branch, branch, 'main'))).toEqual({
      total: 4,
      alinhados: 4,
      divergentes: [],
      principal: 'web',
    });
  });

  it('o neutro vem primeiro na ordem, mas o principal é quem tem branch própria', () => {
    const lista = servicos('main', 'feat/atl-12-x', 'feat/atl-12-y');

    expect(analisar(lista)).toMatchObject({ alinhados: 3, principal: 'api' });
  });

  it('a base é por serviço: main com base develop não é neutro e forma o próprio grupo', () => {
    const lista = [
      servico('web', 0, 'main', 'develop'),
      servico('api', 1, 'develop', 'develop'),
      servico('worker', 2, 'feat/atl-1-a'),
    ];

    expect(analisar(lista)).toEqual({
      total: 3,
      alinhados: 2,
      divergentes: ['worker'],
      principal: 'web',
    });
  });

  it('a base com ticket no nome continua neutra e não entra no desempate', () => {
    const lista = [
      servico('web', 0, 'release/atl-1', 'release/atl-1'),
      servico('api', 1, 'feat/atl-1-a'),
      servico('worker', 2, 'feat/vega-2-a'),
    ];

    expect(analisar(lista, { ticketDoAmbiente: 'ATL-1' })).toEqual({
      total: 3,
      alinhados: 2,
      divergentes: ['worker'],
      principal: 'api',
    });
  });

  it('duas features sem ticket em comum continuam divergentes, com a base neutra', () => {
    const lista = servicos('feat/frete', 'feat/cep', 'main');

    expect(analisar(lista)).toEqual({
      total: 3,
      alinhados: 2,
      divergentes: ['api'],
      principal: 'web',
    });
  });

  it('dois tickets diferentes divergem mesmo com serviços na base', () => {
    const lista = servicos('feat/atl-1-a', 'feat/atl-1-b', 'feat/vega-2-a', 'main');

    expect(analisar(lista)).toEqual({
      total: 4,
      alinhados: 3,
      divergentes: ['worker'],
      principal: 'web',
    });
  });

  it.each(['VEGA-2', 'vega-2', 'Vega-2'])(
    'empate 2x2 decidido pelo ticket do ambiente, em qualquer caixa: %s',
    (ticketDoAmbiente) => {
      const lista = servicos('feat/atl-1-a', 'feat/atl-1-b', 'feat/Vega-2-a', 'feat/vega-2-b');

      expect(analisar(lista, { ticketDoAmbiente })).toEqual({
        total: 4,
        alinhados: 2,
        divergentes: ['web', 'api'],
        principal: 'worker',
      });
    },
  );

  it('o ticket do ambiente só desempata: não vence um grupo maior', () => {
    const lista = servicos('feat/atl-1-a', 'feat/atl-1-b', 'feat/vega-2-a');

    expect(analisar(lista, { ticketDoAmbiente: 'VEGA-2' })).toMatchObject({
      alinhados: 2,
      divergentes: ['worker'],
      principal: 'web',
    });
  });

  it.each([null, '', 'LYRA-9'])(
    'sem ticket que desempate, vence o menor ordem: %s',
    (ticketDoAmbiente) => {
      const lista = servicos('feat/atl-1-a', 'feat/vega-2-a', 'feat/vega-2-b', 'feat/atl-1-b');

      expect(analisar(lista, { ticketDoAmbiente })).toMatchObject({
        alinhados: 2,
        divergentes: ['api', 'worker'],
        principal: 'web',
      });
    },
  );

  it('a ordem de entrada não muda o resultado', () => {
    const lista = servicos('solta', 'feat/atl-1-a', 'outra', 'feat/atl-1-b');
    const esperado = {
      total: 4,
      alinhados: 2,
      divergentes: ['web', 'worker'],
      principal: 'api',
    };

    expect(analisar(lista)).toEqual(esperado);
    expect(analisar([...lista].reverse())).toEqual(esperado);
    expect(analisar([lista[2]!, lista[0]!, lista[3]!, lista[1]!])).toEqual(esperado);
  });

  it('não altera a lista recebida', () => {
    const lista = servicos('main', 'solta').reverse();
    const copia = structuredClone(lista);

    analisar(lista);

    expect(lista).toEqual(copia);
  });

  it('o nome da branch é comparado como texto exato', () => {
    expect(analisar(servicos('Ajuste', 'ajuste'))).toMatchObject({
      alinhados: 1,
      divergentes: ['api'],
    });
  });

  it.each([null, ''])('branch %j fora do total', (semBranch) => {
    expect(analisar(servicos(semBranch, 'solta', 'solta'))).toEqual({
      total: 2,
      alinhados: 2,
      divergentes: [],
      principal: 'api',
    });
  });

  it.each([
    ['sem serviços', []],
    ['todos sem branch', servicos(null, null)],
  ])('nenhuma branch: total 0 e principal null (%s)', (_caso, lista) => {
    expect(analisar(lista)).toEqual({ total: 0, alinhados: 0, divergentes: [], principal: null });
  });

  it('principal é o de menor ordem da referência', () => {
    const lista = [
      servico('batch', 30, 'feat/atl-1-a'),
      servico('web', 10, 'solta'),
      servico('worker', 20, 'feat/atl-1-b'),
    ];

    expect(analisar(lista).principal).toBe('worker');
  });

  it('regex inválida agrupa só por nome, e a base continua neutra', () => {
    const lista = [
      servico('web', 0, 'feat/atl-1-a'),
      servico('api', 1, 'feat/atl-1-b'),
      servico('worker', 2, 'igual'),
      servico('batch', 3, 'igual'),
      servico('jobs', 4, 'main'),
    ];

    expect(analisar(lista, { regexTicket: '(', ticketDoAmbiente: 'ATL-1' })).toEqual({
      total: 5,
      alinhados: 3,
      divergentes: ['web', 'api'],
      principal: 'worker',
    });
  });

  it('branch no limite de 255 ainda procura o ticket', () => {
    const longa = 'atl-1-'.padEnd(BRANCH_MAX, 'x');

    expect(BRANCH_MAX).toBe(255);
    expect(analisar(servicos(longa, 'atl-1-curta'))).toMatchObject({ alinhados: 2 });
  });

  it('branch acima de 255 não procura ticket', () => {
    const longa = 'atl-1-'.padEnd(BRANCH_MAX + 1, 'x');

    expect(analisar(servicos(longa, 'atl-1-curta'))).toMatchObject({
      alinhados: 1,
      divergentes: ['api'],
    });
    // O nome continua valendo.
    expect(analisar(servicos(longa, longa))).toMatchObject({ alinhados: 2 });
  });
});
