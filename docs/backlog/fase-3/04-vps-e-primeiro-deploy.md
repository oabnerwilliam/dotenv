# 04 — Preparar a VPS e primeiro deploy

**Estado:** concluída (2026-12-17) · **Branch:** `chore/f3-04-vps-e-primeiro-deploy` · **Depende de:** 03 · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Restrições" e "Desenho" item 8 · **Tela:** nenhuma

**É a primeira história que toca a produção real:** vale a regra "parar e perguntar" do `CLAUDE.md` (DNS, firewall, segredos e Google de produção são do usuário).

Como dono do app, quero o app no ar na minha VPS, com domínio e HTTPS, para convidar colegas.

## Critérios de aceite

- [x] VPS com usuário sem root, SSH só por chave e sem senha, firewall liberando só 22, 80 e 443, e atualizações de segurança automáticas.
- [x] DNS: `seudominio.example`, `api.` e `auth.` apontam para a VPS por IPv4, sem registro AAAA.
- [x] O app atende em https nos três endereços, com certificados do Let's Encrypt, e `www.` redireciona para o domínio.
- [x] O `.env` de produção existe só na VPS, com segredos próprios, e há uma cópia fora dela. A validade da chave de serviço está anotada.
- [x] O app do Google está publicado (Audience), e o login funciona com uma conta que não é usuária de teste.
- [x] `node infra/producao/conferir-publico.mjs seudominio.example`, rodado de fora da VPS, passa em todos os itens. O CI roda os mesmos itens na montagem local.
- [x] Roteiro com duas contas no ar: login, convite, reserva, bloqueio, histórico e troca de conta.
- [x] Quem está logado continua logado depois de `down` e `up`, de recriar o `auth` com o app aberto e de reiniciar a VPS.
- [x] O IP que o login registra é o de quem acessa, e não o da rede do Docker.
- [x] `docs/operacao/vps.md` permite repetir a publicação do zero.

**Da [08](08-paginas-publicas.md) (2026-12-16):** o `.env` da VPS ganhou `CONTATO_NOME` e `CONTATO_EMAIL` (sem eles a imagem do front não é construída), e o GitHub precisa dos dois segredos antes do próximo Build. Antes de publicar o app do Google, preencher os links do Branding ([google-oauth.md](../../operacao/google-oauth.md), "Produção").

## Resultado (2026-12-17)

A publicação e as provas foram feitas à mão pelo usuário e registradas depois, ponto a ponto.

- **Conferência de fora:** o Deploy roda o `conferir-publico.mjs` a partir do GitHub; os quatro primeiros terminaram com todos os itens `OK` (critérios 2, 3 e 6).
- **Confirmado pelo usuário:** certificado do Let's Encrypt; `.env` só na VPS, com cópia fora e validade anotada; app do Google publicado e login de uma conta que não é de teste; roteiro com duas contas, com a conta não convidada recusada; continua logado depois de `down`/`up`, de recriar o `auth` e do reboot; o login registra o IP público de quem entra; o guia foi seguido sem desvios.
- **Limite de requisições**, contado pelo código (não medido no navegador): uma aba parada no board faz 2 por minuto, mais 1 para quem vê os pedidos de entrada. Os 300 por minuto de cada IP comportam cerca de 100 abas paradas; o padrão fica.
- **Google:** com os escopos básicos, contas fora da lista entram mesmo em "Testing". O guia dizia o contrário e foi corrigido. A verificação de marca (opcional) estava em andamento.

## Fora de escopo

Imagens no CI e voltar versão (05). Backup (06): **até lá os dados da produção não têm cópia**. Webhooks (depois das seis histórias). Acessibilidade herdada da antiga 12 (vai para `pendencias.md`).

## Decisões

Do usuário, em 2026-12-13:
- **O usuário roda os comandos na VPS**, com o guia; a sessão escreve, explica e confere de fora.
- **Conferência por script**, reaproveitada nas atualizações.
- **Acessibilidade** (Safari, leitor de tela, zoom de 200%, foco perdido) vira pendência.
- **AAAA apagado** em vez de ligar IPv6 na rede do Docker.

Da sessão (ajustáveis):
- A imagem é construída na VPS (a 05 muda isso), a partir da `main`, com o código e o guia mergeados antes do deploy.
- `docker` sempre com `sudo`: entrar no grupo `docker` equivale a ser root.
- `www.` redireciona para o domínio sem `www`.
- O cliente OAuth do teste da 03 é o de produção.

## O que a análise mostrou (2026-12-13)

- A conferência da 03 roda dentro da rede, com certificado local. Os itens que dependem só de https servem de fora; os que usam a chave de serviço, a porta interna ou o limite do login continuam só lá.
- O Docker publica portas por fora do `ufw`. A proteção do banco é o compose não publicá-lo.
- Na rede do provedor, uma porta liberada sem programa escutando não responde "recusada": fica sem resposta, igual a uma bloqueada. Para testar o firewall antes do deploy, suba um servidor temporário numa pasta vazia.
- O item herdado sobre `GRANT` automático em tabela nova não se aplica: não há Data API nem papel `anon` na montagem.
- `SUPABASE_URL` é fixa no compose (`http://caddy:8000`) e o banco é novo: não há conta antiga para religar por engano.

## Plano de implementação

Execução na sessão principal (`superpowers:executing-plans`), com TDD, commits pequenos e revisor no fim.

**Objetivo:** publicar a montagem da 03 na VPS e provar, de fora, que ela está segura.

**Arquitetura:** os itens de conferência que só precisam de https saem para um módulo, usado pelo CI (dentro da rede) e pela linha de comando (contra o domínio real). O deploy é o mesmo compose, com outro `.env`.

**Restrições**
- Repositório público: nenhum domínio, IP, nome de máquina, usuário ou segredo real no git; a documentação usa `seudominio.example`.
- Nenhuma mudança em `apps/` nem em `packages/`. Se algo exigir, **parar e perguntar**.
- O script não tem dependências, roda em Node 22 e não lê nenhum `.env`.
- O `.env` da VPS não define `CADDY_CERTS` nem `HSTS_SEGUNDOS`.
- A sessão não acessa a VPS e não vê segredos.

**Foco da revisão**
1. Computador com o `hosts` ainda apontando o domínio para `127.0.0.1`: o script diz isso, em vez de falhar em cadeia (tarefa 1).
2. Domínio digitado com `https://` ou barra no fim: aceito; com caminho ou porta: recusado com a forma de uso (tarefa 1).
3. Servidor fora do ar: cada item diz `FALHOU` com o motivo, sem travar, e o comando sai com código 1 (tarefa 1).
4. Porta fechada que não responde conta como fechada, igual à que recusa (tarefa 1).
5. Atualizar a VPS depois de mudar o `Caddyfile` sem recriar o `caddy`: o guia manda recriar (tarefa 3).

### Tarefa 1: conferência de fora

**Arquivos:** criar `infra/producao/conferir-publico.mjs` e `infra/producao/__tests__/conferir-publico.test.mjs`; mudar `infra/producao/conferir.mjs` e `compose.conferir.yml` (montar o módulo novo).

**Produz:**
- `normalizarDominio(texto) → string` (lança com a forma de uso)
- `enderecoPublico(ip) → boolean`
- `portaAberta(host, porta, prazoMs = 5000) → Promise<boolean>`
- `itensPublicos({ dominio, chaveDeServico? }) → { [nome]: () => Promise<void> }`
- `rodar(itens, escrever = console.log) → Promise<boolean>`: uma linha `OK` ou `FALHOU` por item

**Itens compartilhados** (saem do `conferir.mjs`, sem mudar o que exigem): front com CSP, cache, HSTS e link direto; http vai para https; API liberada só para o front; login público (ES256 sem a parte privada, só Google, cadastro ligado); administração em 404 em todas as variações (com a chave, quando houver); CORS do login; ida ao Google; devolução só ao front; sem cadastro com senha.

**Itens novos, compartilhados:** `/me` sem token responde 401; o redirecionamento do login também recusa outro subdomínio (`https://outro.seudominio.example/` e `https://api.seudominio.example/`).

**Só na linha de comando:** o domínio, `api.`, `auth.` e `www.` resolvem para endereço público; portas 2375, 3333, 5432, 8000, 8080 e 9999 fechadas.

- [x] Testes: `normalizarDominio` (os casos do foco 2); `enderecoPublico` recusa `127.0.0.1`, `10.0.0.1`, `172.18.0.1`, `192.168.0.1` e `::1` e aceita `203.0.113.7`; `portaAberta` é `true` num servidor local de teste e `false` depois de fechado; `rodar` devolve `false` quando um item lança e escreve o motivo.
- [x] Ver falhar (`node --test "infra/producao/__tests__/*.test.mjs"`), implementar, ver passar.
- [x] `pnpm smoke:stack` passa com os itens importados.
- [x] Commit: `chore(fase 3): confere o app publicado de fora`.

### Tarefa 2: `www` redireciona

**Arquivos:** `infra/producao/Caddyfile`, `compose.conferir.yml` (apelido `www.`), `conferir-publico.mjs`.

- [x] Item: `https://www.seudominio.example/projetos/acme` responde 308 para o mesmo caminho sem `www`, com HSTS. Ver falhar no `smoke:stack`.
- [x] Bloco `www.{$DOMINIO}` com `redir` permanente para `https://{$DOMINIO}{uri}`; ver passar.
- [x] Commit: `chore(fase 3): redireciona o www para o domínio`.

### Tarefa 3: guia da VPS

**Arquivos:** criar `docs/operacao/vps.md`; mudar `docs/operacao/producao-local.md` (apontar para ele).

Cada comando com o que faz e o resultado esperado, nesta ordem:
1. Endurecimento e como conferir (usuário, SSH, `ufw` com o teste do servidor temporário, atualizações automáticas).
2. DNS: registros A, sem AAAA; o que são e o que não são os "child nameservers".
3. Memória e disco (`free -h`, `df -h`); com menos de 4 GB livres para o build, criar 2 GB de swap.
4. Docker pelo repositório oficial (conferir a documentação da distribuição instalada).
5. `git clone` por https e conferir que `Caddyfile` e `01-auth.sql` são legíveis por todos (`644`).
6. `.env` pelo `docker run` do `chaves.mjs`, sem `sudo` no `--user`; o que preencher; cópia fora da VPS; anotar a validade.
7. Google: publicar o app em Audience e conferir o URI de redirecionamento.
8. Subir, ler os logs e conferir de fora.
9. Atualizar (os comandos do guia local, com `git pull` antes e o `caddy` recriado).
10. Membro que perdeu o acesso depois de ter a conta recriada (ADR 0004): excluir de vez a conta antiga no login, só depois de confirmar quem controla o e-mail. Quem saiu da equipe deve ser removido dela.

- [x] Escrever o guia e conferir os comandos contra `producao-local.md` e o compose.
- [x] Commit: `docs(fase 3): guia da publicação na VPS`.
- [x] Revisor; `pnpm gates`; PR `chore(fase 3): prepara a publicação na VPS`, com a linha de acessibilidade em `pendencias.md`; merge.

### Tarefa 4: primeiro deploy (usuário, com o guia)

- [x] Seguir os passos 3 a 8 do guia, um de cada vez, colando a saída **sem segredos** (nunca o conteúdo do `.env`).
- [x] Antes do primeiro `up`, a sessão confere o DNS (inclusive o AAAA já sumido dos resolvedores). Conferido depois, pelo Deploy.

### Tarefa 5: provar no ar

- [x] `conferir-publico.mjs` contra o domínio real: tudo `OK`.
- [x] Roteiro com duas contas (usuário): login, convite, reserva, bloqueio, histórico, troca de conta, uma conta não convidada recusada.
- [x] Continua logado depois de: `down` e `up`; `up -d --force-recreate auth` com o app aberto; `sudo reboot` (tudo volta sozinho).
- [x] `logs auth` mostra o IP público de quem entrou. Se vier um `172.x`, parar: o limite por IP seria um só para todos.
- [x] Contar quantas requisições o board faz por minuto numa aba e dizer quantas abas cabem atrás do mesmo IP nas 300 por minuto; se for pouco para a equipe, ajustar `RATE_LIMIT_PER_MINUTE` no `.env`.
- [x] Atualizar a história, os índices e a spec com o resultado. PR `docs(fase 3): registra a publicação`.
