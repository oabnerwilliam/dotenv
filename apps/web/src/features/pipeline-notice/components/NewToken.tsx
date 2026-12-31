import { useNewToken } from '../hooks/useNewToken';
import type { NewTokenProps } from '../utils/types';
import { CopyButton } from './CopyButton';

/** O token recém-gerado, inteiro e uma vez. Recebe o foco ao aparecer. */
export const NewToken = ({ created, boxRef }: NewTokenProps) => {
  const { titleId } = useNewToken({ created, boxRef });

  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      data-status="livre"
      className="flex flex-col gap-2.5 rounded-md border border-(--status)/40 bg-(--status)/7 p-4 outline-offset-2"
    >
      <p id={titleId} className="text-[14.5px] font-semibold">
        Token gerado. Copie agora.
      </p>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <code className="min-w-0 flex-[1_1_280px] rounded-sm border border-line-strong bg-bg p-3 font-mono text-[13px] wrap-anywhere">
          {created.token}
        </code>
        <CopyButton text={created.token} label="Copiar token" className="flex flex-col gap-1" />
      </div>
      <p className="text-[13px] leading-normal text-fg-muted">
        Este valor não será mostrado de novo. Se perder, gere outro: o anterior deixa de valer na
        hora.
      </p>
    </div>
  );
};
