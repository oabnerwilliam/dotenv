import { Lock } from 'lucide-react';
import { AuthLayout } from '../app/layout/AuthLayout';
import { SigningOutStatus, SignOutButton } from '../app/layout/SignOutButton';
import { EmptyState } from '../components/ui/EmptyState';
import { useMe } from '../lib/auth';
import { TERMO_EQUIPE } from '../lib/termos';
import { useTitleFocus } from '../lib/titleFocus';

/** Quem entrou com um e-mail que o Google não confirmou. Nada daqui revela dados de quem está dentro. */
export function NoAccessPage() {
  const { data: me } = useMe();
  // Quem perde o acesso com o app aberto chega aqui com o foco no título.
  const heading = useTitleFocus();
  if (me?.state !== 'email_unverified') return null;

  return (
    <AuthLayout>
      <EmptyState
        headingLevel="h1"
        headingRef={heading}
        icon={Lock}
        title="O Google não confirmou este e-mail"
        actions={
          <>
            <SignOutButton />
            <SigningOutStatus />
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p>
            Sem o e-mail confirmado, não dá para criar nem entrar em uma {TERMO_EQUIPE}. Confirme o
            e-mail na sua conta do Google ou saia para usar outra conta.
          </p>
          <dl className="flex max-w-full flex-col gap-1">
            <dt className="text-[13px] font-semibold text-fg-muted">E-mail em uso</dt>
            <dd className="text-sm wrap-anywhere text-fg">{me.email}</dd>
          </dl>
        </div>
      </EmptyState>
    </AuthLayout>
  );
}
