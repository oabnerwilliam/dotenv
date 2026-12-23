import { describe, expect, it } from 'vitest';
import {
  canUse,
  type EnvironmentView,
  eventDataSchema,
  EVENT_TYPE_LABEL,
  eventTypeSchema,
  needsDevToUse,
  USE_NEEDS_DEV,
  useSchema,
} from '../index';

const ID = '11111111-1111-4111-8111-111111111111';

function view(partial: Partial<EnvironmentView>): EnvironmentView {
  return { status: 'livre', reservation: null, ...partial } as EnvironmentView;
}

const reservation = {
  id: ID,
  by: { userId: 'u1', name: 'Ana', avatarUrl: null },
  expiresAt: null,
  note: null,
  createdAt: '2026-12-22T12:00:00.000Z',
};

describe('useSchema', () => {
  it('aceita a reserva que a pessoa viu (ou null no livre) e exige a versão', () => {
    expect(useSchema.safeParse({ expectedReservationId: ID, version: 2 }).success).toBe(true);
    expect(useSchema.safeParse({ expectedReservationId: null, version: 0 }).success).toBe(true);
    expect(useSchema.safeParse({ expectedReservationId: null }).success).toBe(false);
    expect(useSchema.safeParse({ expectedReservationId: 'x', version: 1 }).success).toBe(false);
    expect(useSchema.safeParse({ expectedReservationId: null, version: -1 }).success).toBe(false);
  });
});

describe('canUse', () => {
  const ana = { userId: 'u1', role: 'member' as const };
  const bia = { userId: 'u2', role: 'member' as const };
  const admin = { userId: 'u3', role: 'admin' as const };

  it('livre: qualquer membro usa', () => {
    expect(canUse(view({ status: 'livre' }), bia)).toBe(true);
  });

  it('reservado: quem reservou e o admin usam; outro membro não', () => {
    const env = view({ status: 'reservado', reservation });
    expect(canUse(env, ana)).toBe(true);
    expect(canUse(env, admin)).toBe(true);
    expect(canUse(env, bia)).toBe(false);
  });

  it('em uso e bloqueado não têm o que usar', () => {
    expect(canUse(view({ status: 'uso' }), admin)).toBe(false);
    expect(canUse(view({ status: 'bloqueado' }), admin)).toBe(false);
  });
});

describe('needsDevToUse', () => {
  it('exige Dev só ao passar de livre para em uso', () => {
    expect(needsDevToUse('free', 'in_use', null)).toBe(true);
    expect(needsDevToUse('free', 'in_use', '   ')).toBe(true);
    expect(needsDevToUse('free', 'in_use', 'Ana')).toBe(false);
  });

  it('quem já estava em uso (sem Dev, por exemplo) salva normalmente', () => {
    expect(needsDevToUse('in_use', 'in_use', null)).toBe(false);
  });

  it('não exige nada ao ficar livre', () => {
    expect(needsDevToUse('free', 'free', null)).toBe(false);
    expect(needsDevToUse('in_use', 'free', null)).toBe(false);
  });

  it('tem uma mensagem única', () => {
    expect(USE_NEEDS_DEV).toBe('Informe o Dev antes de marcar o ambiente em uso.');
  });
});

describe('evento used', () => {
  it('entra na lista de tipos e diz se o ambiente estava livre ou reservado', () => {
    expect(eventTypeSchema.options).toContain('used');
    expect(eventDataSchema.safeParse({ type: 'used', kind: 'free' }).success).toBe(true);
    expect(eventDataSchema.safeParse({ type: 'used', kind: 'reservation' }).success).toBe(true);
    expect(eventDataSchema.safeParse({ type: 'used', kind: 'outro' }).success).toBe(false);
  });

  it('aparece como "Uso" no filtro do histórico', () => {
    expect(EVENT_TYPE_LABEL.used).toBe('Uso');
  });
});
