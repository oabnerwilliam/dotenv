import { ENVIRONMENT_LIMIT } from '@env/shared';

/** A mesma frase nas Configurações e no board. É também a que a API usa para recusar. */
export const ENVIRONMENT_LIMIT_MESSAGE = `Um projeto pode ter no máximo ${ENVIRONMENT_LIMIT} ambientes.`;
