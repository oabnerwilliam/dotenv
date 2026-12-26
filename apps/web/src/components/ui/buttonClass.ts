import { cn } from '../../lib/cn';

// Classes escritas por inteiro: o Tailwind só gera o que encontra literalmente no código.
// `not-disabled` em vez de `enabled`: um link com cara de botão não é `:enabled`.
// `aria-disabled` tem a mesma aparência de `disabled`: é o desativado que não perde o foco.
const VARIANTS = {
  accent:
    'border-accent bg-transparent text-accent not-disabled:not-aria-disabled:hover:bg-accent/12',
  green:
    'border-livre bg-livre/8 text-livre not-disabled:not-aria-disabled:hover:bg-livre not-disabled:not-aria-disabled:hover:text-bg',
  blue: 'border-reservado bg-reservado/8 text-reservado not-disabled:not-aria-disabled:hover:bg-reservado not-disabled:not-aria-disabled:hover:text-bg',
  red: 'border-uso bg-uso/8 text-uso not-disabled:not-aria-disabled:hover:bg-uso not-disabled:not-aria-disabled:hover:text-bg',
  orange:
    'border-bloqueado bg-bloqueado/8 text-bloqueado not-disabled:not-aria-disabled:hover:bg-bloqueado not-disabled:not-aria-disabled:hover:text-bg',
  ghost:
    'border-line-strong bg-transparent text-fg-soft not-disabled:not-aria-disabled:hover:bg-surface-hover-2',
  // O item marcado de um grupo (a página atual): o fundo vem na variante, porque um `bg-*` posto
  // por `className` perde para o da variante.
  current: 'border-accent bg-accent/12 text-accent',
};

// A margem lateral fica no tamanho: o `cn` não resolve duas classes de padding. `row` são as
// ações de uma linha de cadastro, mais justas para caberem lado a lado em 375px.
const SIZES = { md: 'h-12 px-[18px]', sm: 'h-11 px-[18px]', row: 'h-11 px-3.5' };

export type ButtonStyle = {
  variant: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  className?: string;
};

/** A aparência de botão, também para as ações que são links (`<a>`). */
export function buttonClass({ variant, size = 'md', className }: ButtonStyle): string {
  return cn(
    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-sm border font-sans text-sm font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}
