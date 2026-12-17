// O board do topo: só enfeite, sem link, botão nem consulta.
import { EnvName } from '../../components/env/EnvName';
import { Tag } from '../../components/ui/Tag';
import { cn } from '../../lib/cn';
import { HERO_COLUMNS, type MockCard, type MockTone } from './data';

const TONES: Record<MockTone, string> = {
  status: 'truncate font-semibold text-(--status)',
  mono: 'truncate font-mono text-fg-soft',
  text: 'truncate',
  ok: 'truncate font-semibold text-livre',
  warn: 'truncate font-semibold text-bloqueado',
  block: 'leading-snug text-bloqueado',
};

export function BoardMock() {
  return (
    <div aria-hidden="true" className="landing-peek pointer-events-none overflow-hidden">
      <div className="flex w-[920px] flex-col gap-3.5">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="mr-2 font-mono text-[13px] text-fg-muted">
            ~/projetos/<span className="text-fg">portal</span>
          </span>
          {HERO_COLUMNS.map(({ status, token, cards }) => (
            <span
              key={status}
              data-status={status}
              className="inline-flex h-9 items-center gap-2 rounded-sm border border-line-strong px-3 font-mono text-[13px] font-medium text-fg-soft"
            >
              <i className="size-1.5 rounded-full bg-(--status)" />
              {cards.length} {token}
            </span>
          ))}
          <span className="ml-auto text-xs text-fg-muted">
            GitHub + Jira · sincronizado há 1 min
          </span>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {HERO_COLUMNS.map(({ status, title, cards }) => (
            <div
              key={status}
              data-status={status}
              className="env-column flex min-h-80 min-w-0 flex-col gap-2.5 p-2.5"
            >
              <div className="flex justify-between border-b border-(--status)/50 pb-2 font-mono text-xs font-bold text-(--status)">
                <span>[{title}]</span>
                <span>{cards.length}</span>
              </div>
              {cards.map((card) => (
                <Card key={card.name} card={card} status={status} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({ card, status }: { card: MockCard; status: string }) {
  return (
    <div data-status={status} className="env-card flex min-w-0 flex-col gap-2 p-3">
      <div className="flex items-center justify-between gap-1.5">
        <EnvName name={card.name} size="sm" />
        <Tag>{card.type}</Tag>
      </div>
      {card.rows.map(({ label, value, tone }) => (
        <div key={label} className="flex gap-2 text-xs leading-snug">
          <span className="w-[52px] shrink-0 text-fg-muted">{label}</span>
          <span className={cn('min-w-0', TONES[tone])}>{value}</span>
        </div>
      ))}
    </div>
  );
}
