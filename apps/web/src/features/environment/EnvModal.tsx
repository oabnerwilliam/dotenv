// O modal de um ambiente, por cima do board. Os dados vêm da consulta do board: quem decide
// quando abrir e para onde o foco volta é o `BoardPage`.
import { canRelease, canUse, ENV_TYPE_LABEL, type EnvironmentView } from '@env/shared';
import { Lock, TriangleAlert } from 'lucide-react';
import { useIsPresent } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { EnvName } from '../../components/env/EnvName';
import { Button } from '../../components/ui/Button';
import { LargeModal } from '../../components/ui/LargeModal';
import { Tag } from '../../components/ui/Tag';
import { useMember } from '../../lib/auth';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { BlockModal } from '../actions/BlockModal';
import { ReleaseModal } from '../actions/ReleaseModal';
import { ReserveModal } from '../actions/ReserveModal';
import { DivergenceNote } from '../board/ConsistencyLabel';
import { TICKET_NOTICE_TITLE, TicketNoticeText } from '../board/TicketNotice';
import { useProject } from '../projects/ProjectScope';
import { DiscardDialog } from '../../components/ui/DiscardDialog';
import { CopyLinkButton } from './CopyLinkButton';
import { DetailsPanel } from './DetailsPanel';
import { EditForm } from './EditForm';
import { EnvActions } from './EnvActions';
import { InlineEditsProvider, useInlineEditsController } from './inline/InlineEdits';
import { LinkedSection } from './LinkedSection';
import { Note } from './Note';
import { ReservedDeployNote } from './ReservedDeployNote';
import { ServicesTable } from './ServicesTable';
import { StatusBadge } from './StatusBadge';
import { UsageMenu } from './inline/UsageMenu';
import { firstField, useEditSession } from './useEditSession';

type EnvModalProps = {
  environment: EnvironmentView;
  /** Tomou o lugar do modal de outro ambiente: aparece sem repetir a entrada. */
  swapped?: boolean;
  /** A faixa de falha ao atualizar: a do board fica atrás do scrim. */
  stale?: ReactNode;
  /** X, Esc ou clique no scrim. Chamado uma vez até o endereço mudar. */
  onClose: () => void;
  focusOnClose: () => HTMLElement | null;
  /** O formulário de editar está aberto (`?acao=editar`). */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** O modal aberto por cima deste (`?acao=reservar`, `liberar` ou `bloquear`). */
  action: 'reservar' | 'liberar' | 'bloquear' | null;
  onActionChange: (action: 'reservar' | 'liberar' | 'bloquear' | null) => void;
  /** O ambiente mudou enquanto a pessoa decidia (409 `STATE_CHANGED`). */
  onChanged: () => void;
  /** Busca o board de novo e devolve este ambiente como o servidor o tem agora. */
  onReload: () => Promise<EnvironmentView | undefined>;
};

export function EnvModal({
  environment,
  swapped = false,
  stale,
  onClose,
  focusOnClose,
  editing,
  onEditingChange,
  action,
  onActionChange,
  onChanged,
  onReload,
}: EnvModalProps) {
  const { name, type, status, block, consistency } = environment;
  const member = useMember();
  const { slug } = useProject();
  // Livre reserva; livre e reservado marcam "em uso" e reservado e em uso liberam, se a pessoa
  // puder; todos menos o bloqueado bloqueiam. Bloqueado só desbloqueia.
  const mayRelease = Boolean(
    member && canRelease(environment, { userId: member.user.id, role: member.role }),
  );
  const mayUse = Boolean(
    member && canUse(environment, { userId: member.user.id, role: member.role }),
  );

  // O modal da ação só abre se a ação vale agora. Um link direto (`?acao=liberar`) de quem não
  // pode liberar, ou de um ambiente que já mudou, não abre o modal: avisa que mudou. Depois de
  // aberto, o modal fica mesmo que o ambiente mude: quem decide é a API (`STATE_CHANGED`).
  const allowed =
    action === 'reservar'
      ? status === 'livre'
      : action === 'liberar'
        ? mayRelease
        : action === 'bloquear'
          ? status !== 'bloqueado'
          : true;
  const [accepted, setAccepted] = useState<typeof action>(null);
  if (action && allowed && accepted !== action) setAccepted(action);
  if (!action && accepted) setAccepted(null);
  const showAction = action !== null && (allowed || accepted === action);
  // Sem `/me` carregado ainda não dá para saber se pode liberar: espera.
  const refused =
    action !== null &&
    !allowed &&
    accepted !== action &&
    (action !== 'liberar' || member !== undefined);
  useEffect(() => {
    if (refused) onChanged();
  }, [refused, onChanged]);
  // `false` enquanto o modal sai: o endereço já mudou, e nada aqui pode navegar ou abrir algo.
  const present = useIsPresent();
  const closeButton = useRef<HTMLButtonElement>(null);
  // "Tentar de novo" deu certo e a faixa sumiu com o foco nela.
  const rescueRetry = useRescueFocus(() => closeButton.current);
  // O mesmo para o aviso de deploy, que some ao ser respondido.
  const rescueNotice = useRescueFocus(() => closeButton.current);
  // Voltou antes de a saída acabar (avançar no histórico): o `inert` tinha tirado o foco.
  const wasPresent = useRef(present);
  useEffect(() => {
    if (present && !wasPresent.current) closeButton.current?.focus();
    wasPresent.current = present;
  }, [present]);
  // Voltar no histórico não é imediato: um segundo Esc voltaria duas páginas.
  const closing = useRef(false);
  // O endereço mudou e o modal continua aqui (o histórico tinha este ambiente repetido): o
  // fechamento pedido já aconteceu, e o próximo Esc vale.
  const { key } = useLocation();
  useEffect(() => {
    closing.current = false;
  }, [key]);

  const editButton = useRef<HTMLButtonElement>(null);
  const inline = useInlineEditsController(environment, onReload, present);
  const edit = useEditSession({ environment, onEditingChange, onReload });
  // O aviso "Descartar alterações?" está aberto.
  const [asking, setAsking] = useState(false);
  // "Descartar" fecha o modal: o foco vai ao card, e o aviso não o disputa.
  const discarding = useRef(false);
  if (!editing && asking) setAsking(false);

  // O formulário abriu ou fechou: o foco vai ao primeiro campo, ou ao "Editar". Na montagem não
  // mexe (um link direto abre com o foco em "Fechar").
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    (editing ? firstField(edit.formId) : editButton.current)?.focus();
  }, [editing, edit.formId]);

  // O foco estava no botão que ficou desativado ou na faixa que sumiu.
  const conflict = edit.conflict;
  useEffect(() => {
    if (conflict) document.querySelector<HTMLElement>('[data-reload]')?.focus();
  }, [conflict]);

  const announcement = edit.sending
    ? 'Salvando o ambiente…'
    : edit.reloading
      ? 'Recarregando…'
      : edit.saved && !editing
        ? 'Ambiente salvo.'
        : inline.announcement;

  function close() {
    if (closing.current || !present) return;
    closing.current = true;
    onClose();
  }

  return (
    <InlineEditsProvider value={inline.value}>
      <LargeModal
        open
        enter={!swapped}
        form={editing}
        onOpenChange={(open) => {
          if (open || !present) return;
          // Com alteração não salva, pergunta antes de perder o digitado.
          if (editing && edit.dirty) setAsking(true);
          // Sem campo aberto, fecha na hora: um segundo Esc logo depois já acha o endereço novo.
          else if (!inline.value.hasOpen()) close();
          // Um campo aberto salva antes; se não salvar, o modal fica, com o erro.
          else void inline.value.settle(environment).then((settled) => settled && close());
        }}
        label={`Ambiente ${name}`}
        status={status}
        closeRef={closeButton}
        focusOnClose={focusOnClose}
        header={
          // Só texto: o caminho diz onde a pessoa está, sem navegar.
          <p className="flex min-w-0 flex-wrap items-center gap-2 text-[13.5px] text-fg-muted wrap-anywhere">
            <span className="font-mono">{slug}</span>
            <span aria-hidden="true">›</span>
            <span>Board</span>
            <span aria-hidden="true">›</span>
            <span className="text-fg">
              <EnvName name={name} size="inline" />
            </span>
          </p>
        }
        headerActions={<CopyLinkButton path={`/p/${slug}/ambientes/${environment.slug}`} />}
        // O rodapé existe sempre, para a região viva; só aparece ao editar.
        footerHidden={!editing}
        footer={
          <>
            {editing && (
              <>
                <Button
                  key="save"
                  type="submit"
                  form={edit.formId}
                  variant="accent"
                  prompt
                  // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
                  aria-disabled={edit.sending}
                  onClick={(event) => edit.sending && event.preventDefault()}
                  className="max-md:basis-full"
                >
                  Salvar alterações
                </Button>
                <Button
                  key="cancel"
                  variant="ghost"
                  onClick={edit.cancel}
                  className="max-md:basis-full"
                >
                  Cancelar
                </Button>
              </>
            )}
            {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
            <p role="status" className="w-full text-[13.5px] text-fg-muted empty:-mt-2">
              {announcement}
            </p>
          </>
        }
      >
        {/*
        Duas colunas a partir de 1024px. Abaixo disso, uma só, na ordem do HTML: nome, status,
        ações, avisos, seções e, por fim, a lateral.
      */}
        <div className="grid grow grid-cols-1 content-start lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr]">
          <div className="flex min-w-0 flex-wrap items-center gap-3 px-4 pt-5 md:px-7 md:pt-7 lg:col-start-1 lg:row-start-1">
            <EnvName name={name} size="lg" status={status} />
            <Tag>{ENV_TYPE_LABEL[type]}</Tag>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3 md:px-7 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-line lg:bg-surface-2 lg:px-5 lg:pt-7">
            {editing ? <StatusBadge status={status} /> : <UsageMenu environment={environment} />}
            {editing && <p className="text-sm text-fg-muted">editando informações</p>}
          </div>
          <div className="flex min-w-0 flex-col gap-7 px-4 pt-5 pb-7 md:px-7 lg:col-start-1 lg:row-start-2">
            {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
            <div {...rescueRetry} className="contents">
              {stale}
            </div>
            {editing ? (
              <EditForm
                environment={environment}
                form={edit.form}
                formId={edit.formId}
                onSubmit={edit.submit}
                conflict={edit.conflict}
                reloading={edit.reloading}
                onReload={() => void edit.reload()}
                failed={edit.failed}
                timedOut={edit.timedOut}
              />
            ) : (
              <>
                <EnvActions
                  environment={environment}
                  mayRelease={mayRelease}
                  mayUse={mayUse}
                  onActionChange={onActionChange}
                  onChanged={onChanged}
                  onEdit={edit.begin}
                  editButtonRef={editButton}
                />
                <div {...rescueNotice} className="contents">
                  {environment.reservedDeployAt && (
                    <ReservedDeployNote environment={environment} onChanged={onChanged} />
                  )}
                </div>
                {status === 'bloqueado' && block && (
                  <Note icon={Lock} title="Ambiente bloqueado">
                    <p>
                      <span className="block text-fg">{block.description}</span> Não faça deploy
                      neste ambiente até o desbloqueio.
                    </p>
                  </Note>
                )}
                {consistency && consistency.divergentes.length > 0 && (
                  <Note icon={TriangleAlert} title="Serviços divergentes">
                    <DivergenceNote environment={environment} full />
                  </Note>
                )}
                {environment.ticketNotice && (
                  <Note
                    icon={TriangleAlert}
                    title={TICKET_NOTICE_TITLE[environment.ticketNotice.kind]}
                  >
                    <TicketNoticeText
                      notice={environment.ticketNotice}
                      ticketKey={environment.ticket?.key ?? null}
                    />
                  </Note>
                )}
                <LinkedSection environment={environment} />
                <ServicesTable environment={environment} onChanged={onChanged} />
              </>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-4 border-t border-line px-4 py-5 md:px-7 lg:col-start-2 lg:row-start-2 lg:border-t-0 lg:border-l lg:bg-surface-2 lg:p-5">
            {editing ? (
              <p className="text-[12.5px] leading-normal text-fg-muted">
                O que você alterar fica marcado como <Tag>Manual</Tag>.
              </p>
            ) : (
              <>
                <DetailsPanel environment={environment} onChanged={onChanged} />
                <p className="text-[12.5px] leading-normal text-fg-muted">
                  Campos editados à mão ficam marcados como Manual e os deploys não os sobrescrevem.
                </p>
              </>
            )}
          </div>
        </div>
        {present && asking && (
          <DiscardDialog
            discarding={discarding}
            fallbackFocus={() => editButton.current ?? closeButton.current}
            onContinue={() => setAsking(false)}
            onDiscard={() => {
              discarding.current = true;
              setAsking(false);
              close();
            }}
          >
            O que você alterou em <EnvName name={name} size="inline" /> ainda não foi salvo e será
            perdido.
          </DiscardDialog>
        )}
        {/* Os de cima não animam: saem na hora, com o endereço. */}
        {present && showAction && action === 'reservar' && (
          <ReserveModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={() => onActionChange(null)}
            onChanged={onChanged}
          />
        )}
        {present && showAction && action === 'liberar' && (
          <ReleaseModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={() => onActionChange(null)}
            onChanged={onChanged}
          />
        )}
        {present && showAction && action === 'bloquear' && (
          <BlockModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={() => onActionChange(null)}
            onChanged={onChanged}
          />
        )}
      </LargeModal>
    </InlineEditsProvider>
  );
}
