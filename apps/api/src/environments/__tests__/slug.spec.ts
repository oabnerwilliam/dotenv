import { slugSchema } from '@env/shared';
import { environmentSlug } from '../slug';

const slugFor = (name: string, taken: string[] = []) => environmentSlug(name, new Set(taken));

describe('environmentSlug', () => {
  it.each([
    ['Homologação', 'homologacao'],
    ['Atlas UI 2', 'atlas-ui-2'],
    ['  Vega -- (externo) ', 'vega-externo'],
  ])('nome com acento e espaço: "%s"', (name, slug) => {
    expect(slugFor(name)).toBe(slug);
  });

  it.each([
    ['X', 'ambiente-x'],
    ['7', 'ambiente-7'],
    ['🚀', 'ambiente'],
    ['Ωμέγα', 'ambiente'],
    ['環境 b', 'ambiente-b'],
  ])('nome curto ou sem letras latinas: "%s"', (name, slug) => {
    expect(slugFor(name)).toBe(slug);
  });

  it('ganha -2, -3… quando colide', () => {
    expect(slugFor('Atlas', ['atlas'])).toBe('atlas-2');
    expect(slugFor('Atlas', ['atlas', 'atlas-2', 'atlas-3'])).toBe('atlas-4');
    expect(slugFor('Atlas', ['atlas-2'])).toBe('atlas');
    expect(slugFor('🚀', ['ambiente'])).toBe('ambiente-2');
  });

  it('colisão em 40 caracteres corta a base para o número caber', () => {
    const full = 'a'.repeat(40);
    const second = `${'a'.repeat(38)}-2`;

    expect(slugFor(full, [full])).toBe(second);
    const upToNine = Array.from({ length: 8 }, (_, index) => `${'a'.repeat(38)}-${index + 2}`);
    expect(slugFor(full, [full, ...upToNine])).toBe(`${'a'.repeat(37)}-10`);
  });

  it('o corte não deixa dois hífens seguidos', () => {
    const name = `${'a'.repeat(37)} bc`;
    const first = slugFor(name);

    expect(first).toBe(`${'a'.repeat(37)}-bc`);
    const second = slugFor(name, [first]);
    expect(second).toBe(`${'a'.repeat(37)}-2`);
    expect(slugSchema.safeParse(second).success).toBe(true);
  });
});
