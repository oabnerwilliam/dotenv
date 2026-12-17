// Os quatro estados: os textos rolam e o card, preso ao lado, mostra o estado do texto lido.
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useRef } from 'react';
import { cn } from '../../lib/cn';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';
import { STAGE_STEPS, type StageStep } from './data';
import { SectionHead } from './SectionHead';
import { StageCard } from './StageCard';
import { useActiveStep } from './useActiveStep';

/** O card mais alto é o que tem aviso e pessoas: ele reserva a altura de todos. */
const TALLEST = STAGE_STEPS.find((step) => step.warn && step.people) ?? STAGE_STEPS[0];

export function Stage() {
  const steps = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const active = useActiveStep(steps, stage);
  const current = STAGE_STEPS[active] ?? STAGE_STEPS[0];

  return (
    <section id="palco" className="mx-auto max-w-content px-6 pt-28">
      <SectionHead command="env watch quasar" title="Um ambiente, quatro estados.">
        Role e acompanhe o mesmo ambiente passar por cada status. A cor muda junto, e o texto sempre
        diz o que está acontecendo.
      </SectionHead>
      <div className="landing-stage-grid mt-6">
        <div ref={steps} className="landing-steps">
          {STAGE_STEPS.map((step, index) => (
            <Step key={step.status} step={step} index={index} active={index === active} />
          ))}
        </div>
        {/* Os valores são ilustrativos e repetem os textos: fora do leitor de tela. */}
        <div ref={stage} aria-hidden="true" className="landing-stage">
          <Panel step={current} />
          <p className="text-xs text-fg-muted">Dados de exemplo.</p>
        </div>
      </div>
    </section>
  );
}

// O texto que não está sendo lido fica mais apagado pela cor, e não por transparência: assim o
// contraste continua em 4,5:1.
function Step({ step, index, active }: { step: StageStep; index: number; active: boolean }) {
  return (
    <div data-step={index} data-active={active} data-status={step.status} className="landing-step">
      <div className="flex items-center gap-3.5 font-mono text-sm font-bold">
        <span className="text-fg-muted">0{index + 1}</span>
        <span className="text-(--status)">[{step.token}]</span>
      </div>
      <h3
        className={cn(
          'text-[clamp(26px,3vw,36px)] leading-[1.15] font-bold tracking-[-0.02em] transition-colors duration-500',
          active ? 'text-fg' : 'text-fg-muted',
        )}
      >
        {step.title}
      </h3>
      <p
        className={cn(
          'max-w-[440px] text-[17px] leading-relaxed transition-colors duration-500',
          active ? 'text-fg-soft' : 'text-fg-muted',
        )}
      >
        {step.text}
      </p>
    </div>
  );
}

function Panel({ step }: { step: StageStep }) {
  const reduced = usePrefersReducedMotion();

  return (
    <div
      data-status={step.status}
      className="landing-panel relative flex flex-col overflow-hidden rounded-[16px] border border-dashed border-(--status)/40 bg-surface-2 transition-[border-color] duration-500"
    >
      {/* Um brilho por estado, e só a opacidade muda: trocar a cor redesenharia o brilho a cada
          quadro da transição. */}
      {STAGE_STEPS.map(({ status }) => (
        <div
          key={status}
          data-status={status}
          className={cn(
            'landing-glow transition-opacity duration-500',
            status === step.status ? 'opacity-100' : 'opacity-0',
          )}
        />
      ))}
      <div className="landing-tokens relative flex flex-wrap gap-2">
        {STAGE_STEPS.map(({ status, token }) => (
          <span
            key={status}
            data-status={status}
            className={cn(
              'landing-token inline-flex items-center gap-2 rounded-sm border font-mono font-medium whitespace-nowrap transition-colors duration-500',
              status === step.status
                ? 'border-(--status)/60 bg-(--status)/16 text-fg'
                : 'border-line-strong text-fg-soft',
            )}
          >
            <i className="size-1.5 rounded-full bg-(--status)" />
            {token}
          </span>
        ))}
      </div>
      {/* Sem isto o painel cresce e encolhe a cada estado; com o palco por cima, empurraria os
          textos e a leitura poderia ficar indo e voltando entre dois deles. */}
      <div className="grid grid-cols-[minmax(0,1fr)]">
        <div className="invisible [grid-area:1/1]">
          <StageCard step={TALLEST} />
        </div>
        <div className="landing-live relative min-w-0 [grid-area:1/1]">
          {reduced ? (
            <StageCard step={step} />
          ) : (
            // O card antigo sai por cima do lugar do novo (`popLayout`), sem empurrar nada.
            <AnimatePresence mode="popLayout" initial={false}>
              <m.div
                key={step.status}
                initial={{ opacity: 0, transform: 'translateY(12px)' }}
                animate={{ opacity: 1, transform: 'translateY(0px)' }}
                exit={{ opacity: 0, transform: 'translateY(-12px)' }}
                transition={{ duration: 0.25, ease: [0.33, 1, 0.68, 1] }}
              >
                <StageCard step={step} />
              </m.div>
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}
