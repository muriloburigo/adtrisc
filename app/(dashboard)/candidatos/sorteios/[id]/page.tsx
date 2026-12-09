import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import PageHeader from '@/components/layout/PageHeader'
import { ChevronLeft, ExternalLink } from 'lucide-react'
import { getTurmaIdsForCoach } from '@/lib/turmas'
import { carregarSorteio, executarSeDevido } from '@/lib/sorteios'
import { rodadaJaSaiu } from '@/lib/sorteio'
import SorteioView from '@/components/sorteios/SorteioView'
import AcoesSorteio from './AcoesSorteio'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

export default async function SorteioStaffPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = (await createClient()) as Db
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).single()
  const admin = createAdminClient() as Db

  const { data: base } = await admin.from('sorteios').select('turma_id').eq('id', id).maybeSingle()
  if (!base) notFound()
  const pode = profile?.role === 'admin' || (profile?.role === 'coach' && (await getTurmaIdsForCoach(admin, user.id)).includes(base.turma_id))
  if (!pode) redirect('/candidatos/sorteios')

  await executarSeDevido(admin, id, null)
  const s = await carregarSorteio(admin, id, true)
  if (!s) notFound()
  const horarioPassou = rodadaJaSaiu(s.drandRound)

  return (
    <div className="p-4 sm:p-8 max-w-3xl">
      <Link href="/candidatos/sorteios" className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-navy-500 mb-4">
        <ChevronLeft size={14} /> Sorteios
      </Link>
      <PageHeader
        title={`Sorteio — ${s.turmaNome}`}
        subtitle="Visão da equipe (com nomes). A página pública mostra só o número de inscrição e as iniciais."
        action={
          <a href={`/sorteios/${s.id}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-sky-500 border border-sky-200 hover:bg-sky-50 px-3 py-2 rounded-lg font-medium">
            <ExternalLink size={13} /> Página pública
          </a>
        }
      />
      <AcoesSorteio id={s.id} turmaId={s.turmaId} status={s.status} horarioPassou={horarioPassou} />
      <SorteioView s={s} publico={false} />
    </div>
  )
}
