import { useEffect, type ReactNode } from 'react';
import { AuthLayout } from '../../app/layout/AuthLayout';
import { PublicLinks } from '../../app/layout/PublicLinks';
import { env } from '../../lib/env';

/** Moldura das páginas abertas: um texto longo, com o título da aba e os links entre elas. */
export function PublicPage({ title, children }: { title: string; children: ReactNode }) {
  // Os links ficam no fim do texto: sem isto, a página seguinte abriria no meio.
  // Com chaves: no Chromium o `scrollTo` devolve uma Promise, que o React chamaria como limpeza.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = title === 'dotenv' ? title : `${title} · dotenv`;
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <AuthLayout>
      <article className="flex w-full max-w-[680px] min-w-0 flex-col gap-4 rounded-lg border border-line bg-surface-2 p-5 text-[15px] leading-relaxed break-words text-fg-soft sm:p-7">
        <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-fg">{title}</h1>
        {children}
      </article>
      <PublicLinks />
    </AuthLayout>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-[17px] font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>;
}

export function ContactEmail() {
  const email = env.VITE_CONTATO_EMAIL;
  return (
    // O recuo vertical alarga o alvo sem mexer na altura das linhas.
    <a href={`mailto:${email}`} className="py-3.5 break-all text-fg underline underline-offset-4">
      {email}
    </a>
  );
}
