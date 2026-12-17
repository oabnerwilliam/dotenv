// A chamada final: o mesmo caminho do "Começar" do topo, com a frase que resume o problema.
import { Link } from 'react-router';
import { buttonClass } from '../../components/ui/buttonClass';

export function FinalCta() {
  return (
    <section
      id="comecar"
      className="relative bg-[radial-gradient(50%_60%_at_50%_100%,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_70%)] px-6 pt-[136px] pb-36 text-center"
    >
      <div className="rv mx-auto flex max-w-[760px] flex-col items-center gap-6">
        <div aria-hidden="true" className="font-mono text-sm text-fg-muted">
          <span className="text-accent">$</span> env init
          <span className="cursor-blink text-accent">_</span>
        </div>
        <h2 className="text-[clamp(36px,5vw,64px)] leading-[1.1] font-bold tracking-[-0.025em]">
          Pare de perguntar no canal.
        </h2>
        <p className="text-lg leading-relaxed text-fg-soft">
          Conecte GitHub e Jira e veja o board do seu projeto.
        </p>
        <Link to="/login" className={buttonClass({ variant: 'accent' })}>
          <b aria-hidden="true" className="font-mono">
            &gt;
          </b>
          Começar agora
        </Link>
        <p className="text-[13px] text-fg-muted">
          GitHub somente leitura. Token do Jira guardado criptografado.
        </p>
      </div>
    </section>
  );
}
