import { Controller } from 'react-hook-form';
import { Switch } from '../../../components/ui/Switch';
import { useReleaseSection } from '../hooks/useReleaseSection';
import { HINT_CLASS } from '../utils/constants';
import type { SectionProps } from '../utils/types';
import { RulesSection } from './RulesSection';
import { StatusChoice } from './StatusChoice';

/**
 * A liberação automática (fase 2, história 12): desligada por padrão, só atinge ambiente "em uso"
 * e na dúvida não libera (o servidor decide; aqui só se escolhe o que dispara).
 */
export const ReleaseSection = (props: SectionProps) => {
  const { section, releaseOnStatus, reasonId, reason, locked } = useReleaseSection(props);
  const { control, errors, changed, stored } = section;

  return (
    <RulesSection
      title="Liberação automática"
      section={section}
      canEdit={props.canEdit}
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
            canEdit={props.canEdit}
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
};
