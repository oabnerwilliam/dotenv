import { DataText } from './DataText';
import { Sentence } from './Sentence';
import type { NameListProps } from '../utils/types';

/** Até `max` nomes; se houver mais, os primeiros `max` e "mais n". */
export const NameList = ({ list, max }: NameListProps) => {
  const shown = list.slice(0, max).map((name) => <DataText value={name} />);
  const hidden = list.length - shown.length;
  return <Sentence items={hidden > 0 ? [...shown, `mais ${hidden}`] : shown} />;
};
