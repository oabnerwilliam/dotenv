// Dá um prazo a uma chamada a uma plataforma: passado o tempo, rejeita (a chamada em si não é
// cancelada; para isso, ver `withDeadline` da leitura de deploys).
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado.')), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}
