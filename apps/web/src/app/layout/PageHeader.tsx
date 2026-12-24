import type { RefObject } from 'react';
import { useTitleFocus } from '../../lib/titleFocus';

/** Cabeçalho das páginas da casca: o caminho em mono e o título. */
type PageHeaderProps = {
  path: string;
  title: string;
  /** Para a página levar o foco ao título quando o que estava focado deixa de existir. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Para quem nomeia uma região pelo título (`aria-labelledby`). */
  id?: string;
};

export function PageHeader({ path, title, headingRef, id }: PageHeaderProps) {
  const heading = useTitleFocus(headingRef);

  return (
    <div data-fall="" className="flex flex-col gap-1.5">
      <span className="font-mono text-xs wrap-anywhere text-fg-muted">{path}</span>
      {/* `-1`: aceita o foco do programa sem virar uma parada do Tab. */}
      <h1
        id={id}
        ref={heading}
        tabIndex={-1}
        className="text-[28px] font-semibold tracking-[-0.02em] wrap-anywhere"
      >
        {title}
      </h1>
    </div>
  );
}
