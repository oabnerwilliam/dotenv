import type { EnvironmentView } from '@env/shared';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BOARD_HYDRA } from '../../../../test/board';
import { ConsistencyLabel } from '../ConsistencyLabel';
import { DivergenceNote } from '../DivergenceNote';

const NAMES = ['ui', 'server', 'batch', 'menu', 'jobs', 'mail'];

/** O `ui` é a referência; os `count` serviços seguintes divergem dele. */
function diverging(count: number): EnvironmentView {
  const divergentes = NAMES.slice(1, count + 1);
  return {
    ...BOARD_HYDRA,
    services: NAMES.slice(0, count + 1).map((name, order) => ({
      serviceId: `s${order + 1}`,
      name,
      baseBranch: 'main',
      order,
      branch: order === 0 ? 'feat/AC-88-pix' : `fix/${name}`,
      deployedAt: null,
      origin: 'manual',
      detected: null,
    })),
    mainServiceId: 's1',
    consistency: { total: count + 1, alinhados: 1, divergentes },
  };
}

/** O texto do elemento desenhado, como a pessoa o lê. */
const text = (element: React.ReactElement) => render(element).container.textContent;

describe('ConsistencyLabel', () => {
  it.each([
    [{ total: 3, alinhados: 3, divergentes: [] }, '3/3 alinhados'],
    [{ total: 1, alinhados: 1, divergentes: [] }, '1/1 alinhado'],
  ])('sem divergência: %j', (consistency, expected) => {
    expect(text(<ConsistencyLabel consistency={consistency} />)).toBe(expected);
  });

  it.each([
    [1, '1/2 · server diverge'],
    [2, '1/3 · server e batch divergem'],
    [3, '1/4 · server e mais 2 divergem'],
    [5, '1/6 · server e mais 4 divergem'],
  ])('no card, com %i divergentes', (count, expected) => {
    expect(text(<ConsistencyLabel consistency={diverging(count).consistency!} />)).toBe(expected);
  });

  it.each([
    [1, '1/2 · server diverge'],
    [3, '1/4 · server, batch e menu divergem'],
    [4, '1/5 · server, batch, menu e jobs divergem'],
  ])('por inteiro, com %i divergentes, nomeia todos', (count, expected) => {
    expect(text(<ConsistencyLabel consistency={diverging(count).consistency!} full />)).toBe(
      expected,
    );
  });
});

describe('DivergenceNote', () => {
  it.each([
    [1, 'O serviço server está em fix/server e não combina com feat/AC-88-pix.'],
    [2, 'Os serviços server e batch não combinam com feat/AC-88-pix.'],
    [3, 'Os serviços server, batch e menu não combinam com feat/AC-88-pix.'],
    [4, 'Os serviços server, batch, menu e mais 1 não combinam com feat/AC-88-pix.'],
    [5, 'Os serviços server, batch, menu e mais 2 não combinam com feat/AC-88-pix.'],
  ])('no card, com %i divergentes', (count, expected) => {
    expect(text(<DivergenceNote environment={diverging(count)} />)).toBe(expected);
  });

  it('por inteiro, nomeia todos', () => {
    expect(text(<DivergenceNote environment={diverging(5)} full />)).toBe(
      'Os serviços server, batch, menu, jobs e mail não combinam com feat/AC-88-pix.',
    );
  });

  it.each([
    ['sem divergência', { total: 3, alinhados: 3, divergentes: [] }],
    ['com a validação desligada', null],
  ])('%s não diz nada', (_case, consistency) => {
    expect(text(<DivergenceNote environment={{ ...BOARD_HYDRA, consistency }} />)).toBe('');
  });
});
