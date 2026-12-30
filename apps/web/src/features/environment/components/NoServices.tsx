import { SettingsLink } from '../../settings/components/SettingsLink';

/** Projeto sem serviços: o caminho até o cadastro, como link (aqui não há edição a perder). */
export const NoServices = () => (
  <p className="text-sm leading-normal text-fg-muted">
    Nenhum serviço cadastrado. Cadastre os serviços em <SettingsLink page="servicos" />.
  </p>
);
