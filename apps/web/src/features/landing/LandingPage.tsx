// A apresentação do app, no `/`, para quem não entrou.
import { domAnimation, LazyMotion } from 'motion/react';
import { useEffect } from 'react';
import { Hero } from './Hero';
import './landing.css';
import { LandingNav } from './LandingNav';

export function LandingPage() {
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
          <div className="landing-curtain relative z-[2] min-h-[900px] rounded-t-[28px] border-t border-line-strong" />
        </main>
      </div>
    </LazyMotion>
  );
}
