// A linha das duas listas. Lista, e não tabela, para não rolar na horizontal em tela estreita.
import type { Role } from '@env/shared';
import type { ReactNode } from 'react';
import { Tag } from '../../components/ui/Tag';
import { ROLE_LABEL } from './roles';

type RowProps = {
  avatar?: ReactNode;
  /** Primeira linha da identidade: o nome, ou o e-mail do convite. */
  title: ReactNode;
  /** Segunda linha: o e-mail, ou a data do convite. */
  detail: ReactNode;
  /** Sem papel (o pedido de entrada ainda não tem um), a linha não mostra a etiqueta. */
  role?: Role;
  /** Botões da linha; sem eles, a pessoa só lê. */
  actions?: ReactNode;
};

export function Row({ avatar, title, detail, role, actions }: RowProps) {
  return (
    <li
      data-fall=""
      className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-subtle py-3 last:pb-0"
    >
      <div className="flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-[260px]">
        {avatar}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-semibold wrap-anywhere">{title}</p>
          <p className="text-[13px] wrap-anywhere text-fg-muted">{detail}</p>
        </div>
      </div>
      {role && (
        <span className="shrink-0 md:w-[72px]">
          <Tag>{ROLE_LABEL[role]}</Tag>
        </span>
      )}
      {actions && (
        <div className="flex w-full flex-wrap gap-2 md:w-[290px] md:justify-end">{actions}</div>
      )}
    </li>
  );
}
