// "Hoje": os três lugares onde se procura a resposta, e o que o board resolve.
import { SOURCES } from './data';
import { SectionHead } from './SectionHead';

export function Problem() {
  return (
    <section id="hoje" className="mx-auto flex max-w-content flex-col gap-12 px-6 pt-[120px] pb-24">
      <SectionHead
        command="cat hoje.txt"
        title="Hoje, descobrir se o ambiente está livre dá trabalho."
      >
        São três lugares para olhar e uma pergunta no canal. E a resposta já pode estar velha quando
        chega.
      </SectionHead>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-4">
          {SOURCES.map(({ name, lines, caption }) => (
            <div
              key={name}
              className="rv flex min-w-0 flex-col gap-5 rounded-lg border border-line bg-surface p-6"
            >
              <h3 className="text-base font-semibold">{name}</h3>
              {/* Trecho ilustrativo do que se vê lá: a legenda diz o mesmo em palavras. */}
              <div
                aria-hidden="true"
                className="flex min-h-28 flex-col gap-2 rounded-md border border-line-subtle bg-bg p-3.5 font-mono text-[13px] text-fg-soft"
              >
                {lines.map((line, index) => (
                  <span key={index} className="overflow-hidden text-ellipsis whitespace-pre">
                    {line}
                  </span>
                ))}
              </div>
              <p className="text-[15px] leading-normal text-fg-muted">{caption}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-fg-muted">Dados de exemplo.</p>
      </div>
      <div className="rv flex flex-wrap items-center gap-5 rounded-lg border border-dashed border-accent/45 bg-accent/5 p-6">
        <span aria-hidden="true" className="font-mono font-bold text-accent">
          $ env status
        </span>
        <p className="text-xl font-semibold tracking-[-0.01em]">
          Com o .env, é uma olhada no board.
        </p>
      </div>
    </section>
  );
}
