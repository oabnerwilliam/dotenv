// O resultado de uma conferência pedida pelo admin: o que liberou e o que não foi conferido. Usado
// pelo board e pela aba Código das Leituras das conexões.
import type { RefreshStep } from '@env/shared';
import { Fragment } from 'react';
import { Banner } from '../ui/Banner';
import { EnvName } from './EnvName';

const STEP_TEXT: Record<RefreshStep, string> = {
  merge: 'os PRs mesclados',
  deploys: 'os deploys',
  tickets: 'os tickets',
};

/** O que vem entre o item `index` e o anterior numa lista em português: "a, b e c". */
const separator = (index: number, total: number) =>
  index === 0 ? '' : index === total - 1 ? ' e ' : ', ';

/** "lyra liberado." / "lyra e vega liberados." */
export function ReleasedNames({ names }: { names: string[] }) {
  return (
    <>
      {names.map((name, index) => (
        <Fragment key={name}>
          {separator(index, names.length)}
          <EnvName name={name} size="inline" />
        </Fragment>
      ))}
      {names.length === 1 ? ' liberado.' : ' liberados.'}
    </>
  );
}

/** A faixa que diz quais leituras falharam. Sem falha, nada. */
export function UncheckedBanner({ failed }: { failed: RefreshStep[] }) {
  if (failed.length === 0) return null;
  const list = failed
    .map((step, index) => separator(index, failed.length) + STEP_TEXT[step])
    .join('');
  return (
    <Banner status="bloqueado" title="Nem tudo foi conferido">
      Não foi possível conferir {list}. Na dúvida, nada é liberado. Tente de novo em instantes.
    </Banner>
  );
}
