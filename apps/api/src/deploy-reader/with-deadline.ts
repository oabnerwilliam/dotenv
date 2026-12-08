// Dá um prazo ao trabalho: passado o tempo, cancela o sinal (para a chamada em andamento parar de
// falar com a plataforma) e rejeita. Rejeita mesmo se o trabalho ignorar o sinal.
export function withDeadline<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Tempo esgotado.'));
    }, ms);
  });
  return Promise.race([run(controller.signal), limit]).finally(() => clearTimeout(timer));
}
