'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { definirTurmaCandidato } from '../sorteios/actions'

/** Admin: escolhe a turma de um candidato que ainda aguarda sorteio (ex.: inscrição "sem turma"). */
export default function TurmaCandidatoSelect({ candidatoId, turmaId, turmas }: {
  candidatoId: string; turmaId: string | null; turmas: { id: string; nome: string }[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  return (
    <div>
      <select
        value={turmaId ?? ''}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value
          if (!v) return
          setErro(null)
          startTransition(async () => {
            const r = await definirTurmaCandidato(candidatoId, v)
            if (r.error) setErro(r.error)
            router.refresh()
          })
        }}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-60"
      >
        <option value="" disabled>Escolher turma…</option>
        {turmas.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
      </select>
      {erro && <p className="text-xs text-red-500 mt-1 max-w-48">{erro}</p>}
    </div>
  )
}
