import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { carregarSorteio, executarSeDevido } from '@/lib/sorteios'
import SorteioView from '@/components/sorteios/SorteioView'

export const dynamic = 'force-dynamic'

// Página pública do sorteio: só número de inscrição e iniciais (menores de
// idade, LGPD). Quem tem o link confere o resultado sozinho.
export const metadata: Metadata = {
  title: 'Sorteio de vagas — ADTRISC',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function SorteioPublicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const admin = createAdminClient()
  await executarSeDevido(admin, id, null)
  const s = await carregarSorteio(admin, id, false)
  if (!s) notFound()

  return (
    <div className="min-h-screen bg-gray-50">
      <header style={{ background: '#0C143D' }} className="sticky top-0 z-10 shadow">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
          <div className="w-9 h-9 bg-white rounded-lg overflow-hidden flex-shrink-0">
            <Image src="/logo-white.jpg" alt="ADTRISC" width={36} height={36} className="object-contain" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white font-bold text-sm leading-none">ADTRISC</p>
            <p className="text-xs mt-0.5" style={{ color: '#2AABE1' }}>Sorteio de vagas</p>
          </div>
          <Link href="/regras-sorteio" className="text-xs text-white/60 hover:text-white">Regras</Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-xl font-bold text-gray-900 mb-1">{s.turmaNome}</h1>
        <p className="text-sm text-gray-500 mb-6">
          Procure pelo <strong>número da inscrição</strong>, mostrado ao final do formulário, e pelas iniciais do nome do(a) atleta.
        </p>
        <SorteioView s={s} publico />
      </main>
    </div>
  )
}
