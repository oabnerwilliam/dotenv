// O formulário de editar as informações do ambiente, dentro do drawer. Quem controla abrir,
// enviar e descartar é o `useEditSession`; aqui ficam só os campos e as faixas.
import { STATUS_LABEL, type EditEnvironment, type EnvironmentView } from '@env/shared';
import { Check, Info, RefreshCw } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useId, type FormEvent } from 'react';
import { WRITE_TIMEOUT_MESSAGE } from '../../lib/api';
import { Controller, useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';
import { PersonField } from '../../components/env/PersonField';
import { TicketField } from '../../components/env/TicketField';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Tag } from '../../components/ui/Tag';
import { fromLocalInput, toLocalInput } from '../../lib/tempo';
import { useMembers } from '../members/useMembers';
import { useProjectConnections } from '../projects/useProjectConnections';
import { DrawerSection } from './DrawerSection';
import type { EditValues } from './editValues';

/** Campos de dado: sem correção, maiúscula automática nem autocompletar. */
const DATA_FIELD = {
  mono: true,
  autoComplete: 'off',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

/** Texto livre (título, nomes de pessoas): a caixa digitada é mantida, sem correção. */
const TEXT_FIELD = { autoComplete: 'off', spellCheck: false } as const;

const USAGE_OPTIONS = [
  { value: 'free', label: 'Livre', status: 'livre' },
  { value: 'in_use', label: 'Em uso', status: 'uso' },
] as const;

const HINT = 'text-[12.5px] text-fg-muted';

type EditFormProps = {
  environment: EnvironmentView;
  form: UseFormReturn<EditValues, unknown, EditEnvironment>;
  formId: string;
  onSubmit: (event: FormEvent) => void;
  conflict: boolean;
  reloading: boolean;
  onReload: () => void;
  failed: boolean;
  /** A falha foi o prazo: a alteração pode ter sido salva. */
  timedOut: boolean;
};

export function EditForm({
  environment,
  form,
  formId,
  onSubmit,
  conflict,
  reloading,
  onReload,
  failed,
  timedOut,
}: EditFormProps) {
  const { control, register, formState, setValue } = form;
  const ticket = useWatch({ control, name: 'ticket' });
  const hasTracker = useProjectConnections().data?.tracker != null;
  const linked =
    ticket.linked && ticket.key
      ? { key: ticket.key, title: ticket.title || null, status: ticket.status || null }
      : null;
  const { errors } = formState;
  const { fields } = useFieldArray({ control, name: 'services' });
  const members = useMembers();
  const usageId = useId();
  const usageHintId = useId();
  const peopleHintId = useId();
  const servicesHintId = useId();
  const memberNames = members.data?.members.map((member) => member.name) ?? [];
  const serviceName = (serviceId: string) =>
    environment.services.find((service) => service.serviceId === serviceId)?.name ?? '';
  const reserved = environment.status === 'reservado';
  const covered = reserved || environment.status === 'bloqueado';
  const count = fields.length;

  return (
    <form
      id={formId}
      aria-label={`Editar informações de ${environment.name}`}
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-7 max-md:gap-6"
    >
      {conflict && (
        <Banner
          status="bloqueado"
          title="Outra pessoa alterou este ambiente"
          actions={
            <Button
              variant="orange"
              size="sm"
              aria-disabled={reloading}
              data-reload=""
              onClick={() => {
                if (!reloading) onReload();
              }}
            >
              <RefreshCw aria-hidden="true" size={16} strokeWidth={1.8} />
              Recarregar
            </Button>
          }
        >
          Nada foi salvo. Seus campos ficam como estão até você recarregar; ao recarregar, eles
          passam a mostrar os dados atuais.
        </Banner>
      )}
      {failed && (
        <Banner status="bloqueado" title="Não foi possível salvar o ambiente">
          {timedOut
            ? WRITE_TIMEOUT_MESSAGE
            : 'Confira sua conexão e tente de novo. O que você digitou foi mantido.'}
        </Banner>
      )}

      <p className="rounded-lg border border-line-strong bg-accent/6 px-3.5 py-3 text-[13.5px] text-fg-soft">
        O que você alterar fica marcado como <Tag>Manual</Tag>.
      </p>

      <DrawerSection title="Uso" headingId={usageId}>
        {covered && (
          <div className="flex gap-2.5 rounded-lg border border-line-strong bg-surface px-3.5 py-3 text-[13.5px] text-fg-soft">
            <Info
              aria-hidden="true"
              size={16}
              strokeWidth={1.8}
              className="mt-0.5 shrink-0 text-fg-muted"
            />
            <p>
              <strong className="text-fg">
                Este ambiente está {reserved ? 'reservado' : 'bloqueado'}.
              </strong>{' '}
              Aqui você edita só o uso que fica por baixo {reserved ? 'da reserva' : 'do bloqueio'};
              o status exibido continua {STATUS_LABEL[environment.status]}.
            </p>
          </div>
        )}
        <Controller
          control={control}
          name="usage"
          render={({ field }) => (
            <RadioGroup.Root
              aria-labelledby={usageId}
              aria-describedby={usageHintId}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              name={field.name}
              className="flex flex-wrap gap-2"
            >
              {USAGE_OPTIONS.map((option) => (
                <RadioGroup.Item
                  key={option.value}
                  value={option.value}
                  data-status={option.status}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-line-strong px-4 py-1.5 text-sm font-medium text-fg-soft data-[state=checked]:border-(--status) data-[state=checked]:bg-(--status)/12 data-[state=checked]:font-semibold data-[state=checked]:text-(--status) data-[state=unchecked]:hover:bg-surface-hover-2"
                >
                  <RadioGroup.Indicator className="inline-flex">
                    <Check aria-hidden="true" size={14} strokeWidth={2} />
                  </RadioGroup.Indicator>
                  {option.label}
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
          )}
        />
        <p id={usageHintId} className={HINT}>
          Passar para Livre não apaga ticket, Dev e QA. Apague os campos abaixo se quiser.
        </p>
      </DrawerSection>

      <DrawerSection title="Ticket">
        <div className="flex flex-wrap gap-4">
          <Controller
            control={control}
            name="ticket.key"
            render={({ field }) => (
              <div className={linked ? 'flex-auto' : 'flex-[0_1_180px] max-md:flex-auto'}>
                <TicketField
                  label="Chave"
                  linkedLabel="Ticket"
                  placeholder="AC-1234"
                  hint={hasTracker ? 'Busque pela chave ou pelo título, ou digite.' : ''}
                  name={field.name}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  inputRef={field.ref}
                  error={errors.ticket?.key?.message}
                  linked={linked}
                  onLink={(chosen) => {
                    const dirty = { shouldDirty: true };
                    setValue('ticket.key', chosen.key, dirty);
                    setValue('ticket.title', chosen.title, dirty);
                    setValue('ticket.status', chosen.status, dirty);
                    setValue('ticket.linked', true, dirty);
                  }}
                  onUnlink={() => setValue('ticket.linked', false, { shouldDirty: true })}
                />
              </div>
            )}
          />
          {!linked && (
            <Field
              {...TEXT_FIELD}
              label="Título"
              className="flex-[1_1_220px]"
              error={errors.ticket?.title?.message}
              {...register('ticket.title')}
            />
          )}
        </div>
        {!linked && (
          <Field
            {...DATA_FIELD}
            label="Status do ticket"
            hint={
              hasTracker
                ? 'Digitado à mão. Escolha o ticket na busca para o status vir do gerenciador.'
                : 'Digitado à mão.'
            }
            error={errors.ticket?.status?.message}
            {...register('ticket.status')}
          />
        )}
      </DrawerSection>

      <DrawerSection title="Pessoas">
        <div className="flex flex-wrap gap-4">
          {(
            [
              { name: 'devName', label: 'Dev' },
              { name: 'qaName', label: 'QA' },
            ] as const
          ).map((person) => (
            <Controller
              key={person.name}
              control={control}
              name={person.name}
              render={({ field }) => (
                <PersonField
                  label={person.label}
                  name={field.name}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  inputRef={field.ref}
                  suggestions={memberNames}
                  describedBy={peopleHintId}
                  className="flex-[1_1_220px]"
                  error={errors[person.name]?.message}
                />
              )}
            />
          ))}
        </div>
        <p id={peopleHintId} className={HINT}>
          Escolha um membro ou digite outro nome.
        </p>
      </DrawerSection>

      <DrawerSection
        title="Serviços"
        summary={
          <span className="text-[13px] text-fg-muted">
            {count} {count === 1 ? 'serviço' : 'serviços'}
          </span>
        }
      >
        {count === 0 ? (
          // Sem link: sair daqui perderia o que não foi salvo.
          <p className="text-sm text-fg-muted">
            Nenhum serviço cadastrado. Cadastre os serviços em Configurações &gt; Serviços.
          </p>
        ) : (
          <>
            <p id={servicesHintId} className={HINT}>
              Ao mudar a branch sem informar a data, o deploy vale agora. Apagar a branch limpa a
              data.
            </p>
            {fields.map((item, index) => {
              const serviceErrors = errors.services?.[index];
              return (
                <fieldset
                  key={item.id}
                  className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-3.5"
                >
                  <legend className="px-1 font-mono text-[13px] font-semibold wrap-anywhere">
                    {serviceName(item.serviceId)}
                  </legend>
                  <div className="flex flex-wrap gap-4">
                    <Field
                      {...DATA_FIELD}
                      label="Branch"
                      placeholder="sem branch"
                      className="flex-[1_1_220px]"
                      error={serviceErrors?.branch?.message}
                      {...register(`services.${index}.branch`)}
                    />
                    <Controller
                      control={control}
                      name={`services.${index}.deployedAt`}
                      render={({ field, fieldState }) => (
                        <Field
                          {...DATA_FIELD}
                          type="datetime-local"
                          label="Deploy (horário local)"
                          aria-describedby={servicesHintId}
                          className="flex-[0_1_180px] max-md:basis-full"
                          error={fieldState.error?.message}
                          name={field.name}
                          ref={field.ref}
                          onBlur={field.onBlur}
                          value={toLocalInput(field.value)}
                          onChange={(event) => field.onChange(fromLocalInput(event.target.value))}
                        />
                      )}
                    />
                  </div>
                  {serviceErrors?.serviceId?.message && (
                    <p className="text-[12.5px] wrap-anywhere text-uso">
                      {serviceErrors.serviceId.message}
                    </p>
                  )}
                </fieldset>
              );
            })}
          </>
        )}
      </DrawerSection>
    </form>
  );
}
