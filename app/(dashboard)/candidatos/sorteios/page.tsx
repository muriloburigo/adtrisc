import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import PageHeader from '@/components/layout/PageHeader'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import { BookOpen, Shuffle, ChevronRight } from 'lucide-react'
import { getTurmasDoCoach } from '@/lib/turmas'
import { executarPendentes, vagasDaTurma, type Vagas } from '@/lib/sorteios'
import InscricoesTabs from '../InscricoesTabs'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

const STATUS_SORTEIO = {
  agendado: { label: 'Agendado', variant: 'sky' },
  executado: { label: 'Realizado', variant: 'green' },
  cancelado: { label: 'Cancelado', variant: 'gray' },
} as const

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default async function SorteiosPage() {
  const supabase = (await createClient()) as Db
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const role = profile?.role
  if (role !== 'admin' && role !== 'coach') redirect('/dashboard')

  const admin = createAdminClient() as Db
  const doUsuario: { id: string; nome: string }[] = role === 'admin'
    ? ((await admin.from('turmas').select('id, nome').eq('status', 'ativa').order('nome')).data ?? [])
    : await getTurmasDoCoach(admin, user.id, { somenteAtivas: true })
  // Equipes não entram por sorteio (turmas.sorteio_vagas = false).
  const comSorteio = new Set(((await admin.from('turmas').select('id').eq('sorteio_vagas', true)).data ?? []).map((t: { id: string }) => t.id))
  const turmas = doUsuario.filter((t) => comSorteio.has(t.id))
  const ids = turmas.map((t) => t.id)

  // Sorteios cujo horário já passou são realizados ao abrir a página.
  await executarPendentes(admin, role === 'admin' ? null : ids)

  const [{ data: sorteiosRaw }, { data: pendentesRaw }, vagas] = await Promise.all([
    supabase.from('sorteios')
      .select('id, turma_id, turma_nome, status, vagas, agendado_para, executado_em, criado_por_nome, sorteio_participantes ( excluido )')
      .order('criado_em', { ascending: false }),
    admin.from('candidatos').select('turma_id').eq('status', 'pendente').in('turma_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']),
    Promise.all(ids.map((id) => vagasDaTurma(admin, id))),
  ])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sorteios = (sorteiosRaw ?? []) as any[]
  const pendentesPorTurma = new Map<string, number>()
  for (const c of (pendentesRaw ?? []) as { turma_id: string }[]) pendentesPorTurma.set(c.turma_id, (pendentesPorTurma.get(c.turma_id) ?? 0) + 1)
  const vagasPorTurma = new Map<string, Vagas>(ids.map((id, i) => [id, vagas[i]]))
  const agendadoPorTurma = new Map(sorteios.filter((s) => s.status === 'agendado').map((s) => [s.turma_id, s.id]))

  return (
    <div className="p-4 sm:p-8">
      <PageHeader
        title="Inscrições"
        subtitle="Sorteio de vagas por turma"
        action={
          <a href="/regras-sorteio" target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-gray-500 border border-gray-200 hover:bg-gray-50 px-3 py-2 rounded-lg transition-colors font-medium">
            <BookOpen size={13} /> Regras
          </a>
        }
      />
      <InscricoesTabs ativa="sorteios" />

      <h2 className="text-sm font-semibold text-navy-500 mb-2">Turmas</h2>
      {turmas.length === 0 ? (
        <Card><p className="text-sm text-gray-400">Você não tem turmas ativas.</p></Card>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mb-8">
          {turmas.map((t) => {
            const v = vagasPorTurma.get(t.id)!
            const pendentes = pendentesPorTurma.get(t.id) ?? 0
            const agendado = agendadoPorTurma.get(t.id)
            return (
              <Card key={t.id}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-navy-500">{t.nome}</p>
                  <Link href={`/turmas/${t.id}`} className="text-xs text-gray-400 hover:text-sky-500 shrink-0">Ver turma</Link>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs mt-2">
                  <dt className="text-gray-400">Atletas / capacidade</dt><dd className="text-navy-500 font-medium">{v.ativos} / {v.capacidade}</dd>
                  <dt className="text-gray-400">Aguardando entrada</dt><dd className="text-navy-500 font-medium">{v.aguardando}</dd>
                  <dt className="text-gray-400">Lista de espera</dt><dd className="text-navy-500 font-medium">{v.fila}</dd>
                  <dt className="text-gray-400">Aguardando sorteio</dt><dd className="text-navy-500 font-medium">{pendentes}</dd>
                </dl>
                <div className="mt-3">
                  {agendado ? (
                    <Link href={`/candidatos/sorteios/${agendado}`} className="inline-flex items-center gap-1 text-xs font-semibold text-sky-500 hover:underline">
                      Sorteio agendado <ChevronRight size={12} />
                    </Link>
                  ) : pendentes > 0 ? (
                    <Link href={`/candidatos/sorteios/novo?turma=${t.id}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-sky-400 hover:bg-sky-500 px-3 py-1.5 rounded-lg">
                      <Shuffle size={13} /> Novo sorteio
                    </Link>
                  ) : (
                    <p className="text-xs text-gray-400">Sem candidatos aguardando sorteio.</p>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <h2 className="text-sm font-semibold text-navy-500 mb-2">Histórico</h2>
      {sorteios.length === 0 ? (
        <Card><EmptyState icon={Shuffle} title="Nenhum sorteio ainda" description="Os sorteios agendados e realizados aparecem aqui." /></Card>
      ) : (
        <Card padding={false}>
          <div className="divide-y divide-gray-100">
            {sorteios.map((s) => {
              const st = STATUS_SORTEIO[s.status as keyof typeof STATUS_SORTEIO]
              const concorrem = (s.sorteio_participantes ?? []).filter((p: { excluido: boolean }) => !p.excluido).length
              return (
                <Link key={s.id} href={`/candidatos/sorteios/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-navy-500">{s.turma_nome}</p>
                      <Badge variant={st.variant}>{st.label}</Badge>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {s.status === 'executado' ? `Realizado em ${dataHora(s.executado_em)}` : `Marcado para ${dataHora(s.agendado_para)}`}
                      {` · ${s.vagas} vaga${s.vagas !== 1 ? 's' : ''} · ${concorrem} concorrente${concorrem !== 1 ? 's' : ''}`}
                      {s.criado_por_nome ? ` · por ${s.criado_por_nome}` : ''}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-gray-300 shrink-0" />
                </Link>
              )
            })}
          </div>
        </Card>
      )}
    </div>
  )
}
