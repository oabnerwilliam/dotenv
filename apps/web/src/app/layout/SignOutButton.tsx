import type { ComponentProps } from 'react';
import { Button } from '../../components/ui/Button';
import { useSignOut } from '../../lib/auth';
import { useSigningOut } from '../../lib/useSigningOut';

/**
 * Sai da conta atual. Com outra salva, o app recarrega nela; sem outra, quem leva ao login é o
 * guard da rota, ao ver a sessão acabar. Enquanto sai, usa só `aria-disabled`: o foco fica nele.
 */
export function SignOutButton({ size }: Pick<ComponentProps<typeof Button>, 'size'>) {
  const signOut = useSignOut();
  const leaving = useSigningOut((state) => state.leaving !== null);
  return (
    <Button
      variant="ghost"
      size={size}
      aria-disabled={leaving}
      onClick={() => {
        if (!leaving) void signOut();
      }}
    >
      Sair
    </Button>
  );
}

/** A linha de andamento abaixo das ações, nas telas que não têm uma própria. */
export function SigningOutStatus() {
  const leaving = useSigningOut((state) => state.leaving !== null);
  return (
    // Existe antes de ter texto, para o leitor de tela anunciar; vazia, não ocupa espaço.
    <p role="status" className="w-full text-[13.5px] text-fg-muted empty:-mt-2">
      {leaving ? 'Saindo…' : null}
    </p>
  );
}
