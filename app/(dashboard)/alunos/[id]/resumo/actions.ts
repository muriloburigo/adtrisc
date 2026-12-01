'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireStaff } from '@/lib/assert'
import { logAudit } from '@/lib/audit'

// Resumo anual: recado do treinador e o link público que vai para os pais.
// Escreve com o service role, depois de conferir com o cliente RLS que o
// usuário enxerga o atleta (titular, auxiliar ou admin), como portal-actions.

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

async function alunoAcessivel(alunoId: string) {
  const db = (await createClient()) as Db
  const { data } = await db.from('alunos').select('id, nome').eq('id', alunoId).maybeSingle()
  return data as { id: string; nome: string } | null
}

function anoValido(ano: number) {
  return Number.isInteger(ano) && ano >= 2020 && ano <= new Date().getFullYear() + 1
}

const base = () => process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.adtrisc.com.br'

export async function salvarRecadoResumo(alunoId: string, ano: number, texto: string): Promise<{ error?: string }> {
  const actor = await requireStaff()
  if (!anoValido(ano)) return { error: 'Ano inválido.' }
  const aluno = await alunoAcessivel(alunoId)
  if (!aluno) return { error: 'Atleta não encontrado.' }
  const mensagem = texto.trim().slice(0, 1200) || null

  const admin = createAdminClient() as Db
  const { error } = await admin.from('resumos_anuais').upsert(
    { aluno_id: alunoId, ano, mensagem, mensagem_autor: mensagem ? actor.name : null, updated_at: new Date().toISOString() },
    { onConflict: 'aluno_id,ano' },
  )
  if (error) return { error: 'Não foi possível salvar o recado.' }

  await logAudit({
    userId: actor.id, userName: actor.name, action: 'editar', resource: 'atleta',
    resourceId: alunoId, resourceLabel: `Recado do resumo ${ano}: ${aluno.nome}`,
  })
  revalidatePath(`/alunos/${alunoId}/resumo`)
  return {}
}

/** Devolve o link público do resumo; cria se ainda não existe (o mesmo link serve para todos os envios). */
export async function gerarLinkResumo(alunoId: string, ano: number): Promise<{ error?: string; url?: string }> {
  const actor = await requireStaff()
  if (!anoValido(ano)) return { error: 'Ano inválido.' }
  const aluno = await alunoAcessivel(alunoId)
  if (!aluno) return { error: 'Atleta não encontrado.' }

  const admin = createAdminClient() as Db
  const { data: atual } = await admin.from('resumos_anuais').select('token').eq('aluno_id', alunoId).eq('ano', ano).maybeSingle()
  if (atual?.token) return { url: `${base()}/resumo/${atual.token}` }

  const token = crypto.randomUUID()
  const { error } = await admin.from('resumos_anuais').upsert(
    { aluno_id: alunoId, ano, token, criado_por: actor.id, link_gerado_em: new Date().toISOString(), updated_at: new Date().toISOString() },
    { onConflict: 'aluno_id,ano' },
  )
  if (error) return { error: 'Não foi possível gerar o link.' }

  await logAudit({
    userId: actor.id, userName: actor.name, action: 'criar', resource: 'atleta',
    resourceId: alunoId, resourceLabel: `Link do resumo ${ano} para os pais: ${aluno.nome}`,
  })
  revalidatePath(`/alunos/${alunoId}/resumo`)
  return { url: `${base()}/resumo/${token}` }
}

/** Desativa o link: quem tiver o endereço antigo vê "link desativado". Gerar de novo cria outro endereço. */
export async function desativarLinkResumo(alunoId: string, ano: number): Promise<{ error?: string }> {
  const actor = await requireStaff()
  const aluno = await alunoAcessivel(alunoId)
  if (!aluno) return { error: 'Atleta não encontrado.' }

  const admin = createAdminClient() as Db
  const { error } = await admin.from('resumos_anuais').update({ token: null, updated_at: new Date().toISOString() })
    .eq('aluno_id', alunoId).eq('ano', ano)
  if (error) return { error: 'Não foi possível desativar o link.' }

  await logAudit({
    userId: actor.id, userName: actor.name, action: 'excluir', resource: 'atleta',
    resourceId: alunoId, resourceLabel: `Link do resumo ${ano} desativado: ${aluno.nome}`,
  })
  revalidatePath(`/alunos/${alunoId}/resumo`)
  return {}
}
