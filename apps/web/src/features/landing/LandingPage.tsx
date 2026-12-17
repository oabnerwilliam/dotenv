// A apresentação do app, no `/`, para quem não entrou.
import { domAnimation, LazyMotion } from 'motion/react';
import { useEffect } from 'react';
import { Bento } from './Bento';
import { Hero } from './Hero';
import './landing.css';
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
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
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
          </div>
        </main>
      </div>
    </LazyMotion>
  );
}
