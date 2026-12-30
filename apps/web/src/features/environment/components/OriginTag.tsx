import { Tag } from '../../../components/ui/Tag';
import { ORIGIN_LABELS } from '../utils/constants';
import type { OriginTagProps } from '../utils/types';

/** De onde veio o dado ao lado. */
export const OriginTag = ({ origin }: OriginTagProps) => <Tag>{ORIGIN_LABELS[origin]}</Tag>;
