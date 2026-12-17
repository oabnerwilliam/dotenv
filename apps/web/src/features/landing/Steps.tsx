// "Como funciona": conectar as duas fontes e abrir o board.
import { SETUP_STEPS } from './data';
import { SectionHead } from './SectionHead';

export function Steps() {
  return (
    <section id="como" className="mx-auto flex max-w-content flex-col gap-12 px-6 py-28">
      <SectionHead command="env init" title="Três passos e o board aparece.">
        Você conecta as duas fontes. O .env descobre o resto a partir dos nomes de branch e dos
        tickets.
      </SectionHead>
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-4">
        {SETUP_STEPS.map(({ command, title, text }, index) => (
          <li
            key={command}
            className="rv flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface p-7"
          >
            {/* Enfeite de terminal: a lista já diz a ordem, e o app não tem linha de comando. */}
            <div aria-hidden="true" className="flex items-center gap-3.5 font-mono">
              <span className="grid size-8 place-items-center rounded-sm border border-line-strong font-semibold text-accent">
                {index + 1}
              </span>
              <span className="text-[15px] font-semibold">$ {command}</span>
            </div>
            <h3 className="text-xl font-semibold tracking-[-0.01em]">{title}</h3>
            <p className="text-[15px] leading-relaxed text-fg-soft">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
