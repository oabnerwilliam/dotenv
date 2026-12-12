// O painel de um ambiente, por cima do board. Os dados vêm da consulta do board: quem decide
// quando abrir e para onde o foco volta é o `BoardPage`.
import { canRelease, ENV_TYPE_LABEL, STATUS_LABEL, type EnvironmentView } from '@env/shared';
import { Lock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { EnvName } from '../../components/env/EnvName';
import { Button } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Drawer';
import { Tag } from '../../components/ui/Tag';
import { useMember } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { dataHora } from '../../lib/tempo';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { BlockModal } from '../actions/BlockModal';
import { ReleaseModal } from '../actions/ReleaseModal';
import { ReserveModal } from '../actions/ReserveModal';
import { UnblockButton } from '../actions/UnblockButton';
import { DivergenceNote } from '../board/ConsistencyLabel';
import { TICKET_NOTICE_TITLE, TicketNoticeText } from '../board/TicketNotice';
import { DiscardDialog } from '../../components/ui/DiscardDialog';
import { EditForm } from './EditForm';
import { LinkedSection } from './LinkedSection';
import { PeopleSection } from './PeopleSection';
import { ServicesTable } from './ServicesTable';
import { firstField, useEditSession } from './useEditSession';

type EnvironmentDrawerProps = {
  environment: EnvironmentView;
  /** A faixa de falha ao atualizar: a do board fica atrás do scrim. */
  stale?: ReactNode;
  /** X, Esc ou clique no scrim. Chamado uma vez até o endereço mudar. */
  onClose: () => void;
  focusOnClose: () => HTMLElement | null;
  /** O formulário de editar está aberto (`?acao=editar`). */
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** O modal aberto por cima do drawer (`?acao=reservar`, `liberar` ou `bloquear`). */
  action: 'reservar' | 'liberar' | 'bloquear' | null;
  onActionChange: (action: 'reservar' | 'liberar' | 'bloquear' | null) => void;
  /** O ambiente mudou enquanto a pessoa decidia (409 `STATE_CHANGED`). */
  onChanged: () => void;
  /** Busca o board de novo e devolve este ambiente como o servidor o tem agora. */
  onReload: () => Promise<EnvironmentView | undefined>;
};

export function EnvironmentDrawer({
  environment,
  stale,
  onClose,
  focusOnClose,
  editing,
  onEditingChange,
  action,
  onActionChange,
  onChanged,
  onReload,
}: EnvironmentDrawerProps) {
  const { name, type, status, statusSince, block, consistency } = environment;
  const member = useMember();
  // Livre reserva; reservado e em uso liberam, se a pessoa puder; todos menos o bloqueado
  // bloqueiam. Bloqueado só desbloqueia.
  const mayRelease = Boolean(
    member && canRelease(environment, { userId: member.user.id, role: member.role }),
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
  const closeButton = useRef<HTMLButtonElement>(null);
  // "Tentar de novo" deu certo e a faixa sumiu com o foco nela.
  const rescueRetry = useRescueFocus(() => closeButton.current);
  // Voltar no histórico não é imediato: um segundo Esc voltaria duas páginas.
  const closing = useRef(false);
  // O endereço mudou e o drawer continua aqui (o histórico tinha este ambiente repetido): o
  // fechamento pedido já aconteceu, e o próximo Esc vale.
  const { key } = useLocation();
  useEffect(() => {
    closing.current = false;
  }, [key]);

  const editButton = useRef<HTMLButtonElement>(null);
  // Desbloquear faz o botão sumir: o foco vai ao "Editar", e não ao `body`.
  const rescueAction = useRescueFocus(() => editButton.current);
  const edit = useEditSession({ environment, onEditingChange, onReload });
  const saveButton = useRef<HTMLButtonElement>(null);
  // O aviso "Descartar alterações?" está aberto.
  const [asking, setAsking] = useState(false);
  // "Descartar" fecha o drawer: o foco vai ao card, e o aviso não o disputa.
  const discarding = useRef(false);
  if (!editing && asking) setAsking(false);

  // O formulário abriu ou fechou: o foco vai ao primeiro campo, ou ao "Editar". Na montagem não
  // mexe (um link direto abre com o foco em "Fechar painel").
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
        : null;

  function close() {
    if (closing.current) return;
    closing.current = true;
    onClose();
  }

  return (
    <Drawer
      open
      form={editing}
      onOpenChange={(open) => {
        if (open) return;
        // Com alteração não salva, pergunta antes de perder o digitado.
        if (editing && edit.dirty) setAsking(true);
        else close();
      }}
      label={`Ambiente ${name}`}
      status={status}
      closeRef={closeButton}
      focusOnClose={focusOnClose}
      header={
        <>
          <div className="flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-2">
            <EnvName name={name} size="lg" status={status} />
            <Tag>{ENV_TYPE_LABEL[type]}</Tag>
          </div>
          <p className="text-sm text-fg-muted">
            Status: <span className="font-semibold text-(--status)">{STATUS_LABEL[status]}</span> ·{' '}
            {editing
              ? 'editando informações'
              : `desde ${dataHora(new Date(statusSince), new Date())}`}
          </p>
        </>
      }
      footer={
        <>
          {editing ? (
            <>
              <Button
                key="save"
                ref={saveButton}
                type="submit"
                form={edit.formId}
                variant="accent"
                prompt
                // `aria-disabled`, e não `disabled`: o botão não perde o foco durante o envio.
                aria-disabled={edit.sending}
                onClick={(event) => edit.sending && event.preventDefault()}
                className="flex-auto max-md:basis-full"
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
          ) : (
            <>
              <div {...rescueAction} className="contents">
                {status === 'livre' && (
                  <Button
                    key="reserve"
                    variant="green"
                    prompt
                    onClick={() => onActionChange('reservar')}
                    className="flex-auto max-md:basis-full"
                  >
                    Reservar
                  </Button>
                )}
                {mayRelease && (
                  <Button
                    key="release"
                    variant="green"
                    prompt
                    onClick={() => onActionChange('liberar')}
                    className="flex-auto max-md:basis-full"
                  >
                    Liberar
                  </Button>
                )}
                {status === 'bloqueado' && (
                  <UnblockButton
                    key="unblock"
                    environment={environment}
                    onChanged={onChanged}
                    className="flex-auto max-md:basis-full"
                  />
                )}
              </div>
              <Button
                key="edit"
                ref={editButton}
                variant="accent"
                prompt
                onClick={edit.begin}
                className="flex-auto max-md:basis-full"
              >
                Editar
              </Button>
              {status !== 'bloqueado' && (
                <Button
                  key="block"
                  variant="orange"
                  onClick={() => onActionChange('bloquear')}
                  className="flex-auto max-md:basis-full"
                >
                  <Lock aria-hidden="true" size={16} strokeWidth={1.8} />
                  Bloquear
                </Button>
              )}
            </>
          )}
          {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
          <p
            role="status"
            className={cn('w-full text-[13.5px] text-fg-muted empty:-mt-2', !editing && 'sr-only')}
          >
            {announcement}
          </p>
        </>
      }
    >
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {stale}
      </div>
      {editing && (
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
      )}
      {asking && (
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
      {showAction && action === 'reservar' && (
        <ReserveModal
          environment={environment}
          sectionHeading={closeButton}
          onClose={() => onActionChange(null)}
          onChanged={onChanged}
        />
      )}
      {showAction && action === 'liberar' && (
        <ReleaseModal
          environment={environment}
          sectionHeading={closeButton}
          onClose={() => onActionChange(null)}
          onChanged={onChanged}
        />
      )}
      {showAction && action === 'bloquear' && (
        <BlockModal
          environment={environment}
          sectionHeading={closeButton}
          onClose={() => onActionChange(null)}
          onChanged={onChanged}
        />
      )}
      {!editing && (
        <>
          {status === 'bloqueado' && block && (
            <Note icon={Lock} title="Ambiente bloqueado">
              <p>
                <span className="block text-fg">{block.description}</span> Não faça deploy neste
                ambiente até o desbloqueio.
              </p>
            </Note>
          )}
          {consistency && consistency.divergentes.length > 0 && (
            <Note icon={TriangleAlert} title="Serviços divergentes">
              <DivergenceNote environment={environment} full />
            </Note>
          )}
          {environment.ticketNotice && (
            <Note icon={TriangleAlert} title={TICKET_NOTICE_TITLE[environment.ticketNotice.kind]}>
              <TicketNoticeText
                notice={environment.ticketNotice}
                ticketKey={environment.ticket?.key ?? null}
              />
            </Note>
          )}
          <LinkedSection environment={environment} />
          <ServicesTable environment={environment} onChanged={onChanged} />
          <PeopleSection environment={environment} onChanged={onChanged} />
        </>
      )}
    </Drawer>
  );
}

type NoteProps = { icon: LucideIcon; title: string; children: ReactNode };

/** Um aviso no topo do corpo. Não é `alert`: faz parte do que se lê ao abrir. */
function Note({ icon: Icon, title, children }: NoteProps) {
  return (
    <div className="flex items-start gap-2.5 rounded-md border border-bloqueado/32 bg-bloqueado/10 px-3.5 py-3 text-[13.5px] leading-normal wrap-anywhere">
      <Icon
        aria-hidden="true"
        size={18}
        strokeWidth={1.8}
        className="mt-0.5 shrink-0 text-bloqueado"
      />
      <div className="min-w-0 text-fg-soft">
        <strong className="block text-sm font-semibold text-bloqueado">{title}</strong>
        {children}
      </div>
    </div>
  );
}
