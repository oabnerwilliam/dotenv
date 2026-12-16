# ADR 0012 — Backup do banco cifrado com chave pública e enviado para fora da VPS

**Estado:** aceita (fase 3, história 06) · **Data:** 2026-12-15 · **Spec:** [infra em VPS](../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" item 9

## Contexto

O banco da VPS (um volume do Docker) guarda tudo: o schema `public` do app e o `auth` do login, que tem as contas. Sem cópia fora do servidor, um disco perdido ou um `down -v` por engano apaga o produto. O repositório é público, mas o dump **não pode** ser: tem e-mails, e os tokens das conexões (cifrados com a `CONNECTION_ENCRYPTION_KEY`, guardada à parte).

## Decisões

1. **Um dump lógico por dia** (`pg_dump -Fc`, do banco `postgres` inteiro), feito dentro do contêiner `db`. Dura pouco, restaura com `pg_restore` e não depende da versão do sistema da VPS. Perde-se, no pior caso, até um dia de dados.
2. **Cifrado antes de sair, com a chave pública do `age`.** A VPS só guarda a chave **pública**: quem invadir o servidor ou o balde consegue cifrar, não ler. A chave privada fica com o dono, no mesmo lugar seguro do `.env`. O dump passa direto do `pg_dump` para o `age` por um pipe: sem cifra, ele nunca toca o disco. O domingo da cópia semanal é o do fuso do servidor, o mesmo do timer.
3. **Armazenamento de objetos** (Backblaze B2 ou Cloudflare R2, a escolha do usuário em 2026-12-15), enviado com o `rclone`. Não depende de nenhum computador do dono estar ligado.
4. **Retenção por idade, feita pelo próprio script:** 14 dias de dumps diários e 8 semanas de dumps de domingo (copiados dentro do balde). A limpeza só roda depois de conferir que o dump novo apareceu lá, e uma limpeza que falha só avisa no journal: o backup já está no balde.
5. **Um script no `root`, fora do repositório, agendado por um timer do systemd.** É o mesmo modelo do `dotenv-deploy` ([ADR 0011](0011-deploy-por-botao.md)): instalado à mão, um merge não o altera. O timer tem `Persistent=true`: uma VPS desligada na hora do backup roda-o ao voltar. Um aviso externo opcional (`BACKUP_PING_URL`) denuncia o dia em que o backup não rodou.
6. **A restauração é parte da entrega.** O `pnpm smoke:stack` faz o ciclo inteiro (dump, apagar tudo, banco novo, restaurar, subir, conferir) e o guia traz o mesmo passo a passo, para ensaiar a cada trimestre.

## O que o dump não leva

- **Os papéis do Postgres.** O `supabase_auth_admin` é do servidor, não do banco: nasce no `01-auth.sql`, na criação de um banco vazio. A restauração **sempre começa num banco recém-criado pelo compose**.
- **O `.env`.** Guardado à parte (gerenciador de senhas), junto da chave privada do `age`. Sem a `CONNECTION_ENCRYPTION_KEY`, a restauração devolve as conexões inutilizadas; sem a `GOTRUE_JWT_KEYS`, todas as sessões caem e a chave de serviço deixa de valer.
- Os certificados do Caddy (nascem de novo, com o limite do Let's Encrypt em mente).

## Alternativas descartadas

- **Container de backup no compose:** ficaria no repositório e o CI o testaria, mas é uma imagem a mais para manter, e precisaria de acesso à internet e ao banco ao mesmo tempo (a rede `dados` não tem saída). O ciclo de dump e restauração é testado no CI de qualquer jeito, pelo `smoke:stack`.
- **Os dumps no computador do dono:** a VPS não alcança o PC; seria o PC a buscar, e só com ele ligado.
- **Chave `age` ou senha guardada na VPS:** invadida a VPS, os backups antigos abririam junto.
- **Backup físico (`pg_basebackup`, WAL):** recuperação até o último minuto, mas muito mais para operar e entender. Um dia de perda é aceitável hoje.
- **Sem cifra, confiando só no acesso ao balde:** uma chave vazada do balde exporia e-mails e dados do app.

## Consequências

- **Quem tem a chave de acesso ao balde, guardada na VPS, também consegue apagar os backups.** Mitigar no provedor: no B2, o Object Lock com retenção padrão (manter as versões escondidas por 7 dias só cobre um apagamento por engano, porque a chave pode apagar versões de vez); ou uma chave sem permissão de apagar, com a retenção feita por uma regra de ciclo de vida do próprio balde (o script tolera a limpeza negada).
- Perder a chave privada do `age` torna **todos** os backups ilegíveis. Trocá-la é gerar outro par e mudar `AGE_RECIPIENTE`; os dumps já feitos continuam pedindo a chave antiga até saírem da retenção.
- Mudar o script ou as unidades exige reinstalá-los na VPS.
- O backup só prova que existe um arquivo; **quem prova que serve é o ensaio de restauração**, que o guia manda repetir.
