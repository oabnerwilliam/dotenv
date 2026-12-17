import type { ReactNode } from 'react';

type SectionHeadProps = {
  /** A linha de comando acima do título: enfeite de terminal. */
  command: string;
  title: string;
  children?: ReactNode;
};

export function SectionHead({ command, title, children }: SectionHeadProps) {
  return (
    <div className="rv flex max-w-[760px] flex-col gap-4">
      <div aria-hidden="true" className="font-mono text-sm text-accent">
        $ {command}
      </div>
      <h2 className="text-[clamp(30px,4vw,48px)] leading-[1.1] font-bold tracking-[-0.025em]">
        {title}
      </h2>
      {children && <p className="text-lg leading-relaxed text-fg-soft">{children}</p>}
    </div>
  );
}
