import { FieldError } from '../../../components/ui/fieldParts';
import { useStatusChoice } from '../hooks/useStatusChoice';
import { HINT_CLASS, NO_TRACKER } from '../utils/constants';
import type { StatusChoiceProps } from '../utils/types';
import { StatusChoiceList } from './StatusChoiceList';
import { StatusChoiceLoading } from './StatusChoiceLoading';
import { StatusChoiceNotice } from './StatusChoiceNotice';
import { StatusChoiceReadOnly } from './StatusChoiceReadOnly';
import { StatusChoiceUnavailable } from './StatusChoiceUnavailable';

/**
 * Os chips dos status da plataforma, com tudo o que pode faltar antes deles: a chave ainda não
 * gravada, a conexão, a lista.
 */
export const StatusChoice = ({
  control,
  error,
  savedKey,
  onChange,
  canEdit,
}: StatusChoiceProps) => {
  const { chosen, view, list, showTitle, retry } = useStatusChoice({ control, savedKey, canEdit });

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {showTitle && (
        <span className="text-[13px] font-semibold text-fg-soft">Status que liberam</span>
      )}
      {view === 'read_only' && <StatusChoiceReadOnly chosen={chosen} />}
      {view === 'need_key' && (
        <p className={HINT_CLASS}>Informe a chave do projeto para listar os status.</p>
      )}
      {view === 'loading' && <StatusChoiceLoading />}
      {view === 'unavailable' && (
        <StatusChoiceUnavailable
          control={control}
          chosen={chosen}
          error={error}
          onChange={onChange}
          onRetry={retry}
        />
      )}
      {/* Sem link: sair daqui perderia o que não foi salvo. */}
      {view === 'no_tracker' && <p className={HINT_CLASS}>{NO_TRACKER}</p>}
      {view === 'list' && (
        <StatusChoiceList
          control={control}
          options={list.options}
          error={error}
          onChange={onChange}
        />
      )}
      <StatusChoiceNotice view={view} missing={list.missing} />
      {view === 'list' && list.empty && (
        <p className={HINT_CLASS}>A plataforma não listou nenhum status para esta chave.</p>
      )}
      {error && <FieldError id="release-statuses-error">{error}</FieldError>}
    </div>
  );
};
