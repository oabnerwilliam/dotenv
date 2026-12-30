import { ChipCheckboxGroup } from '../../../components/ui/ChipCheckboxGroup';
import { HINT_CLASS } from '../utils/constants';
import type { StatusChoiceReadOnlyProps } from '../utils/types';

/** A lista da plataforma é só do admin: quem lê vê o que está escolhido. */
export const StatusChoiceReadOnly = ({ chosen }: StatusChoiceReadOnlyProps) => {
  if (chosen.length === 0) return <p className={HINT_CLASS}>Nenhum status escolhido.</p>;

  return (
    <ChipCheckboxGroup
      label="Escolhidos agora"
      mono
      options={chosen.map((value) => ({ value }))}
      value={chosen}
      onValueChange={() => {}}
    />
  );
};
