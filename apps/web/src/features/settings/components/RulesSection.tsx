import { Check } from 'lucide-react';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import type { RulesSectionProps } from '../utils/types';
import { ConflictBanner } from './ConflictBanner';

/** A moldura de uma seção das Regras: título, campos, salvar, descartar e a situação do envio. */
export const RulesSection = ({
  title,
  section,
  canEdit,
  save,
  discardName,
  sendingText,
  savedText,
  failureTitle,
  children,
}: RulesSectionProps) => {
  const { conflict, failure, idle, isDirty, saved, sending, submit, discard } = section;

  return (
    <Panel title={title}>
      {() => (
        // `noValidate`: quem valida é o schema, com as mensagens em português.
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          {/* Membro vê as regras sem poder mudá-las: o `fieldset` desativa tudo o que há dentro. */}
          <fieldset disabled={!canEdit} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
            {/* Sem alteração (a pessoa desfez tudo), o aviso não tem mais o que proteger. */}
            {isDirty && (
              <ConflictBanner
                conflict={conflict}
                changedTitle="Outra pessoa alterou as regras"
                goneTitle="O projeto não existe mais"
              />
            )}
            {children}
            {failure && (
              <Banner status="bloqueado" title={failureTitle}>
                {failure}
              </Banner>
            )}
          </fieldset>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant="accent"
                prompt
                aria-label={save.name}
                aria-disabled={idle}
                className="flex-auto md:flex-none"
              >
                {save.label}
              </Button>
              <Button
                variant="ghost"
                aria-label={discardName}
                aria-disabled={idle}
                onClick={discard}
              >
                Descartar
              </Button>
            </div>
          )}
          {/* Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço. */}
          <p role="status" className="text-[13.5px] leading-normal empty:-mt-4">
            {sending && <span className="text-fg-muted">{sendingText}</span>}
            {saved && (
              <span className="flex items-start gap-2 text-fg">
                <Check
                  aria-hidden="true"
                  size={16}
                  strokeWidth={1.8}
                  className="mt-0.5 shrink-0 text-livre"
                />
                {savedText}
              </span>
            )}
          </p>
        </form>
      )}
    </Panel>
  );
};
