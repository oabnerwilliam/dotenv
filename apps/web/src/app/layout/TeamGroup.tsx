// O grupo "Equipe" no rodapé do menu lateral: Visão geral, Membros e Conexões (navegação 03).
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useRef, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { NavLink, useMatch } from 'react-router';
import { RequestBadge } from '../../features/join/components/RequestBadge';
import { usePendingRequestCount } from '../../features/join/hooks/usePendingRequestCount';
import { TEAM_PAGES } from '../../features/team/utils/constants';
import { cn } from '../../lib/cn';
import { sigla } from '../../lib/sigla';
import { ITEM_CLASS, TEAM_SQUARE_CLASS } from './sideNavClasses';
import { SideNavFlyout } from './SideNavFlyout';
import { useGroupOpen } from './useGroupOpen';

type Team = { name: string };

const MEMBERS_PATH = '/equipe/membros';

/** O endereço é uma página da equipe (`/equipe` e as filhas). */
const useInTeam = () => useMatch('/equipe/*') !== null;

/**
 * Menu aberto: um botão largo com o nome da equipe que abre e fecha a lista. Na tela larga ele
 * fica na base do menu e a lista abre **para cima**: ela vem antes do botão no documento, para o
 * Tab seguir a ordem da tela, e abrir leva o foco ao primeiro item (senão o Tab seguiria para
 * baixo e pularia a lista). Na tela estreita a lista abre para baixo e o foco fica no botão.
 */
export function TeamGroup({ team, narrow }: { team: Team; narrow: boolean }) {
  const inTeam = useInTeam();
  const pending = usePendingRequestCount();
  const [open, setOpen] = useGroupOpen(inTeam);
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // A seta aponta para onde a lista abre.
  const Chevron = narrow ? ChevronDown : ChevronUp;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    // `flushSync`: a lista precisa estar na tela antes de receber o foco.
    flushSync(() => setOpen(true));
    if (!narrow) list.current?.querySelector('a')?.focus();
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    setOpen(false);
    button.current?.focus();
  }

  const items = (
    <ul ref={list} id={listId} hidden={!open} className="flex flex-col gap-0.5">
      {TEAM_PAGES.map(({ path, label }) => (
        <li key={path}>
          <NavLink to={path} end onKeyDown={closeOnEscape} className={ITEM_CLASS}>
            {label}
            {path === MEMBERS_PATH && <RequestBadge count={pending} className="ml-auto" />}
          </NavLink>
        </li>
      ))}
    </ul>
  );

  return (
    <nav aria-label="Equipe" className="flex shrink-0 flex-col gap-0.5">
      {!narrow && items}
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        title={team.name}
        onClick={toggle}
        // Nas páginas da equipe o botão diz que a página aberta é dele, mesmo fechado.
        className={cn(
          'flex min-h-11 w-full min-w-0 shrink-0 cursor-pointer items-center gap-2 rounded-sm bg-surface px-2.5 text-left text-sm font-semibold hover:bg-surface-hover-2',
          inTeam ? 'text-accent' : 'text-fg',
        )}
      >
        <span className="min-w-0 truncate">{team.name}</span>
        {/* Com a lista fechada, o selo avisa que há o que decidir em Membros. */}
        {!open && <RequestBadge count={pending} />}
        <Chevron
          aria-hidden="true"
          size={16}
          strokeWidth={1.8}
          className={cn(
            'ml-auto shrink-0 text-fg-muted transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </button>
      {narrow && items}
    </nav>
  );
}

/** Menu recolhido: o quadrado com a sigla abre, ao lado e crescendo para cima, os mesmos itens. */
export function TeamFlyout({ team }: { team: Team }) {
  const inTeam = useInTeam();
  const pending = usePendingRequestCount();
  return (
    <nav aria-label="Equipe">
      <SideNavFlyout
        label={team.name}
        items={TEAM_PAGES.map(({ path, label }) => ({
          to: path,
          label,
          badge: path === MEMBERS_PATH ? pending : 0,
        }))}
        align="end"
        namedByContent
        triggerClassName={cn(
          TEAM_SQUARE_CLASS,
          'relative cursor-pointer bg-avatar hover:bg-surface-hover-2',
          inTeam ? 'border-accent text-accent' : 'border-line-strong text-fg',
        )}
      >
        {/* A sigla é só para quem vê; o nome lido é o da equipe (com `aria-label` o nome não
            conteria o texto visível, e a checagem de acessibilidade reclama). */}
        <span aria-hidden="true">{sigla(team.name)}</span>
        {/* `normal-case`: sem ele o nome herdaria o `uppercase` do quadrado e poderia ser soletrado. */}
        <span className="sr-only normal-case">{team.name}</span>
        {pending > 0 && (
          <RequestBadge count={pending} className="absolute -top-1.5 -right-1.5 normal-case" />
        )}
      </SideNavFlyout>
    </nav>
  );
}
