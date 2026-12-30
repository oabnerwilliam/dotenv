import type { TicketNotice } from '@env/shared';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TicketNoticeLine } from '../TicketNoticeLine';
import { TicketNoticeText } from '../TicketNoticeText';

const text = (element: React.ReactElement) => render(element).container.textContent;

const other = (...keys: string[]): TicketNotice => ({
  kind: 'other',
  tickets: keys.map((key, index) => ({ key, services: [`s${index + 1}`] })),
});

const several: TicketNotice = {
  kind: 'several',
  tickets: [
    { key: 'PAY-88', services: ['ui', 'server', 'menu'] },
    { key: 'PAY-91', services: ['batch'] },
  ],
};

describe('TicketNoticeLine (card)', () => {
  it.each([
    [other('PAY-91'), 'Serviço em outro ticket: PAY-91.'],
    [other('PAY-91', 'PAY-92'), 'Serviços em outros tickets: PAY-91 e PAY-92.'],
    [other('PAY-91', 'PAY-92', 'PAY-93'), 'Serviços em outros tickets: PAY-91 e mais 2.'],
    [several, 'Serviços em tickets diferentes: PAY-88 e PAY-91.'],
    [
      { kind: 'other', tickets: [{ key: 'PAY-91', services: ['web', 'worker'] }] } as TicketNotice,
      'Serviços em outro ticket: PAY-91.',
    ],
  ])('%j', (notice, expected) => {
    expect(text(<TicketNoticeLine notice={notice} />)).toBe(expected);
  });

  it('chaves em mono, como dado', () => {
    const { getByText } = render(<TicketNoticeLine notice={other('PAY-91')} />);
    expect(getByText('PAY-91')).toHaveClass('font-mono');
  });
});

describe('TicketNoticeText (modal)', () => {
  it('outro ticket: nomeia o ticket do ambiente como foi gravado e cada serviço', () => {
    expect(
      text(
        <TicketNoticeText
          ticketKey="pay-88"
          notice={{
            kind: 'other',
            tickets: [
              { key: 'PAY-91', services: ['batch'] },
              { key: 'PAY-93', services: ['menu', 'jobs'] },
            ],
          }}
        />,
      ),
    ).toBe(
      'Fora do ticket do ambiente (pay-88): batch em PAY-91; menu e jobs em PAY-93. Para trocar o ticket, clique nele em “Ligado a”.',
    );
  });

  it('vários tickets: lista todos, com os serviços', () => {
    expect(text(<TicketNoticeText ticketKey={null} notice={several} />)).toBe(
      'Os serviços estão em tickets diferentes: ui, server e menu em PAY-88; batch em PAY-91. Escolha o ticket em “Ligado a”.',
    );
  });
});
