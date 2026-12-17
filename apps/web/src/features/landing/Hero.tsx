import * as m from 'motion/react-m';
import { useRef, type FocusEvent, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router';
import { buttonClass } from '../../components/ui/buttonClass';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';
import { BoardMock } from './BoardMock';
import { useCurtain, useStickyOverflow } from './useCurtain';

const CONTENT =
  'mx-auto flex max-w-content flex-wrap items-center gap-12 px-6 pt-16 pb-16 md:pt-[136px]';

export function Hero() {
  const section = useRef<HTMLElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const overflow = useStickyOverflow(section);

  // Pelo teclado, o foco pode cair num link que a cortina já cobriu: a página volta para ele.
  function revealFocused({ target }: FocusEvent) {
    if (target.matches(':focus-visible') && window.scrollY > overflow) window.scrollTo(0, 0);
  }

  return (
    <>
      {/* Marca o trecho de rolagem em que o topo esmaece: começa quando ele prende. */}
      <div
        ref={marker}
        aria-hidden="true"
        className="landing-marker pointer-events-none absolute left-0 h-[640px] w-px"
        style={{ top: overflow }}
      />
      <section
        ref={section}
        onFocus={revealFocused}
        className="landing-hero sticky z-0 min-h-[780px]"
        style={{ top: -overflow }}
      >
        <Away marker={marker}>
          <div className="flex max-w-[560px] min-w-0 flex-[1_1_440px] flex-col gap-6">
            <div className="font-mono text-sm text-fg-muted">
              <span className="text-accent">$</span> env status --project=portal
            </div>
            <h1 className="text-[clamp(38px,4.6vw,64px)] leading-[1.05] font-bold tracking-[-0.03em]">
              Qual ambiente está <span className="text-accent">livre</span> agora?
            </h1>
            <p className="text-lg leading-relaxed text-fg-soft">
              O .env cruza GitHub e Jira e mostra, num board, o estado de cada ambiente: livre,
              reservado, em uso ou bloqueado. Sem abrir o GitHub, sem caçar ticket, sem perguntar no
              canal.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/login" className={buttonClass({ variant: 'accent' })}>
                <b aria-hidden="true" className="font-mono">
                  &gt;
                </b>
                Começar
              </Link>
              <a href="#palco" className={buttonClass({ variant: 'ghost' })}>
                Ver os estados
              </a>
            </div>
          </div>
          <div className="flex min-w-0 flex-[1.4_1_560px] flex-col gap-3">
            <BoardMock />
            <p className="text-xs text-fg-muted">Dados de exemplo.</p>
          </div>
        </Away>
      </section>
    </>
  );
}

type AwayProps = { marker: RefObject<HTMLDivElement | null>; children: ReactNode };

/** O conteúdo do topo, que se afasta conforme a rolagem. */
function Away({ marker, children }: AwayProps) {
  const curtain = useCurtain(marker);
  const reduced = usePrefersReducedMotion();

  // Um `div` comum, e não `style` vazio: a biblioteca deixaria o último valor no elemento.
  if (reduced) return <div className={`landing-away ${CONTENT}`}>{children}</div>;
  return (
    <m.div className={`landing-away ${CONTENT}`} style={curtain}>
      {children}
    </m.div>
  );
}
