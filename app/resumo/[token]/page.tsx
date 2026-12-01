import type { Metadata } from 'next'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ResumoAnualView from '@/components/resumo/ResumoAnualView'
import ResumoA4 from '@/components/resumo/ResumoA4'
import { carregarResumoAnual } from '@/lib/resumoAnual'
import { resumoPorToken } from '@/lib/resumoLink'
import BarraPais from './BarraPais'

export const dynamic = 'force-dynamic'

// Resultado do resumo anual, enviado aos pais pelo WhatsApp. Sem login: o
// token é o segredo. Não indexar e não vazar o endereço como referrer.
export const metadata: Metadata = {
  title: 'Retrospectiva da temporada · ADTRISC',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function ResumoPublicoPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = createAdminClient() as any
  const link = await resumoPorToken(db, token)
  const resumo = link ? await carregarResumoAnual(db, link.aluno_id, link.ano) : null

  if (!link || !resumo) {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center" style={{ background: '#0C143D' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="ADTRISC" width={72} height={72} className="rounded-2xl bg-white p-1" />
        <h1 className="mt-6 text-xl font-bold text-white">Este link não está mais ativo</h1>
        <p className="mt-2 max-w-sm text-sm text-white/70">Peça um novo link do resumo da temporada ao treinador da ADTRISC.</p>
      </main>
    )
  }

  // Contagem de visitas para a equipe saber se a família abriu (fora do caminho da resposta).
  after(async () => {
    const { data } = await db.from('resumos_anuais').select('visitas').eq('token', token).maybeSingle()
    if (data) await db.from('resumos_anuais').update({ visitas: (data.visitas ?? 0) + 1, ultima_visita_em: new Date().toISOString() }).eq('token', token)
  })

  return (
    <main className="min-h-screen pb-28 print:pb-0 print:min-h-0" style={{ background: '#EDF7FB' }}>
      <ResumoAnualView r={resumo} />
      {/* PDF: uma folha A4 (só aparece na impressão) */}
      <ResumoA4 r={resumo} />
      <BarraPais token={token} ano={resumo.ano} primeiroNome={resumo.aluno.primeiroNome} />
    </main>
  )
}
