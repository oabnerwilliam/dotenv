import { describe, expect, it } from 'vitest';
import { dataHora, fromLocalInput, tempoRelativo, toLocalInput } from '../tempo';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// As datas são montadas no fuso da máquina (ano, mês a partir de 0, dia, hora, minuto), o mesmo
// em que a função as mostra: o teste vale em qualquer fuso.
const AGORA = new Date(2026, 10, 29, 15, 0);
const antes = (ms: number) => new Date(AGORA.getTime() - ms);

describe('tempoRelativo', () => {
  it.each([
    ['no mesmo instante', 0, 'agora'],
    ['antes de um minuto', 59 * SECOND, 'agora'],
    ['um minuto', MINUTE, 'há 1 min'],
    ['minutos', 40 * MINUTE, 'há 40 min'],
    ['antes de uma hora', HOUR - SECOND, 'há 59 min'],
    ['uma hora', HOUR, 'há 1 hora'],
    ['uma hora e meia', 90 * MINUTE, 'há 1 hora'],
    ['horas', 5 * HOUR, 'há 5 horas'],
    ['antes de um dia', DAY - SECOND, 'há 23 horas'],
    ['um dia', DAY, 'há 1 dia'],
    ['dias', 2 * DAY + 5 * HOUR, 'há 2 dias'],
    ['muitos dias', 400 * DAY, 'há 400 dias'],
  ])('%s', (_case, passado, texto) => {
    expect(tempoRelativo(antes(passado), AGORA)).toBe(texto);
  });

  // O relógio do navegador pode estar atrasado em relação ao do servidor.
  it('data no futuro vale como "agora"', () => {
    expect(tempoRelativo(antes(-3 * HOUR), AGORA)).toBe('agora');
  });
});

describe('dataHora', () => {
  it.each([
    ['hoje', new Date(2026, 10, 29, 9, 3), 'hoje, 09:03'],
    ['hoje, mais tarde', new Date(2026, 10, 29, 23, 59), 'hoje, 23:59'],
    ['outro dia', new Date(2026, 10, 25, 9, 3), '25/11, 09:03'],
    ['ontem, há poucas horas', new Date(2026, 10, 28, 23, 50), '28/11, 23:50'],
    ['mesmo dia de outro mês', new Date(2026, 0, 29, 0, 0), '29/01, 00:00'],
    ['dia que ainda vem', new Date(2026, 11, 2, 18, 30), '02/12, 18:30'],
    ['outro ano', new Date(2025, 10, 25, 9, 3), '25/11/2025, 09:03'],
    ['mesmo dia de outro ano', new Date(2027, 10, 29, 9, 3), '29/11/2027, 09:03'],
  ])('%s', (_case, data, texto) => {
    expect(dataHora(data, AGORA)).toBe(texto);
  });
});

// O `vitest.config.ts` fixa `TZ=America/Sao_Paulo` (UTC-3, sem horário de verão em 2026).
describe('toLocalInput e fromLocalInput', () => {
  it('vão e voltam entre o ISO em UTC e o campo datetime-local, no fuso do navegador', () => {
    expect(toLocalInput('2026-11-29T12:00:00.000Z')).toBe('2026-11-29T09:00');
    expect(fromLocalInput('2026-11-29T09:00')).toBe('2026-11-29T12:00:00.000Z');
    expect(fromLocalInput(toLocalInput('2026-11-29T12:00:00.000Z'))).toBe(
      '2026-11-29T12:00:00.000Z',
    );
  });

  it('sem valor, o campo fica vazio e o texto vazio vira null', () => {
    expect(toLocalInput(null)).toBe('');
    expect(fromLocalInput('')).toBeNull();
  });

  it('texto inválido vira null', () => {
    expect(fromLocalInput('ontem')).toBeNull();
    expect(toLocalInput('ontem')).toBe('');
  });
});
