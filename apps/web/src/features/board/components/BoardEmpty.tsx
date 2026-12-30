import { Link } from 'react-router';
import { Prompt } from '../../../components/ui/Button';
import { buttonClass } from '../../../components/ui/buttonClass';
import { EmptyState } from '../../../components/ui/EmptyState';
import { focusTitleOnClick } from '../../../lib/titleFocus';
import { settingsPath } from '../../settings/utils/functions';
import type { BoardEmptyProps } from '../utils/types';

/** O board sem ambiente nenhum: o caminho para criar o primeiro. */
export const BoardEmpty = ({ name, slug }: BoardEmptyProps) => {
  const settings = settingsPath(slug, 'ambientes');

  return (
    <EmptyState
      command={`env list --project=${slug}`}
      title="Nenhum ambiente ainda"
      actions={
        <Link
          to={settings}
          // O link some com o board: a página que chega põe o foco no título.
          onClick={focusTitleOnClick(settings)}
          className={buttonClass({ variant: 'accent' })}
        >
          <Prompt />
          Criar ambiente
        </Link>
      }
    >
      Cadastre os ambientes de homologação do projeto {name} nas Configurações. Eles entram no board
      como livres.
    </EmptyState>
  );
};
