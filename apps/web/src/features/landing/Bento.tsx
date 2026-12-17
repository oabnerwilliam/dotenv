// "Recursos": quatro blocos, cada um com um recorte ilustrativo da tela. Nada é clicável.
import type { ReactNode } from 'react';
import { Tag } from '../../components/ui/Tag';
import { cn } from '../../lib/cn';
import { DURATIONS, HISTORY_EVENTS, PICKED_DURATION, SERVICES } from './data';
import { SectionHead } from './SectionHead';

// O hover levanta o bloco por `translate`, porque a entrada na rolagem usa `transform`.
const TILE =
  'rv flex min-w-0 flex-col gap-5 overflow-hidden rounded-[16px] border border-line bg-surface p-6 transition-[translate,border-color] duration-200 hover:border-accent/50 motion-safe:hover:-translate-y-1 min-[901px]:p-7';

function Tile({ title, className, children }: TileProps) {
  return (
    <div className={cn(TILE, className)}>
      <h3 className="text-[21px] font-semibold tracking-[-0.01em]">{title}</h3>
      {children}
    </div>
  );
}

type TileProps = { title: string; className: string; children: ReactNode };

const ACTION =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border px-4.5 text-sm font-semibold';

export function Bento() {
  return (
    <section id="recursos" className="mx-auto flex max-w-content flex-col gap-12 px-6 pt-28 pb-12">
      <SectionHead command="env --help" title="Do primeiro olhar à reserva, sem sair do board." />
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-1 gap-4 min-[901px]:grid-cols-6">
          <Tile title="Reservar, bloquear e liberar" className="min-[901px]:col-span-4">
            <p className="max-w-[520px] text-[15px] leading-relaxed text-fg-soft">
              Reserve com prazo e nota, bloqueie com motivo e previsão, libere quando terminar.
              Reservas expiram sozinhas.
            </p>
            <div aria-hidden="true" className="flex flex-col gap-5">
              <div className="flex flex-wrap gap-2.5">
                {DURATIONS.map((duration) => (
                  <span
                    key={duration}
                    className={cn(
                      'inline-flex h-11 items-center rounded-sm border px-4 text-sm font-medium',
                      duration === PICKED_DURATION
                        ? 'border-livre bg-livre/12 text-livre'
                        : 'border-line-strong text-fg-soft',
                    )}
                  >
                    {duration}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <span className={cn(ACTION, 'border-livre bg-livre/8 text-livre')}>
                  <b className="font-mono">&gt;</b>
                  Reservar
                </span>
                <span className={cn(ACTION, 'border-bloqueado bg-bloqueado/8 text-bloqueado')}>
                  Bloquear
                </span>
                <span className={cn(ACTION, 'border-line-strong text-fg-soft')}>Liberar</span>
              </div>
            </div>
          </Tile>

          <Tile title="Histórico por dia" className="min-[901px]:col-span-2">
            <div aria-hidden="true" className="flex flex-col gap-3 text-[13.5px] text-fg-soft">
              <div className="text-[13px] text-fg-muted">Hoje · quinta, 17 dez</div>
              {HISTORY_EVENTS.map(({ time, status, text, origin }) => (
                <div key={time} data-status={status} className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-fg-muted">{time}</span>
                  <i className="size-[7px] shrink-0 rounded-full bg-(--status)" />
                  <span className="min-w-0 flex-1">{text}</span>
                  <Tag>{origin}</Tag>
                </div>
              ))}
            </div>
          </Tile>

          <Tile title="Serviços alinhados" className="min-[901px]:col-span-3">
            <div aria-hidden="true" className="flex flex-col gap-1.5 text-[13px]">
              {SERVICES.map(({ name, branch, aligned }) => (
                <div
                  key={name}
                  className={cn(
                    'flex items-center gap-2.5 rounded-sm px-2.5 py-2 font-mono',
                    !aligned && 'bg-bloqueado/9',
                  )}
                >
                  <span className="w-[52px] shrink-0 text-fg-muted">{name}</span>
                  <span className="min-w-0 flex-1 truncate text-fg-soft">{branch}</span>
                  <span className={cn('font-semibold', aligned ? 'text-livre' : 'text-bloqueado')}>
                    {aligned ? '✓' : '!'}
                  </span>
                </div>
              ))}
              <div className="px-2.5 pt-2 text-[13.5px] text-bloqueado">3/4 · batch diverge</div>
            </div>
          </Tile>

          <Tile title="Edição manual sem perda" className="min-[901px]:col-span-3">
            <div
              aria-hidden="true"
              className="flex flex-col gap-2.5 rounded-md border border-line bg-surface-2 p-3.5"
            >
              <div className="flex items-center justify-between gap-2.5">
                <span className="text-[13px] font-semibold text-fg-soft">Ticket</span>
                <Tag>Manual</Tag>
              </div>
              <div className="font-mono text-[15px] font-semibold">PTL-482</div>
              <div className="text-[12.5px] text-fg-muted">
                Detectado: <span className="font-mono">PTL-455</span> ·{' '}
                <span className="text-accent underline">restaurar</span>
              </div>
            </div>
          </Tile>
        </div>
        <p className="text-xs text-fg-muted">Dados de exemplo.</p>
      </div>
    </section>
  );
}
