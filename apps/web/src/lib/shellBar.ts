// A regra de quando a nav do topo some: pura, sem DOM, para ser testada sem rolar nada.

/**
 * Quanto a pessoa precisa rolar, na mesma direção, para a nav sumir ou voltar. Sumir pede mais:
 * a nav fica um pouco antes de sair; voltar é rápido, para ela estar à mão.
 */
export const BAR_HIDE_THRESHOLD = 48;
export const BAR_SHOW_THRESHOLD = 12;

export type BarState = {
  hidden: boolean;
  /** A direção do último movimento; `null` antes de qualquer um. */
  dir: 'up' | 'down' | null;
  /** Onde a direção atual começou: a conta dos 12px parte daqui. */
  anchor: number;
  /** A última posição vista. */
  last: number;
};

export const initialBarState: BarState = { hidden: false, dir: null, anchor: 0, last: 0 };

/**
 * Dado o estado e a nova posição de rolagem `y`, devolve o próximo estado. A nav nunca some
 * enquanto `y` está dentro da própria altura (`barHeight`), e o tremor de poucos pixels não a
 * faz piscar: só some depois de `BAR_HIDE_THRESHOLD` px para baixo, e volta depois de
 * `BAR_SHOW_THRESHOLD` px para cima.
 */
export function nextBarState(state: BarState, y: number, barHeight: number): BarState {
  if (y <= barHeight) return { hidden: false, dir: null, anchor: y, last: y };

  const dir = y > state.last ? 'down' : y < state.last ? 'up' : state.dir;
  const anchor = dir !== state.dir ? state.last : state.anchor;

  let hidden = state.hidden;
  if (dir === 'down' && y - anchor >= BAR_HIDE_THRESHOLD) hidden = true;
  else if (dir === 'up' && anchor - y >= BAR_SHOW_THRESHOLD) hidden = false;

  return { hidden, dir, anchor, last: y };
}
