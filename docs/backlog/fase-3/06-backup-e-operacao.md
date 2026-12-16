# 06 — Backup, restauração testada e operação

**Estado:** concluída (código no PR #120; no ar e ensaiado em 2026-12-16) · **Branch:** `chore/f3-06-backup-e-operacao` · **Depende de:** 04 (pode andar junto da 05) · **Spec:** [infra em VPS](../../superpowers/specs/2026-12-01-infra-vps-design.md), "Desenho" item 9 e "Anti-objetivos" · **Tela:** nenhuma

Como dono do app, quero um backup do banco agendado e copiado para fora da VPS, com a restauração **testada**, para não perder dados e poder dar a produção como pronta.

## Critérios de aceite

- [x] Um dump diário do banco (`public` do app e `auth` do login) sai da VPS **cifrado** e chega ao balde, com 14 dias de diários e 8 semanas de dumps de domingo.
- [x] A VPS só tem a chave **pública**; nenhuma chave privada, senha do balde ou `.env` no git nem nos logs.
- [x] Um backup que falha (dump vazio, cifra, envio, o dump que não aparece no balde) não apaga nada do balde, não registra sucesso e sai com erro; uma limpeza negada só avisa.
- [x] A restauração num banco novo devolve os dados do app e do login, o dono do schema `auth` e o RLS, e a API sobe contra ele. **Testada no CI** (`pnpm smoke:stack`) e **ensaiada na produção** com um dump real.
- [x] `docs/operacao/backup.md` e `operacao.md` cobrem: subir, atualizar, voltar versão, logs (e a rotação), certificados, segredos, restauração e o lembrete trimestral do ensaio.
- [x] A chave privada do `age` e a `CONNECTION_ENCRYPTION_KEY` estão documentadas como guardadas no mesmo lugar seguro.

## Decisões

Do usuário, em 2026-12-15:
- **Onde:** armazenamento de objetos (Backblaze B2 ou Cloudflare R2).
- **Cifrados** antes de sair da VPS.
- **Diário; guarda 14 dias + 8 semanas;** um script na VPS, instalado à mão como o do deploy.

Da sessão (ajustáveis):
- **Cifra com chave pública (`age`):** a VPS só consegue cifrar; a privada fica com o dono ([ADR 0012](../../adr/0012-backup-cifrado-para-fora-da-vps.md)).
- **`rclone`** para o envio e a retenção por idade; os de domingo são copiados para `semanal/` dentro do balde.
- **Timer do systemd** em vez de cron: `Persistent=true` roda o backup perdido com a VPS desligada, e o log fica no `journalctl`.
- **Aviso de falha silenciosa:** o script grava `ultimo-sucesso`, o guia manda conferir toda semana, e há um aviso externo opcional (`BACKUP_PING_URL`).
- **Dump lógico** (`pg_dump -Fc`), dentro do contêiner `db`, sem parar o app.

## O que a análise mostrou (2026-12-15)

- A **rotação de logs** já está no compose (`json-file`, 10 MB × 5 por serviço), e o `smoke:stack` a confere: só entra no guia.
- A rede `dados` é `internal` (sem saída): um contêiner de backup no compose precisaria das duas redes. Foi o motivo de preferir um script no servidor.
- O `pg_dump` não leva o papel `supabase_auth_admin` (do servidor); o `01-auth.sql` o cria num banco novo. A restauração só funciona **num banco recém-criado pelo compose**, e `pg_restore --clean --if-exists --exit-on-error` passou assim, no CI local, na primeira tentativa.
- **O 409 do aviso do pipeline:** a action `notify-deploy` (repositório `dotenv-actions`) **não tenta de novo no 409**: o `curl --retry 3` só repete timeout, 429 e 5xx. O guia diz o que fazer; o ajuste da action e do trecho que o app mostra foi para `pendencias.md` (muda outro repositório e texto de interface).
- O backup **não guarda o `.env`**: sem a `CONNECTION_ENCRYPTION_KEY`, a restauração devolve as conexões inutilizadas.

## O que a produção mostrou (2026-12-16)

- O **age 1.4** gera por padrão uma chave pós-quântica (`age1pq1…`), que o script recusa: o guia passou a pedir `-pq=false`.
- A regra de 7 dias do B2 **não protege contra quem invadir a VPS**, porque a chave pode apagar versões de vez: o guia e o ADR 0012 foram corrigidos e passaram a citar o Object Lock.
- Primeiro backup enviado e **ensaio da restauração aprovado**: contas, pessoas, equipes e conexões iguais às da produção. Próximo ensaio por volta de 2027-03-16.
- A primeira cópia semanal só sai no domingo, 2026-12-20: conferir `copias/semanal`.

## Fora de escopo

Backup físico/WAL (restaurar ao minuto), container de backup no compose, métricas e alertas além do aviso externo opcional, mudar a action `notify-deploy`, webhooks.

## Plano de implementação

Execução na sessão principal, com TDD, commits pequenos e revisor no fim.

**Objetivo:** um backup diário cifrado fora da VPS, e uma restauração que o CI prova e o usuário ensaia.

**Arquitetura:** `dotenv-backup.sh` (root, instalado à mão) faz `pg_dump | age | rclone`; um timer o agenda. Os comandos de dump e restauração vivem em `backup-comandos.mjs`, que o `smoke:stack` executa e os testes exigem que o script e o guia repitam.

### Restrições

- Repositório **público**: nenhum domínio, IP, chave ou `.env`; a documentação usa `seudominio.example`.
- Nenhuma mudança em `apps/` nem em `packages/`.
- O script nunca imprime dump, chave, conf nem o endereço do aviso.
- O dump sem cifra nunca toca o disco.

### Foco da revisão

1. Dump vazio ou `pg_dump` que falha no meio: não envia nem apaga (tarefa 1).
2. Falha de envio com retenção: nunca apagar o antigo sem ver o novo no balde (tarefa 1).
3. Chave privada colada na conf: recusada e não repetida na tela (tarefa 1).
4. Restauração em banco que não veio do compose (sem o papel do login): o guia manda sempre recomeçar do banco novo (tarefa 3).

### Tarefa 1: script de backup e unidades do systemd

**Arquivos:** `infra/producao/dotenv-backup.sh`, `dotenv-backup.service`, `dotenv-backup.timer` e os testes em `__tests__/`.

- [x] Testes com `docker`, `age`, `rclone` e `curl` falsos: cifra com a chave pública e envia; nada sem cifra no disco nem no tmp; último sucesso; cópia semanal aos domingos; retenção só depois de conferir o envio; falhas (dump, cifra, envio, dump vazio) não apagam nem registram; ping só no sucesso e `/fail` na falha, sem imprimi-lo; configuração incompleta ou chave privada recusadas; trava de outro backup.
- [x] Ver falhar, implementar, ver passar; `shellcheck` sem avisos.
- [x] Commit: `chore(fase 3): cria o script de backup do banco`.

### Tarefa 2: a restauração testada no CI

**Arquivos:** `infra/producao/backup-comandos.mjs`, `scripts/smoke-stack.mjs`.

- [x] Depois da conferência, o `smoke:stack` grava uma conta no login e uma tabela marcada, faz o dump, apaga tudo (com os volumes), sobe o banco novo, restaura como no guia (`cp` e `pg_restore`), sobe o resto e confere os dados, o dono do schema `auth`, o RLS e a conferência inteira contra o banco restaurado.
- [x] Commit: `chore(fase 3): prova a restauração do backup no smoke da montagem`.

### Tarefa 3: guias e decisão

**Arquivos:** `docs/operacao/backup.md`, `docs/operacao/operacao.md`, `docs/adr/0012-backup-cifrado-para-fora-da-vps.md`, `docs/operacao/vps.md`, `docs/operacao/producao-local.md`, `infra/producao/__tests__/guia-backup.test.mjs`.

- [x] Guias, ADR e links entre eles; teste que exige no guia os mesmos comandos do smoke e links e âncoras que existem.
- [x] Commit: `docs(fase 3): documenta o backup, a restauração e a operação`.

### Tarefa 4: 409 do pipeline

- [x] Conferir se a action tenta de novo (não tenta); dizer no guia que o 409 pede nova tentativa; o resto em `pendencias.md`.

### Tarefa 5: portões e entrega

- [x] `pnpm gates --all`; revisor; PR `chore(fase 3): cria o backup e o guia de operação` (#120); merge.

### Tarefa 6: pôr no ar e ensaiar (usuário, com o guia)

Só faz sentido com o app já no ar (04) e com dados. Seguir [backup.md](../../operacao/backup.md), um passo de cada vez, sem colar chave, `.env` nem dump no chat:

- [x] Gerar o par do `age` e guardar a chave privada junto da cópia do `.env`.
- [x] Criar o balde e a chave de acesso (e, no B2, a regra de ciclo de vida que apaga as versões escondidas depois de 7 dias).
- [x] Instalar `age` e `rclone` na VPS, a configuração, o script e o timer; rodar o primeiro backup e ver o arquivo no balde.
- [x] **Ensaiar a restauração** no computador, com o dump real, e comparar as contagens com a produção.
- [x] Anotar o lembrete trimestral do ensaio; ligar o aviso externo, se quiser.
- [x] Marcar a história como concluída e tirar o aviso "sem backup" de `vps.md`; PR `docs(fase 3): registra o backup em produção`.
