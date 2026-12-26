import { describe, expect, it } from 'vitest';
import {
  aplicarResponsavel,
  devDetectadoDiverge,
  type DevState,
  restaurarDev,
  restoreDevSchema,
} from '../index';

const state = (over: Partial<DevState> = {}): DevState => ({
  name: null,
  origin: 'manual',
  detected: null,
  ...over,
});

describe('aplicarResponsavel', () => {
  it('preenche o Dev vazio com o responsável e passa a origem para tarefas', () => {
    const result = aplicarResponsavel(state(), 'Alex Souza');
    expect(result.state).toEqual({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    expect(result.changes).toEqual([{ field: 'dev', from: null, to: 'Alex Souza' }]);
  });

  it('nunca sobrescreve um Dev manual: só guarda o detectado, sem mudança visível', () => {
    const result = aplicarResponsavel(state({ name: 'Bia Lima' }), 'Alex Souza');
    expect(result.state).toEqual({ name: 'Bia Lima', origin: 'manual', detected: 'Alex Souza' });
    expect(result.changes).toEqual([]);
  });

  it('acompanha a troca de responsável quando a origem é tarefas', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    const result = aplicarResponsavel(current, 'Bia Lima');
    expect(result.state).toEqual({ name: 'Bia Lima', origin: 'tracker', detected: 'Bia Lima' });
    expect(result.changes).toEqual([{ field: 'dev', from: 'Alex Souza', to: 'Bia Lima' }]);
  });

  it('ticket sem responsável limpa o detectado e o Dev que seguia o ticket', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    const result = aplicarResponsavel(current, null);
    expect(result.state).toEqual({ name: null, origin: 'manual', detected: null });
    expect(result.changes).toEqual([{ field: 'dev', from: 'Alex Souza', to: null }]);
  });

  it('Dev que a pessoa apagou não volta enquanto o responsável é o mesmo', () => {
    const current = state({ name: null, origin: 'manual', detected: 'Alex Souza' });
    expect(aplicarResponsavel(current, 'Alex Souza')).toEqual({ state: current, changes: [] });
  });

  it('Dev apagado volta a ser preenchido quando o responsável muda', () => {
    const current = state({ name: null, origin: 'manual', detected: 'Alex Souza' });
    const result = aplicarResponsavel(current, 'Bia Lima');
    expect(result.state).toEqual({ name: 'Bia Lima', origin: 'tracker', detected: 'Bia Lima' });
  });

  it('sem mudança nenhuma, devolve o mesmo estado e nenhuma mudança', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    expect(aplicarResponsavel(current, 'Alex Souza')).toEqual({ state: current, changes: [] });
  });
});

describe('aplicarResponsavel com o Dev sem seguir o ticket', () => {
  it('não preenche o Dev vazio: só guarda o detectado', () => {
    const result = aplicarResponsavel(state(), 'Alex Souza', false);
    expect(result.state).toEqual({ name: null, origin: 'manual', detected: 'Alex Souza' });
    expect(result.changes).toEqual([]);
  });

  it('Dev que veio do ticket e ficou diferente fica com o nome e vira manual, com Restaurar', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    const result = aplicarResponsavel(current, 'Bia Lima', false);
    expect(result.state).toEqual({ name: 'Alex Souza', origin: 'manual', detected: 'Bia Lima' });
    expect(result.changes).toEqual([]);
    const { name, origin, detected } = result.state;
    expect(devDetectadoDiverge(name, origin, detected)).toBe(true);
  });

  it('Dev igual ao responsável continua em origem tarefas', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    expect(aplicarResponsavel(current, 'Alex Souza', false)).toEqual({
      state: current,
      changes: [],
    });
  });

  it('ticket que ficou sem responsável não apaga o Dev', () => {
    const current = state({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    const result = aplicarResponsavel(current, null, false);
    expect(result.state).toEqual({ name: 'Alex Souza', origin: 'manual', detected: null });
    expect(result.changes).toEqual([]);
  });
});

describe('restaurarDev', () => {
  it('volta ao detectado e à origem tarefas', () => {
    const current = state({ name: 'Bia Lima', detected: 'Alex Souza' });
    const result = restaurarDev(current);
    expect(result?.state).toEqual({ name: 'Alex Souza', origin: 'tracker', detected: 'Alex Souza' });
    expect(result?.changes).toEqual([{ field: 'dev', from: 'Bia Lima', to: 'Alex Souza' }]);
  });

  it('não há o que restaurar sem detectado ou com o Dev que já segue o ticket', () => {
    expect(restaurarDev(state({ name: 'Bia Lima' }))).toBeNull();
    expect(restaurarDev(state({ name: 'A', origin: 'tracker', detected: 'A' }))).toBeNull();
  });
});

describe('devDetectadoDiverge', () => {
  it('só quando o Dev é manual e difere do detectado', () => {
    expect(devDetectadoDiverge('Bia', 'manual', 'Alex')).toBe(true);
    expect(devDetectadoDiverge(null, 'manual', 'Alex')).toBe(true);
    expect(devDetectadoDiverge('Alex', 'manual', 'Alex')).toBe(false);
    expect(devDetectadoDiverge('Alex', 'tracker', 'Alex')).toBe(false);
    expect(devDetectadoDiverge('Bia', 'manual', null)).toBe(false);
  });
});

describe('restoreDevSchema', () => {
  it('pede a versão', () => {
    expect(restoreDevSchema.safeParse({ version: 3 }).success).toBe(true);
    expect(restoreDevSchema.safeParse({}).success).toBe(false);
  });
});
