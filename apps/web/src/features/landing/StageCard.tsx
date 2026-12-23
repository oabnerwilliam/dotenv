// O card do palco: o mesmo ambiente em cada estado. Só desenho, sem link nem botão.
import { Avatar } from '../../components/ui/Avatar';
import { EnvName } from '../../components/env/EnvName';
import { Tag } from '../../components/ui/Tag';
import { cn } from '../../lib/cn';
import { STAGE_PEOPLE, type MockTone, type StageStep } from './data';

const TONES: Record<MockTone, string> = {
  status: 'font-semibold text-(--status)',
  mono: 'truncate font-mono text-fg-soft',
  text: '',
  ok: 'font-semibold text-livre',
  warn: 'font-semibold text-bloqueado',
  block: 'text-bloqueado',
};

export function StageCard({ step }: { step: StageStep }) {
  const { status, rows, warn, people, action } = step;

  return (
    <div data-status={status} className="env-card landing-stage-card flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-2">
        <EnvName name="quasar" size="md" />
        <Tag>Interno</Tag>
      </div>
      {rows.map(({ label, value, tone }) => (
        <div key={label} className="flex min-w-0 gap-3 leading-snug">
          <span className="w-[76px] shrink-0 text-[13px] text-fg-muted">{label}</span>
          <span className={cn('min-w-0', TONES[tone])}>{value}</span>
        </div>
      ))}
      {warn && (
        <div className="rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-2.5 leading-normal text-bloqueado">
          {warn}
        </div>
      )}
      {people && (
        <div className="flex flex-wrap gap-6 border-t border-dashed border-(--status)/45 pt-3 text-[13px]">
          {STAGE_PEOPLE.map(({ role, name }) => (
            <div key={role} className="flex items-center gap-2.5">
              <Avatar name={name} />
              <span className="flex flex-col">
                <span className="text-fg-muted">{role}</span>
                <span>{name}</span>
              </span>
            </div>
          ))}
        </div>
      )}
      {action && (
        <span className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border border-reservado bg-reservado/8 text-sm font-semibold text-reservado">
          <b className="font-mono">&gt;</b>
          {action}
        </span>
      )}
    </div>
  );
}
