// "Resto do dia a dia": três recursos menores, em colunas.
import { FEATURES } from './data';
import { SectionHead } from './SectionHead';

export function More() {
  return (
    <section className="mx-auto flex max-w-content flex-col gap-10 px-6 pt-12 pb-28">
      <SectionHead command="env --more" title="E o resto do dia a dia." />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-8">
        {FEATURES.map(({ mark, title, text }) => (
          <div key={title} className="rv flex flex-col gap-2.5 border-t border-line-strong pt-5">
            <span aria-hidden="true" className="font-mono text-[22px] font-bold text-accent">
              {mark}
            </span>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-[15px] leading-relaxed text-fg-soft">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
