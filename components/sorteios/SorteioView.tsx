// Visão do sorteio, usada pela página da equipe (com nomes) e pela pública
// (protocolo + iniciais). Só componente de servidor.
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import { CalendarClock, ListOrdered, Hash, Dice5, History } from 'lucide-react'
import { MOTIVOS_EXCLUSAO, type SorteioCompleto } from '@/lib/sorteios'
import { horarioDaRodada, urlDrand } from '@/lib/sorteio'
import ConferirSorteio from './ConferirSorteio'
import Contagem from './Contagem'

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

const TIPO_EVENTO: Record<string, string> = {
  chamado: 'chamado(a) da lista de espera',
  entrou: 'entrou na turma',
  desistiu: 'desistiu',
  expirou: 'não entrou no prazo',
}

const SITUACAO_VARIANT: Record<string, 'gray' | 'green' | 'yellow' | 'sky' | 'red'> = {
  pendente: 'gray', sorteado: 'green', nao_sorteado: 'yellow', convertido: 'sky', desistente: 'red', expirado: 'red',
}

function Titulo({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return <h3 className="flex items-center gap-2 text-sm font-semibold text-navy-500 mb-3"><Icon size={15} className="text-sky-400" />{children}</h3>
}

export default function SorteioView({ s, publico }: { s: SorteioCompleto; publico: boolean }) {
  const quem = (l: SorteioCompleto['linhas'][number]) => (publico || !l.nome ? `${l.iniciais}` : l.nome)
  const concorrem = s.linhas.filter((l) => !l.excluido)
  const excluidos = s.linhas.filter((l) => l.excluido)
  const ordemPublicada = concorrem.filter((l) => l.posicao != null).sort((a, b) => a.posicao! - b.posicao!).map((l) => l.protocolo)
  const horaRodada = horarioDaRodada(s.drandRound).toISOString()

  return (
    <div className="space-y-4">
      <Card>
        <Titulo icon={CalendarClock}>
          {s.status === 'agendado' ? 'Sorteio agendado' : s.status === 'executado' ? 'Sorteio realizado' : 'Sorteio cancelado'}
        </Titulo>
        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div><dt className="text-xs text-gray-400">Turma</dt><dd className="text-navy-500 font-medium">{s.turmaNome}</dd></div>
          <div><dt className="text-xs text-gray-400">Vagas sorteadas</dt><dd className="text-navy-500 font-medium">{s.vagas}</dd></div>
          <div><dt className="text-xs text-gray-400">Horário marcado</dt><dd className="text-navy-500 font-medium">{dataHora(s.agendadoPara)}</dd></div>
          {s.status === 'agendado' && (
            <div><dt className="text-xs text-gray-400">Falta</dt><dd><Contagem ate={horaRodada} /></dd></div>
          )}
          {s.executadoEm && <div><dt className="text-xs text-gray-400">Realizado em</dt><dd className="text-navy-500 font-medium">{dataHora(s.executadoEm)}</dd></div>}
          <div><dt className="text-xs text-gray-400">Lista congelada em</dt><dd className="text-navy-500 font-medium">{dataHora(s.criadoEm)}{!publico && s.criadoPorNome ? ` por ${s.criadoPorNome}` : ''}</dd></div>
          <div><dt className="text-xs text-gray-400">Prazo para entrar na turma</dt><dd className="text-navy-500 font-medium">{s.prazoDias} dias após o sorteio ou a chamada</dd></div>
        </dl>
        {s.vagas !== s.vagasCalculadas && (
          <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mt-3">
            Vagas ajustadas de {s.vagasCalculadas} (cálculo automático) para {s.vagas}: {s.justificativaVagas}
          </p>
        )}
        {s.status === 'cancelado' && (
          <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mt-3">
            Cancelado em {dataHora(s.canceladoEm!)}{!publico && s.canceladoPorNome ? ` por ${s.canceladoPorNome}` : ''}: {s.motivoCancelamento}
          </p>
        )}
      </Card>

      <Card>
        <Titulo icon={ListOrdered}>
          {s.status === 'executado' ? 'Resultado' : 'Concorrem'} ({concorrem.length})
        </Titulo>
        <ol className="divide-y divide-gray-100">
          {concorrem.map((l, i) => (
            <li key={l.candidatoId} className="flex items-center gap-3 py-2">
              <span className="w-8 text-right text-sm font-bold tabular-nums text-navy-500">{l.posicao ?? i + 1}º</span>
              <span className="text-xs text-gray-400 tabular-nums w-14">nº {l.protocolo}</span>
              <span className="flex-1 min-w-0 text-sm text-navy-500 truncate">{quem(l)}</span>
              {l.resultado && (
                <Badge variant={l.resultado === 'sorteado' ? 'green' : 'yellow'}>{l.resultado === 'sorteado' ? 'Sorteado' : 'Lista de espera'}</Badge>
              )}
              {/* Situação atual, quando mudou depois do sorteio (entrou, desistiu, chamado...) */}
              {l.resultado && !(l.resultado === 'espera' && l.statusCandidato === 'nao_sorteado') && (
                <Badge variant={SITUACAO_VARIANT[l.statusCandidato] ?? 'gray'}>{l.situacao}</Badge>
              )}
            </li>
          ))}
        </ol>
        {s.status !== 'executado' && <p className="text-xs text-gray-400 mt-2">Antes do sorteio, a lista está em ordem de inscrição.</p>}
        {excluidos.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-gray-500 mb-1">Não concorrem ({excluidos.length})</p>
            <ul className="space-y-1">
              {excluidos.map((l) => (
                <li key={l.candidatoId} className="text-xs text-gray-500">
                  nº {l.protocolo} {quem(l)} — {MOTIVOS_EXCLUSAO[l.motivoExclusao ?? 'outro']}
                  {l.detalheExclusao ? <span className="text-gray-400"> ({l.detalheExclusao})</span> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {s.eventos.length > 0 && (
        <Card>
          <Titulo icon={History}>Depois do sorteio</Titulo>
          <ul className="space-y-1.5">
            {s.eventos.map((e, i) => (
              <li key={i} className="text-sm text-gray-700">
                <span className="text-xs text-gray-400">{dataHora(e.criadoEm)}</span> · {e.quem} {TIPO_EVENTO[e.tipo] ?? e.tipo}
                {e.prazoEm ? ` (prazo até ${new Date(e.prazoEm).toLocaleDateString('pt-BR')})` : ''}
                {e.autor ? <span className="text-gray-400"> — {e.autor}</span> : null}
                {e.detalhe ? <span className="text-gray-400"> — {e.detalhe}</span> : null}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <Titulo icon={Hash}>Auditoria</Titulo>
        <dl className="space-y-2 text-xs">
          <div><dt className="text-gray-400">Hash SHA-256 da lista (publicado antes do sorteio)</dt><dd className="font-mono break-all text-navy-500">{s.listaHash}</dd></div>
          <div>
            <dt className="text-gray-400">Fonte do número aleatório</dt>
            <dd className="text-navy-500">
              drand quicknet, rodada <a href={urlDrand(s.drandRound)} target="_blank" rel="noopener noreferrer" className="underline font-mono">{s.drandRound}</a>
              {' '}(publicada em {dataHora(horaRodada)})
            </dd>
          </div>
          {s.drandRandomness && <div><dt className="text-gray-400">Número publicado pelo drand</dt><dd className="font-mono break-all text-navy-500">{s.drandRandomness}</dd></div>}
          {s.semente && <div><dt className="text-gray-400">Semente = SHA-256(número do drand + &quot;:&quot; + hash da lista)</dt><dd className="font-mono break-all text-navy-500">{s.semente}</dd></div>}
          <div><dt className="text-gray-400">Algoritmo</dt><dd className="text-navy-500">{s.algoritmo} — embaralhamento Fisher–Yates com SHA-256 (detalhes em /regras-sorteio)</dd></div>
        </dl>
        <details className="mt-3">
          <summary className="text-xs text-sky-500 cursor-pointer">Ver a lista exata usada no hash</summary>
          <pre className="mt-2 text-[11px] bg-gray-50 rounded-lg p-3 overflow-x-auto">{s.listaCanonica}</pre>
        </details>
        {s.status === 'executado' && s.semente && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <Titulo icon={Dice5}>Confira você mesmo</Titulo>
            <ConferirSorteio lista={s.listaCanonica} hash={s.listaHash} rodada={s.drandRound} semente={s.semente} protocolos={ordemPublicada} />
          </div>
        )}
      </Card>
    </div>
  )
}
