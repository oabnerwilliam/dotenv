import { describe, expect, it } from 'vitest';
import {
  BAR_HIDE_THRESHOLD,
  BAR_SHOW_THRESHOLD,
  initialBarState,
  nextBarState,
  type BarState,
} from '../shellBar';

const BAR = 64;

/** A pessoa parada em `y`, sem direção. */
const parado = (y: number, hidden = false): BarState => ({
  hidden,
  dir: null,
  anchor: y,
  last: y,
});

/** Aplica a regra em cada posição de rolagem. */
const rolar = (estado: BarState, ys: number[]) =>
  ys.reduce((atual, y) => nextBarState(atual, y, BAR), estado);

/** `hidden` depois de cada posição. */
const trilha = (estado: BarState, ys: number[]) => {
  const out: boolean[] = [];
  let atual = estado;
  for (const y of ys) {
    atual = nextBarState(atual, y, BAR);
    out.push(atual.hidden);
  }
  return out;
};

describe('nextBarState', () => {
  it('demora mais para sumir do que para voltar', () => {
    expect([BAR_HIDE_THRESHOLD, BAR_SHOW_THRESHOLD]).toEqual([48, 12]);
  });

  it('começa visível', () => {
    expect(initialBarState).toEqual({ hidden: false, dir: null, anchor: 0, last: 0 });
  });

  it('nunca some perto do topo', () => {
    expect(trilha(parado(0), [10, 40, 64])).toEqual([false, false, false]);
  });

  it('some com 48px para baixo, não com 47', () => {
    expect(trilha(parado(100), [120, 147])).toEqual([false, false]);
    expect(rolar(parado(100), [120, 147, 148]).hidden).toBe(true);
  });

  it('volta com 12px para cima', () => {
    expect(trilha(parado(320, true), [315, 309])).toEqual([true, true]);
    expect(rolar(parado(320, true), [315, 309, 308]).hidden).toBe(false);
  });

  it('tremor não pisca', () => {
    expect(trilha(parado(500, true), [497, 500, 498, 500])).toEqual([true, true, true, true]);
  });

  it('mudança de direção recomeça a conta', () => {
    expect(trilha(parado(300), [308, 300, 308, 300])).toEqual([false, false, false, false]);
  });

  it('no topo sempre mostra', () => {
    expect(nextBarState(parado(500, true), 30, BAR).hidden).toBe(false);
  });

  it('y igual não muda nada', () => {
    const s = parado(200, true);
    const next = nextBarState(s, s.last, BAR);
    expect(next.hidden).toBe(s.hidden);
    expect(next.anchor).toBe(s.anchor);
  });
});
