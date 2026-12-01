import { createAdminClient } from '@/lib/supabase/admin'
import { carregarResumoAnual } from '@/lib/resumoAnual'
import { imagemResumo, type FormatoImagem } from '@/lib/resumoImagem'
import { fraseDoAtleta } from '@/lib/resumoFrases'
import { resumoPorToken } from '@/lib/resumoLink'

// Imagem do resumo para o Instagram, pelo link dos pais: /resumo/<token>/imagem?formato=story|feed
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const db = createAdminClient()
  const link = await resumoPorToken(db, token)
  if (!link) return new Response('Link desativado', { status: 404 })

  const url = new URL(req.url)
  const formato: FormatoImagem = url.searchParams.get('formato') === 'feed' ? 'feed' : 'story'
  const resumo = await carregarResumoAnual(db, link.aluno_id, link.ano)
  if (!resumo) return new Response('Resumo não encontrado', { status: 404 })
  return imagemResumo(resumo, formato, fraseDoAtleta(link.aluno_id))
}
