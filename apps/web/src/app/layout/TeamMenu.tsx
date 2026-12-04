import type { Me, Project } from '@env/shared';
import { Plug, Settings, Users } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Backdrop } from '../../components/ui/Backdrop';
import { defaultProject } from '../../features/projects/useProjects';
import { MAX_ACCOUNTS, savedAccounts, type Account } from '../../lib/accounts';
import { sigla } from '../../lib/sigla';
import { TERMO_EQUIPE_TITULO } from '../../lib/termos';
import { useSigningOut } from '../../lib/useSigningOut';
import { AccountMenuItems } from './AccountMenuItems';
import { ASIDE_CLASS, ITEM_CLASS, ITEM_ICON, MenuSeparator } from './menuItem';

type TeamMenuProps = {
  member: Extract<Me, { state: 'member' }>;
  projects: Project[] | undefined;
  failed: boolean;
  current: Project | undefined;
};

/** O menu do avatar da equipe. O Radix cuida de setas, Esc, clique fora e da volta do foco. */
export function TeamMenu({ member, projects, failed, current }: TeamMenuProps) {
  const { team, user } = member;
  // A lista de contas é lida a cada abertura. Durante uma saída valem as contas de quando ela
  // começou, mesmo que o menu seja fechado e aberto de novo.
  const [saved, setSaved] = useState<Account[]>([]);
  const leaving = useSigningOut((state) => state.leaving);
  const accounts = leaving?.accounts ?? saved;
  const limitHintId = useId();
  const initials = sigla(team.name);
  const settingsProject = current ?? defaultProject(projects ?? [], member.defaultProjectSlug);
  let unavailable = 'sem projeto';
  if (!projects) unavailable = failed ? 'indisponível' : 'carregando…';

  const settings = (
    <>
      <Settings {...ITEM_ICON} />
      Configurações
    </>
  );

  return (
    <div className="ml-auto">
      {/* Fora do painel e antes de ter texto, para o leitor de tela anunciar a saída. */}
      <span role="status" aria-live="polite" className="sr-only">
        {leaving ? 'Saindo…' : null}
      </span>
      <DropdownMenu.Root onOpenChange={(open) => open && setSaved(savedAccounts())}>
        <DropdownMenu.Trigger className="size-11 cursor-pointer rounded-md bg-accent text-sm font-bold text-bg">
          {/* A sigla é enfeite; o nome do botão é o nome completo da equipe. */}
          <span aria-hidden="true" className="uppercase">
            {initials}
          </span>
          <span className="sr-only">
            {TERMO_EQUIPE_TITULO} {team.name}
          </span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <Backdrop className="z-30" />
        </DropdownMenu.Portal>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={16}
            aria-label={TERMO_EQUIPE_TITULO}
            // Sem isto o Radix usaria o nome do botão como nome do menu.
            aria-labelledby={undefined}
            // No limite, as setas pulam "Adicionar conta": o motivo é lido com o menu.
            aria-describedby={accounts.length >= MAX_ACCOUNTS ? limitHintId : undefined}
            className="z-40 max-h-(--radix-dropdown-menu-content-available-height) w-80 max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]"
          >
            <div className="flex items-center gap-3 p-2.5">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-[15px] font-bold text-bg uppercase"
              >
                {initials}
              </span>
              <div className="flex min-w-0 flex-col leading-snug wrap-anywhere">
                <span className="text-[15px] font-semibold">{team.name}</span>
                <span className="font-mono text-[12.5px] text-fg-muted">{team.slug}</span>
              </div>
            </div>
            <MenuSeparator />
            <DropdownMenu.Item asChild className={ITEM_CLASS}>
              <Link to="/equipe/membros">
                <Users {...ITEM_ICON} />
                Membros
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild className={ITEM_CLASS}>
              <Link to="/equipe/conexoes">
                <Plug {...ITEM_ICON} />
                Conexões
              </Link>
            </DropdownMenu.Item>
            {settingsProject ? (
              <DropdownMenu.Item asChild className={ITEM_CLASS}>
                <Link to={`/p/${settingsProject.slug}/configuracoes`}>{settings}</Link>
              </DropdownMenu.Item>
            ) : (
              <DropdownMenu.Item disabled className={ITEM_CLASS}>
                {settings}
                <span className={ASIDE_CLASS}>{unavailable}</span>
              </DropdownMenu.Item>
            )}
            <MenuSeparator />
            <AccountMenuItems user={user} accounts={accounts} limitHintId={limitHintId} />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
