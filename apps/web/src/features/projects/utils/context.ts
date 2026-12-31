import type { Project } from '@env/shared';
import { createContext } from 'react';

export const ProjectContext = createContext<Project | null>(null);
