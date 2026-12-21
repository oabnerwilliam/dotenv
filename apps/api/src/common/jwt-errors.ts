import { errors } from 'jose';

// Erros que significam "este token não serve". Qualquer outro (rede, prazo, resposta estranha ao
// buscar as chaves) é problema nosso e vira 500: não pode recusar quem tem um token bom.
const BAD_TOKEN_ERRORS = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
];

export const isBadTokenError = (error: unknown): boolean =>
  BAD_TOKEN_ERRORS.some((type) => error instanceof type);
