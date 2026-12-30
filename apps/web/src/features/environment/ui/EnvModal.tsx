// O modal de um ambiente, por cima do board. Os dados vêm da consulta do board: quem decide
// quando abrir e para onde o foco volta é o `useBoardPage`.
import { ENV_TYPE_LABEL } from '@env/shared';
import { Lock, TriangleAlert } from 'lucide-react';
import { EnvName } from '../../../components/env/EnvName';
import { LargeModal } from '../../../components/ui/LargeModal';
import { Tag } from '../../../components/ui/Tag';
import { BlockModal } from '../../actions/components/BlockModal';
import { ReleaseModal } from '../../actions/components/ReleaseModal';
import { ReserveModal } from '../../actions/components/ReserveModal';
import { DivergenceNote } from '../../board/components/DivergenceNote';
import { TicketNoticeText } from '../../board/components/TicketNoticeText';
import { TICKET_NOTICE_TITLE } from '../../board/utils/constants';
import { CopyLinkButton } from '../components/CopyLinkButton';
import { DetailsPanel } from '../components/DetailsPanel';
import { EnvActions } from '../components/EnvActions';
import { InlineEditsProvider } from '../components/inline/InlineEditsProvider';
import { UsageMenu } from '../components/inline/UsageMenu';
import { LinkedSection } from '../components/LinkedSection';
import { Note } from '../components/Note';
import { ReservedDeployNote } from '../components/ReservedDeployNote';
import { ServicesTable } from '../components/ServicesTable';
import { useEnvModal } from '../hooks/useEnvModal';
import type { EnvModalProps } from '../utils/types';

export const EnvModal = (props: EnvModalProps) => {
  const { environment, swapped = false, stale, focusOnClose, onActionChange, onChanged } = props;
  const { name, type, status, block, consistency } = environment;
  const {
    slug,
    linkPath,
    mayRelease,
    mayUse,
    openAction,
    closeButton,
    rescueRetry,
    rescueNotice,
    edits,
    announcement,
    changeOpen,
    closeAction,
  } = useEnvModal(props);

  return (
    <InlineEditsProvider value={edits}>
      <LargeModal
        open
        enter={!swapped}
        onOpenChange={changeOpen}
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
        headerActions={<CopyLinkButton path={linkPath} />}
        // Só para o leitor de tela. Existe antes de ter texto, para a mudança ser anunciada.
        footerHidden
        footer={<p role="status">{announcement}</p>}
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
            <UsageMenu environment={environment} />
          </div>
          <div className="flex min-w-0 flex-col gap-7 px-4 pt-5 pb-7 md:px-7 lg:col-start-1 lg:row-start-2">
            {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
            <div {...rescueRetry} className="contents">
              {stale}
            </div>
            <EnvActions
              environment={environment}
              mayRelease={mayRelease}
              mayUse={mayUse}
              onActionChange={onActionChange}
              onChanged={onChanged}
              fallbackFocus={closeButton}
            />
            <div {...rescueNotice} className="contents">
              {environment.reservedDeployAt && (
                <ReservedDeployNote environment={environment} onChanged={onChanged} />
              )}
            </div>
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
          </div>
          <div className="flex min-w-0 flex-col gap-4 border-t border-line px-4 py-5 md:px-7 lg:col-start-2 lg:row-start-2 lg:border-t-0 lg:border-l lg:bg-surface-2 lg:p-5">
            <DetailsPanel environment={environment} onChanged={onChanged} />
            <p className="text-[12.5px] leading-normal text-fg-muted">
              Campos editados à mão ficam marcados como Manual e os deploys não os sobrescrevem.
            </p>
          </div>
        </div>
        {openAction === 'reservar' && (
          <ReserveModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={closeAction}
            onChanged={onChanged}
          />
        )}
        {openAction === 'liberar' && (
          <ReleaseModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={closeAction}
            onChanged={onChanged}
          />
        )}
        {openAction === 'bloquear' && (
          <BlockModal
            environment={environment}
            sectionHeading={closeButton}
            onClose={closeAction}
            onChanged={onChanged}
          />
        )}
      </LargeModal>
    </InlineEditsProvider>
  );
};
