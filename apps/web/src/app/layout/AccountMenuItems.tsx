import { Check, LogOut, Plus, Power } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { MAX_ACCOUNTS, type Account } from '../../lib/accounts';
import { addAccount, signOutAll, switchAccount } from '../../lib/accountActions';
import { useSignOut } from '../../lib/auth';
import { activeAccount } from '../../lib/supabase';
import { useSigningOut } from '../../lib/useSigningOut';
import { ASIDE_CLASS, ITEM_CLASS, ITEM_ICON, ITEM_STATE_CLASS, MenuSeparator } from './menuItem';

type AccountMenuItemsProps = {
  /** Quem está usando o app, segundo a API. Vale quando não há o que escolher. */
  user: { name: string; email: string };
  accounts: Account[];
  /** Para o painel apontar o motivo do limite como descrição dele. */
  limitHintId: string;
};

type ExitItemProps = {
  /** Esta saída é a que está em andamento. */
  leaving: boolean;
  /** Há uma saída em andamento, esta ou a outra. */
  busy: boolean;
  onExit: () => void;
  children: ReactNode;
};

/**
 * "Sair" e "Sair de todas". O menu continua aberto enquanto a saída acontece (`preventDefault`).
 * O item acionado usa só `aria-disabled`, para não perder o foco; por isso o Radix ainda avisa a
 * escolha, e quem a ignora é daqui.
 */
function ExitItem({ leaving, busy, onExit, children }: ExitItemProps) {
  return (
    <DropdownMenu.Item
      className={ITEM_CLASS}
      disabled={busy && !leaving}
      {...(leaving && { 'aria-disabled': true })}
      onSelect={(event) => {
        event.preventDefault();
        if (!busy) onExit();
      }}
    >
      {children}
      {leaving && <span className={ASIDE_CLASS}>saindo…</span>}
    </DropdownMenu.Item>
  );
}

function AccountItem({ account, disabled }: { account: Account; disabled: boolean }) {
  const { storageKey, name, email } = account;
  return (
    <DropdownMenu.RadioItem
      value={storageKey}
      disabled={disabled}
      className={`group flex min-h-[52px] w-full items-center gap-2.5 px-2.5 py-1.5 ${ITEM_STATE_CLASS}`}
    >
      {/* A caixa existe em todas as contas, para os textos se alinharem. */}
      <span aria-hidden="true" className="flex size-[18px] shrink-0">
        <DropdownMenu.ItemIndicator>
          <Check aria-hidden="true" size={18} strokeWidth={1.8} className="text-accent" />
        </DropdownMenu.ItemIndicator>
      </span>
      <span className="flex min-w-0 flex-col leading-snug wrap-anywhere">
        <span className="text-sm font-medium text-fg-soft group-aria-checked:font-semibold group-aria-checked:text-fg group-aria-disabled:text-fg-muted">
          {name}
        </span>
        {/* Conta sem nome: o nome já é o e-mail. */}
        {email !== name && <span className="text-[12.5px] font-normal text-fg-muted">{email}</span>}
      </span>
    </DropdownMenu.RadioItem>
  );
}

/** A parte das contas no menu do usuário: quem está em uso, as outras, entrar e sair. */
export function AccountMenuItems({ user, accounts, limitHintId }: AccountMenuItemsProps) {
  const signOut = useSignOut();
  const leaving = useSigningOut((state) => state.leaving?.kind);
  const busy = leaving !== undefined;
  // Sem a conta da página na lista (armazenamento bloqueado), o menu fica só com quem é e "Sair".
  const listed = accounts.some(({ storageKey }) => storageKey === activeAccount.storageKey);
  const several = listed && accounts.length > 1;
  const full = listed && accounts.length >= MAX_ACCOUNTS;

  return (
    <>
      {several ? (
        // O Radix avisa também quando a escolhida é a atual: o `switchAccount` ignora.
        <DropdownMenu.RadioGroup
          aria-label="Contas"
          value={activeAccount.storageKey}
          onValueChange={switchAccount}
        >
          {accounts.map((account) => (
            <AccountItem key={account.storageKey} account={account} disabled={busy} />
          ))}
        </DropdownMenu.RadioGroup>
      ) : (
        <div className="flex flex-col px-2.5 py-1.5 leading-snug wrap-anywhere">
          <span className="text-sm font-medium">{user.name}</span>
          <span className="text-[12.5px] text-fg-muted">{user.email}</span>
        </div>
      )}
      {listed && (
        <DropdownMenu.Item
          className={ITEM_CLASS}
          disabled={full || busy}
          onSelect={() => void addAccount()}
        >
          <Plus {...ITEM_ICON} />
          Adicionar conta
          {full && (
            <span id={limitHintId} className={ASIDE_CLASS}>
              limite de {MAX_ACCOUNTS} contas
            </span>
          )}
        </DropdownMenu.Item>
      )}
      <ExitItem leaving={leaving === 'current'} busy={busy} onExit={() => void signOut()}>
        <LogOut {...ITEM_ICON} />
        Sair
      </ExitItem>
      {several && (
        <>
          <MenuSeparator />
          <ExitItem leaving={leaving === 'all'} busy={busy} onExit={() => void signOutAll()}>
            <Power {...ITEM_ICON} />
            Sair de todas as contas
          </ExitItem>
        </>
      )}
    </>
  );
}
