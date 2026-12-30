import { BLOCK_REASON_LABEL, blockReasonSchema, DURATION_LABEL, durationSchema } from '@env/shared';

/** O que o board anuncia quando o ambiente mudou durante a decisão. */
export const STATE_CHANGED_NOTICE = 'O ambiente mudou enquanto você decidia.';

export const DURATION_OPTIONS = durationSchema.options.map((value) => ({
  value,
  label: DURATION_LABEL[value],
}));

export const REASON_OPTIONS = blockReasonSchema.options.map((value) => ({
  value,
  label: BLOCK_REASON_LABEL[value],
}));
