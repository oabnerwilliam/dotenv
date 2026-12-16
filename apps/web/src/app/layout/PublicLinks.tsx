import { Link } from 'react-router';

const PAGES = [
  { to: '/sobre', label: 'Sobre o dotenv' },
  { to: '/privacidade', label: 'Política de privacidade' },
  { to: '/termos', label: 'Termos de serviço' },
];

/** Os links entre as páginas abertas, sem login. */
export function PublicLinks() {
  return (
    <nav aria-label="Informações">
      <ul className="flex flex-wrap justify-center gap-x-5">
        {PAGES.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              className="inline-flex min-h-11 items-center text-[13.5px] text-fg-soft underline underline-offset-4 hover:text-fg"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
