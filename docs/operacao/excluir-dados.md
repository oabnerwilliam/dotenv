# Atender um pedido de exclusão de dados

A [política de privacidade](../../apps/web/src/pages/public/PrivacyPage.tsx) promete: a pessoa pede por e-mail e, em **até 15 dias**, o nome, o e-mail e a foto dela são apagados. O histórico da equipe continua, sem identificar a pessoa. Não há botão no app; este é o passo a passo.

A conta é **anonimizada**, e não apagada: reservas, bloqueios e histórico apontam para ela.

Os comandos usam o `dc` de [vps.md](vps.md). Troque `pessoa@acme.example` pelo e-mail da pessoa, **em minúsculas**.

## 1. Conferir quem pede

O pedido precisa vir do próprio e-mail da conta. Na dúvida, responda para esse e-mail e espere a confirmação.

## 2. Tirar a pessoa da equipe, pelo app

Se ela está numa equipe:

1. Encerre as reservas e os bloqueios abertos dela.
2. Se for o **último admin**, promova outra pessoa antes (o app recusa a remoção). Se for a única pessoa da equipe, ela sai sozinha, pela página **Equipe**.
3. Remova-a em **Equipe** → **Membros**.

## 3. Nome escrito nos campos Dev e QA

Faça **antes** do passo 4, que apaga o nome. Veja o nome e onde ele aparece como texto:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
SELECT name FROM public.users WHERE email = :'email';

SELECT t.name AS equipe, e.name AS ambiente, e.dev_name, e.qa_name, e.dev_detected
FROM public.users u
JOIN public.environments e ON u.name IN (e.dev_name, e.qa_name, e.dev_detected)
JOIN public.projects p ON p.id = e.project_id
JOIN public.teams t ON t.id = p.team_id
WHERE u.email = :'email';

SELECT ev.occurred_at, ev.type, ev.data
FROM public.users u
JOIN public.events ev ON ev.data::text LIKE '%' || to_json(u.name)::text || '%'
WHERE u.email = :'email';
SQL
```

**Confira a equipe de cada linha:** pode ser outra pessoa com o mesmo nome. Se forem todas dela, troque:

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
BEGIN;
UPDATE public.environments e SET dev_name = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.dev_name = u.name;
UPDATE public.environments e SET qa_name = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.qa_name = u.name;
UPDATE public.environments e SET dev_detected = 'Pessoa removida' FROM public.users u WHERE u.email = :'email' AND e.dev_detected = u.name;
UPDATE public.events ev SET data = replace(ev.data::text, to_json(u.name)::text, '"Pessoa removida"')::jsonb
FROM public.users u
WHERE u.email = :'email' AND ev.data::text LIKE '%' || to_json(u.name)::text || '%';
COMMIT;
SQL
```

Se houver homônimos, edite só as linhas certas, pelo app. Anotações de reserva e descrições de bloqueio são texto livre: se a pessoa apontar uma, ajuste.

## 4. Apagar os dados da conta

```sh
dc exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email='pessoa@acme.example' <<'SQL'
BEGIN;
CREATE TEMP TABLE alvo ON COMMIT DROP AS SELECT id FROM public.users WHERE email = :'email';
CREATE TEMP TABLE alvo_login ON COMMIT DROP AS SELECT id FROM auth.users WHERE lower(email) = :'email';
SELECT (SELECT count(*) FROM alvo) AS pessoas, (SELECT count(*) FROM alvo_login) AS logins;

-- Quem ainda está numa equipe não é apagado: volte ao passo 2.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.memberships m JOIN alvo a ON a.id = m.user_id) THEN
    RAISE EXCEPTION 'A pessoa ainda está numa equipe. Remova-a pelo app antes (passo 2).';
  END IF;
END $$;

DELETE FROM public.invites WHERE email = :'email';
DELETE FROM public.join_requests WHERE user_id IN (SELECT id FROM alvo);
UPDATE public.users
SET name = 'Pessoa removida', email = 'removido-' || id || '@invalid', avatar_url = NULL, supabase_id = gen_random_uuid()
WHERE id IN (SELECT id FROM alvo);

DELETE FROM auth.audit_log_entries
WHERE payload->>'actor_username' = :'email' OR payload->>'actor_id' IN (SELECT id::text FROM alvo_login);
DELETE FROM auth.flow_state WHERE user_id IN (SELECT id FROM alvo_login);
-- Leva junto as identidades e as sessões.
DELETE FROM auth.users WHERE id IN (SELECT id FROM alvo_login);
COMMIT;
SQL
```

A primeira resposta diz quantas contas foram achadas. **`0` e `0` quer dizer e-mail errado** (ou pedido já atendido).

Quem entrou com o Google mas nunca participou de uma equipe pode ter só o login (`pessoas` = 0, `logins` = 1): está certo.

## 5. Responder e anotar

- Responda que os dados foram apagados e que as cópias de segurança expiram em até **9 semanas** ([backup.md](backup.md)).
- Anote o e-mail e a data **fora do repositório** (no gerenciador de senhas, por exemplo). **Depois de restaurar um backup**, repita as exclusões feitas desde a data dele. Apague a anotação quando tiver mais de 9 semanas.
