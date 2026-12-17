// A apresentação do app, no `/`, para quem não entrou.
import { domAnimation, LazyMotion } from 'motion/react';
import { useEffect } from 'react';
import { Bento } from './Bento';
import { FinalCta } from './FinalCta';
import { Hero } from './Hero';
import './landing.css';
import { LandingFooter } from './LandingFooter';
import { LandingNav } from './LandingNav';
import { More } from './More';
import { Problem } from './Problem';
import { Stage } from './Stage';
import { Steps } from './Steps';

const AccentLine = () => <div aria-hidden="true" className="accent-line opacity-40" />;

export function LandingPage() {
  // A landing carrega à parte: quando o navegador procura a âncora do endereço (ou tenta restaurar
  // a posição ao recarregar), a seção ainda não existe.
  useEffect(() => {
    const { hash } = window.location;
    // `instant`: a rolagem suave da landing é para os cliques, não para quem acaba de chegar.
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = 'dotenv';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <LazyMotion features={domAnimation}>
      <div id="topo">
        <div aria-hidden="true" className="scanline" />
        <LandingNav />
        {/* `relative`: o marcador da cortina se posiciona a partir de onde o topo começa. */}
        <main className="relative">
          <Hero />
          {/* Sobe por cima do topo; as próximas seções ficam dentro dele. */}
          <div className="landing-curtain relative z-[2] rounded-t-[28px] border-t border-line-strong">
            <Problem />
            <AccentLine />
            <Stage />
            <AccentLine />
            <Steps />
            <AccentLine />
            <Bento />
            <More />
            <FinalCta />
          </div>
        </main>
        <LandingFooter />
      </div>
    </LazyMotion>
  );
}
