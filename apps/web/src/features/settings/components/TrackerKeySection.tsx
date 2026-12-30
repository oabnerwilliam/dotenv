import { Field } from '../../../components/ui/Field';
import { useRulesSection } from '../hooks/useRulesSection';
import { TRACKER_KEY_FIELDS } from '../utils/constants';
import type { SectionProps } from '../utils/types';
import { RulesSection } from './RulesSection';

/** Vem primeiro: a liberação por status lista os status do projeto cuja chave está salva aqui. */
export const TrackerKeySection = ({ canEdit, ...options }: SectionProps) => {
  const section = useRulesSection(TRACKER_KEY_FIELDS, options);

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
};
