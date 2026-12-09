import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/layout/Sidebar'
import MobileHeader from '@/components/layout/MobileHeader'
import { createAdminClient } from '@/lib/supabase/admin'
import { pendenciasDoUsuario } from '@/lib/transferencias'
import { getTurmaIdsForCoach } from '@/lib/turmas'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()

  // Transferências de atletas aguardando resposta deste usuário (número no menu "Atletas").
  const role = (profile as { role?: string } | null)?.role
  // Atleta usa o portal; o painel é da equipe.
  if (role === 'aluno') redirect('/portal')
  const contadores: Record<string, number> = {}
  if (role === 'admin' || role === 'coach') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const admin = createAdminClient() as any
    const turmaIds = role === 'admin' ? null : await getTurmaIdsForCoach(admin, user.id)
    const contar = async (status: string) => {
      let q = admin.from('candidatos').select('id', { count: 'exact', head: true }).eq('status', status)
      if (turmaIds) q = q.in('turma_id', turmaIds.length ? turmaIds : ['00000000-0000-0000-0000-000000000000'])
      return (await q).count ?? 0
    }
    const [transferencias, aguardandoEntrada, aguardandoSorteio] = await Promise.all([
      pendenciasDoUsuario(admin, user.id, role === 'admin').then((p) => p.paraResponder.length),
      contar('sorteado'),   // número em "Turmas": sorteados esperando "Adicionar à turma"
      contar('pendente'),   // número em "Inscrições": esperando sorteio
    ])
    contadores['/alunos'] = transferencias
    contadores['/turmas'] = aguardandoEntrada
    contadores['/candidatos'] = aguardandoSorteio
  }

  return (
    <div className="flex h-screen h-[100svh] bg-gray-50 print:h-auto print:block">
      <Sidebar user={profile} contadores={contadores} />
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden print:overflow-visible">
        <MobileHeader user={profile} contadores={contadores} />
        <main className="flex-1 overflow-y-auto overflow-x-hidden pt-14 md:pt-0 print:overflow-visible print:h-auto print:pt-0">
          {children}
        </main>
      </div>
    </div>
  )
}
