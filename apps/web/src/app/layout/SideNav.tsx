import type { Project } from '@env/shared';
import { ChevronsLeft, ChevronsRight, History, LayoutDashboard, Settings } from 'lucide-react';
import {
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Ref,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { NavLink, useMatch } from 'react-router';
import { Skeleton } from '../../components/ui/Skeleton';
import { cn } from '../../lib/cn';
import { sigla } from '../../lib/sigla';
import { TERMO_EQUIPE_TITULO } from '../../lib/termos';
import { useIsNarrow } from '../../lib/useIsNarrow';
import { clampSidebarWidth, sidebarMaxFor, useSidebar } from '../../lib/useSidebar';
import { SidebarResizer } from './SidebarResizer';

type SideNavProps = {
  team: { name: string };
  projects: Project[] | undefined;
  /** A lista falhou e não há nada para mostrar. */
  failed: boolean;
  current: Project | undefined;
};

// `end`: o board é o endereço do próprio projeto e não vale para as outras seções.
const SECTIONS = [
  { path: '', label: 'Board', icon: LayoutDashboard, end: true },
  { path: '/historico', label: 'Histórico', icon: History, end: false },
  { path: '/configuracoes', label: 'Configurações', icon: Settings, end: false },
];

/** As seções, com a regra de qual está aberta no endereço atual. */
function useSections() {
  // O drawer de um ambiente é parte do board: o item continua marcado.
  const onEnvironment = useMatch('/p/:projeto/ambientes/:ambiente') !== null;
  return SECTIONS.map((section) => ({ ...section, end: section.end && !onEnvironment }));
}

const ITEM_CLASS =
  'flex h-11 w-full min-w-0 shrink-0 items-center gap-2 rounded-sm px-2.5 text-sm font-medium text-fg-soft hover:bg-surface-hover aria-[current=page]:bg-surface-hover aria-[current=page]:text-accent';

/** Quadrado de 44px do menu recolhido. A borda e a cor de cada estado ficam por conta do uso. */
const SQUARE_CLASS =
  'flex size-11 shrink-0 items-center justify-center rounded-sm border text-xs font-bold uppercase';

/** A largura da janela, redesenhando quem usa quando ela muda (o máximo do menu depende dela). */
function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}
const useViewportWidth = () => useSyncExternalStore(subscribeResize, () => window.innerWidth);

const iconProps = { 'aria-hidden': true, strokeWidth: 1.8, className: 'shrink-0' } as const;

export function SideNav({
  menuButtonRef,
  ...props
}: SideNavProps & {
  /** O botão de alternar da nav, que recebe o foco quando o menu some. */
  menuButtonRef: RefObject<HTMLButtonElement | null>;
}) {
  const { collapsed, toggle } = useSidebar();
  const narrow = useIsNarrow();
  // O botão de recolher ou o de expandir, conforme o que está na tela.
  const ownButton = useRef<HTMLButtonElement>(null);

  /**
   * Alternar troca o menu inteiro, e o botão usado deixa de existir: sem isto o foco cairia no
   * `body`. Só vale para os botões do próprio menu.
   */
  function toggleFromMenu() {
    // Recolhido na tela estreita, o menu não é exibido: resta o botão da nav.
    const hides = narrow && !collapsed;
    // `flushSync`: o botão novo precisa estar na tela antes de receber o foco.
    flushSync(toggle);
    (hides ? menuButtonRef : ownButton).current?.focus();
  }
  return collapsed ? (
    <CollapsedSideNav {...props} onExpand={toggleFromMenu} toggleRef={ownButton} />
  ) : (
    <ExpandedSideNav {...props} onCollapse={toggleFromMenu} toggleRef={ownButton} />
  );
}

function ExpandedSideNav({
  team,
  projects,
  failed,
  current,
  onCollapse,
  toggleRef,
}: SideNavProps & {
  onCollapse: () => void;
  toggleRef: Ref<HTMLButtonElement>;
}) {
  const loading = useProjectLoading(projects, failed);
  const { width: saved, setWidth } = useSidebar();
  const narrow = useIsNarrow();
  const viewport = useViewportWidth();
  // Durante o arraste a largura fica aqui; só ao soltar vai ao store, para gravar uma vez.
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  // A tela ficou estreita no meio do arraste: a alça some sem soltar, e a largura salva volta.
  if (narrow && dragWidth !== null) setDragWidth(null);
  const width = clampSidebarWidth(dragWidth ?? saved, viewport);

  return (
    <aside
      aria-label="Menu lateral"
      style={{ '--sidebar-width': `${width}px` } as CSSProperties}
      // O `min()` protege o conteúdo quando a janela encolhe depois de o menu ter sido alargado.
      className="flex shrink-0 flex-col gap-4 border-line-subtle bg-surface-3 p-3 max-md:w-full max-md:border-b md:w-[min(var(--sidebar-width,var(--spacing-sidebar)),calc(100vw-480px))] md:min-w-sidebar md:border-r md:sticky md:top-[var(--nav-offset,4rem)] md:h-[calc(100dvh-var(--nav-offset,4rem))] md:self-start md:transition-[top,height] motion-reduce:transition-none duration-200"
    >
      <div
        title={team.name}
        className="flex h-12 shrink-0 items-center gap-2.5 rounded-md border border-line bg-surface px-2 text-sm font-semibold"
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-sm border border-line-strong bg-avatar text-xs font-bold uppercase"
        >
          {sigla(team.name)}
        </span>
        <span className="min-w-0 truncate">{team.name}</span>
      </div>

      <div data-scroll-region className="-m-1 min-h-0 flex-1 p-1 md:overflow-y-auto">
        {loading && <ProjectSkeleton />}
        {current && <ProjectMenu project={current} />}
      </div>

      <button
        ref={toggleRef}
        type="button"
        aria-label="Recolher menu lateral"
        onClick={onCollapse}
        className="flex h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-sm border border-line px-2.5 text-[13px] font-medium text-fg-muted hover:bg-surface-hover"
      >
        <ChevronsLeft {...iconProps} size={16} />
        Recolher
      </button>
      {!narrow && (
        <SidebarResizer
          width={width}
          max={sidebarMaxFor(viewport)}
          onChange={setDragWidth}
          onCommit={(next) => {
            setWidth(next);
            setDragWidth(null);
          }}
          onReset={() => {
            setWidth(null);
            setDragWidth(null);
          }}
        />
      )}
    </aside>
  );
}

const PROJECT_TITLE_CLASS =
  'flex h-11 min-w-0 shrink-0 items-center px-2.5 text-sm font-semibold text-fg';

/** O menu do projeto aberto: o nome como título (não é link) e as seções como itens principais. */
function ProjectMenu({ project }: { project: Project }) {
  const sections = useSections();

  return (
    <nav aria-label="Seções do projeto" className="flex flex-col gap-0.5">
      <div title={project.name} className={PROJECT_TITLE_CLASS}>
        <span className="min-w-0 truncate">{project.name}</span>
      </div>
      <ul className="flex flex-col gap-0.5">
        {sections.map(({ path, label, icon: Icon, end }) => (
          <li key={label}>
            <NavLink to={`/p/${project.slug}${path}`} end={end} className={ITEM_CLASS}>
              <Icon {...iconProps} size={16} />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Enquanto a lista não chega, o lugar do título e das três seções. */
function ProjectSkeleton() {
  return (
    <nav aria-label="Seções do projeto" aria-busy="true" className="flex flex-col gap-0.5">
      <span className="sr-only">Carregando projeto</span>
      <span aria-hidden="true" className={PROJECT_TITLE_CLASS}>
        <Skeleton className="h-3.5 w-[60%]" />
      </span>
      {['w-1/2', 'w-[45%]', 'w-[65%]'].map((width) => (
        <span key={width} aria-hidden="true" className="flex h-11 items-center gap-2 px-2.5">
          <Skeleton className="size-4 shrink-0" />
          <Skeleton className={cn('h-3.5', width)} />
        </span>
      ))}
    </nav>
  );
}

/** A lista está a caminho e o endereço é de um projeto: o menu dele vai aparecer. */
function useProjectLoading(projects: Project[] | undefined, failed: boolean) {
  const inProject = useMatch('/p/:projeto/*') !== null;
  return inProject && !projects && !failed;
}

function Rule() {
  return <span aria-hidden="true" className="h-px w-7 shrink-0 bg-line" />;
}

function CollapsedSideNav({
  team,
  projects,
  failed,
  current,
  onExpand,
  toggleRef,
}: SideNavProps & {
  onExpand: () => void;
  toggleRef: Ref<HTMLButtonElement>;
}) {
  const loading = useProjectLoading(projects, failed);
  const teamLabel = `${TERMO_EQUIPE_TITULO} ${team.name}`;
  const idle = 'border-transparent text-fg-soft hover:bg-surface-hover';
  const sections = useSections();

  return (
    // Na tela estreita o menu recolhido não ocupa espaço: resta o botão da nav.
    <aside
      aria-label="Menu lateral"
      className="flex w-sidebar-collapsed shrink-0 flex-col items-center gap-3 border-r border-line-subtle bg-surface-3 px-2.5 py-3 max-md:hidden md:sticky md:top-[var(--nav-offset,4rem)] md:h-[calc(100dvh-var(--nav-offset,4rem))] md:self-start md:transition-[top,height] motion-reduce:transition-none duration-200"
    >
      <span
        role="img"
        aria-label={teamLabel}
        title={team.name}
        className={cn(SQUARE_CLASS, 'rounded-md border-line-strong bg-avatar')}
      >
        {sigla(team.name)}
      </span>
      <Rule />
      <div
        data-scroll-region
        className="-m-1 flex min-h-0 flex-1 flex-col items-center gap-3 p-1 md:overflow-y-auto"
      >
        {loading && (
          <nav aria-label="Seções do projeto" aria-busy="true">
            <span className="sr-only">Carregando projeto</span>
          </nav>
        )}
        {current && (
          <>
            <nav aria-label="Seções do projeto">
              <ul className="flex flex-col gap-1">
                {sections.map(({ path, label, icon: Icon, end }) => (
                  <li key={label}>
                    <NavLink
                      to={`/p/${current.slug}${path}`}
                      end={end}
                      aria-label={label}
                      title={label}
                      className={cn(
                        SQUARE_CLASS,
                        idle,
                        'aria-[current=page]:bg-surface-hover aria-[current=page]:text-accent',
                      )}
                    >
                      <Icon {...iconProps} size={16} />
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        )}
      </div>
      <button
        ref={toggleRef}
        type="button"
        aria-label="Expandir menu lateral"
        title="Expandir"
        onClick={onExpand}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-sm border border-line text-fg-muted hover:bg-surface-hover"
      >
        <ChevronsRight {...iconProps} size={16} />
      </button>
    </aside>
  );
}
