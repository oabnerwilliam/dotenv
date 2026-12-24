import { SERVICE_LIMIT, type Service } from '@env/shared';
import { ArrowDown, ArrowUp, Download, Trash2, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { displayError } from '../../lib/mutations';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { useProjectConnections } from '../projects/useProjectConnections';
import { ImportServicesModal } from './ImportServicesModal';
import { AddButton, EmptyList, OptionalData, ROW_CLASS, Values } from './RecordList';
import { RemoveServiceModal } from './RemoveServiceModal';
import { ServiceModal } from './ServiceModal';
import { SettingsPanel } from './SettingsPanel';
import { PanelStates } from './SettingsStates';
import { useRepositories } from './useRepositories';
import { useOrderServices, useServices } from './useServices';

// As classes são escritas por inteiro: o Tailwind só gera o que encontra no código. As colunas
// valem pela largura do painel (768px), não da janela.
const COLUMNS = '@3xl:grid @3xl:grid-cols-[48px_minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)_320px]';

const LIMIT_MESSAGE = `Um projeto pode ter no máximo ${SERVICE_LIMIT} serviços.`;

/** O modal aberto, com o serviço como estava no momento do clique. */
type Open = { kind: 'create' | 'import' } | { kind: 'edit' | 'remove'; service: Service };

/** Sobe ou desce uma posição. */
type Step = -1 | 1;

export function ServicesPanel() {
  const query = useServices();
  const heading = useRef<HTMLHeadingElement>(null);
  // Os modais ficam fora do painel: continuam abertos mesmo quando a linha de origem some.
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  // A linha com o foco saiu da lista numa atualização: ele vai para o título. Numa troca de
  // ordem a linha continua no documento, e o React mantém o foco no botão que se moveu.
  const rescueRow = useRescueFocus(() => heading.current);
  const order = useOrderServices();
  // Uma referência, e não `order.isPending`: vale já no segundo clique, antes de a tela mudar.
  const locked = useRef(false);
  const { data } = query;
  const repos = useRepositories();
  const hasCodeConnection = !!useProjectConnections().data?.code;
  // Só aponta quando a plataforma listou todos. Compara sem maiúsculas (a plataforma não as distingue); o dado exibido não muda.
  const known =
    repos.loaded && repos.complete
      ? new Set(repos.repositories.map((r) => r.externalId.toLowerCase()))
      : null;

  function move(list: Service[], from: number, step: Step) {
    const to = from + step;
    if (locked.current || to < 0 || to >= list.length) return;
    locked.current = true;
    const ids = list.map(({ id }) => id);
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];
    order.mutate(
      { ids, movedId: list[from]!.id },
      {
        onSettled: () => {
          locked.current = false;
        },
      },
    );
  }

  // O nome e a posição vêm da resposta: é o que o servidor gravou.
  const position = order.data?.findIndex(({ id }) => id === order.variables?.movedId) ?? -1;
  const moved = order.data?.[position];

  return (
    <>
      <SettingsPanel page="servicos" headingRef={heading}>
        {(headingId) => (
          <>
            <PanelStates query={query} subject="os serviços" skeleton="rows" heading={heading} />
            {data && (
              <>
                <div {...rescueRow} className="@container empty:hidden">
                  {data.length > 0 && (
                    <>
                      <div
                        aria-hidden="true"
                        className={`hidden min-h-8 items-center gap-3 text-xs text-fg-muted ${COLUMNS}`}
                      >
                        <span>Ordem</span>
                        <span>Serviço</span>
                        <span>Repositório</span>
                        <span>Branch base</span>
                      </div>
                      <ol aria-labelledby={headingId}>
                        {data.map((service, index) => (
                          <Row
                            key={service.id}
                            service={service}
                            missing={
                              !!known &&
                              service.repositoryExternalId !== null &&
                              !known.has(service.repositoryExternalId.toLowerCase())
                            }
                            position={index + 1}
                            first={index === 0}
                            last={index === data.length - 1}
                            sending={order.isPending}
                            onMove={(step) => move(data, index, step)}
                            onEdit={() => setOpen({ kind: 'edit', service })}
                            onRemove={() => setOpen({ kind: 'remove', service })}
                          />
                        ))}
                      </ol>
                    </>
                  )}
                </div>
                {data.length === 0 && <EmptyList>Nenhum serviço cadastrado.</EmptyList>}
                {/* Existe antes de ter texto, para o leitor de tela anunciar. */}
                <p role="status" className="text-[13.5px] wrap-anywhere text-fg-muted empty:-mt-4">
                  {order.isPending && 'Salvando a ordem…'}
                  {moved &&
                    `${moved.name} movido para a posição ${position + 1} de ${order.data?.length}.`}
                </p>
                {order.error && (
                  <Banner status="bloqueado" title="Não foi possível mudar a ordem">
                    {displayError(order.error).message}
                  </Banner>
                )}
                <AddButton
                  label="Novo serviço"
                  blocked={data.length >= SERVICE_LIMIT ? LIMIT_MESSAGE : undefined}
                  onClick={() => setOpen({ kind: 'create' })}
                />
                {hasCodeConnection && (
                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => setOpen({ kind: 'import' })}
                  >
                    <Download aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
                    Importar da plataforma
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </SettingsPanel>
      {open?.kind === 'import' && <ImportServicesModal sectionHeading={heading} onClose={close} />}
      {(open?.kind === 'create' || open?.kind === 'edit') && (
        <ServiceModal
          service={open.kind === 'edit' ? open.service : undefined}
          sectionHeading={heading}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <RemoveServiceModal service={open.service} sectionHeading={heading} onClose={close} />
      )}
    </>
  );
}

type RowProps = {
  service: Service;
  /** O repositório não está na conexão de código do projeto. */
  missing: boolean;
  position: number;
  first: boolean;
  last: boolean;
  /** Há um pedido de ordem em andamento. */
  sending: boolean;
  onMove: (step: Step) => void;
  onEdit: () => void;
  onRemove: () => void;
};

function Row({
  service,
  missing,
  position,
  first,
  last,
  sending,
  onMove,
  onEdit,
  onRemove,
}: RowProps) {
  const { name, repositoryExternalId, baseBranch } = service;

  return (
    <li data-fall="" className={`${ROW_CLASS} ${COLUMNS}`}>
      {/* A lista ordenada já informa a posição ao leitor de tela. */}
      <span aria-hidden="true" className="w-8 shrink-0 font-mono text-[13px] text-fg-muted">
        {position}
      </span>
      <div className="min-w-0 flex-1 font-mono text-[13px] font-semibold wrap-anywhere">{name}</div>
      <Values
        contents="@3xl:contents"
        labelClass="@3xl:sr-only"
        items={[
          {
            label: 'Repositório',
            content: (
              <>
                <OptionalData value={repositoryExternalId} />
                {missing && (
                  <span className="mt-1 flex items-center gap-1.5 text-[13px] text-bloqueado">
                    <TriangleAlert
                      aria-hidden="true"
                      size={14}
                      strokeWidth={1.8}
                      className="shrink-0"
                    />
                    Fora da lista da conexão. Confira o caminho.
                  </span>
                )}
              </>
            ),
          },
          { label: 'Branch base', content: <OptionalData value={baseBranch} /> },
        ]}
      />
      <div className="flex w-full flex-wrap gap-2 @3xl:flex-nowrap @3xl:justify-end">
        {/* Desativados só por `aria-disabled`: o foco acompanha a linha movida. */}
        <span className="flex shrink-0 gap-2">
          <IconButton
            label={`Subir ${name}`}
            title="Subir"
            aria-disabled={first || sending}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden="true" size={16} strokeWidth={1.8} />
          </IconButton>
          <IconButton
            label={`Descer ${name}`}
            title="Descer"
            aria-disabled={last || sending}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden="true" size={16} strokeWidth={1.8} />
          </IconButton>
        </span>
        <Button
          variant="ghost"
          size="row"
          aria-label={`Editar ${name}`}
          className="flex-auto @3xl:flex-none"
          onClick={onEdit}
        >
          Editar
        </Button>
        <Button
          variant="orange"
          size="row"
          aria-label={`Remover ${name}`}
          className="flex-auto @3xl:flex-none"
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
          Remover
        </Button>
      </div>
    </li>
  );
}
