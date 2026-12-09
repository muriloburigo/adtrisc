'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { UserPlus, UserX, Clock, PhoneForwarded, Shuffle } from 'lucide-react'
import Card from '@/components/ui/Card'
import { formatTelefone } from '@/lib/utils'
import { adicionarATurma, chamarProximo, registrarSaida, type DuplicadoAtleta } from '@/app/(dashboard)/candidatos/sorteios/actions'
import type { EntradaPendente, ProximoDaFila, Vagas } from '@/lib/sorteios'

const btn = 'inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-3 py-1.5 disabled:opacity-50'
const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

function Linha({ e, selecionado, alternar }: { e: EntradaPendente; selecionado: boolean; alternar: () => void }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [duplicados, setDuplicados] = useState<DuplicadoAtleta[] | null>(null)
  const [saida, setSaida] = useState<'desistiu' | 'expirou' | null>(null)
  const [detalhe, setDetalhe] = useState('')

  const adicionar = (opcoes: { alunoExistenteId?: string; criarMesmoAssim?: boolean } = {}) => {
    setErro(null)
    startTransition(async () => {
      const r = await adicionarATurma(e.candidatoId, opcoes)
      if (r.duplicados) { setDuplicados(r.duplicados); return }
      if (r.error) { setErro(r.error); return }
      if (r.avisos) setAviso(`Atleta adicionado, mas: ${r.avisos.join('; ')}. Confira os responsáveis no cadastro.`)
      setDuplicados(null)
      router.refresh()
    })
  }
  const sair = () => {
    if (!saida) return
    setErro(null)
    startTransition(async () => {
      const r = await registrarSaida(e.candidatoId, saida, detalhe)
      if (r.error) setErro(r.error)
      else { setSaida(null); router.refresh() }
    })
  }

  return (
    <li className="py-3">
      <div className="flex items-start gap-3 flex-wrap">
        <input type="checkbox" checked={selecionado} onChange={alternar} className="mt-1 accent-sky-500" aria-label={`Selecionar ${e.nome}`} />
        <div className="min-w-0 flex-1">
          <Link href={`/candidatos/${e.candidatoId}`} className="text-sm font-semibold text-navy-500 hover:text-sky-500">{e.nome}</Link>
          <p className="text-xs text-gray-400 mt-0.5">
            nº {e.protocolo}{e.idade !== null ? ` · ${e.idade} anos` : ''}
            {' · '}{e.origem === 'chamado' ? 'chamado(a) da lista de espera' : `sorteado(a) em ${e.posicao}º lugar`}
            {e.responsavel ? ` · ${e.responsavel}` : ''}{e.telefone ? ` ${formatTelefone(e.telefone)}` : ''}
          </p>
          {e.prazoEm && (
            <p className={`text-xs mt-0.5 flex items-center gap-1 ${e.vencido ? 'text-red-500 font-semibold' : 'text-gray-500'}`}>
              <Clock size={11} /> {e.vencido ? `Prazo venceu em ${data(e.prazoEm)}` : `Prazo até ${data(e.prazoEm)}`}
            </p>
          )}
        </div>
        {!duplicados && !saida && (
          <div className="flex gap-2 shrink-0 flex-wrap">
            <button disabled={pending} onClick={() => adicionar()} className={`${btn} bg-sky-400 hover:bg-sky-500 text-white`}>
              <UserPlus size={13} /> Adicionar à turma
            </button>
            <button disabled={pending} onClick={() => setSaida('desistiu')} className={`${btn} border border-gray-200 text-gray-600 hover:bg-gray-50`}>
              <UserX size={13} /> Desistiu
            </button>
            {e.vencido && (
              <button disabled={pending} onClick={() => setSaida('expirou')} className={`${btn} border border-red-200 text-red-500 hover:bg-red-50`}>
                Não entrou no prazo
              </button>
            )}
          </div>
        )}
      </div>

      {saida && (
        <div className="mt-2 ml-7 flex gap-2 flex-wrap">
          <input value={detalhe} onChange={(ev) => setDetalhe(ev.target.value)} maxLength={500}
            placeholder={saida === 'desistiu' ? 'Motivo da desistência (opcional, interno)' : 'Observação (opcional, interno)'}
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400" />
          <button disabled={pending} onClick={sair} className={`${btn} bg-red-500 hover:bg-red-600 text-white`}>
            Confirmar
          </button>
          <button onClick={() => setSaida(null)} className={`${btn} text-gray-500`}>Voltar</button>
        </div>
      )}

      {duplicados && (
        <div className="mt-2 ml-7 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs text-amber-800 font-semibold mb-2">Já existe cadastro parecido. É a mesma pessoa?</p>
          <ul className="space-y-1.5">
            {duplicados.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <span className="text-gray-700">
                  <strong>{d.nome}</strong> · {d.turma ?? 'sem turma'} · {d.status}
                  {d.data_nascimento ? ` · nasc. ${data(d.data_nascimento)}` : ''} <span className="text-gray-400">({d.motivo})</span>
                </span>
                <button disabled={pending} onClick={() => adicionar({ alunoExistenteId: d.id })} className={`${btn} bg-sky-400 hover:bg-sky-500 text-white`}>
                  É esta pessoa — usar este cadastro
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 mt-2">
            <button disabled={pending} onClick={() => adicionar({ criarMesmoAssim: true })} className={`${btn} border border-gray-300 text-gray-700 hover:bg-white`}>
              É outra pessoa — criar cadastro novo
            </button>
            <button onClick={() => setDuplicados(null)} className={`${btn} text-gray-500`}>Voltar</button>
          </div>
        </div>
      )}
      {erro && <p className="text-xs text-red-500 mt-1 ml-7">{erro}</p>}
      {aviso && <p className="text-xs text-amber-700 mt-1 ml-7">{aviso}</p>}
    </li>
  )
}

export default function EntradasPendentes({ turmaId, entradas, proximo, tamanhoFila, vagas }: {
  turmaId: string
  entradas: EntradaPendente[]
  proximo: ProximoDaFila | null
  tamanhoFila: number
  vagas: Vagas
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [msg, setMsg] = useState<string | null>(null)

  const alternar = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const adicionarSelecionados = () => {
    setMsg(null)
    startTransition(async () => {
      const ok: string[] = [], revisar: string[] = [], erros: string[] = []
      for (const e of entradas.filter((x) => sel.has(x.candidatoId))) {
        const r = await adicionarATurma(e.candidatoId)
        if (r.duplicados) revisar.push(e.nome)
        else if (r.error) erros.push(`${e.nome}: ${r.error}`)
        else ok.push(e.nome)
      }
      setSel(new Set())
      setMsg([
        ok.length ? `Adicionados: ${ok.join(', ')}.` : '',
        revisar.length ? `Têm cadastro parecido, resolva um a um: ${revisar.join(', ')}.` : '',
        erros.join(' '),
      ].filter(Boolean).join(' '))
      router.refresh()
    })
  }

  const chamar = () => {
    setMsg(null)
    startTransition(async () => {
      const r = await chamarProximo(turmaId)
      setMsg(r.error ?? `${r.nome} foi chamado(a) e está aguardando entrada.`)
      router.refresh()
    })
  }

  if (!entradas.length && !tamanhoFila) return null
  return (
    <Card className="mb-6 border-sky-100">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-500">
          <Shuffle size={15} className="text-sky-400" /> Entradas pendentes ({entradas.length})
        </h3>
        <Link href="/candidatos/sorteios" className="text-xs text-gray-400 hover:text-sky-500">Sorteios</Link>
      </div>
      <p className="text-xs text-gray-500">
        Sorteados e chamados da lista de espera só entram na turma quando alguém da equipe clica em “Adicionar à turma”.
      </p>

      {entradas.length > 0 && (
        <>
          <ul className="divide-y divide-gray-100 mt-2">
            {entradas.map((e) => <Linha key={e.candidatoId} e={e} selecionado={sel.has(e.candidatoId)} alternar={() => alternar(e.candidatoId)} />)}
          </ul>
          {sel.size > 0 && (
            <button disabled={pending} onClick={adicionarSelecionados} className={`${btn} bg-sky-400 hover:bg-sky-500 text-white mt-2`}>
              <UserPlus size={13} /> Adicionar {sel.size} selecionado{sel.size > 1 ? 's' : ''} à turma
            </button>
          )}
        </>
      )}

      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-gray-500">
          Lista de espera: <strong>{tamanhoFila}</strong>
          {proximo ? <> · próximo: <strong>{proximo.nome}</strong> (nº {proximo.protocolo}, {proximo.posicao}º no sorteio)</> : ''}
          {' · '}vagas livres: <strong>{vagas.livres}</strong>
        </p>
        {proximo && (
          <button disabled={pending || vagas.livres <= 0} onClick={chamar} title={vagas.livres <= 0 ? 'Não há vaga livre' : undefined}
            className={`${btn} border border-sky-200 text-sky-600 hover:bg-sky-50`}>
            <PhoneForwarded size={13} /> Chamar próximo
          </button>
        )}
      </div>
      {msg && <p className="text-xs text-navy-500 mt-2">{msg}</p>}
    </Card>
  )
}
