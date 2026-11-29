// O estado que mora no endereço (nuqs): um parser por parâmetro. Valor desconhecido vira `null`.
import { envStatusSchema } from '@env/shared';
import { parseAsStringLiteral } from 'nuqs';

/**
 * `?destaque=<status>`: a coluna destacada no board. Com `shallow: false` o react-router fica
 * sabendo da mudança, e os links montados a partir do endereço atual levam o destaque junto.
 */
export const destaqueParser = parseAsStringLiteral(envStatusSchema.options).withOptions({
  shallow: false,
});
