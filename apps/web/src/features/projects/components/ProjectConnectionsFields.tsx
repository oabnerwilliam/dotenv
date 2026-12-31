import { Link } from 'react-router';
import { Banner } from '../../../components/ui/Banner';
import { Select } from '../../../components/ui/Select';
import { useProjectConnectionsFields } from '../hooks/useProjectConnectionsFields';

/**
 * Os dois seletores do painel "Projeto". Escolher grava na hora (as duas escolhas juntas); só
 * admin escolhe, e a API recusa quem não for. O membro vê o valor, sem poder trocá-lo.
 */
export const ProjectConnectionsFields = () => {
  const {
    failedToLoad,
    loaded,
    codeValue,
    trackerValue,
    codeOptions,
    trackerOptions,
    chooseCode,
    chooseTracker,
    canChoose,
    locked,
    none,
    saving,
    saved,
    error,
  } = useProjectConnectionsFields();

  if (failedToLoad) {
    return (
      <p className="text-[13px] text-fg-muted">
        Não foi possível carregar as conexões do projeto. Confira sua conexão e recarregue a página.
      </p>
    );
  }
  if (!loaded) return <p className="text-[13px] text-fg-muted">Carregando as conexões…</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label="Conexão de código"
          value={codeValue}
          onValueChange={chooseCode}
          options={codeOptions}
          disabled={locked}
        />
        <Select
          label="Conexão de tarefas"
          value={trackerValue}
          onValueChange={chooseTracker}
          options={trackerOptions}
          disabled={locked}
        />
      </div>
      {error && (
        <Banner status="bloqueado" title="Não foi possível salvar as conexões">
          {error.message}
        </Banner>
      )}
      <p role="status" className="text-[13px] text-fg-muted empty:hidden">
        {saving && 'Salvando as conexões…'}
        {saved && 'Conexões salvas.'}
      </p>
      <p className="flex flex-wrap items-center gap-x-1 text-[12.5px] text-fg-muted">
        <span>{none ? 'Nenhuma conexão cadastrada na equipe.' : 'As conexões são da equipe.'}</span>
        <Link
          to="/equipe/conexoes"
          className="inline-flex min-h-11 items-center text-accent underline"
        >
          Gerenciar conexões
        </Link>
        {!canChoose && <span>Só admins escolhem.</span>}
      </p>
    </div>
  );
};
