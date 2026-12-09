-- Turmas cujas vagas são preenchidas por sorteio. Equipes (Equipe Triathlon,
-- Equipe Natação, Pré equipe) não entram por sorteio: somem da aba Sorteios.
-- Checkbox "Vagas preenchidas por sorteio" no formulário da turma.
-- Run this in the Supabase SQL editor (depois de sorteios.sql).

alter table public.turmas add column if not exists sorteio_vagas boolean not null default true;

update public.turmas set sorteio_vagas = false
 where trim(nome) in ('Equipe Triathlon', 'Equipe Natação', 'Pré equipe');
