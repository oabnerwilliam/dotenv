import type { ConnectionKind, ConnectionView, ProjectConnections } from '@env/shared';
import { Link } from 'react-router';
import { Banner } from '../../components/ui/Banner';
import { Select } from '../../components/ui/Select';
import { useMember } from '../../lib/auth';
import { displayError } from '../../lib/mutations';
import { useConnections } from '../connections/hooks/useConnections';
import { useProjectConnections, useSaveProjectConnections } from './useProjectConnections';

/** `Select` não aceita valor vazio: este representa "nenhuma conexão". */
const NONE = '__none__';

function optionsFor(list: ConnectionView[] | undefined, kind: ConnectionKind) {
  return [
    { value: NONE, label: 'Nenhuma' },
    ...(list ?? [])
      .filter((connection) => connection.kind === kind)
      .map((connection) => ({
        value: connection.id,
        label: `${connection.name} (${connection.providerName})`,
      })),
  ];
}

/**
 * Os dois seletores do painel "Projeto". Escolher grava na hora (as duas escolhas juntas); só
 * admin escolhe, e a API recusa quem não for. O membro vê o valor, sem poder trocá-lo.
 */
export function ProjectConnectionsFields() {
  const member = useMember();
  const connections = useConnections();
  const chosen = useProjectConnections();
  const save = useSaveProjectConnections();
  const canChoose = member?.role === 'admin';
  const current: ProjectConnections | undefined = chosen.data;

  if (chosen.failedToLoad) {
    return (
      <p className="text-[13px] text-fg-muted">
        Não foi possível carregar as conexões do projeto. Confira sua conexão e recarregue a página.
      </p>
    );
  }
  if (!current) return <p className="text-[13px] text-fg-muted">Carregando as conexões…</p>;

  function choose(kind: ConnectionKind, value: string) {
    if (!current || save.isPending) return;
    const id = value === NONE ? null : value;
    save.mutate({
      codeConnectionId: kind === 'code' ? id : (current.code?.id ?? null),
      trackerConnectionId: kind === 'tracker' ? id : (current.tracker?.id ?? null),
    });
  }

  const none = (connections.data ?? []).length === 0 && connections.isSuccess;
  const error = save.isError ? displayError(save.error) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Select
          label="Conexão de código"
          value={current.code?.id ?? NONE}
          onValueChange={(value) => choose('code', value)}
          options={optionsFor(connections.data, 'code')}
          disabled={!canChoose || save.isPending}
        />
        <Select
          label="Conexão de tarefas"
          value={current.tracker?.id ?? NONE}
          onValueChange={(value) => choose('tracker', value)}
          options={optionsFor(connections.data, 'tracker')}
          disabled={!canChoose || save.isPending}
        />
      </div>
      {error && (
        <Banner status="bloqueado" title="Não foi possível salvar as conexões">
          {error.message}
        </Banner>
      )}
      <p role="status" className="text-[13px] text-fg-muted empty:hidden">
        {save.isPending && 'Salvando as conexões…'}
        {save.isSuccess && 'Conexões salvas.'}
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
}
