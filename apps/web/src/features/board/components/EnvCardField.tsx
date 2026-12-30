import type { EnvCardFieldProps } from '../utils/types';

/** Uma linha rótulo e valor da lista do card. */
export const EnvCardField = ({ label, children }: EnvCardFieldProps) => (
  <>
    <dt className="text-[13px] text-fg-muted">{label}:</dt>
    <dd className="min-w-0 text-sm wrap-anywhere">{children}</dd>
  </>
);
