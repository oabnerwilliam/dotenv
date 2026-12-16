import { SEARCH_MIN, type TeamSearchResult } from '@env/shared';
import { useId, useState } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { RetryButton } from '../../components/ui/RetryButton';
import { Skeleton } from '../../components/ui/Skeleton';
import { ApiError } from '../../lib/api';
import { displayError } from '../../lib/mutations';
import { TERMO_EQUIPE } from '../../lib/termos';
import { useRequestJoin } from './useJoinMutations';
import { useTeamSearch } from './useTeamSearch';

/**
 * A busca de equipes pelo nome. Só aparecem as que escolheram ser encontradas, e cada pessoa pode
 * ter um pedido esperando por vez.
 */
export function TeamSearch() {
  const [text, setText] = useState('');
  const search = useTeamSearch(text);
  const request = useRequestJoin();
  const headingId = useId();

  const tooShort = text.trim().length < SEARCH_MIN;
  const results = search.data;
  const limited = search.error instanceof ApiError && search.error.status === 429;

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="text-[17px] font-semibold">
        Procurar uma {TERMO_EQUIPE}
      </h2>
      <Field
        label={`Nome da ${TERMO_EQUIPE}`}
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        hint={`Digite pelo menos ${SEARCH_MIN} letras. Só aparecem equipes que escolheram ser encontradas.`}
      />
      {/* A situação da busca é lida pelo leitor de tela sem tirar o foco do campo. */}
      <div role="status" className="flex flex-col gap-3">
        {!tooShort && search.pending && !results && (
          <div aria-busy="true" className="flex flex-col gap-2.5">
            <span className="sr-only">Procurando equipes</span>
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {!tooShort && !search.pending && results?.length === 0 && (
          <p className="border-t border-line-subtle pt-3 text-sm leading-normal text-fg-muted">
            Nenhuma {TERMO_EQUIPE} encontrada para “{search.searched}”. A {TERMO_EQUIPE} pode não ter
            liberado a busca: peça um convite a um admin.
          </p>
        )}
      </div>
      {!tooShort && search.isError && !results && (
        <Banner
          status="bloqueado"
          title={limited ? 'Muitas buscas seguidas' : 'Não foi possível buscar'}
          actions={
            limited ? undefined : (
              <RetryButton retrying={search.isFetching} onRetry={() => void search.refetch()} />
            )
          }
        >
          {limited
            ? 'Aguarde um instante e tente de novo.'
            : displayError(search.error as Error).message}
        </Banner>
      )}
      {!tooShort && results && results.length > 0 && (
        <ul aria-label="Equipes encontradas" className="flex flex-col gap-2.5">
          {results.map((team) => (
            <ResultItem
              key={team.slug}
              team={team}
              pending={request.isPending && request.variables === team.slug}
              locked={request.isPending}
              onRequest={() => request.mutate(team.slug)}
            />
          ))}
        </ul>
      )}
      {request.error && (
        <Banner status="bloqueado" title="Não foi possível pedir para entrar">
          {displayError(request.error).message}
        </Banner>
      )}
    </section>
  );
}

function ResultItem({
  team,
  pending,
  locked,
  onRequest,
}: {
  team: TeamSearchResult;
  pending: boolean;
  locked: boolean;
  onRequest: () => void;
}) {
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-md border border-line bg-surface p-4">
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <p className="text-[15px] font-semibold wrap-anywhere">{team.name}</p>
        <p className="font-mono text-[13px] wrap-anywhere text-fg-muted">{team.slug}</p>
      </div>
      <Button
        variant="accent"
        size="sm"
        aria-disabled={locked}
        aria-label={`Pedir para entrar na equipe ${team.name} (${team.slug})`}
        className="max-sm:w-full"
        onClick={() => {
          if (!locked) onRequest();
        }}
      >
        {pending ? 'Enviando…' : 'Pedir para entrar'}
      </Button>
    </li>
  );
}
