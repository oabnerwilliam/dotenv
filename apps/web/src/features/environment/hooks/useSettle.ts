import { useContext } from 'react';
import { InlineEditsContext } from '../utils/context';
import { nothingOpenSettle } from '../utils/functions';
import type { InlineEdits } from '../utils/types';

/** Para os botões de ação, que valem também onde não há campo editável. */
export const useSettle = (): InlineEdits['settle'] =>
  useContext(InlineEditsContext)?.settle ?? nothingOpenSettle;
