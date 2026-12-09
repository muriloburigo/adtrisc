-- Sorteio de vagas por turma, auditável.
--
-- Fluxo: quem pode (admin ou treinador titular/auxiliar da turma) CONGELA a
-- lista de candidatos e AGENDA o sorteio para uma rodada futura do drand
-- (beacon público de aleatoriedade, quicknet). No horário, o sistema busca o
-- número publicado, deriva a semente e embaralha — qualquer pessoa refaz a
-- conta na página pública /sorteios/<id>. Depois do sorteio, a entrada na
-- turma é MANUAL (card "Entradas pendentes" da turma), e desistências chamam o
-- próximo do ranking (fila fixa), também manualmente.
--
-- Imutabilidade: os campos congelados de um sorteio não mudam; um sorteio
-- executado ou cancelado não muda mais; participantes e eventos não são
-- apagados nem reescritos. Gatilhos valem também para a service role.
--
-- Run this in the Supabase SQL editor. Precisa de coach_has_turma()
-- (turma_access_scoping.sql) e get_my_role() (schema_v2.sql).

-- ── Candidatos: protocolo público, vínculo com o atleta, novos status ─────────

create sequence if not exists public.candidatos_protocolo_seq;

alter table public.candidatos add column if not exists protocolo integer;
alter table public.candidatos add column if not exists aluno_id uuid references public.alunos(id) on delete set null;

-- Numera os candidatos que já existem em ordem de inscrição.
with ordem as (
  select id, row_number() over (order by created_at, id) as n
  from public.candidatos where protocolo is null
)
update public.candidatos c
   set protocolo = (select coalesce(max(protocolo), 0) from public.candidatos) + o.n
  from ordem o where o.id = c.id;

select setval('public.candidatos_protocolo_seq',
              greatest((select coalesce(max(protocolo), 0) from public.candidatos), 1),
              (select count(*) > 0 from public.candidatos));

alter table public.candidatos alter column protocolo set default nextval('public.candidatos_protocolo_seq');
alter table public.candidatos alter column protocolo set not null;
alter sequence public.candidatos_protocolo_seq owned by public.candidatos.protocolo;
create unique index if not exists candidatos_protocolo_key on public.candidatos (protocolo);

-- pendente     = aguardando sorteio
-- sorteado     = sorteado (ou chamado da fila), aguardando entrada na turma
-- nao_sorteado = lista de espera (posição no ranking do sorteio)
-- convertido   = entrou na turma (aluno_id aponta o atleta)
-- desistente / expirado = foi sorteado ou chamado e não entrou
alter table public.candidatos drop constraint if exists candidatos_status_check;
alter table public.candidatos add constraint candidatos_status_check
  check (status in ('pendente', 'sorteado', 'nao_sorteado', 'convertido', 'desistente', 'expirado'));

-- ── Sorteios ──────────────────────────────────────────────────────────────────

create table if not exists public.sorteios (
  id                  uuid primary key default gen_random_uuid(),
  turma_id            uuid not null references public.turmas(id) on delete restrict,
  turma_nome          text not null,                 -- como estava no dia (a turma pode ser renomeada)
  status              text not null default 'agendado'
                      check (status in ('agendado', 'executado', 'cancelado')),

  -- Congelado no agendamento
  vagas               integer not null check (vagas >= 0),
  vagas_calculadas    integer not null,
  justificativa_vagas text check (justificativa_vagas is null or char_length(justificativa_vagas) <= 500),
  prazo_dias          integer not null default 7 check (prazo_dias between 1 and 60),
  agendado_para       timestamptz not null,
  drand_chain         text not null,
  drand_round         bigint not null,
  lista_canonica      text not null,                 -- texto exato que gerou o hash
  lista_hash          text not null,                 -- SHA-256 (hex) da lista_canonica
  algoritmo           text not null default 'adtrisc-sorteio-v1',
  criado_por          uuid references public.profiles(id) on delete set null,
  criado_por_nome     text,
  criado_em           timestamptz not null default now(),

  -- Preenchido na execução
  drand_randomness    text,
  drand_signature     text,
  semente             text,
  executado_em        timestamptz,
  executado_por       uuid references public.profiles(id) on delete set null,

  -- Cancelamento (só antes de executar)
  cancelado_em        timestamptz,
  cancelado_por       uuid references public.profiles(id) on delete set null,
  cancelado_por_nome  text,
  motivo_cancelamento text check (motivo_cancelamento is null or char_length(motivo_cancelamento) <= 500)
);

-- No máximo um sorteio agendado por turma.
create unique index if not exists sorteios_um_agendado_por_turma
  on public.sorteios (turma_id) where status = 'agendado';
create index if not exists sorteios_turma_idx on public.sorteios (turma_id, criado_em desc);

create table if not exists public.sorteio_participantes (
  sorteio_id       uuid not null references public.sorteios(id) on delete restrict,
  candidato_id     uuid not null references public.candidatos(id) on delete restrict,
  protocolo        integer not null,
  iniciais         text not null,
  ordem_inscricao  integer not null,                 -- 1..n por data de inscrição (inclui excluídos)
  excluido         boolean not null default false,
  motivo_exclusao  text check (motivo_exclusao is null or motivo_exclusao in
                     ('idade_fora_da_faixa', 'inscricao_duplicada', 'ja_matriculado', 'desistiu_antes', 'dados_invalidos', 'outro')),
  detalhe_exclusao text check (detalhe_exclusao is null or char_length(detalhe_exclusao) <= 500), -- interno, não público
  posicao          integer,                          -- posição no ranking (1 = primeiro sorteado)
  resultado        text check (resultado is null or resultado in ('sorteado', 'espera')),
  prazo_em         timestamptz,                      -- prazo para entrar (sorteados)
  primary key (sorteio_id, candidato_id)
);
create index if not exists sorteio_participantes_candidato_idx on public.sorteio_participantes (candidato_id);

-- Linha do tempo depois do sorteio: chamadas da fila, entradas, desistências.
create table if not exists public.sorteio_eventos (
  id            uuid primary key default gen_random_uuid(),
  sorteio_id    uuid not null references public.sorteios(id) on delete restrict,
  candidato_id  uuid not null references public.candidatos(id) on delete restrict,
  tipo          text not null check (tipo in ('chamado', 'entrou', 'desistiu', 'expirou')),
  prazo_em      timestamptz,                         -- em 'chamado'
  aluno_id      uuid references public.alunos(id) on delete set null, -- em 'entrou'
  detalhe       text check (detalhe is null or char_length(detalhe) <= 500), -- interno
  criado_por    uuid references public.profiles(id) on delete set null,
  criado_por_nome text,
  criado_em     timestamptz not null default now()
);
create index if not exists sorteio_eventos_sorteio_idx on public.sorteio_eventos (sorteio_id, criado_em);

-- ── Imutabilidade (vale também para a service role) ───────────────────────────

create or replace function public.sorteios_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Sorteios não podem ser apagados.';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'agendado' or new.semente is not null or new.executado_em is not null then
      raise exception 'Sorteio novo começa agendado.';
    end if;
    return new;
  end if;
  if old.status <> 'agendado' then
    raise exception 'Sorteio % já está %; não pode mais ser alterado.', old.id, old.status;
  end if;
  if (new.turma_id, new.turma_nome, new.vagas, new.vagas_calculadas, new.justificativa_vagas, new.prazo_dias,
      new.agendado_para, new.drand_chain, new.drand_round, new.lista_canonica, new.lista_hash, new.algoritmo,
      new.criado_por, new.criado_em)
     is distinct from
     (old.turma_id, old.turma_nome, old.vagas, old.vagas_calculadas, old.justificativa_vagas, old.prazo_dias,
      old.agendado_para, old.drand_chain, old.drand_round, old.lista_canonica, old.lista_hash, old.algoritmo,
      old.criado_por, old.criado_em) then
    raise exception 'Os dados congelados do sorteio não podem ser alterados.';
  end if;
  if new.status = 'executado' and coalesce(current_setting('adtrisc.executando_sorteio', true), '') <> 'sim' then
    raise exception 'O sorteio só é realizado pela função executar_sorteio.';
  end if;
  if new.status = 'executado' and (new.semente is null or new.drand_randomness is null or new.executado_em is null) then
    raise exception 'Execução sem semente.';
  end if;
  if new.status = 'cancelado' and (new.motivo_cancelamento is null or new.cancelado_em is null) then
    raise exception 'Cancelamento exige motivo.';
  end if;
  -- Depois do horário o número do drand já pode ser público: cancelar viraria "escolher o resultado".
  if new.status = 'cancelado' and now() >= old.agendado_para then
    raise exception 'O horário do sorteio já passou; ele não pode mais ser cancelado.';
  end if;
  return new;
end $$;

drop trigger if exists sorteios_guard on public.sorteios;
create trigger sorteios_guard before insert or update or delete on public.sorteios
  for each row execute function public.sorteios_guard();

create or replace function public.sorteio_participantes_guard() returns trigger
language plpgsql as $$
declare st text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Participantes de sorteio não podem ser apagados.';
  end if;
  select status into st from public.sorteios where id = coalesce(new.sorteio_id, old.sorteio_id);
  if tg_op = 'INSERT' then
    if st <> 'agendado' then raise exception 'Sorteio já fechado.'; end if;
    if new.posicao is not null or new.resultado is not null then raise exception 'Resultado só na execução.'; end if;
    return new;
  end if;
  -- UPDATE: só a execução (executar_sorteio) grava posição/resultado/prazo, uma única vez.
  if coalesce(current_setting('adtrisc.executando_sorteio', true), '') <> 'sim' then
    raise exception 'O resultado só é gravado pela execução do sorteio.';
  end if;
  if st <> 'agendado' or old.posicao is not null or old.resultado is not null then
    raise exception 'Resultado do sorteio não pode ser alterado.';
  end if;
  if (new.sorteio_id, new.candidato_id, new.protocolo, new.iniciais, new.ordem_inscricao, new.excluido,
      new.motivo_exclusao, new.detalhe_exclusao)
     is distinct from
     (old.sorteio_id, old.candidato_id, old.protocolo, old.iniciais, old.ordem_inscricao, old.excluido,
      old.motivo_exclusao, old.detalhe_exclusao) then
    raise exception 'A lista congelada não pode ser alterada.';
  end if;
  return new;
end $$;

drop trigger if exists sorteio_participantes_guard on public.sorteio_participantes;
create trigger sorteio_participantes_guard before insert or update or delete on public.sorteio_participantes
  for each row execute function public.sorteio_participantes_guard();

create or replace function public.sorteio_eventos_guard() returns trigger
language plpgsql as $$
begin
  raise exception 'Eventos de sorteio não podem ser alterados nem apagados.';
end $$;

drop trigger if exists sorteio_eventos_guard on public.sorteio_eventos;
create trigger sorteio_eventos_guard before update or delete on public.sorteio_eventos
  for each row execute function public.sorteio_eventos_guard();

-- ── Execução atômica ──────────────────────────────────────────────────────────
-- Chamada pela server action depois de buscar o drand e calcular a ordem.
-- Trava o sorteio, confere que ainda está agendado e grava tudo de uma vez
-- (sorteio, ranking e status dos candidatos). Idempotente: se outra execução
-- chegou antes, não faz nada e devolve false.
create or replace function public.executar_sorteio(
  p_sorteio_id uuid,
  p_randomness text,
  p_signature  text,
  p_semente    text,
  p_ordem      uuid[],      -- candidato_ids na ordem sorteada (só os que concorrem)
  p_executor   uuid
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  s public.sorteios%rowtype;
  n_concorrem integer;
  i integer;
  prazo timestamptz;
begin
  select * into s from public.sorteios where id = p_sorteio_id for update;
  if not found or s.status <> 'agendado' then return false; end if;

  select count(*) into n_concorrem from public.sorteio_participantes
   where sorteio_id = p_sorteio_id and not excluido;
  if coalesce(array_length(p_ordem, 1), 0) <> n_concorrem
     or exists (select 1 from unnest(p_ordem) c
                where not exists (select 1 from public.sorteio_participantes p
                                  where p.sorteio_id = p_sorteio_id and p.candidato_id = c and not p.excluido))
     or (select count(distinct c) from unnest(p_ordem) c) <> n_concorrem then
    raise exception 'Ordem sorteada não corresponde à lista congelada.';
  end if;

  perform set_config('adtrisc.executando_sorteio', 'sim', true); -- libera os gatilhos só nesta transação
  prazo := now() + make_interval(days => s.prazo_dias);
  for i in 1 .. n_concorrem loop
    update public.sorteio_participantes
       set posicao = i,
           resultado = case when i <= s.vagas then 'sorteado' else 'espera' end,
           prazo_em = case when i <= s.vagas then prazo else null end
     where sorteio_id = p_sorteio_id and candidato_id = p_ordem[i];
    update public.candidatos
       set status = case when i <= s.vagas then 'sorteado' else 'nao_sorteado' end,
           updated_at = now()
     where id = p_ordem[i];
  end loop;

  update public.sorteios
     set status = 'executado', drand_randomness = p_randomness, drand_signature = p_signature,
         semente = p_semente, executado_em = now(), executado_por = p_executor
   where id = p_sorteio_id;
  perform set_config('adtrisc.executando_sorteio', '', true);
  return true;
end $$;

revoke all on function public.executar_sorteio(uuid, text, text, text, uuid[], uuid) from public, anon, authenticated;

-- ── RLS ───────────────────────────────────────────────────────────────────────
-- Escrita só pelas server actions (service role), que autorizam turma a turma.
-- Leitura pela equipe da turma; a página pública lê pelo servidor, sem nomes.

alter table public.sorteios enable row level security;
alter table public.sorteio_participantes enable row level security;
alter table public.sorteio_eventos enable row level security;

drop policy if exists "sorteios_select" on public.sorteios;
create policy "sorteios_select" on public.sorteios
  for select to authenticated using (public.get_my_role() = 'admin' or public.coach_has_turma(turma_id));

drop policy if exists "sorteio_participantes_select" on public.sorteio_participantes;
create policy "sorteio_participantes_select" on public.sorteio_participantes
  for select to authenticated using (exists (
    select 1 from public.sorteios s where s.id = sorteio_id
      and (public.get_my_role() = 'admin' or public.coach_has_turma(s.turma_id))));

drop policy if exists "sorteio_eventos_select" on public.sorteio_eventos;
create policy "sorteio_eventos_select" on public.sorteio_eventos
  for select to authenticated using (exists (
    select 1 from public.sorteios s where s.id = sorteio_id
      and (public.get_my_role() = 'admin' or public.coach_has_turma(s.turma_id))));

-- ── Candidatos: status, protocolo e vínculo só pelo servidor ──────────────────
-- Sem isto, um treinador (RLS candidatos_update_staff) poderia marcar alguém
-- como "sorteado" pelo navegador e colocá-lo na turma sem sorteio, e qualquer
-- pessoa com a chave anon inseria candidatos já "sorteados". O formulário
-- público grava pela service role, então a política de insert anon sai.

drop policy if exists "candidatos_insert_public" on public.candidatos;

create or replace function public.candidatos_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new; -- service role (server actions) e funções security definer
  end if;
  if tg_op = 'INSERT' then
    raise exception 'Inscrições só pelo formulário.';
  end if;
  if new.status is distinct from old.status
     or new.protocolo is distinct from old.protocolo
     or new.aluno_id is distinct from old.aluno_id then
    raise exception 'Situação, número e atleta da inscrição só mudam pelo fluxo do sorteio.';
  end if;
  if new.turma_id is distinct from old.turma_id and old.status <> 'pendente' then
    raise exception 'Só inscrições aguardando sorteio mudam de turma.';
  end if;
  return new;
end $$;

drop trigger if exists candidatos_guard on public.candidatos;
create trigger candidatos_guard before insert or update on public.candidatos
  for each row execute function public.candidatos_guard();
