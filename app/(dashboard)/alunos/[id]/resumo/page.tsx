import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import BackButton from '@/components/ui/BackButton'
import ResumoAnualView from '@/components/resumo/ResumoAnualView'
import ResumoA4 from '@/components/resumo/ResumoA4'
import { carregarResumoAnual, MIN_CHAMADAS } from '@/lib/resumoAnual'
import { baseDoLink } from '@/lib/resumoLink'
import { FRASES, fraseDoAtleta } from '@/lib/resumoFrases'
import PainelResumo from './PainelResumo'

export const dynamic = 'force-dynamic'

/** Temporada padrão: o ano corrente; em jan/fev ainda é a do ano anterior. */
function anoPadrao() {
  const hoje = new Date()
  return hoje.getMonth() < 2 ? hoje.getFullYear() - 1 : hoje.getFullYear()
}

export default async function ResumoAlunoPage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ano?: string }>
}) {
  const { id } = await params
  const { ano: anoParam } = await searchParams
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = (await createClient()) as any
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createAdminClient() as any

  // Autorização pela RLS: o coach só abre atleta das turmas dele (titular ou auxiliar).
  const { data: visivel } = await supabase.from('alunos').select('id, created_at').eq('id', id).maybeSingle()
  if (!visivel) notFound()

  const atual = new Date().getFullYear()
  const desde = Math.max(2020, Math.min(atual, new Date(visivel.created_at).getFullYear()))
  const anos = Array.from({ length: atual - desde + 1 }, (_, i) => atual - i)
  const pedido = Number(anoParam)
  const ano = anos.includes(pedido) ? pedido : Math.max(desde, anoPadrao())

  const [resumo, { data: linha }, { data: respsRaw }] = await Promise.all([
    carregarResumoAnual(admin, id, ano),
    admin.from('resumos_anuais').select('token, mensagem, visitas, ultima_visita_em').eq('aluno_id', id).eq('ano', ano).maybeSingle(),
    admin.from('responsaveis').select('nome, telefone, parentesco, aluno_responsavel!inner(aluno_id, principal)').eq('aluno_responsavel.aluno_id', id),
  ])
  if (!resumo) notFound()

  type Resp = { nome: string | null; telefone: string | null; parentesco: string; aluno_responsavel: { principal: boolean }[] }
  const resps = ((respsRaw ?? []) as Resp[])
    .filter((r) => r.telefone)
    .sort((a, b) => Number(b.aluno_responsavel?.[0]?.principal ?? false) - Number(a.aluno_responsavel?.[0]?.principal ?? false))
  const contatos = resps
    .map((r) => ({
      nome: r.nome ?? 'Responsável',
      papel: r.parentesco === 'mae' ? 'Mãe' : r.parentesco === 'pai' ? 'Pai' : 'Responsável',
      telefone: r.telefone!,
    }))
    .filter((c, i, l) => l.findIndex((x) => x.telefone.replace(/\D/g, '') === c.telefone.replace(/\D/g, '')) === i)

  const base = await baseDoLink()

  return (
    <div className="p-4 sm:p-8 print:p-0">
      <div className="print:hidden"><BackButton /></div>
      <PainelResumo
        alunoId={id}
        ano={ano}
        anos={anos}
        primeiroNome={resumo.aluno.primeiroNome}
        link={linha?.token ? `${base}/resumo/${linha.token}` : null}
        visitas={linha?.visitas ?? 0}
        ultimaVisita={linha?.ultima_visita_em ?? null}
        recado={linha?.mensagem ?? ''}
        contatos={contatos}
        frases={FRASES}
        fraseInicial={fraseDoAtleta(id)}
        chamadas={resumo.presenca.aulas}
        minimoChamadas={MIN_CHAMADAS}
      />
      <div className="rounded-[28px] overflow-hidden shadow-sm max-w-[780px] mx-auto print:hidden">
        <ResumoAnualView r={resumo} />
      </div>
      {/* PDF: uma folha A4 (só aparece na impressão) */}
      <ResumoA4 r={resumo} />
    </div>
  )
}
