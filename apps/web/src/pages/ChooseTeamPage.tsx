import { Link } from 'react-router';
import { AuthLayout } from '../app/layout/AuthLayout';
import { SigningOutStatus, SignOutButton } from '../app/layout/SignOutButton';
import { Button, Prompt } from '../components/ui/Button';
import { buttonClass } from '../components/ui/buttonClass';
import { Tag } from '../components/ui/Tag';
import { useMe } from '../lib/auth';
import { TERMO_EQUIPE } from '../lib/termos';
import { useTitleFocus } from '../lib/titleFocus';
import { useSigningOut } from '../lib/useSigningOut';

/**
 * Quem tem o e-mail verificado e ainda não está em uma equipe escolhe entre criar a sua e entrar
 * em uma que já existe (convite ou pedido, na tela `/onboarding/entrar`).
 */
export function ChooseTeamPage() {
  const { data: me } = useMe();
  // Quem perde o acesso com o app aberto chega aqui com o foco no título.
  const heading = useTitleFocus();
  const leaving = useSigningOut((state) => state.leaving !== null);
  if (me?.state !== 'no_team') return null;

  // Os botões desativados usam só `aria-disabled`, nunca `disabled`: continuam no Tab e quem usa
  // leitor de tela ouve o motivo, apontado por `aria-describedby`. Sem `onClick`, não fazem nada.
  return (
    <AuthLayout>
      <div className="flex w-full max-w-[560px] min-w-0 flex-col gap-5 rounded-lg border border-line bg-surface-2 p-5 sm:p-7">
        <div className="flex flex-col gap-2">
          <h1
            ref={heading}
            // `-1`: aceita o foco do programa sem virar uma parada do Tab.
            tabIndex={-1}
            className="text-[28px] font-semibold tracking-[-0.02em] wrap-anywhere"
          >
            Você ainda não faz parte de uma {TERMO_EQUIPE}
          </h1>
          <p className="text-[15px] leading-relaxed text-fg-soft">
            Crie a sua para começar ou entre em uma que já existe.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          <li className="flex min-w-0 flex-col items-start gap-2.5 rounded-md border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-semibold wrap-anywhere">Criar uma {TERMO_EQUIPE}</h2>
              {!me.canCreateTeam && <Tag>Indisponível</Tag>}
            </div>
            <p id="opcao-criar" className="text-sm leading-relaxed text-fg-soft">
              {me.canCreateTeam
                ? 'Você vira admin, cria o primeiro projeto e convida quem trabalha com você.'
                : 'A criação de equipes não está liberada para esta conta.'}
            </p>
            {me.canCreateTeam && !leaving ? (
              <Link
                to="/onboarding/equipe"
                aria-describedby="opcao-criar"
                className={buttonClass({ variant: 'accent', className: 'max-sm:w-full' })}
              >
                <Prompt />
                Criar {TERMO_EQUIPE}
              </Link>
            ) : (
              <Button
                variant="accent"
                prompt
                aria-disabled="true"
                aria-describedby="opcao-criar"
                className="max-sm:w-full"
              >
                Criar {TERMO_EQUIPE}
              </Button>
            )}
          </li>
          <li className="flex min-w-0 flex-col items-start gap-2.5 rounded-md border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-semibold wrap-anywhere">
                Entrar em uma {TERMO_EQUIPE}
              </h2>
              {me.joinRequest ? (
                <Tag>Pedido enviado</Tag>
              ) : (
                me.inviteCount > 0 && (
                  <Tag>
                    {me.inviteCount === 1 ? '1 convite' : `${me.inviteCount} convites`}
                  </Tag>
                )
              )}
            </div>
            <p id="opcao-entrar" className="text-sm leading-relaxed text-fg-soft">
              {me.joinRequest
                ? `Seu pedido para entrar na equipe ${me.joinRequest.team.name} espera um admin.`
                : `Aceite um convite que você recebeu ou ache uma ${TERMO_EQUIPE} pelo nome e peça para entrar.`}
            </p>
            {leaving ? (
              <Button
                variant="ghost"
                aria-disabled="true"
                aria-describedby="opcao-entrar"
                className="max-sm:w-full"
              >
                Entrar em {TERMO_EQUIPE}
              </Button>
            ) : (
              <Link
                to="/onboarding/entrar"
                aria-describedby="opcao-entrar"
                className={buttonClass({ variant: 'ghost', className: 'max-sm:w-full' })}
              >
                Entrar em {TERMO_EQUIPE}
              </Link>
            )}
          </li>
        </ul>
        <dl className="flex max-w-full flex-col gap-1">
          <dt className="text-[13px] font-semibold text-fg-muted">E-mail em uso</dt>
          <dd className="text-sm wrap-anywhere text-fg">{me.email}</dd>
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          <SignOutButton />
          <SigningOutStatus />
        </div>
      </div>
    </AuthLayout>
  );
}
