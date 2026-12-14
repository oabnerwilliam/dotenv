// O segredo DOMINIO dos workflows: o front o leva para dentro, e a conferência de fora o cita num
// log público, onde só o texto exato do segredo é escondido. Uso: DOMINIO=... node ...
import { normalizarDominio } from './conferir-publico.mjs';

function escritoComoNoEnv(dominio) {
  try {
    return normalizarDominio(dominio) === dominio;
  } catch {
    return false;
  }
}

if (!escritoComoNoEnv(process.env.DOMINIO ?? '')) {
  console.log(
    '::error::O segredo DOMINIO tem de ser só o domínio, em minúsculas, sem https://, barra, porta ou espaço.',
  );
  process.exitCode = 1;
}
