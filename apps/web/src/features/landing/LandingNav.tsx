import { Link } from 'react-router';
import { Logo } from '../../app/layout/Logo';
import { buttonClass } from '../../components/ui/buttonClass';
import { NAV_SECTIONS } from './data';
import { ScrollProgress } from './ScrollProgress';

export function LandingNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line-subtle bg-bg/84 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-content flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <a href="#topo" className="flex min-h-11 items-center">
          <Logo />
        </a>
        {/* Em tela estreita os atalhos quebrariam em várias linhas, com o topo preso cobrindo a
            página: ficam de fora. */}
        <nav aria-label="Seções" className="hidden flex-wrap gap-1 md:flex">
          {NAV_SECTIONS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center rounded-sm px-3 text-sm font-medium text-fg-soft hover:bg-surface-hover hover:text-fg"
            >
              {label}
            </a>
          ))}
        </nav>
        <Link to="/login" className={buttonClass({ variant: 'accent' })}>
          <b aria-hidden="true" className="font-mono">
            &gt;
          </b>
          Começar
        </Link>
      </div>
      <ScrollProgress />
    </header>
  );
}
