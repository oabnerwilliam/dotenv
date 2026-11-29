// Um módulo à parte para os testes simularem: o jsdom não navega nem recarrega a página.

/**
 * Carrega o app do zero, no endereço pedido ou no atual. É o que garante que nada de uma conta
 * (cache, estado, cliente do Supabase) aparece em outra.
 */
export function restartApp(path?: string): void {
  if (path === undefined) window.location.reload();
  else window.location.replace(path);
}
