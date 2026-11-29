// O painel de um ambiente, por cima do board. Os dados vêm da consulta do board: quem decide
// quando abrir e para onde o foco volta é o `BoardPage`.
import { ENV_TYPE_LABEL, STATUS_LABEL, type EnvironmentView } from '@env/shared';
import { Lock, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { EnvName } from '../../components/env/EnvName';
import { Drawer } from '../../components/ui/Drawer';
import { Tag } from '../../components/ui/Tag';
import { dataHora } from '../../lib/tempo';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { DivergenceNote } from '../board/ConsistencyLabel';
import { LinkedSection } from './LinkedSection';
import { PeopleSection } from './PeopleSection';
import { ServicesTable } from './ServicesTable';

type EnvironmentDrawerProps = {
  environment: EnvironmentView;
  /** A faixa de falha ao atualizar: a do board fica atrás do scrim. */
  stale?: ReactNode;
  /** X, Esc ou clique no scrim. Chamado uma vez até o endereço mudar. */
  onClose: () => void;
  focusOnClose: () => HTMLElement | null;
};

export function EnvironmentDrawer({
  environment,
  stale,
  onClose,
  focusOnClose,
}: EnvironmentDrawerProps) {
  const { name, type, status, statusSince, block, consistency } = environment;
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

  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (open || closing.current) return;
        closing.current = true;
        onClose();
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
            Status: <span className="font-semibold text-(--status)">{STATUS_LABEL[status]}</span> ·
            desde {dataHora(new Date(statusSince), new Date())}
          </p>
        </>
      }
    >
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {stale}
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
      <LinkedSection environment={environment} />
      <ServicesTable environment={environment} />
      <PeopleSection environment={environment} />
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
