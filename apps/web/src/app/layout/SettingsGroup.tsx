// O grupo "Configurações" do menu lateral: uma entrada por subpágina (ADR 0008).
import { ChevronDown, Settings } from 'lucide-react';
import { useId } from 'react';
import { NavLink, useMatch } from 'react-router';
import { SETTINGS_PAGES } from '../../features/settings/utils/constants';
import { settingsPath } from '../../features/settings/utils/functions';
import { cn } from '../../lib/cn';
import {
  ITEM_BASE_CLASS,
  iconProps,
  SQUARE_CLASS,
  SQUARE_IDLE_CLASS,
  SUBITEM_CLASS,
} from './sideNavClasses';
import { SideNavFlyout } from './SideNavFlyout';
import { useGroupOpen } from './useGroupOpen';

const LABEL = 'Configurações';

/** O endereço está numa subpágina das Configurações. */
const useInSettings = () => useMatch('/p/:projeto/configuracoes/*') !== null;

/**
 * Menu aberto (e o empilhado da tela estreita): um botão que abre e fecha a lista de subpáginas,
 * sem navegar. Abre sozinho ao entrar em Configurações; não guarda o estado entre visitas.
 */
export function SettingsGroup({ project }: { project: string }) {
  const inSettings = useInSettings();
  const [open, setOpen] = useGroupOpen(inSettings);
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

/** Menu recolhido: o ícone abre um painel ao lado com as subpáginas. */
export function SettingsFlyout({ project }: { project: string }) {
  const inSettings = useInSettings();
  return (
    <SideNavFlyout
      label={LABEL}
      items={SETTINGS_PAGES.map(({ slug, label }) => ({ to: settingsPath(project, slug), label }))}
      align="start"
      triggerClassName={cn(
        SQUARE_CLASS,
        'cursor-pointer',
        inSettings ? 'border-transparent bg-surface-hover text-accent' : SQUARE_IDLE_CLASS,
      )}
    >
      <Settings {...iconProps} size={16} />
    </SideNavFlyout>
  );
}
