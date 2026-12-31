import { z } from 'zod';

// As páginas da equipe, na ordem do grupo "Equipe" do menu lateral (navegação 03).
export const TEAM_PAGES = [
  { path: '/equipe', label: 'Visão geral' },
  { path: '/equipe/membros', label: 'Membros' },
  { path: '/equipe/conexoes', label: 'Conexões' },
] as const;

/** A resposta de `PATCH /team`. */
export const updatedTeamSchema = z.object({ discoverable: z.boolean() });
