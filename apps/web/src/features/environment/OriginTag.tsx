import type { Origin } from '@env/shared';
import { Tag } from '../../components/ui/Tag';

const LABELS: Record<Origin, string> = {
  manual: 'Manual',
  code: 'Código',
  tracker: 'Tarefas',
  pipeline: 'Pipeline',
};

/** De onde veio o dado ao lado. */
export function OriginTag({ origin }: { origin: Origin }) {
  return <Tag>{LABELS[origin]}</Tag>;
}
