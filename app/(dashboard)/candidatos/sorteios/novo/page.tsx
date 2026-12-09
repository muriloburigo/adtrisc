import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import PageHeader from '@/components/layout/PageHeader'
import Card from '@/components/ui/Card'
import { ChevronLeft } from 'lucide-react'
import { getTurmaIdsForCoach } from '@/lib/turmas'
import { candidatosParaSorteio, vagasDaTurma, MOTIVOS_EXCLUSAO } from '@/lib/sorteios'
import { formatFaixaEtaria } from '@/lib/utils'
import NovoSorteioForm from './NovoSorteioForm'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

export default async function NovoSorteioPage({ searchParams }: { searchParams: Promise<{ turma?: string }> }) {
  const { turma: turmaId } = await searchParams
  if (!turmaId) redirect('/candidatos/sorteios')
  const supabase = (await createClient()) as Db
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const admin = createAdminClient() as Db
  const pode = profile?.role === 'admin' || (profile?.role === 'coach' && (await getTurmaIdsForCoach(admin, user.id)).includes(turmaId))
  if (!pode) redirect('/candidatos/sorteios')

  const { data: turma } = await admin.from('turmas').select('id, nome, status, idade_min, idade_max, capacidade').eq('id', turmaId).maybeSingle()
  if (!turma || turma.status !== 'ativa') notFound()
  const { data: agendado } = await admin.from('sorteios').select('id').eq('turma_id', turmaId).eq('status', 'agendado').maybeSingle()
  if (agendado) redirect(`/candidatos/sorteios/${agendado.id}`)

  const [vagas, candidatos] = await Promise.all([vagasDaTurma(admin, turmaId), candidatosParaSorteio(admin, turmaId)])

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <Link href="/candidatos/sorteios" className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-navy-500 mb-4">
        <ChevronLeft size={14} /> Sorteios
      </Link>
      <PageHeader title={`Novo sorteio — ${turma.nome}`} subtitle={`Faixa etária: ${formatFaixaEtaria(turma.idade_min, turma.idade_max) ?? 'não definida'}`} />

      <Card className="mb-4">
        <p className="text-sm text-gray-600 leading-relaxed">
          Ao agendar, a lista de quem concorre é <strong>congelada e publicada</strong> numa página pública, junto com o
          horário do sorteio. No horário, o número sorteado vem do <strong>drand</strong>, um serviço público de números
          aleatórios que ninguém controla, e o resultado é calculado automaticamente. <strong>Não dá para refazer o sorteio
          nem mudar a lista depois</strong>; dá apenas para cancelar antes do horário, com justificativa.
        </p>
      </Card>

      <NovoSorteioForm
        turmaId={turmaId}
        vagas={vagas}
        candidatos={candidatos}
        motivos={MOTIVOS_EXCLUSAO}
      />
    </div>
  )
}
