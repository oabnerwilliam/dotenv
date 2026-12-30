import { GitBranch } from 'lucide-react';
import { NotInformed } from '../../../components/ui/NotInformed';
import { linkedTo } from '../utils/functions';
import type { OnlyEnvironmentProps } from '../utils/types';

/** A branch do serviço de referência. */
export const LinkedBranch = ({ environment }: OnlyEnvironmentProps) => {
  const branch = linkedTo(environment).reference?.branch;

  return branch ? (
    <span className="flex min-w-0 items-center gap-1.5 text-fg-soft">
      <GitBranch aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" />
      <span className="min-w-0 font-mono text-[13px] wrap-anywhere">{branch}</span>
    </span>
  ) : (
    <NotInformed />
  );
};
