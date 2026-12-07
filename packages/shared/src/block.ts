// Bloquear e desbloquear um ambiente: o corpo das duas ações e os motivos que a API e a tela
// compartilham.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';
import { textMessages } from './text';

export const blockReasonSchema = z.enum(['db_migration', 'broken_deploy', 'infra', 'other'], {
  error: 'Escolha o motivo.',
});

export type BlockReason = z.infer<typeof blockReasonSchema>;

export const BLOCK_REASON_LABEL: Record<BlockReason, string> = {
  db_migration: 'Migração de banco',
  broken_deploy: 'Deploy quebrado',
  infra: 'Manutenção de infra',
  other: 'Outro',
};

export const BLOCK_DESCRIPTION_MAX = 280;

const description = textMessages('A descrição', BLOCK_DESCRIPTION_MAX);

// Corpo de `POST environments/:env/block`. A previsão é só informativa: não desbloqueia nada.
export const blockSchema = z.object({
  reason: blockReasonSchema,
  description: z
    .string({ error: 'Descreva o bloqueio.' })
    .trim()
    .min(1, 'Descreva o bloqueio.')
    .max(BLOCK_DESCRIPTION_MAX, description.tooLong)
    .regex(TEXT_PATTERN, description.invalid),
  forecast: z.iso
    .datetime({ error: 'Previsão inválida.' })
    .nullish()
    .transform((value) => value ?? null),
});

// Corpo de `POST environments/:env/unblock`: o bloqueio que a pessoa viu. Se já não é o aberto, a
// API recusa e a tela se atualiza.
export const unblockSchema = z.object({
  expectedBlockId: z.guid('Identificador de bloqueio inválido.'),
});

export type BlockInput = z.infer<typeof blockSchema>;
export type UnblockInput = z.infer<typeof unblockSchema>;
