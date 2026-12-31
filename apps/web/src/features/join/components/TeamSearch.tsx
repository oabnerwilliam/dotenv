import { SEARCH_MIN } from '@env/shared';
import { Banner } from '../../../components/ui/Banner';
import { Field } from '../../../components/ui/Field';
import { RetryButton } from '../../../components/ui/RetryButton';
import { Skeleton } from '../../../components/ui/Skeleton';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useTeamSearchSection } from '../hooks/useTeamSearchSection';
import { TeamResultItem } from './TeamResultItem';

/**
 * A busca de equipes pelo nome. Só aparecem as que escolheram ser encontradas, e cada pessoa pode
 * ter um pedido esperando por vez.
 */
export const TeamSearch = () => {
  const {
    headingId,
    text,
    changeText,
    tooShort,
    results,
    searching,
    searched,
    failed,
    retrying,
    retry,
    limited,
    searchFailure,
    requesting,
    requestingSlug,
    requestJoin,
    requestFailure,
  } = useTeamSearchSection();

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3">
      <h2 id={headingId} className="text-[17px] font-semibold">
        Procurar uma {TERMO_EQUIPE}
      </h2>
      <Field
        label={`Nome da ${TERMO_EQUIPE}`}
        type="search"
        value={text}
        onChange={changeText}
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        hint={`Digite pelo menos ${SEARCH_MIN} letras. Só aparecem equipes que escolheram ser encontradas.`}
      />
      {/* A situação da busca é lida pelo leitor de tela sem tirar o foco do campo. */}
      <div role="status" className="flex flex-col gap-3">
        {!tooShort && searching && !results && (
          <div aria-busy="true" className="flex flex-col gap-2.5">
            <span className="sr-only">Procurando equipes</span>
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {!tooShort && !searching && results?.length === 0 && (
          <p className="border-t border-line-subtle pt-3 text-sm leading-normal text-fg-muted">
            Nenhuma {TERMO_EQUIPE} encontrada para “{searched}”. A {TERMO_EQUIPE} pode não ter
            liberado a busca: peça um convite a um admin.
          </p>
        )}
      </div>
      {!tooShort && failed && !results && (
        <Banner
          status="bloqueado"
          title={limited ? 'Muitas buscas seguidas' : 'Não foi possível buscar'}
          actions={limited ? undefined : <RetryButton retrying={retrying} onRetry={retry} />}
        >
          {limited ? 'Aguarde um instante e tente de novo.' : searchFailure?.message}
        </Banner>
      )}
      {!tooShort && results && results.length > 0 && (
        <ul aria-label="Equipes encontradas" className="flex flex-col gap-2.5">
          {results.map((team) => (
            <TeamResultItem
              key={team.slug}
              team={team}
              pending={requestingSlug === team.slug}
              locked={requesting}
              onRequest={() => requestJoin(team.slug)}
            />
          ))}
        </ul>
      )}
      {requestFailure && (
        <Banner status="bloqueado" title="Não foi possível pedir para entrar">
          {requestFailure.message}
        </Banner>
      )}
    </section>
  );
};
