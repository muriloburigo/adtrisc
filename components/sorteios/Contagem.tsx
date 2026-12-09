'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Contagem regressiva até o sorteio. Quando chega a hora, recarrega a página
 * (o servidor executa o sorteio ao renderizar) e repete a cada 5 s até o
 * resultado aparecer — o número do drand pode levar alguns segundos.
 */
export default function Contagem({ ate }: { ate: string }) {
  const router = useRouter()
  const alvo = new Date(ate).getTime()
  const [agora, setAgora] = useState(() => Date.now())
  const passou = agora >= alvo

  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!passou) return
    router.refresh()
    const t = setInterval(() => router.refresh(), 5000)
    return () => clearInterval(t)
  }, [passou, router])

  if (passou) return <span className="text-sky-600 font-semibold">Sorteando…</span>
  const s = Math.floor((alvo - agora) / 1000)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return <span className="tabular-nums font-semibold text-navy-500">{d > 0 ? `${d}d ` : ''}{p(h)}:{p(m)}:{p(seg)}</span>
}
