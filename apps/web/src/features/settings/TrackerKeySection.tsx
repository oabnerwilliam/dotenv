import type { Rules } from '@env/shared';
import { Field } from '../../components/ui/Field';
import { RulesSection } from './RulesSection';
import { useRulesSection, type RulesSectionOptions } from './useRulesSection';

const FIELDS: readonly (keyof Rules)[] = ['trackerProjectKey'];

/** Vem primeiro: a liberação por status lista os status do projeto cuja chave está salva aqui. */
export function TrackerKeySection({
  canEdit,
  ...options
}: RulesSectionOptions & { canEdit: boolean }) {
  const section = useRulesSection(FIELDS, options);

  return (
    <RulesSection
      title="Projeto no gerenciador"
      section={section}
      canEdit={canEdit}
      save={{ label: 'Salvar chave' }}
      discardName="Descartar chave"
      sendingText="Salvando a chave…"
      savedText="Chave salva."
      failureTitle="Não foi possível salvar a chave"
    >
      <Field
        label="Chave do projeto no gerenciador de tarefas"
        mono
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="Os status vêm deste projeto no gerenciador de tarefas. Exemplo: ACME"
        error={section.errors.trackerProjectKey?.message}
        {...section.register('trackerProjectKey', { onChange: section.changed })}
      />
    </RulesSection>
  );
}
