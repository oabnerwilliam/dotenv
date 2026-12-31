import { Button } from '../../../components/ui/Button';
import type { TeamResultItemProps } from '../utils/types';

export const TeamResultItem = ({ team, pending, locked, onRequest }: TeamResultItemProps) => (
  <li className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-line bg-surface p-4">
    <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
      <p className="text-[15px] font-semibold wrap-anywhere">{team.name}</p>
      <p className="font-mono text-[13px] wrap-anywhere text-fg-muted">{team.slug}</p>
    </div>
    <Button
      variant="accent"
      size="sm"
      aria-disabled={locked}
      aria-label={`Pedir para entrar na equipe ${team.name} (${team.slug})`}
      className="max-sm:w-full"
      onClick={onRequest}
    >
      {pending ? 'Enviando…' : 'Pedir para entrar'}
    </Button>
  </li>
);
