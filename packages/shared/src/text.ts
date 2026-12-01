// Campos de texto compartilhados: mensagens e o campo que pode ficar sem valor.
import { z } from 'zod';
import { TEXT_PATTERN } from './team';

// Mensagens de um campo de texto. `subject` abre a frase: "O nome do serviço", "A branch base".
export function textMessages(subject: string, max: number) {
  return {
    tooLong: `${subject} pode ter no máximo ${max} caracteres.`,
    invalid: `${subject} tem caracteres que não são permitidos.`,
  };
}

// Campo que pode ficar sem valor: apara as pontas (a caixa fica como foi digitada) e vazio ou
// `null` saem como `null`.
export function optionalTextSchema(subject: string, max: number) {
  const { tooLong, invalid } = textMessages(subject, max);
  return z
    .string({ error: invalid })
    .trim()
    .max(max, tooLong)
    .regex(TEXT_PATTERN, invalid)
    .nullable()
    .transform((value) => value || null);
}
