import { Avatar } from '../../../components/ui/Avatar';
import type { PersonValueProps } from '../utils/types';

export const PersonValue = ({ name, avatarUrl, status }: PersonValueProps) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <Avatar name={name} src={avatarUrl ?? undefined} status={status} />
    <span className="min-w-0">{name}</span>
  </span>
);
