# Login com Google (ambiente local)

Guia para criar as credenciais do Google e ligá-las ao Supabase local. As credenciais de produção ficam para as histórias da infra em VPS (spec `2026-12-01-infra-vps-design.md`).

## Como o login funciona

1. O app (`localhost:5173`) pede o login ao Supabase local (`127.0.0.1:54321`).
2. O Supabase redireciona para o Google.
3. O Google devolve a pessoa ao Supabase, no endereço de redirecionamento cadastrado abaixo.
4. O Supabase devolve a pessoa ao app, já com a sessão.

Por isso o Google precisa conhecer o endereço do **Supabase**, não o da API.

> **Nunca** coloque o ID ou a chave secreta em arquivos versionados, em issues, em PRs ou em conversas. Eles ficam só em arquivos `.env`, ignorados pelo Git.

## 1. Criar o projeto no Google Cloud

1. Acesse <https://console.cloud.google.com/> com uma conta pessoal.
2. No seletor de projetos, no topo, escolha **Novo projeto**, dê um nome (por exemplo, `env-local`) e confirme que ele ficou selecionado.

Os nomes dos menus abaixo podem aparecer traduzidos.

## 2. Tela de consentimento (Google Auth Platform)

Abra <https://console.cloud.google.com/auth/overview>. Se for o primeiro acesso, o assistente de configuração pede os itens das seções abaixo.

1. **Branding:** nome do app (`.env`), e-mail de suporte e e-mail de contato.
2. **Audience (Público):** tipo **External (Externo)** e situação **Testing (Teste)**. Em **Test users (Usuários de teste)**, adicione o seu e-mail. Para testar a tela "sem permissão", adicione também uma segunda conta sua.
3. **Data Access (Acesso a dados):** deixe só os escopos `openid`, `.../auth/userinfo.email` e `.../auth/userinfo.profile`. Não adicione escopos sensíveis, que exigem verificação do Google.

## 3. Criar o cliente OAuth

Em **Clients (Clientes)** → **Create client (Criar cliente)**:

| Campo | Valor |
|---|---|
| Tipo de aplicativo | Aplicativo da Web |
| Nome | `env local` |
| Origens JavaScript autorizadas | `http://localhost:5173` |
| URIs de redirecionamento autorizados | `http://127.0.0.1:54321/auth/v1/callback` |

Os endereços precisam ser exatamente esses: `localhost` na origem e `127.0.0.1` no redirecionamento.

Ao criar, copie o **ID do cliente** e a **chave secreta do cliente** na hora: a chave pode não ser exibida novamente.

## 4. Preencher os arquivos `.env`

### `.env` na raiz do repositório

Copie o `.env.example` da raiz para `.env` e preencha. É lido pelo Supabase local.

```
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=cole-o-id-do-cliente
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=cole-a-chave-secreta
```

### Chaves do Supabase local

Os arquivos `apps/api/.env` e `apps/web/.env` nascem dos `.env.example` de cada pasta (veja o [guia de desenvolvimento](desenvolvimento.md)). Se eles já existiam antes do login, copie dos exemplos as linhas que faltam.

Com o Docker Desktop ligado, rode:

```
pnpm db:start
pnpm exec supabase status -o env
```

### `apps/api/.env`

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_SECRET_KEY=valor-de-SECRET_KEY
OWNER_EMAIL=o-seu-email-do-google
```

`OWNER_EMAIL` é a única conta que pode criar a primeira equipe. A API não liga sem essas três variáveis. Deixe `AUTH_TEST_MODE=false`: ele serve só aos testes automatizados.

### `apps/web/.env`

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=valor-de-PUBLISHABLE_KEY
```

Variáveis `VITE_*` vão para o navegador: aqui entra só a chave **publicável**, nunca a secreta.

## 5. Aplicar e testar

O Supabase lê o `.env` da raiz só ao iniciar. Feche o `pnpm dev`, se estiver aberto, e rode (parar o Supabase não apaga os dados):

```
pnpm db:stop
pnpm db:start
pnpm db:migrate
pnpm dev
```

Abra <http://localhost:5173> (não use `127.0.0.1:5173`) e confira:

- [ ] "Continuar com Google" leva ao Google e volta ao app.
- [ ] Com o `OWNER_EMAIL`, aparece "Crie a equipe"; ao clicar em "Criar equipe", abre a página do projeto, com o nome da equipe.
- [ ] Recarregar a página mantém a sessão.
- [ ] "Sair" volta para o login.
- [ ] Com a segunda conta de teste, aparece "Você não tem acesso a esta equipe", com o e-mail em uso e o botão "Sair".

## Produção: páginas e publicação

O Google pede páginas abertas no domínio do app. Elas já existem nele, depois do deploy. Em <https://console.cloud.google.com/auth/branding>, no projeto do cliente de produção:

| Campo | Valor |
|---|---|
| Nome do app | `dotenv` |
| Página inicial do app | `https://seudominio.example/sobre` |
| Link da Política de Privacidade | `https://seudominio.example/privacidade` |
| Link dos Termos de Serviço | `https://seudominio.example/termos` |
| Domínios autorizados | `seudominio.example` |

Abra os três endereços numa janela anônima antes de salvar, e confira o seu nome e e-mail nelas. A página inicial é a `/sobre`, e não o `/`, que pede login.

Depois, em **Audience (Público)**, **Publicar app**. Com os escopos deste app (`openid`, e-mail e perfil), qualquer conta do Google já consegue entrar.

**Opcional, para o nome e o logo aparecerem na tela do Google:** a [verificação de marca](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification). Pede a propriedade do domínio confirmada no [Search Console](https://search.google.com/search-console) (um registro `TXT` no DNS), com a mesma conta do Google, e depois **Verificar marca** na tela de Branding. Se a resposta for que as páginas não puderam ser lidas, é porque o texto só aparece com JavaScript: abra uma história para convertê-las em HTML puro.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `redirect_uri_mismatch` | O URI de redirecionamento no Google difere de `http://127.0.0.1:54321/auth/v1/callback`. |
| `access_denied` no Google | A conta não está em **Test users**. |
| `Unsupported provider: provider is not enabled` | O Supabase não foi reiniciado, ou o `config.toml` ainda não habilita o Google. |
| `invalid_client` | `.env` da raiz ausente, vazio ou com ID ou chave errados, ou Supabase não reiniciado depois de preenchê-lo. |
| As chamadas à API falham por CORS | O app foi aberto por `127.0.0.1` em vez de `localhost`. |
| A API não liga: `Variáveis de ambiente ausentes ou inválidas` | Falta preencher em `apps/api/.env` as variáveis citadas na mensagem. |
| A página fica em branco e o console diz `Configuração inválida` | Faltam as variáveis `VITE_SUPABASE_*` em `apps/web/.env`. |
| Volta para o login logo depois de entrar | `SUPABASE_URL` diferente de `http://127.0.0.1:54321` (com `localhost`, por exemplo): a API recusa o token. |
| "Não foi possível carregar sua conta" | API fora do ar ou `SUPABASE_SECRET_KEY` errada. |
| O dono vê "Você não tem acesso a esta equipe" | `OWNER_EMAIL` diferente do e-mail da conta do Google. Corrija e reinicie o `pnpm dev`. |
| Erro de porta ao iniciar o Supabase | Outro Supabase local está ligado; pare-o antes. |
