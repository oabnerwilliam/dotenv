// Para onde voltar depois do login. Fica no `sessionStorage` porque a ida ao Google recarrega
// a página, e a URL de retorno é uma lista fechada.
const STORAGE_KEY = 'env.destino';
// A nota de um "Sair" que ainda não chegou ao login. Atravessa a recarga da página.
const LEAVING_KEY = 'env.saindo';
const BASE = 'http://interno.invalid';
// Telas de login: voltar para elas prenderia a pessoa.
const LOGIN_PATHS = /^\/(login|auth\/callback)(\/|$)/;

/** Aceita só caminho do próprio app; qualquer outra coisa vira `/`. */
export function safeReturnPath(value: string | null | undefined): string {
  // Começa com uma barra só. Barra invertida e caracteres de controle ficam de fora porque o
  // navegador os converte ou apaga, e "/\site" viraria um endereço externo.
  if (!value || !value.startsWith('/') || /[\\\p{Cc}]/u.test(value)) return '/';
  const url = new URL(value, BASE);
  // Conferido depois de resolver os pontos: "/..//site" vira "//site".
  if (url.origin !== BASE || url.pathname.startsWith('//')) return '/';
  if (LOGIN_PATHS.test(url.pathname)) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}

// Ligado depois de um "Sair". Só apagar o destino não bastaria: o guard de rota o grava de novo
// ao ver a sessão acabar. Vale para esta página; se ela for recarregada no meio da saída, é a
// nota que o religa.
let signedOutOnPurpose = false;

// O aviso de que uma aba fez "Sair", visto pelas outras pelo evento `storage`. Guarda a conta que
// saiu (ou `all`) e a hora, para cada saída mudar o valor e disparar o evento.
export const SIGNED_OUT_KEY = 'env.saiu';

/** Esta aba fez "Sair" da conta `scope` (a chave dela, ou `all`): as outras abas precisam saber. */
export function announceSignOut(scope: string): void {
  try {
    localStorage.setItem(SIGNED_OUT_KEY, JSON.stringify({ scope, at: Date.now() }));
  } catch {
    // Sem aviso, só as outras abas podem guardar o endereço desta conta.
  }
}

/**
 * Outra aba saiu: se foi da conta desta página, ela também não guarda o destino. Sem isto, quem
 * entrasse por esta aba com outra conta cairia na página da que saiu.
 */
export function followSignOut(announcement: string | null, activeKey: string): void {
  try {
    const { scope } = JSON.parse(announcement ?? 'null') as { scope?: unknown };
    if (scope === 'all' || scope === activeKey) forgetOnThisPage();
  } catch {
    // Valor ilegível: nada a seguir.
  }
}

/** A pessoa saiu por vontade própria: o próximo login não volta para onde ela estava. */
export function forgetReturnPath(): void {
  forgetOnThisPage();
}

function forgetOnThisPage(): void {
  signedOutOnPurpose = true;
  clearReturnPath();
  try {
    sessionStorage.setItem(LEAVING_KEY, '1');
  } catch {
    // Armazenamento bloqueado: também não há destino que possa ser guardado.
  }
}

/** Na carga da página: uma saída interrompida pela recarga continua valendo. */
export function restoreReturnPath(): void {
  try {
    signedOutOnPurpose = sessionStorage.getItem(LEAVING_KEY) !== null;
  } catch {
    signedOutOnPurpose = false;
  }
}

/**
 * A tela de login apareceu: a saída chegou ao fim. Esta página continua sem guardar destinos, mas
 * um endereço aberto numa próxima carga volta a ser guardado.
 */
export function finishSignOut(): void {
  try {
    sessionStorage.removeItem(LEAVING_KEY);
  } catch {
    // Nada guardado para apagar.
  }
}

/** Há uma pessoa nova na tela: o destino volta a ser guardado. */
export function resumeReturnPath(): void {
  signedOutOnPurpose = false;
  finishSignOut();
}

// O navegador pode bloquear o armazenamento. Perder o destino não pode quebrar o login.
export function saveReturnPath(path: string): void {
  if (signedOutOnPurpose) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, safeReturnPath(path));
  } catch {
    // Sem destino guardado, o login leva a "/".
  }
}

export function readReturnPath(): string {
  try {
    return safeReturnPath(sessionStorage.getItem(STORAGE_KEY));
  } catch {
    return '/';
  }
}

export function clearReturnPath(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nada guardado para apagar.
  }
}
