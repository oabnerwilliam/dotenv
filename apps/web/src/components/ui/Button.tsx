import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';
import { buttonClass, type ButtonStyle } from './buttonClass';

type ButtonProps = ComponentProps<'button'> &
  Omit<ButtonStyle, 'className'> & {
    /** Glifo `>` das ações principais. */
    prompt?: boolean;
    /** Ícone à esquerda do texto: decorativo, o nome do botão é o texto. */
    icon?: LucideIcon;
    /** Gira o ícone (uma ação em andamento); com movimento reduzido, fica parado. */
    spinning?: boolean;
  };

export function Button({
  variant,
  size,
  prompt = false,
  icon: Icon,
  spinning = false,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} {...props}>
      {prompt && <Prompt />}
      {Icon && (
        <Icon
          aria-hidden="true"
          size={16}
          strokeWidth={1.8}
          className={cn('shrink-0', spinning && 'animate-spin motion-reduce:animate-none')}
        />
      )}
      {children}
    </button>
  );
}

/** O `>` das ações principais: enfeite, fora do nome do botão ou do link. */
export function Prompt() {
  return (
    <span aria-hidden="true" className="font-mono">
      &gt;
    </span>
  );
}
