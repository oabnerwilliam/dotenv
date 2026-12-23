import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type NoteProps = { icon: LucideIcon; title: string; children: ReactNode };

/** Um aviso no topo do corpo do modal. Não é `alert`: faz parte do que se lê ao abrir. */
export function Note({ icon: Icon, title, children }: NoteProps) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-3 text-[13.5px] leading-normal wrap-anywhere">
      <Icon
        aria-hidden="true"
        size={18}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-bloqueado"
      />
      <div className="min-w-0 text-fg-soft">
        <strong className="block text-sm font-semibold text-bloqueado">{title}</strong>
        {children}
      </div>
    </div>
  );
}
