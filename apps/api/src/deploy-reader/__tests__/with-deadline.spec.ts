import { withDeadline } from '../with-deadline';

describe('withDeadline', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('devolve o resultado e não cancela quando termina a tempo', async () => {
    let seen: AbortSignal | undefined;
    const result = await withDeadline(async (signal) => {
      seen = signal;
      return 'ok';
    }, 1000);
    expect(result).toBe('ok');
    jest.advanceTimersByTime(5000);
    expect(seen?.aborted).toBe(false);
  });

  it('passado o prazo, cancela o sinal e rejeita, mesmo que o trabalho ignore o sinal', async () => {
    let seen: AbortSignal | undefined;
    const pending = withDeadline((signal) => {
      seen = signal;
      return new Promise<string>(() => undefined); // nunca termina
    }, 1000);
    const outcome = pending.then(
      () => 'resolveu',
      (error: Error) => error.message,
    );
    jest.advanceTimersByTime(1000);
    expect(await outcome).toBe('Tempo esgotado.');
    expect(seen?.aborted).toBe(true);
  });

  it('repassa a falha do trabalho', async () => {
    await expect(
      withDeadline(async () => {
        throw new Error('falhou');
      }, 1000),
    ).rejects.toThrow('falhou');
  });
});
