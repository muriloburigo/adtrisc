-- Resumo anual do atleta (ação de fim de ano): uma linha por atleta e ano.
-- O resumo é montado na hora (presenças, avaliações, provas, histórico); aqui
-- ficam o recado opcional do treinador e o link público do RESULTADO
-- (/resumo/<token>, sem login) que vai para os pais pelo WhatsApp. A tela de
-- gerar (/alunos/<id>/resumo) é só da equipe.
-- Run this in the Supabase SQL editor — após schema_v2.sql.
--
-- Leitura e escrita só pelo servidor (service role), depois de o servidor
-- conferir com RLS que o usuário enxerga o atleta. Nenhuma policy: anon e
-- authenticated não leem a tabela direto (o token é o segredo do link).

create table if not exists public.resumos_anuais (
  id                uuid primary key default gen_random_uuid(),
  aluno_id          uuid not null references public.alunos(id) on delete cascade,
  ano               int  not null check (ano between 2020 and 2100),
  -- null = link desativado (nunca gerado ou revogado). Revogar e gerar de novo troca o token.
  token             uuid unique,
  mensagem          text,
  mensagem_autor    text,
  criado_por        uuid references public.profiles(id) on delete set null,
  link_gerado_em    timestamptz,
  ultima_visita_em  timestamptz,
  visitas           int not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (aluno_id, ano)
);

alter table public.resumos_anuais enable row level security;
