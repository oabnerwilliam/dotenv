// O grupo "Configurações" do menu lateral: uma entrada por subpágina (ADR 0008).
import { ChevronDown, Settings } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useMatch } from 'react-router';
import { SETTINGS_PAGES, settingsPath } from '../../features/settings/settingsPages';
import { cn } from '../../lib/cn';
import { focusTitleOn } from '../../lib/titleFocus';
import { ITEM_STATE_CLASS } from './menuItem';
import {
  ITEM_BASE_CLASS,
  iconProps,
  SQUARE_CLASS,
  SQUARE_IDLE_CLASS,
  SUBITEM_CLASS,
} from './sideNavClasses';

const LABEL = 'Configurações';

/** O endereço está numa subpágina das Configurações. */
const useInSettings = () => useMatch('/p/:projeto/configuracoes/*') !== null;

/**
 * Menu aberto (e o empilhado da tela estreita): um botão que abre e fecha a lista de subpáginas,
 * sem navegar. Abre sozinho ao entrar em Configurações; não guarda o estado entre visitas.
 */
export function SettingsGroup({ project }: { project: string }) {
  const inSettings = useInSettings();
  const [open, setOpen] = useState(inSettings);
  // Ao entrar em Configurações (por um link, o "Voltar" ou o endereço), o grupo abre. Sair não o
  // fecha: quem abriu à mão continua com ele aberto.
  const [wasInSettings, setWasInSettings] = useState(inSettings);
  if (inSettings !== wasInSettings) {
    setWasInSettings(inSettings);
    if (inSettings) setOpen(true);
  }
  const listId = useId();

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
        // Dentro de Configurações, o grupo diz que a página aberta é dele, mesmo fechado.
        className={cn(
          ITEM_BASE_CLASS,
          'cursor-pointer',
          inSettings ? 'text-accent' : 'text-fg-soft',
        )}
      >
        <Settings {...iconProps} size={16} />
        {LABEL}
        <ChevronDown
          aria-hidden="true"
          size={16}
          strokeWidth={1.8}
          className={cn(
            'ml-auto shrink-0 text-fg-muted transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      <ul id={listId} hidden={!open} className="flex flex-col gap-0.5">
        {SETTINGS_PAGES.map(({ slug, label }) => (
          <li key={slug}>
            <NavLink to={settingsPath(project, slug)} className={SUBITEM_CLASS}>
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Menu recolhido: o ícone abre um painel ao lado com as subpáginas. Escolher uma leva o foco ao
 * título dela (o painel some); Esc, clique fora ou escolher a que já está aberta devolvem o foco
 * ao ícone.
 */
export function SettingsFlyout({ project }: { project: string }) {
  const inSettings = useInSettings();
  const { pathname } = useLocation();
  // A subpágina escolhida: o Radix não devolve o foco ao ícone, que a página nova o leva ao título.
  const chosen = useRef(false);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={LABEL}
        title={LABEL}
        className={cn(
          SQUARE_CLASS,
          'cursor-pointer',
          inSettings ? 'border-transparent bg-surface-hover text-accent' : SQUARE_IDLE_CLASS,
        )}
      >
        <Settings {...iconProps} size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="right"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          aria-label={LABEL}
          // Sem isto o Radix usaria o nome do botão como nome do menu.
          aria-labelledby={undefined}
          onCloseAutoFocus={(event) => {
            if (chosen.current) event.preventDefault();
            chosen.current = false;
          }}
          className="z-40 max-h-(--radix-dropdown-menu-content-available-height) w-60 max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-surface p-1.5 text-fg shadow-[0_16px_40px_rgb(0_0_0/.55)]"
        >
          {/* O nome do menu já é lido; o rótulo é só para quem vê. */}
          <DropdownMenu.Label
            aria-hidden="true"
            className="px-2.5 pt-2 pb-1.5 text-xs font-semibold text-fg-muted"
          >
            {LABEL}
          </DropdownMenu.Label>
          {SETTINGS_PAGES.map(({ slug, label }) => {
            const to = settingsPath(project, slug);
            const here = pathname === to;
            return (
              <DropdownMenu.Item
                key={slug}
                asChild
                // No clique, e não no `onSelect` (o Radix não repassa o evento): com uma tecla
                // modificadora o endereço abre em outra aba, e esta fica como está. O Enter do
                // teclado também chega aqui como clique.
                onClick={(event) => {
                  if (here || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                    return;
                  }
                  chosen.current = true;
                  focusTitleOn(to);
                }}
                className={cn(
                  'flex min-h-11 w-full items-center px-2.5 text-sm font-medium',
                  ITEM_STATE_CLASS,
                  here ? 'bg-surface-hover text-accent' : 'text-fg-soft',
                )}
              >
                <Link to={to} aria-current={here ? 'page' : undefined}>
                  {label}
                </Link>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
