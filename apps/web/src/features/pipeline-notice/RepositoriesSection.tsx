import {
  addIngestRepositorySchema,
  type AddIngestRepository,
  type IngestRepository,
  type PipelineIdentity,
} from '@env/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/Field';
import { Select } from '../../components/ui/Select';
import { Tag } from '../../components/ui/Tag';
import { applyApiErrors } from '../../lib/forms';
import { tempoRelativo } from '../../lib/tempo';
import { CopyButton } from './CopyButton';
import { RemoveRepositoryModal } from './RemoveRepositoryModal';
import { useAddRepository } from './usePipelineNotice';

type RepositoriesSectionProps = {
  identity: PipelineIdentity;
  /** Só o admin autoriza e remove. */
  canEdit: boolean;
  /** O papel ainda não carregou: não se afirma nada sobre ele. */
  roleKnown: boolean;
  headingId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

/** "Repositórios autorizados": o aviso sem token, pela identidade do job. */
export function RepositoriesSection({
  identity,
  canEdit,
  roleKnown,
  headingId,
  headingRef,
}: RepositoriesSectionProps) {
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="text-sm font-semibold text-fg-soft"
      >
        Repositórios autorizados
      </h3>
      {identity.available ? (
        <Available
          identity={identity}
          canEdit={canEdit}
          roleKnown={roleKnown}
          headingRef={headingRef}
          headingId={headingId}
        />
      ) : (
        <p className="text-sm leading-normal text-fg-soft">
          O aviso sem token está indisponível: o administrador do servidor precisa definir o
          endereço público da API. Enquanto isso, use o token.
        </p>
      )}
    </section>
  );
}

function Available({
  identity,
  canEdit,
  roleKnown,
  headingId,
  headingRef,
}: RepositoriesSectionProps) {
  const [removing, setRemoving] = useState<IngestRepository | null>(null);
  const now = new Date();

  return (
    <>
      <p className="text-sm leading-normal text-fg-soft">
        Avisos sem token: o pipeline prova de qual repositório vem. Vale o repositório inteiro, de
        qualquer branch.
      </p>
      <p className="text-sm leading-normal text-fg-soft">
        O primeiro aviso de cada repositório leva o identificador do projeto. Depois do primeiro
        aviso, quando o repositório aparece como Confirmado, o identificador pode sair do workflow,
        desde que o repositório esteja só neste projeto.
      </p>
      <dl>
        <div className="grid min-h-[52px] items-center gap-1 border-t border-line-subtle py-2 md:grid-cols-[180px_minmax(0,1fr)] md:gap-3">
          <dt className="text-[13px] text-fg-muted">Identificador do projeto</dt>
          <dd className="font-mono text-sm wrap-anywhere">{identity.projectId}</dd>
        </div>
      </dl>
      <CopyButton text={identity.projectId} label="Copiar identificador" />

      {identity.repositories.length === 0 ? (
        <p className="text-sm text-fg-muted">
          Nenhum repositório autorizado. Sem token, nenhum pipeline consegue avisar este projeto.
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {identity.repositories.map((item) => (
            <li
              key={item.id}
              className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3"
            >
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <p className="font-mono text-sm font-medium wrap-anywhere">
                  <span className="sr-only">Repositório </span>
                  {item.name}
                </p>
                <p className="text-[13px] text-fg-muted">{item.providerLabel}</p>
              </div>
              <Tag>{item.confirmed ? 'Confirmado' : 'Aguardando o primeiro aviso'}</Tag>
              <span className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full">
                {item.lastUsedAt
                  ? `usado ${tempoRelativo(new Date(item.lastUsedAt), now)}`
                  : 'ainda não usado'}
              </span>
              {canEdit && (
                <Button
                  variant="orange"
                  size="sm"
                  aria-label={`Remover ${item.name}`}
                  onClick={() => setRemoving(item)}
                >
                  <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
                  Remover
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? (
        <AddForm identity={identity} />
      ) : roleKnown ? (
        <p className="text-[13px] text-fg-muted">
          Só administradores autorizam ou removem repositórios. Você pode ver a lista e o
          identificador do projeto.
        </p>
      ) : null}

      {removing && (
        <RemoveRepositoryModal
          repository={removing}
          sectionHeading={headingRef}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

function AddForm({ identity }: { identity: PipelineIdentity }) {
  const { register, control, handleSubmit, getValues, reset, setError, setFocus, formState } =
    useForm<AddIngestRepository>({
      resolver: zodResolver(addIngestRepositorySchema),
      defaultValues: { provider: identity.providers[0]?.id ?? '', name: '' },
    });
  const { errors } = formState;
  // Uma referência, e não `add.isPending`: vale já no segundo clique de um clique duplo.
  const sending = useRef(false);
  const add = useAddRepository(() => {
    // O foco antes do `reset`, que solta por um instante a referência ao campo.
    setFocus('name');
    reset({ provider: getValues('provider'), name: '' });
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    void handleSubmit((input) => {
      if (sending.current) return;
      sending.current = true;
      add.mutate(input, {
        onError: (error) => {
          applyApiErrors(error, setError);
          setFocus('name');
        },
        onSettled: () => {
          sending.current = false;
        },
      });
    })(event);
  }

  return (
    // `noValidate`: quem valida é o schema, com as mensagens em português.
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        {identity.providers.length > 1 && (
          <div className="min-w-0 flex-[0_1_220px] max-md:basis-full">
            <Controller
              control={control}
              name="provider"
              render={({ field }) => (
                <Select
                  label="Plataforma"
                  options={identity.providers.map((item) => ({
                    value: item.id,
                    label: item.label,
                  }))}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  error={errors.provider?.message}
                />
              )}
            />
          </div>
        )}
        <Field
          label="Repositório"
          mono
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="flex-[1_1_280px] max-md:basis-full"
          hint="No formato dono/nome, por exemplo acme/atlas-api."
          error={errors.name?.message}
          {...register('name')}
        />
      </div>
      {errors.root && (
        <Banner status="bloqueado" title="Não foi possível autorizar o repositório">
          {errors.root.message}
        </Banner>
      )}
      <Button
        type="submit"
        variant="accent"
        prompt
        aria-disabled={add.isPending}
        className="md:self-start"
      >
        Autorizar repositório
      </Button>
    </form>
  );
}
