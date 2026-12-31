import type { Change } from '@env/shared';
import { ChangeText } from './ChangeText';

/** "a · b · c", sem separador antes do primeiro. */
export const ChangeList = ({ changes }: { changes: Change[] }) =>
  changes.map((change, index) => (
    // A lista é fixa dentro de um render: a posição é a identidade.
    <span key={index}>
      {index > 0 && ' · '}
      <ChangeText change={change} />
    </span>
  ));
