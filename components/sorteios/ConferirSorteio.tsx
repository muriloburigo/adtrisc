'use client'

import { useState } from 'react'
import { CheckCircle2, XCircle, Loader2, ShieldCheck } from 'lucide-react'
import { buscarDrand, ordemSorteada, sha256Hex, urlDrand } from '@/lib/sorteio'

type Passo = { texto: string; ok: boolean | null }

/**
 * Refaz o sorteio NO NAVEGADOR de quem está vendo: confere o hash da lista,
 * busca o número do drand direto no serviço público e recalcula a ordem.
 */
export default function ConferirSorteio({ lista, hash, rodada, semente, protocolos }: {
  lista: string
  hash: string
  rodada: number
  semente: string
  protocolos: number[] // ordem publicada
}) {
  const [passos, setPassos] = useState<Passo[]>([])
  const [rodando, setRodando] = useState(false)

  async function conferir() {
    setRodando(true)
    const out: Passo[] = []
    const add = (texto: string, ok: boolean) => { out.push({ texto, ok }); setPassos([...out]) }
    try {
      const h = await sha256Hex(lista)
      add(`A lista publicada antes do sorteio tem o hash ${h.slice(0, 16)}…`, h === hash)
      const beacon = await buscarDrand(rodada)
      if (!beacon) { add(`Não foi possível buscar a rodada ${rodada} do drand agora.`, false); return }
      add(`O drand publicou, na rodada ${rodada}, o número ${beacon.randomness.slice(0, 16)}… (assinatura conferida)`, true)
      const r = await ordemSorteada(lista, beacon.randomness)
      add(`A semente calculada é ${r.semente.slice(0, 16)}…`, r.semente === semente)
      const igual = r.protocolos.length === protocolos.length && r.protocolos.every((p, i) => p === protocolos[i])
      add(igual ? 'A ordem recalculada é idêntica ao resultado publicado.' : 'A ordem recalculada é DIFERENTE do resultado publicado.', igual)
    } catch {
      add('Erro ao conferir neste navegador.', false)
    } finally {
      setRodando(false)
    }
  }

  return (
    <div>
      <button onClick={conferir} disabled={rodando}
        className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-emerald-500 hover:bg-emerald-600 px-4 py-2 rounded-xl disabled:opacity-60">
        {rodando ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} Conferir o sorteio
      </button>
      {passos.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {passos.map((p, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              {p.ok ? <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" /> : <XCircle size={16} className="text-red-500 shrink-0 mt-0.5" />}
              <span className="text-gray-700 break-all">{p.texto}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-400 mt-3">
        A conta é feita aqui, no seu navegador. O número do drand também pode ser visto em{' '}
        <a href={urlDrand(rodada)} target="_blank" rel="noopener noreferrer" className="underline break-all">{urlDrand(rodada)}</a>.
      </p>
    </div>
  )
}
