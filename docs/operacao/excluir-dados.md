# Atender um pedido de exclusão de dados

A [política de privacidade](../../apps/web/src/pages/public/PrivacyPage.tsx) promete: a pessoa pede por e-mail e, em **até 15 dias**, o nome, o e-mail e a foto dela são apagados. O histórico da equipe continua, sem identificar a pessoa. Não há botão no app; este é o passo a passo.

A conta é **anonimizada**, e não apagada: reservas, bloqueios e histórico apontam para ela.

Os comandos usam o `dc` de [vps.md](vps.md). Troque `pessoa@acme.example` pelo e-mail da pessoa, **em minúsculas**.

## 1. Conferir quem pede

O pedido precisa vir do próprio e-mail da conta. Na dúvida, responda para esse e-mail e espere a confirmação.

## 2. Tirar a pessoa da equipe

Veja a equipe em que ela está **agora**. Se a consulta não trouxer nada, siga para o passo 3: ela pode ter passado por uma equipe antes.

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
SELECT t.name AS equipe, t.slug, m.role,
  (SELECT count(*) FROM public.memberships x WHERE x.team_id = t.id) AS membros,
  (SELECT count(*) FROM public.connections c WHERE c.team_id = t.id) AS conexoes
FROM public.users u
JOIN public.memberships m ON m.user_id = u.id
JOIN public.teams t ON t.id = m.team_id
WHERE u.email = :'email';
SQL
```

Quem tira é a própria pessoa ou um admin da equipe **dela** (o app não mexe em outra equipe). Se a equipe não é a sua, peça a ela que faça o abaixo, ou a um admin dela:

1. Encerrar as reservas e os bloqueios abertos.
2. Se for o **último admin** e houver mais gente, promover outra pessoa (o app recusa a saída).
3. Se for a **única pessoa** da equipe, **antes de sair**, remover as conexões (desligando-as dos projetos primeiro). Uma equipe vazia continua lendo os repositórios e tarefas com o token guardado, e ninguém mais consegue removê-lo pelo app.
4. Sair (**Equipe** → **Sair da equipe**) ou ser removida em **Equipe** → **Membros**.

**Se ninguém puder fazer isso** e o prazo estiver acabando, encerre o vínculo no banco. Se sobrarem membros sem nenhum admin, o mais antigo vira admin: avise-o para liberar as reservas abertas (ficam em nome de `Pessoa removida`) e trocar os tokens das conexões que eram dela. Se a equipe ficar vazia, as conexões, os convites e os pedidos pendentes também se vão:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
BEGIN;
CREATE TEMP TABLE equipe_dela ON COMMIT DROP AS
  SELECT m.team_id FROM public.memberships m JOIN public.users u ON u.id = m.user_id WHERE u.email = :'email';
DELETE FROM public.memberships WHERE user_id IN (SELECT id FROM public.users WHERE email = :'email');
-- A equipe nunca fica com gente e sem admin, como no app.
UPDATE public.memberships SET role = 'admin' WHERE id IN (
  SELECT DISTINCT ON (m.team_id) m.id FROM public.memberships m
  WHERE m.team_id IN (SELECT team_id FROM equipe_dela)
    AND NOT EXISTS (SELECT 1 FROM public.memberships a WHERE a.team_id = m.team_id AND a.role = 'admin')
  ORDER BY m.team_id, m.created_at);
-- Daqui para baixo, só a equipe que ficou vazia.
DELETE FROM equipe_dela e WHERE EXISTS (SELECT 1 FROM public.memberships m WHERE m.team_id = e.team_id);
UPDATE public.teams SET discoverable = false WHERE id IN (SELECT team_id FROM equipe_dela);
UPDATE public.projects SET code_connection_id = NULL, tracker_connection_id = NULL WHERE team_id IN (SELECT team_id FROM equipe_dela);
DELETE FROM public.connections WHERE team_id IN (SELECT team_id FROM equipe_dela);
UPDATE public.invites SET status = 'canceled' WHERE status = 'pending' AND team_id IN (SELECT team_id FROM equipe_dela);
UPDATE public.join_requests SET status = 'canceled', decided_at = now() WHERE status = 'pending' AND team_id IN (SELECT team_id FROM equipe_dela);
COMMIT;
SQL
```

## 3. Nome escrito nos campos Dev e QA

Faça **antes** do passo 4, que apaga o nome: depois não há como procurar. Primeiro, liste **todas** as equipes por onde a pessoa passou ou em que o nome aparece:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
WITH pessoa AS (SELECT id, name FROM public.users WHERE email = :'email'),
ambientes AS (
  SELECT a.id, p.team_id FROM public.environments a JOIN public.projects p ON p.id = a.project_id
)
SELECT DISTINCT t.name AS equipe, t.slug
FROM (
  SELECT a.team_id FROM public.events ev JOIN ambientes a ON a.id = ev.environment_id, pessoa u
  WHERE ev.actor_id = u.id OR position(to_json(u.name)::text IN ev.data::text) > 0
  UNION
  SELECT a.team_id FROM public.reservations r JOIN ambientes a ON a.id = r.environment_id, pessoa u
  WHERE u.id IN (r.user_id, r.ended_by_id)
  UNION
  SELECT a.team_id FROM public.blocks b JOIN ambientes a ON a.id = b.environment_id, pessoa u
  WHERE u.id IN (b.user_id, b.ended_by_id)
  UNION
  SELECT p.team_id FROM public.environments e JOIN public.projects p ON p.id = e.project_id, pessoa u
  WHERE u.name IN (e.dev_name, e.qa_name, e.dev_detected)
) achadas
JOIN public.teams t ON t.id = achadas.team_id;
SQL
```

Sem nenhuma linha, vá para o passo 4. Senão, faça o que segue **uma vez para cada equipe**, trocando `slug-da-equipe` pelo `slug`. Veja onde o nome aparece como texto nela:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' -v equipe='slug-da-equipe' <<'SQL'
SELECT name FROM public.users WHERE email = :'email';

-- Traz também quem só repete o primeiro nome, para conferir à mão.
SELECT e.name AS ambiente, e.dev_name, e.qa_name, e.dev_detected
FROM public.users u
JOIN public.environments e ON position(lower(split_part(u.name, ' ', 1)) IN lower(concat_ws(' ', e.dev_name, e.qa_name, e.dev_detected))) > 0
JOIN public.projects p ON p.id = e.project_id
JOIN public.teams t ON t.id = p.team_id
WHERE u.email = :'email' AND t.slug = :'equipe';

SELECT ev.occurred_at, ev.type, ev.data
FROM public.users u
JOIN public.events ev ON position(to_json(u.name)::text IN ev.data::text) > 0
JOIN public.projects p ON p.id = ev.project_id
JOIN public.teams t ON t.id = p.team_id
WHERE u.email = :'email' AND t.slug = :'equipe';
SQL
```

Se as linhas forem mesmo dela (e não de um homônimo), troque. Só a equipe informada muda, e só onde o nome é **idêntico**:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' -v equipe='slug-da-equipe' <<'SQL'
BEGIN;
CREATE TEMP TABLE projetos ON COMMIT DROP AS
  SELECT p.id FROM public.projects p JOIN public.teams t ON t.id = p.team_id WHERE t.slug = :'equipe';
UPDATE public.environments e SET dev_name = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.dev_name = u.name AND e.project_id IN (SELECT id FROM projetos);
UPDATE public.environments e SET qa_name = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.qa_name = u.name AND e.project_id IN (SELECT id FROM projetos);
UPDATE public.environments e SET dev_detected = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.dev_detected = u.name AND e.project_id IN (SELECT id FROM projetos);
UPDATE public.events ev SET data = replace(ev.data::text, to_json(u.name)::text, '"Pessoa removida"')::jsonb
FROM public.users u
WHERE u.email = :'email' AND position(to_json(u.name)::text IN ev.data::text) > 0 AND ev.project_id IN (SELECT id FROM projetos);
COMMIT;
SQL
```

Um nome escrito de outro jeito (só o primeiro, apelido) se ajusta pelo app, no ambiente; o mesmo vale para anotações de reserva e descrições de bloqueio que a pessoa apontar.

## 4. Apagar os dados da conta

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
BEGIN;
CREATE TEMP TABLE alvo ON COMMIT DROP AS SELECT id, supabase_id FROM public.users WHERE email = :'email';
-- O login é achado pelo e-mail **e** pela ligação: quem trocou o e-mail no Google pode ter o antigo lá.
CREATE TEMP TABLE alvo_login ON COMMIT DROP AS
  SELECT id, lower(email) AS email FROM auth.users
  WHERE lower(email) = :'email' OR id IN (SELECT supabase_id FROM alvo);
SELECT (SELECT count(*) FROM alvo) AS pessoas, (SELECT count(*) FROM alvo_login) AS logins;

-- Quem ainda está numa equipe não é apagado: volte ao passo 2.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.memberships m JOIN alvo a ON a.id = m.user_id) THEN
    RAISE EXCEPTION 'A pessoa ainda está numa equipe. Remova-a pelo app antes (passo 2).';
  END IF;
END $$;

DELETE FROM public.invites WHERE email = :'email' OR email IN (SELECT email FROM alvo_login);
DELETE FROM public.join_requests WHERE user_id IN (SELECT id FROM alvo);
UPDATE public.users
SET name = 'Pessoa removida', email = 'removido-' || id || '@invalid', avatar_url = NULL, supabase_id = gen_random_uuid()
WHERE id IN (SELECT id FROM alvo);

DELETE FROM auth.audit_log_entries
WHERE payload->>'actor_username' = :'email'
  OR payload->>'actor_username' IN (SELECT email FROM alvo_login)
  OR payload->>'actor_id' IN (SELECT id::text FROM alvo_login);
DELETE FROM auth.flow_state WHERE user_id IN (SELECT id FROM alvo_login);
-- Leva junto as identidades e as sessões.
DELETE FROM auth.users WHERE id IN (SELECT id FROM alvo_login);
COMMIT;
SQL
```

A primeira resposta diz quantas contas foram achadas. **`0` e `0` quer dizer e-mail errado** (ou pedido já atendido). Quem entrou com o Google mas nunca participou de uma equipe pode ter só o login (`pessoas` = 0): está certo.

**Se a pessoa já usou outro e-mail no app**, pode haver um registro antigo com ele: pergunte e repita o passo 4 com esse e-mail.

## 5. Responder e anotar

- Responda que os dados foram apagados e que as cópias de segurança expiram em até **9 semanas** ([backup.md](backup.md)).
- Anote o e-mail e a data **fora do repositório** (no gerenciador de senhas, por exemplo). **Depois de restaurar um backup**, repita as exclusões feitas desde a data dele. Apague a anotação quando tiver mais de 9 semanas.
