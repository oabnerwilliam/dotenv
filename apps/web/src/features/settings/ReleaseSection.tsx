import type { Rules } from '@env/shared';
import { TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { ChipCheckboxGroup, type ChipOption } from '../../components/ui/ChipCheckboxGroup';
import { FieldError } from '../../components/ui/fieldParts';
import { Skeleton } from '../../components/ui/Skeleton';
import { Switch } from '../../components/ui/Switch';
import { useProjectConnections } from '../projects/useProjectConnections';
import { RulesSection } from './RulesSection';
import { useRulesSection, type RulesSectionOptions } from './useRulesSection';
import { useRulesStatuses } from './useRulesStatuses';

const HINT_CLASS = 'text-[12.5px] leading-normal text-fg-muted wrap-anywhere';

const FIELDS: readonly (keyof Rules)[] = ['releaseOnStatus', 'releaseStatuses', 'releaseOnMerge'];

const NO_KEY = 'Salve a chave do projeto em “Projeto no gerenciador” para ligar.';
const NO_TRACKER =
  'Este projeto ainda não tem conexão de tarefas. Escolha uma em Configurações > Projeto.';

/**
 * A liberação automática (fase 2, história 12): desligada por padrão, só atinge ambiente "em uso"
 * e na dúvida não libera (o servidor decide; aqui só se escolhe o que dispara).
 */
export function ReleaseSection({
  canEdit,
  ...options
}: RulesSectionOptions & { canEdit: boolean }) {
  const section = useRulesSection(FIELDS, options);
  const { control, errors, changed, stored } = section;
  const releaseOnStatus = useWatch({ control, name: 'releaseOnStatus' });
  const reasonId = useId();

  // Sem a chave salva ou sem a conexão não há status para escolher. A conexão vence: sem ela,
  // salvar a chave não adianta. Enquanto a consulta não chega, só a chave é conferida.
  const noTracker = useProjectConnections().data?.tracker === null;
  const reason = noTracker ? NO_TRACKER : stored.trackerProjectKey === '' ? NO_KEY : null;
  // Ligado (agora ou no que está salvo), continua podendo ser desligado e religado.
  const locked = canEdit && reason !== null && !releaseOnStatus && !stored.releaseOnStatus;

  return (
    <RulesSection
      title="Liberação automática"
      section={section}
      canEdit={canEdit}
      save={{ label: 'Salvar liberação' }}
      discardName="Descartar liberação"
      sendingText="Salvando a liberação…"
      savedText="Liberação salva."
      failureTitle="Não foi possível salvar a liberação"
    >
      <p className="text-[13.5px] leading-normal text-fg-muted">
        Desligada por padrão. Só libera ambiente <strong className="font-semibold">em uso</strong>;
        reservado e bloqueado ficam como estão, e na dúvida nada é liberado. Cada liberação aparece
        no Histórico.
      </p>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Controller
          control={control}
          name="releaseOnStatus"
          rules={{ onChange: changed }}
          render={({ field }) => (
            <Switch
              label="Liberar quando o ticket mudar de status"
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              readOnly={locked}
              describedBy={locked ? reasonId : undefined}
            />
          )}
        />
        {locked && (
          <p id={reasonId} className={HINT_CLASS}>
            {reason}
          </p>
        )}
      </div>
      {releaseOnStatus && (
        <div className="flex min-w-0 flex-col gap-3 border-l-2 border-line-strong pl-4">
          <StatusChoice
            control={control}
            error={errors.releaseStatuses?.message}
            savedKey={stored.trackerProjectKey}
            onChange={changed}
            canEdit={canEdit}
          />
        </div>
      )}
      <Controller
        control={control}
        name="releaseOnMerge"
        rules={{ onChange: changed }}
        render={({ field }) => (
          <Switch
            label="Liberar quando o PR/MR for mesclado"
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
          />
        )}
      />
      <p className={HINT_CLASS}>
        Libera quando o pull request (ou merge request) de todos os serviços que estão fora da
        branch base foi mesclado na base, depois de o ambiente ficar em uso. Sem PR ou em caso de
        dúvida, não libera.
      </p>
    </RulesSection>
  );
}

type StatusChoiceProps = {
  control: Control<Rules>;
  error: string | undefined;
  /** A chave já salva: é a ela que a lista da plataforma se refere. */
  savedKey: string;
  onChange: () => void;
  canEdit: boolean;
};

// Os chips dos status da plataforma, com tudo o que pode faltar antes deles: a chave ainda não
// gravada, a conexão, a lista.
function StatusChoice({ control, error, savedKey, onChange, canEdit }: StatusChoiceProps) {
  const chosen = useWatch({ control, name: 'releaseStatuses' });
  const query = useRulesStatuses(canEdit && savedKey !== '', savedKey);

  const data = query.data;

  let body;
  if (!canEdit) {
    // A lista da plataforma é só do admin: quem lê vê o que está escolhido.
    body =
      chosen.length === 0 ? (
        <p className={HINT_CLASS}>Nenhum status escolhido.</p>
      ) : (
        <ChipCheckboxGroup
          label="Escolhidos agora"
          mono
          options={chosen.map((value) => ({ value }))}
          value={chosen}
          onValueChange={() => {}}
        />
      );
  } else if (savedKey === '') {
    body = <p className={HINT_CLASS}>Informe a chave do projeto para listar os status.</p>;
  } else if (query.isPending) {
    body = (
      <>
        <div aria-hidden="true" className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-24" />
          <Skeleton className="h-11 w-24" />
          <Skeleton className="h-11 w-24" />
        </div>
        <p role="status" className={HINT_CLASS}>
          Carregando os status…
        </p>
      </>
    );
  } else if (query.isError || data?.state === 'unavailable') {
    body = (
      <>
        <p
          role="status"
          className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft"
        >
          <TriangleAlert
            aria-hidden="true"
            size={16}
            strokeWidth={1.8}
            className="mt-0.5 shrink-0 text-uso"
          />
          Não foi possível listar os status agora. Nada é liberado por status enquanto a lista não
          vier.
        </p>
        <Button variant="ghost" className="self-start" onClick={() => void query.refetch()}>
          Tentar de novo
        </Button>
        {/* Sem a lista, o que já está escolhido continua à vista e pode ser desmarcado. */}
        {chosen.length > 0 && (
          <Controller
            control={control}
            name="releaseStatuses"
            rules={{ onChange }}
            render={({ field }) => (
              <ChipCheckboxGroup
                label="Escolhidos agora"
                mono
                options={chosen.map((value) => ({ value }))}
                value={field.value}
                onValueChange={field.onChange}
                describedBy={error ? 'release-statuses-error' : undefined}
              />
            )}
          />
        )}
      </>
    );
  } else if (data?.state === 'no_tracker') {
    body = (
      // Sem link: sair daqui perderia o que não foi salvo.
      <p className={HINT_CLASS}>{NO_TRACKER}</p>
    );
  } else if (data?.state === 'no_key') {
    body = <p className={HINT_CLASS}>Informe a chave do projeto para listar os status.</p>;
  } else if (data) {
    // O que foi escolhido e a plataforma não tem mais continua na lista, avisando.
    const missing = chosen.filter((name) => !data.statuses.includes(name));
    const options: ChipOption[] = [
      ...data.statuses.map((value) => ({ value })),
      ...missing.map((value) => ({ value, missing: true })),
    ];
    body = (
      <>
        <Controller
          control={control}
          name="releaseStatuses"
          rules={{ onChange }}
          render={({ field }) => (
            <ChipCheckboxGroup
              label="Status que liberam"
              mono
              options={options}
              value={field.value}
              onValueChange={field.onChange}
              describedBy={error ? 'release-statuses-error' : undefined}
            />
          )}
        />
        {missing.length > 0 && (
          <p
            role="status"
            className="flex items-start gap-2 text-[13.5px] leading-normal text-fg-soft"
          >
            <TriangleAlert
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-uso"
            />
            <span>
              {missing.length === 1
                ? 'Um status escolhido não existe mais na plataforma: '
                : 'Alguns status escolhidos não existem mais na plataforma: '}
              <strong className="font-mono font-semibold">{missing.join(', ')}</strong>. Ele não
              libera nada até você escolher outro e salvar.
            </span>
          </p>
        )}
        {data.statuses.length === 0 && (
          <p className={HINT_CLASS}>A plataforma não listou nenhum status para esta chave.</p>
        )}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* Sem chips (lista ainda não veio), o título do grupo ainda diz o que se escolhe aqui. */}
      {!(data?.state === 'ok' && savedKey !== '') && (
        <span className="text-[13px] font-semibold text-fg-soft">Status que liberam</span>
      )}
      {body}
      {error && <FieldError id="release-statuses-error">{error}</FieldError>}
    </div>
  );
}
