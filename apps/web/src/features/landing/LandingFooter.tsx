import { Logo } from '../../app/layout/Logo';
import { PublicLinks } from '../../app/layout/PublicLinks';

/** O rodapé, com os links das páginas abertas: o Google exige o da política na página inicial. */
export function LandingFooter() {
  return (
    <footer className="border-t border-line-subtle px-6 py-7">
      <div className="mx-auto flex max-w-content flex-wrap items-center justify-center gap-4 sm:justify-between">
        <Logo />
        <PublicLinks />
        <span className="text-sm text-fg-muted">Ambientes em um só lugar.</span>
      </div>
    </footer>
  );
}
