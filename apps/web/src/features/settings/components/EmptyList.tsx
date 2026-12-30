import type { EmptyListProps } from '../utils/types';

export const EmptyList = ({ children }: EmptyListProps) => (
  <p className="border-t border-line-subtle pt-4 text-sm text-fg-muted">{children}</p>
);
