import type { StatusCommandProps } from '../utils/types';

/** O comando de enfeite acima das colunas, com o projeto aberto. */
export const StatusCommand = ({ slug }: StatusCommandProps) => (
  <p className="min-w-0 font-mono text-[13px] wrap-anywhere text-fg-muted">
    <span aria-hidden="true" className="text-accent">
      ${' '}
    </span>
    <span>{`env status --project=${slug}`}</span>
  </p>
);
