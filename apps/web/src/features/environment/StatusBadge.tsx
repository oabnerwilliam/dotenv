import { STATUS_LABEL, type EnvStatus } from '@env/shared';

/** O status do ambiente por extenso. Só mostra: quem muda o status são as ações. */
export function StatusBadge({ status }: { status: EnvStatus }) {
  return (
    <p
      data-status={status}
      className="inline-flex min-h-11 items-center gap-2.5 rounded-sm border border-(--status)/60 bg-(--status)/16 px-4 text-sm font-semibold text-(--status)"
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--status)" />
      <span className="sr-only">Status: </span>
      {STATUS_LABEL[status]}
    </p>
  );
}
