import { describe, expect, it } from 'vitest';
import {
  OBSERVATIONS_MAX_PAGE,
  OBSERVATIONS_PAGE_SIZE,
  observationPageQuerySchema,
  observationPageSchema,
} from '../pipeline-notice';
import { pageWindow } from '../pagination';

describe('páginas dos deploys recentes', () => {
  it('5 por página, e o teto cobre tudo o que o projeto guarda', () => {
    expect(OBSERVATIONS_PAGE_SIZE).toBe(5);
    // 500 por origem, duas origens.
    expect(OBSERVATIONS_MAX_PAGE).toBe(200);
  });

  it('sem `page`, vale a primeira; o texto da URL vira número', () => {
    expect(observationPageQuerySchema.parse({})).toEqual({ page: 1 });
    expect(observationPageQuerySchema.parse({ page: '1' })).toEqual({ page: 1 });
    expect(observationPageQuerySchema.parse({ page: '200' })).toEqual({ page: 200 });
  });

  it.each(['0', '-1', '201', '1.5', '1e2', '0x2', ' 2', '02', 'abc', '', '999999999999'])(
    'recusa `page=%s`',
    (page) => {
      expect(observationPageQuerySchema.safeParse({ page }).success).toBe(false);
    },
  );

  it('recusa o parâmetro repetido', () => {
    expect(observationPageQuerySchema.safeParse({ page: ['1', '2'] }).success).toBe(false);
  });

  it('a página traz os itens e a conta', () => {
    const page = { items: [], page: 1, pageSize: 5, total: 0, pages: 1 };
    expect(observationPageSchema.parse(page)).toEqual(page);
    expect(observationPageSchema.safeParse({ ...page, pages: 0 }).success).toBe(false);
  });
});

describe('pageWindow: os números exibidos', () => {
  it('até 7 páginas, todas', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('com mais, a primeira, a última, a atual e uma de cada lado', () => {
    expect(pageWindow(5, 20)).toEqual([1, 'gap', 4, 5, 6, 'gap', 20]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 'gap', 20]);
    expect(pageWindow(20, 20)).toEqual([1, 'gap', 19, 20]);
    expect(pageWindow(2, 8)).toEqual([1, 2, 3, 'gap', 8]);
  });

  it('um salto de uma página só mostra o número, não reticências', () => {
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
    expect(pageWindow(17, 20)).toEqual([1, 'gap', 16, 17, 18, 19, 20]);
  });
});
