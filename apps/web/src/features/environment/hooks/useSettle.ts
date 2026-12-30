import { useContext } from 'react';
import { NOTHING_OPEN_SETTLE } from '../utils/constants';
import { InlineEditsContext } from '../utils/context';
import type { InlineEdits } from '../utils/types';

/** Para os botões de ação, que valem também onde não há campo editável. */
export const useSettle = (): InlineEdits['settle'] =>
  useContext(InlineEditsContext)?.settle ?? NOTHING_OPEN_SETTLE;
