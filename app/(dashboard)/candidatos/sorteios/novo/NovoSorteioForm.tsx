'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Shuffle } from 'lucide-react'
import Card from '@/components/ui/Card'
import { agendarSorteio, type Exclusao } from '../actions'
import type { CandidatoPreparo, MotivoExclusao, Vagas } from '@/lib/sorteios'

const inputCls = 'border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400'

/** "YYYY-MM-DDTHH:mm" no fuso do navegador, para o <input type="datetime-local">. */
function paraInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function NovoSorteioForm({ turmaId, vagas, candidatos, motivos }: {
  turmaId: string
  vagas: Vagas
  candidatos: CandidatoPreparo[]
  motivos: Record<MotivoExclusao, string>
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [nVagas, setNVagas] = useState(vagas.paraSorteio)
  const [justificativa, setJustificativa] = useState('')
  const [quando, setQuando] = useState(() => {
    const d = new Date(Date.now() + 15 * 60_000)
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0)
    return paraInput(d)
  })
  const [prazo, setPrazo] = useState(7)
  // O sistema só avisa (sugestão em amarelo); ninguém começa excluído — quem sorteia decide.
  const [exclusoes, setExclusoes] = useState<Record<string, { motivo: MotivoExclusao; detalhe: string }>>({})

  const concorrem = candidatos.length - Object.keys(exclusoes).length
  const vagasMudou = nVagas !== vagas.paraSorteio
  const resumo = useMemo(() => {
    if (concorrem <= 0) return 'Ninguém concorre.'
    if (nVagas >= concorrem) return `Todos os ${concorrem} concorrentes serão sorteados (há vagas para todos), mas o sorteio define a ordem.`
    return `${nVagas} de ${concorrem} concorrentes serão sorteados; os outros ${concorrem - nVagas} formam a lista de espera, na ordem do sorteio.`
  }, [concorrem, nVagas])

  const alternar = (c: CandidatoPreparo) => setExclusoes((ex) => {
    const novo = { ...ex }
    if (novo[c.id]) delete novo[c.id]
    else novo[c.id] = { motivo: c.sugestao ?? 'outro', detalhe: c.sugestaoDetalhe ?? '' }
    return novo
  })

  function enviar() {
    setErro(null)
    const lista: Exclusao[] = Object.entries(exclusoes).map(([candidatoId, e]) => ({ candidatoId, motivo: e.motivo, detalhe: e.detalhe }))
    startTransition(async () => {
      const r = await agendarSorteio({
        turmaId, vagas: nVagas, justificativaVagas: justificativa, agendadoPara: new Date(quando).toISOString(),
        prazoDias: prazo, exclusoes: lista,
      })
      if (r.error) { setErro(r.error); return }
      router.push(`/candidatos/sorteios/${r.sorteioId}`)
    })
  }

  return (
    <div className="space-y-4">
      <Card>
        <h3 className="text-sm font-semibold text-navy-500 mb-3">1. Vagas</h3>
        <p className="text-xs text-gray-500 mb-3">
          Capacidade {vagas.capacidade} − {vagas.ativos} atletas − {vagas.aguardando} aguardando entrada = <strong>{vagas.livres} livres</strong>
          {vagas.fila > 0 && <> − {vagas.fila} na lista de espera de sorteios anteriores (têm prioridade)</>}
          {' '}→ <strong>{vagas.paraSorteio} para este sorteio</strong>.
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-sm text-gray-600">Vagas sorteadas</label>
          <input type="number" min={0} max={200} value={nVagas} onChange={(e) => setNVagas(Number(e.target.value))} className={`${inputCls} w-24`} />
        </div>
        {vagasMudou && (
          <div className="mt-3">
            <label className="text-xs text-gray-500">Justificativa (aparece na página pública)</label>
            <textarea value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={500} rows={2}
              className={`${inputCls} w-full mt-1`} placeholder="Ex.: dois atletas sairão no fim do mês" />
          </div>
        )}
      </Card>

      <Card>
        <h3 className="text-sm font-semibold text-navy-500 mb-1">2. Quem concorre</h3>
        <p className="text-xs text-gray-500 mb-3">
          Todos os inscritos aguardando sorteio desta turma, em ordem de inscrição. Os avisos em amarelo são só sugestões; para
          tirar alguém da disputa, desmarque e escolha o motivo. Toda exclusão fica registrada, e a página pública mostra o motivo (sem o nome).
        </p>
        <ul className="divide-y divide-gray-100">
          {candidatos.map((c) => {
            const ex = exclusoes[c.id]
            return (
              <li key={c.id} className={`py-2.5 ${ex ? 'bg-gray-50 -mx-2 px-2 rounded opacity-80' : ''}`}>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={!ex} onChange={() => alternar(c)} className="mt-1 accent-sky-500" />
                  <span className="min-w-0 flex-1">
                    <span className="text-sm text-navy-500 font-medium">{c.nome}</span>
                    <span className="text-xs text-gray-400"> · nº {c.protocolo}{c.idade !== null ? ` · ${c.idade} anos` : ' · sem data de nascimento'} · inscrito em {new Date(c.created_at).toLocaleDateString('pt-BR')}</span>
                    {c.sugestao && (
                      <span className="flex items-center gap-1 text-xs text-amber-700 mt-0.5">
                        <AlertTriangle size={12} /> {motivos[c.sugestao]}{c.sugestaoDetalhe ? ` — ${c.sugestaoDetalhe}` : ''}
                      </span>
                    )}
                  </span>
                </label>
                {ex && (
                  <div className="flex gap-2 flex-wrap mt-2 ml-7">
                    <select value={ex.motivo} onChange={(e) => setExclusoes((x) => ({ ...x, [c.id]: { ...ex, motivo: e.target.value as MotivoExclusao } }))} className={`${inputCls} text-xs py-1.5`}>
                      {Object.entries(motivos).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input value={ex.detalhe} onChange={(e) => setExclusoes((x) => ({ ...x, [c.id]: { ...ex, detalhe: e.target.value } }))}
                      maxLength={500} placeholder={ex.motivo === 'outro' ? 'Explique (obrigatório, interno)' : 'Detalhe (opcional, interno)'}
                      className={`${inputCls} text-xs py-1.5 flex-1 min-w-48`} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>

      <Card>
        <h3 className="text-sm font-semibold text-navy-500 mb-3">3. Quando</h3>
        <div className="flex gap-4 flex-wrap">
          <div>
            <label className="text-xs text-gray-500 block mb-1">Data e hora do sorteio</label>
            <input type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="text-xs text-gray-500 block mb-1">Prazo para entrar na turma (dias)</label>
            <input type="number" min={1} max={60} value={prazo} onChange={(e) => setPrazo(Number(e.target.value))} className={`${inputCls} w-24`} />
          </div>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Pode ser em poucos minutos (por exemplo, ao vivo com as famílias) ou num dia marcado. O resultado sai sozinho no horário.
        </p>
      </Card>

      <Card className="bg-sky-50/50 border-sky-100">
        <p className="text-sm text-navy-500">{resumo}</p>
        {erro && <p className="text-sm text-red-500 mt-2">{erro}</p>}
        <button onClick={enviar} disabled={pending || concorrem <= 0 || (vagasMudou && !justificativa.trim())}
          className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-white bg-sky-400 hover:bg-sky-500 px-4 py-2 rounded-xl disabled:opacity-50">
          <Shuffle size={15} /> {pending ? 'Agendando…' : 'Congelar lista e agendar sorteio'}
        </button>
      </Card>
    </div>
  )
}
