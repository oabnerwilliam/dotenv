import { slugify, slugSchema } from '@env/shared';

// O maior endereço que o `slugSchema` aceita.
const SLUG_MAX = slugSchema.maxLength as number;

const FALLBACK = 'ambiente';

/**
 * O endereço de um ambiente novo, a partir do nome. `taken` são os endereços dos ambientes
 * ativos do projeto; colidindo com um deles, ganha `-2`, `-3`…
 */
export function environmentSlug(name: string, taken: ReadonlySet<string>): string {
  const fromName = slugify(name);
  // Um nome só de emojis ou de outro alfabeto não deixa letras suficientes para um endereço.
  const base = fromName.length >= 2 ? fromName : [FALLBACK, fromName].filter(Boolean).join('-');

  let slug = base;
  for (let number = 2; taken.has(slug); number += 1) {
    const suffix = `-${number}`;
    // A base encolhe para o número caber, sem terminar em hífen.
    slug = base.slice(0, SLUG_MAX - suffix.length).replace(/-$/, '') + suffix;
  }
  return slug;
}
