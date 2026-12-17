import { useState, type ReactNode } from 'react';
import { hasStoredSession } from '../lib/accounts';
import { useSession } from '../lib/auth';
import { activeAccount } from '../lib/supabase';
import { lazyPage, PageChunk } from './layout/PageChunk';

// À parte: quem usa o app não baixa a apresentação.
const LandingPage = lazyPage(() =>
  import('../features/landing/LandingPage').then((m) => m.LandingPage),
);

/**
 * No `/` (`home`), a landing para quem chega sem sessão. Para os demais, e nas outras rotas, o que
 * vem em `children`, com a guarda de sempre.
 *
 * Envolve a casca em todas as telas de membro, e não só no `/`: com a árvore idêntica, o React a
 * mantém montada ao ir de uma rota para outra.
 */
export function LandingGate({ home, children }: { home: boolean; children: ReactNode }) {
  const session = useSession();
  // Sem sessão guardada ao abrir, já se sabe que é visita: a landing aparece sem esperar o
  // Supabase responder.
  const [visitor, setVisitor] = useState(() => !hasStoredSession(activeAccount.storageKey));
  // Quem entrou (por outra aba) deixa de ser visita: se sair depois, vai para o login.
  if (visitor && session.status === 'signed_in') setVisitor(false);

  if (home && visitor && session.status !== 'signed_in') {
    return (
      <PageChunk frame="auth">
        <LandingPage />
      </PageChunk>
    );
  }
  return children;
}
