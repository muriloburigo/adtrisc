'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Copy, Check } from 'lucide-react'
import { cancelarSorteio, realizarSorteio } from '../actions'

export default function AcoesSorteio({ id, turmaId, status, horarioPassou }: {
  id: string; turmaId: string; status: string; horarioPassou: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [copiado, setCopiado] = useState(false)

  const agir = (fn: () => Promise<{ error?: string }>) => {
    setErro(null)
    startTransition(async () => {
      const r = await fn()
      if (r.error) setErro(r.error)
      else setCancelando(false)
      router.refresh()
    })
  }

  const copiar = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/sorteios/${id}`)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  const btn = 'inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg px-3 py-2 disabled:opacity-50'
  return (
    <div className="mb-4">
      <div className="flex gap-2 flex-wrap">
        <button onClick={copiar} className={`${btn} border border-gray-200 text-gray-600 hover:bg-gray-50`}>
          {copiado ? <Check size={13} /> : <Copy size={13} />} {copiado ? 'Link copiado' : 'Copiar link para as famílias'}
        </button>
        {status === 'agendado' && horarioPassou && (
          <button disabled={pending} onClick={() => agir(() => realizarSorteio(id))} className={`${btn} bg-sky-400 hover:bg-sky-500 text-white`}>
            Buscar resultado agora
          </button>
        )}
        {status === 'agendado' && !horarioPassou && !cancelando && (
          <button onClick={() => setCancelando(true)} className={`${btn} border border-red-200 text-red-500 hover:bg-red-50`}>
            Cancelar sorteio
          </button>
        )}
        {status === 'executado' && (
          <Link href={`/turmas/${turmaId}`} className={`${btn} bg-sky-400 hover:bg-sky-500 text-white`}>
            Entradas pendentes na turma
          </Link>
        )}
      </div>
      {cancelando && (
        <div className="mt-2 flex gap-2 flex-wrap">
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} placeholder="Motivo do cancelamento (fica registrado e público)"
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400" />
          <button disabled={pending || !motivo.trim()} onClick={() => agir(() => cancelarSorteio(id, motivo))} className={`${btn} bg-red-500 hover:bg-red-600 text-white`}>
            Confirmar cancelamento
          </button>
          <button onClick={() => setCancelando(false)} className={`${btn} text-gray-500`}>Voltar</button>
        </div>
      )}
      {erro && <p className="text-sm text-red-500 mt-2">{erro}</p>}
    </div>
  )
}
