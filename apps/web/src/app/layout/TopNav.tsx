import type { Me, Project } from '@env/shared';
import { PanelLeft } from 'lucide-react';
import type { Ref } from 'react';
import { Link } from 'react-router';
import { IconButton } from '../../components/ui/IconButton';
import { useShellBar } from '../../lib/useShellBar';
import { useSidebar } from '../../lib/useSidebar';
import { Logo } from './Logo';
import { ProjectSelect } from './ProjectSelect';
import { TeamMenu } from './TeamMenu';

type TopNavProps = {
  member: Extract<Me, { state: 'member' }>;
  projects: Project[] | undefined;
  failed: boolean;
  current: Project | undefined;
  menuButtonRef: Ref<HTMLButtonElement>;
};

export function TopNav({ member, projects, failed, current, menuButtonRef }: TopNavProps) {
  const { collapsed, toggle } = useSidebar();
  const { ref, hidden, focusProps } = useShellBar();

  return (
    // Na tela estreita a quebra de linha faz as duas fileiras: a ordem na tela é a do Tab.
    // Preso no topo (`sticky`, no fluxo: o conteúdo nunca fica por baixo). Some ao rolar para
    // baixo e volta ao rolar para cima, com o menu lateral acompanhando (`--nav-offset`).
    <header
      ref={ref}
      data-hidden={hidden}
      {...focusProps}
      className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-3 border-b border-line-subtle bg-bg px-4 py-2.5 transition-transform duration-200 motion-reduce:transition-none data-[hidden=true]:-translate-y-full md:px-6"
    >
      {/* A linha de acento vai com a nav: fora dela, rolava embora e ainda somava 2px à altura
          da página, criando rolagem onde o conteúdo cabia. */}
      <div aria-hidden="true" className="accent-line absolute inset-x-0 top-0" />
      <div className="flex items-center gap-1.5">
        <IconButton
          ref={menuButtonRef}
          label="Alternar menu lateral"
          title="Menu lateral"
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          <PanelLeft aria-hidden="true" size={20} strokeWidth={1.8} />
        </IconButton>
        <Link
          to="/"
          aria-label=".env, início"
          className="inline-flex h-11 items-center rounded-sm px-1"
        >
          <Logo />
        </Link>
      </div>
      <ProjectSelect projects={projects} failed={failed} current={current} />
      <TeamMenu member={member} projects={projects} failed={failed} current={current} />
    </header>
  );
}
