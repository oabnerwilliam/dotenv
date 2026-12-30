import { NotInformed } from '../../../components/ui/NotInformed';
import type { OptionalDataProps } from '../utils/types';

/** Um dado em mono, ou um travessão quando não foi informado. */
export const OptionalData = ({ value }: OptionalDataProps) => {
  if (value !== null) return <span className="font-mono">{value}</span>;
  return <NotInformed />;
};
