import { describe, expect, it } from 'vitest';
import {
  avisoDeTicket,
  BRANCH_MAX,
  createTicketExtractor,
  deployPreencheTicket,
  environmentViewSchema,
  ticketParaPreencher,
  ticketsDasBranches,
} from '../index';

const extrair = createTicketExtractor(String.raw`[A-Z]+-\d+`);

const servico = (nome: string, branch: string | null, branchBase = 'main') => ({
  nome,
  branch,
  branchBase,
});

describe('ticketsDasBranches', () => {
  it('junta os serviços de cada ticket, na ordem em que aparecem', () => {
    expect(
      ticketsDasBranches(
        [
          servico('web', 'feat/ACME-2-tela'),
          servico('api', 'feat/ACME-1'),
          servico('worker', 'fix/acme-2'),
        ],
        extrair,
      ),
    ).toEqual([
      { key: 'ACME-2', services: ['web', 'worker'] },
      { key: 'ACME-1', services: ['api'] },
    ]);
  });

  it('ignora serviço sem branch, na própria base, sem ticket ou com branch longa demais', () => {
    expect(
      ticketsDasBranches(
        [
          servico('web', null),
          servico('api', 'main'),
          servico('worker', 'feat/sem-ticket'),
          servico('batch', `feat/ACME-9-${'x'.repeat(BRANCH_MAX)}`),
          // A base de um serviço pode ter cara de ticket: na base, é neutro.
          servico('docs', 'release/ACME-5', 'release/ACME-5'),
        ],
        extrair,
      ),
    ).toEqual([]);
  });
});

const um = [{ key: 'ACME-1', services: ['api', 'web'] }];
const dois = [
  { key: 'ACME-1', services: ['api'] },
  { key: 'ACME-2', services: ['web'] },
];
const vazio = { key: null, title: null, status: null };

describe('ticketParaPreencher', () => {
  it('ambiente sem ticket e um ticket só: preenche', () => {
    expect(ticketParaPreencher(vazio, um)).toBe('ACME-1');
  });

  it('não preenche sem ticket nas branches ou com tickets diferentes', () => {
    expect(ticketParaPreencher(vazio, [])).toBeNull();
    expect(ticketParaPreencher(vazio, dois)).toBeNull();
  });

  it('nunca troca o ticket que o ambiente já tem, nem um só com título', () => {
    expect(ticketParaPreencher({ key: 'ACME-7', title: null, status: null }, um)).toBeNull();
    expect(ticketParaPreencher({ key: null, title: 'Tela de login', status: null }, um)).toBeNull();
    // Só o status digitado também é um ticket a proteger.
    expect(ticketParaPreencher({ key: null, title: null, status: 'Em teste' }, um)).toBeNull();
  });
});

describe('avisoDeTicket', () => {
  it('ambiente com ticket: aponta só os tickets diferentes dele, sem caixa', () => {
    expect(avisoDeTicket({ key: 'acme-1', title: null, status: null }, dois)).toEqual({
      kind: 'other',
      tickets: [{ key: 'ACME-2', services: ['web'] }],
    });
    expect(avisoDeTicket({ key: 'ACME-1', title: null, status: null }, um)).toBeNull();
  });

  it('ambiente sem ticket e tickets diferentes: aviso de vários', () => {
    expect(avisoDeTicket(vazio, dois)).toEqual({ kind: 'several', tickets: dois });
    expect(avisoDeTicket(vazio, um)).toBeNull();
    expect(avisoDeTicket(vazio, [])).toBeNull();
  });

  it('ticket só com título não tem chave para comparar: sem aviso', () => {
    expect(avisoDeTicket({ key: null, title: 'Tela de login', status: null }, dois)).toBeNull();
  });
});

describe('ticketNotice na visão', () => {
  it('aceita nulo e os dois tipos', () => {
    const shape = environmentViewSchema.shape.ticketNotice;
    expect(shape.parse(null)).toBeNull();
    expect(shape.parse({ kind: 'several', tickets: dois })).toEqual({
      kind: 'several',
      tickets: dois,
    });
    expect(() => shape.parse({ kind: 'outro', tickets: [] })).toThrow();
  });
});

describe('deployPreencheTicket', () => {
  it('só preenche em ambiente que não está livre', () => {
    expect(deployPreencheTicket('livre')).toBe(false);
    expect(deployPreencheTicket('uso')).toBe(true);
    expect(deployPreencheTicket('reservado')).toBe(true);
    expect(deployPreencheTicket('bloqueado')).toBe(true);
  });
});
