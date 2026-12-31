import { Link } from 'react-router';
import { focusTitleOnClick } from '../../../lib/titleFocus';
import { useProject } from '../../projects/hooks/useProject';
import { settingsLabel, settingsPath } from '../utils/functions';
import type { SettingsLinkProps } from '../utils/types';

/**
 * "Configurações > Serviços": o caminho até uma subpágina, como link, no meio de um texto. Só
 * onde não há edição a perder (ADR 0008); nas edições, o mesmo caminho fica só como texto.
 */
export const SettingsLink = ({ page }: SettingsLinkProps) => {
  const { slug } = useProject();
  const to = settingsPath(slug, page);

  return (
    <Link
      to={to}
      // O link some com a página: a subpágina que chega põe o foco no título.
      onClick={focusTitleOnClick(to)}
      className="inline-flex min-h-11 items-center text-accent underline"
    >
      Configurações &gt; {settingsLabel(page)}
    </Link>
  );
};
