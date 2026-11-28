import { describe, expect, it } from 'vitest';
import { TERMO_EQUIPE, TERMO_EQUIPE_TITULO } from '../termos';

describe('termos', () => {
  it('o rótulo de começo de frase é o termo com a inicial maiúscula', () => {
    const [first = '', ...others] = TERMO_EQUIPE;

    expect(TERMO_EQUIPE_TITULO).toBe(first.toLocaleUpperCase('pt-BR') + others.join(''));
  });
});
