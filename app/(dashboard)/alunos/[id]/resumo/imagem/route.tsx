import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { carregarResumoAnual } from '@/lib/resumoAnual'
import { imagemResumo, type FormatoImagem } from '@/lib/resumoImagem'
import { fraseDoAtleta } from '@/lib/resumoFrases'

// Imagem do resumo para o Instagram, pela equipe: /alunos/<id>/resumo/imagem?ano=&formato=story|feed&frase=N
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = (await createClient()) as any // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data: { user } } = await db.auth.getUser()
  if (!user) return new Response('Não autenticado', { status: 401 })
  const { data: perfil } = await db.from('profiles').select('role').eq('id', user.id).single()
  if (perfil?.role !== 'admin' && perfil?.role !== 'coach') return new Response('Acesso negado', { status: 403 })
  // Coach só gera de atleta que enxerga (RLS: titular ou auxiliar da turma).
  const { data: visivel } = await db.from('alunos').select('id').eq('id', id).maybeSingle()
  if (!visivel) return new Response('Atleta não encontrado', { status: 404 })

  const url = new URL(req.url)
  const ano = Number(url.searchParams.get('ano')) || new Date().getFullYear()
  const formato: FormatoImagem = url.searchParams.get('formato') === 'feed' ? 'feed' : 'story'
  const fraseParam = url.searchParams.get('frase')
  const resumo = await carregarResumoAnual(createAdminClient(), id, ano)
  if (!resumo) return new Response('Atleta não encontrado', { status: 404 })
  return imagemResumo(resumo, formato, fraseParam != null ? Number(fraseParam) || 0 : fraseDoAtleta(id))
}
