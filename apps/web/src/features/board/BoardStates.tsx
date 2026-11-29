// O que o board mostra enquanto os dados não chegam, quando a consulta falha ou quando não há
// ambiente nenhum.
import { envStatusSchema, type EnvStatus } from '@env/shared';
import { Link } from 'react-router';
import { Banner } from '../../components/ui/Banner';
import { Button, Prompt } from '../../components/ui/Button';
import { buttonClass } from '../../components/ui/buttonClass';
import { EmptyState } from '../../components/ui/EmptyState';
import { RetryButton, type RetryProps } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { focusTitleOn } from '../../lib/titleFocus';
import { BoardColumns, EnvColumn } from './EnvColumn';
import { StatusCommand } from './StatusLine';

/** Falhou e não há dado nenhum. O texto não muda durante a nova tentativa. */
export function BoardLoadError(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível carregar o board"
      actions={<RetryButton {...props} />}
    >
      Confira sua conexão e tente de novo.
    </Banner>
  );
}

/** Falhou ao atualizar: a tela continua com o que já tinha, e a faixa avisa. */
export function BoardStale(props: RetryProps) {
  return (
    <Banner
      status="bloqueado"
      title="Não foi possível atualizar o board"
      actions={<RetryButton {...props} />}
    >
      Mostrando os últimos dados carregados. Confira sua conexão e tente de novo.
    </Banner>
  );
}

/** O endereço pedia um ambiente que não está no board. */
export function EnvironmentNotFound({ onDismiss }: { onDismiss: () => void }) {
  return (
    <Banner
      status="bloqueado"
      title="Ambiente não encontrado"
      actions={
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Fechar aviso
        </Button>
      }
    >
      O endereço pode estar errado, ou o ambiente foi arquivado.
    </Banner>
  );
}

/** Quantos cards em esqueleto cada coluna mostra. */
const SKELETONS: Record<EnvStatus, number> = { livre: 2, reservado: 1, uso: 2, bloqueado: 1 };

export function BoardLoading({ slug }: { slug: string }) {
  return (
    <div role="status" aria-busy="true" className="flex min-w-0 flex-col gap-5">
      <span className="sr-only">Carregando ambientes</span>
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
        <StatusCommand slug={slug} />
        <span aria-hidden="true" className="text-[13.5px] text-fg-muted">
          Carregando ambientes…
        </span>
      </div>
      {/* Sem nada focável dentro, a própria caixa recebe o foco para rolar pelo teclado. */}
      <BoardColumns role="group" aria-label="Colunas do board" tabIndex={0}>
        {envStatusSchema.options.map((status) => (
          <EnvColumn key={status} status={status}>
            {Array.from({ length: SKELETONS[status] }, (_, index) => (
              <CardSkeleton key={index} />
            ))}
          </EnvColumn>
        ))}
      </BoardColumns>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3.5 rounded-md border border-line bg-surface p-4">
      <div className="flex justify-between gap-2">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-[22px] w-14" />
      </div>
      <Skeleton className="h-3.5 w-[55%]" />
      <Skeleton className="h-3.5 w-[70%]" />
      <Skeleton className="h-3.5 w-2/5" />
      <Skeleton className="h-3.5 w-[62%]" />
    </div>
  );
}

export function BoardEmpty({ name, slug }: { name: string; slug: string }) {
  const settings = `/p/${slug}/configuracoes`;

  return (
    <EmptyState
      command={`env list --project=${slug}`}
      title="Nenhum ambiente ainda"
      actions={
        <Link
          to={settings}
          // O link some com o board: a página que chega põe o foco no título. Com uma tecla
          // modificadora o endereço abre em outra aba, e esta fica como está.
          onClick={({ ctrlKey, metaKey, shiftKey, altKey }) => {
            if (!(ctrlKey || metaKey || shiftKey || altKey)) focusTitleOn(settings);
          }}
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
}
