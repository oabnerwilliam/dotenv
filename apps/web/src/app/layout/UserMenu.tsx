import { NO_NAME, type Me } from '@env/shared';
import { DropdownMenu } from 'radix-ui';
import { useId, useState } from 'react';
import { Backdrop } from '../../components/ui/Backdrop';
import { MAX_ACCOUNTS, savedAccounts, type Account } from '../../lib/accounts';
import { sigla } from '../../lib/sigla';
import { TERMO_EQUIPE_TITULO } from '../../lib/termos';
import { useSigningOut } from '../../lib/useSigningOut';
import { AccountMenuItems } from './AccountMenuItems';
import { MenuSeparator } from './menuItem';

type UserMenuProps = {
  member: Extract<Me, { state: 'member' }>;
};

/** O menu do avatar de quem usa o app. O Radix cuida de setas, Esc, clique fora e da volta do foco. */
export function UserMenu({ member }: UserMenuProps) {
  const { team, user } = member;
  // A lista de contas é lida a cada abertura. Durante uma saída valem as contas de quando ela
  // começou, mesmo que o menu seja fechado e aberto de novo.
  const [saved, setSaved] = useState<Account[]>([]);
  const leaving = useSigningOut((state) => state.leaving);
  const accounts = leaving?.accounts ?? saved;
  const aboutId = useId();
  const limitHintId = useId();
  // Conta sem nome: o e-mail faz o papel do nome, como na lista de contas.
  const name = user.name && user.name !== NO_NAME ? user.name : user.email;
  const initials = sigla(name);
  // O que o leitor de tela não alcança pelas setas vira a descrição do menu. No limite de contas,
  // as setas pulam "Adicionar conta": o motivo entra junto.
  const description = accounts.length >= MAX_ACCOUNTS ? `${aboutId} ${limitHintId}` : aboutId;

  return (
    <div className="ml-auto">
      {/* Fora do painel e antes de ter texto, para o leitor de tela anunciar a saída. */}
      <span role="status" aria-live="polite" className="sr-only">
        {leaving ? 'Saindo…' : null}
      </span>
      <DropdownMenu.Root onOpenChange={(open) => open && setSaved(savedAccounts())}>
        {/* Redondo: o quadrado é o da equipe, no menu lateral. */}
        <DropdownMenu.Trigger className="size-11 cursor-pointer rounded-full bg-accent text-sm font-bold text-bg">
          {/* As iniciais são enfeite; o nome do botão é o nome da pessoa. */}
          <span aria-hidden="true" className="uppercase">
            {initials}
          </span>
          <span className="sr-only">{name}</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <Backdrop className="z-30" />
        </DropdownMenu.Portal>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={16}
            aria-describedby={description}
            className="z-40 max-h-(--radix-dropdown-menu-content-available-height) w-80 max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]"
          >
            <div className="flex items-center gap-3 p-2.5">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-[15px] font-bold text-bg uppercase"
              >
                {initials}
              </span>
              <div className="flex min-w-0 flex-col leading-snug wrap-anywhere">
                <span className="text-[15px] font-semibold">{name}</span>
                <span id={aboutId} className="flex flex-col text-[12.5px] text-fg-muted">
                  {name !== user.email && <span>{user.email}</span>}
                  <span>
                    {TERMO_EQUIPE_TITULO} {team.name}
                  </span>
                </span>
              </div>
            </div>
            <MenuSeparator />
            <AccountMenuItems accounts={accounts} limitHintId={limitHintId} />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
