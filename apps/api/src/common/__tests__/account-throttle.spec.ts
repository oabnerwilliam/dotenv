import { AccountThrottle } from '../account-throttle';
import { AppError } from '../app-error';
import type { Clock } from '../clock';

// Um relógio que o teste move: o limite é por janela de tempo.
function clockAt(start: string): Clock & { advance(ms: number): void } {
  let now = new Date(start).getTime();
  return { now: () => new Date(now), advance: (ms) => void (now += ms) };
}

describe('AccountThrottle', () => {
  const START = '2026-12-15T12:00:00.000Z';

  it('deixa passar até o limite e recusa a seguinte com RATE_LIMITED', () => {
    const throttle = new AccountThrottle(clockAt(START));

    for (let i = 0; i < 3; i++) throttle.consume('busca', 'conta-a', 3);

    expect(() => throttle.consume('busca', 'conta-a', 3)).toThrow(AppError);
    try {
      throttle.consume('busca', 'conta-a', 3);
    } catch (error) {
      expect((error as AppError).code).toBe('RATE_LIMITED');
    }
  });

  it('conta cada conta e cada balde em separado', () => {
    const throttle = new AccountThrottle(clockAt(START));
    throttle.consume('busca', 'conta-a', 1);

    expect(() => throttle.consume('busca', 'conta-b', 1)).not.toThrow();
    expect(() => throttle.consume('entrada', 'conta-a', 1)).not.toThrow();
    expect(() => throttle.consume('busca', 'conta-a', 1)).toThrow(AppError);
  });

  it('volta a deixar passar quando a janela termina', () => {
    const clock = clockAt(START);
    const throttle = new AccountThrottle(clock);
    throttle.consume('busca', 'conta-a', 1, 60_000);
    expect(() => throttle.consume('busca', 'conta-a', 1, 60_000)).toThrow(AppError);

    clock.advance(59_999);
    expect(() => throttle.consume('busca', 'conta-a', 1, 60_000)).toThrow(AppError);

    clock.advance(1);
    expect(() => throttle.consume('busca', 'conta-a', 1, 60_000)).not.toThrow();
  });

  it('esquece as contas de janelas vencidas, para a memória não crescer sem fim', () => {
    const clock = clockAt(START);
    const throttle = new AccountThrottle(clock);
    for (let i = 0; i < 100; i++) throttle.consume('busca', `conta-${i}`, 5, 60_000);
    expect(throttle.size).toBe(100);

    clock.advance(60_000);
    throttle.consume('busca', 'conta-nova', 5, 60_000);

    expect(throttle.size).toBe(1);
  });
});
