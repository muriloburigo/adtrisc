/* eslint-disable @next/next/no-img-element -- <img> simples: sai igual na tela, no link público e no PDF */
import type { ResumoAnual, EventoResumo } from '@/lib/resumoAnual'
import { secondsToMmss } from '@/lib/utils'
import { C, COR_MODALIDADE, MESES, dataBR, valor, iniciais } from './formato'
import { anton, barlow } from './fontes'

// Resumo anual do atleta: o ano contado como uma prova de triathlon.
// As três cores do escudo da ADTRISC são as três modalidades (ciano = natação,
// azul-noite = ciclismo, vermelho = corrida) e guiam toda a página. A peça
// central é o número de peito. O mesmo componente serve a equipe, o link dos
// pais. O PDF é a versão de uma página, ResumoA4 (esta não é impressa).

/** Corda de raia da piscina: o fio que separa as seções. */
function CordaRaia({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`resumo-corda h-[6px] rounded-full ${className}`}
      style={{ background: `repeating-linear-gradient(90deg, ${C.corrida} 0 14px, #fff 14px 22px, ${C.aguaFunda} 22px 36px, #fff 36px 44px)` }} />
  )
}

function Titulo({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="resumo-titulo mb-5">
      <h2 className="font-[family-name:var(--font-anton)] text-[28px] sm:text-[34px] leading-none tracking-[0.01em]" style={{ color: C.noite }}>
        {children}
      </h2>
      {sub && <p className="mt-1.5 text-[15px]" style={{ color: C.cinza }}>{sub}</p>}
    </div>
  )
}

function Medalha({ cor, children, tamanho = 52 }: { cor: string; children: React.ReactNode; tamanho?: number }) {
  return (
    <div className="relative shrink-0 flex flex-col items-center" style={{ width: tamanho }}>
      {/* fita */}
      <div className="flex gap-[3px]" aria-hidden>
        <span className="block w-[11px] h-[14px] -skew-x-[18deg]" style={{ background: C.aguaFunda }} />
        <span className="block w-[11px] h-[14px] skew-x-[18deg]" style={{ background: C.corrida }} />
      </div>
      <div className="-mt-[2px] rounded-full flex items-center justify-center text-white font-[family-name:var(--font-anton)]"
        style={{ width: tamanho, height: tamanho, background: cor, boxShadow: `inset 0 0 0 3px rgba(255,255,255,.35), 0 0 0 2px ${cor}` }}>
        {children}
      </div>
    </div>
  )
}

const MARCO: Record<EventoResumo['tipo'], { cor: string; marca: string }> = {
  inicio: { cor: C.aguaFunda, marca: 'L' },        // largada
  matricula: { cor: C.aguaFunda, marca: 'L' },
  reativacao: { cor: C.aguaFunda, marca: 'R' },
  mudanca_turma: { cor: C.noite, marca: 'T' },     // transição
  desligamento: { cor: '#9AA0B5', marca: '·' },
  avaliacao: { cor: C.noite, marca: 'A' },
  prova: { cor: C.corrida, marca: 'P' },
}

export default function ResumoAnualView({ r }: { r: ResumoAnual }) {
  const { aluno, presenca, avaliacoes, provas, timeline, fotos, mensagem, ano, conquistas } = r
  // Com poucas chamadas lançadas, treinos/presença não aparecem (subestimariam o atleta).
  const mostraTreinos = presenca.suficiente && presenca.presentes > 0
  const numeroPeito = mostraTreinos ? presenca.presentes : ano
  const mesesComAula = presenca.meses.filter((m) => m.aulas > 0)
  const comparou = avaliacoes.testes.some((t) => t.melhora != null)
  const estatura = avaliacoes.medidas.find((m) => m.key === 'estatura')

  const frase = mostraTreinos
    ? `${aluno.primeiroNome} treinou ${presenca.presentes} ${presenca.presentes === 1 ? 'vez' : 'vezes'} com a gente em ${ano}. Aqui está a temporada, braçada por braçada, pedalada por pedalada.`
    : `A temporada ${ano} de ${aluno.primeiroNome} na Escolinha de Triathlon ADTRISC.`

  return (
    <article className={`resumo-anual print:hidden ${anton.variable} ${barlow.variable} font-[family-name:var(--font-barlow)] mx-auto w-full max-w-[780px] text-[16px] leading-relaxed`}
      style={{ background: C.piscina, color: C.tinta }}>
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          @keyframes resumo-pino { from { transform: rotate(-4deg) translateY(18px); opacity: 0 } to { transform: rotate(-1.5deg); opacity: 1 } }
          .resumo-peito { animation: resumo-pino .7s cubic-bezier(.2,.9,.3,1.2) both; }
        }
      `}</style>

      {/* ── Abertura: a piscina e o número de peito ──────────────────────── */}
      <header className="relative overflow-hidden px-5 pt-6 pb-12 sm:px-10 sm:pb-14 sm:rounded-b-[28px]" style={{ background: C.noite }}>
        {/* raias da piscina ao fundo */}
        <div aria-hidden className="absolute inset-0 opacity-[0.10]"
          style={{ background: `repeating-linear-gradient(180deg, transparent 0 86px, ${C.agua} 86px 90px)` }} />
        <div className="relative flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="ADTRISC" width={46} height={46} className="rounded-[10px] bg-white p-[3px]" />
            <p className="text-white/80 text-[13px] leading-tight">Escolinha de Triathlon<br /><span className="text-white font-semibold">ADTRISC · São José</span></p>
          </div>
          <p className="font-[family-name:var(--font-anton)] text-[34px] leading-none" style={{ color: C.agua }}>{ano}</p>
        </div>

        {/* número de peito */}
        <div className="resumo-peito resumo-bloco relative mx-auto mt-9 max-w-[560px] -rotate-[1.5deg] rounded-[14px] bg-white shadow-[0_18px_40px_-12px_rgba(0,0,0,.55)] overflow-hidden">
          {/* furos dos alfinetes */}
          {['left-3 top-3', 'right-3 top-3', 'left-3 bottom-3', 'right-3 bottom-3'].map((pos) => (
            <span key={pos} aria-hidden className={`absolute ${pos} z-10 w-3 h-3 rounded-full border-2`} style={{ borderColor: '#C9CEDD', background: C.piscina }} />
          ))}
          <div className="flex items-center justify-between px-8 py-2 text-white text-[13px] font-semibold" style={{ background: C.corrida }}>
            <span>Temporada {ano}</span>
            <span>Escolinha de Triathlon</span>
          </div>
          <div className="flex items-center gap-4 sm:gap-6 px-6 sm:px-8 pt-5 pb-3">
            {aluno.fotoUrl ? (
              <img src={aluno.fotoUrl} alt={aluno.nome} width={124} height={124}
                className="w-[104px] h-[104px] sm:w-[124px] sm:h-[124px] rounded-[12px] object-cover object-[50%_40%] shrink-0"
                style={{ outline: `4px solid ${C.agua}`, outlineOffset: 2 }} />
            ) : (
              <div className="w-[104px] h-[104px] sm:w-[124px] sm:h-[124px] rounded-[12px] shrink-0 flex items-center justify-center text-white font-[family-name:var(--font-anton)] text-[44px]"
                style={{ background: C.noite, outline: `4px solid ${C.agua}`, outlineOffset: 2 }}>
                {iniciais(aluno.nome)}
              </div>
            )}
            <div className="min-w-0 flex-1 text-right">
              <p className="font-[family-name:var(--font-anton)] leading-[0.85] tabular-nums text-[96px] sm:text-[132px]" style={{ color: C.noite }}>
                {numeroPeito}
              </p>
              {mostraTreinos && <p className="text-[14px] font-semibold -mt-0.5" style={{ color: C.cinza }}>treinos na temporada</p>}
            </div>
          </div>
          <div className="px-6 sm:px-8 pb-4">
            <p className="font-[family-name:var(--font-anton)] uppercase text-[30px] sm:text-[38px] leading-[1.02] tracking-[0.015em]" style={{ color: C.noite }}>
              {aluno.nome}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 px-8 py-2.5 text-[14px] text-white" style={{ background: C.noite }}>
            <span className="font-semibold">{aluno.turma ?? 'ADTRISC'}</span>
            <span className="text-white/75">
              {aluno.idade != null ? `${aluno.idade} anos` : ''}
              {aluno.desde ? `${aluno.idade != null ? ', ' : ''}na equipe desde ${dataBR(aluno.desde, { month: 'long', year: 'numeric' })}` : ''}
            </span>
          </div>
        </div>
      </header>

      <div className="px-5 sm:px-10 pb-12">
        <p className="resumo-bloco mx-auto max-w-[560px] -mt-0 pt-8 text-center text-[19px] sm:text-[21px] leading-snug font-semibold" style={{ color: C.noite }}>
          {frase}
        </p>

        {/* ── Conquistas ─────────────────────────────────────────────────── */}
        {conquistas.length > 0 && (
          <section className="mt-10">
            <Titulo sub="O que mais merece ser comemorado este ano.">Conquistas da temporada</Titulo>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-5">
              {conquistas.map((c, i) => (
                <li key={i} className="resumo-bloco flex items-center gap-4">
                  <Medalha cor={COR_MODALIDADE[c.modalidade]} tamanho={50}>
                    <span className="text-[20px]">★</span>
                  </Medalha>
                  <div className="min-w-0">
                    <p className="font-bold text-[17px] leading-snug" style={{ color: C.noite }}>{c.titulo}</p>
                    {c.detalhe && <p className="text-[14px] leading-snug" style={{ color: C.cinza }}>{c.detalhe}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ── Treinos: um ponto por chamada ──────────────────────────────── */}
        {mostraTreinos && (
          <section className="resumo-bloco mt-12">
            <CordaRaia className="mb-8" />
            <Titulo sub={`Cada ponto é um treino. ${presenca.presentes} de ${presenca.aulas} com presença${presenca.percentual != null ? `, ${presenca.percentual}% do ano` : ''}.`}>
              Treino a treino
            </Titulo>
            <div className="rounded-[18px] bg-white px-4 sm:px-6 py-5">
              <div className="space-y-2.5">
                {mesesComAula.map((m) => (
                  <div key={m.mes} className="flex items-center gap-3">
                    <span className="w-8 shrink-0 text-[13px] font-semibold capitalize" style={{ color: C.cinza }}>{MESES[m.mes - 1]}</span>
                    <div className="flex flex-wrap gap-[5px] flex-1">
                      {Array.from({ length: m.aulas }, (_, i) => (
                        <span key={i} className="block w-[13px] h-[13px] rounded-full"
                          style={i < m.presentes ? { background: C.aguaFunda } : { boxShadow: 'inset 0 0 0 2px #D5DAE6' }} />
                      ))}
                    </div>
                    <span className="w-6 shrink-0 text-right font-[family-name:var(--font-anton)] text-[17px]" style={{ color: C.noite }}>{m.presentes}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-3 border-t border-[#EEF0F5] flex flex-wrap gap-x-6 gap-y-1 text-[13px]" style={{ color: C.cinza }}>
                <span className="flex items-center gap-1.5"><i className="block w-[11px] h-[11px] rounded-full" style={{ background: C.aguaFunda }} />presente</span>
                <span className="flex items-center gap-1.5"><i className="block w-[11px] h-[11px] rounded-full" style={{ boxShadow: 'inset 0 0 0 2px #D5DAE6' }} />ausente</span>
                {presenca.maiorSequencia >= 3 && (
                  <span className="font-semibold" style={{ color: C.noite }}>Melhor sequência: {presenca.maiorSequencia} treinos seguidos</span>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ── Evolução física ─────────────────────────────────────────────── */}
        {avaliacoes.testes.length > 0 && (
          <section className="mt-12">
            <CordaRaia className="mb-8" />
            <Titulo sub={comparou
              ? `Da primeira à última avaliação de ${ano}${estatura?.ultimo ? `. Altura atual: ${valor(estatura.ultimo.valor, estatura)}` : ''}.`
              : `Resultados da avaliação física de ${ano}.`}>
              Evolução física
            </Titulo>
            <div className="rounded-[18px] bg-white overflow-hidden">
              {avaliacoes.testes.map((t, i) => {
                // Página de celebração: nível só quando é motivo de orgulho, e o
                // "antes → agora" só quando melhorou (o resto fica no sistema, para a equipe).
                const d = t.classificacao?.desempenho
                const nivel = d === 'Bom' || d === 'Muito bom' || d === 'Excelência' ? d : null
                const melhorou = t.melhora != null && t.melhora > 0
                return (
                  <div key={t.key} className={`resumo-bloco flex items-center gap-3 px-4 sm:px-6 py-3 ${i ? 'border-t border-[#EEF0F5]' : ''}`}>
                    <span className="w-1.5 self-stretch rounded-full shrink-0" style={{ background: COR_MODALIDADE[t.key.startsWith('natacao') ? 'natacao' : t.key.startsWith('ciclismo') ? 'ciclismo' : 'corrida'] }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-semibold leading-tight" style={{ color: C.noite }}>{t.label}</p>
                      {nivel && <p className="text-[13px]" style={{ color: nivel === 'Excelência' ? C.ouro : C.cinza }}>Nível {nivel.toLowerCase()}</p>}
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="whitespace-nowrap">
                        {melhorou && t.primeiro && <span className="text-[14px] mr-2" style={{ color: '#A4AAC0' }}>{valor(t.primeiro.valor, t)} →</span>}
                        <span className="font-[family-name:var(--font-anton)] text-[22px]" style={{ color: melhorou ? C.aguaFunda : C.noite }}>{t.ultimo ? valor(t.ultimo.valor, t) : '—'}</span>
                      </p>
                      {melhorou && <p className="text-[12px] font-bold" style={{ color: C.aguaFunda }}>melhorou</p>}
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-2.5 text-[12px]" style={{ color: C.cinza }}>
              Níveis pelas tabelas do PROESP-Br, para o sexo e a idade na data do teste.{comparou ? ' Nos testes de tempo, menos é melhor.' : ''}
            </p>
          </section>
        )}

        {/* ── Provas ─────────────────────────────────────────────────────── */}
        {provas.length > 0 && (
          <section className="mt-12">
            <CordaRaia className="mb-8" />
            <Titulo sub={provas.length === 1 ? 'Uma linha de chegada cruzada.' : `${provas.length} linhas de chegada cruzadas.`}>Provas</Titulo>
            <div className="grid sm:grid-cols-2 gap-4">
              {provas.map((p) => {
                const podio = p.categoriaPos != null && p.categoriaPos <= 3
                return (
                  <div key={p.id} className="resumo-bloco flex items-center gap-4 rounded-[18px] bg-white p-4">
                    <Medalha cor={podio ? C.ouro : C.noite} tamanho={60}>
                      <span className="text-[24px] leading-none">{p.categoriaPos != null ? `${p.categoriaPos}º` : '✓'}</span>
                    </Medalha>
                    <div className="min-w-0">
                      <p className="font-bold text-[16px] leading-snug" style={{ color: C.noite }}>{p.nome}</p>
                      <p className="text-[13px]" style={{ color: C.cinza }}>{dataBR(p.data)}{p.local ? `, ${p.local}` : ''}</p>
                      <p className="mt-1 text-[14px]" style={{ color: C.tinta }}>
                        {p.categoria}{p.tempo != null ? `${p.categoria ? ' em ' : ''}${secondsToMmss(p.tempo)}` : ''}
                      </p>
                      {p.categoriaPos != null && (
                        <p className="text-[13px] font-bold" style={{ color: podio ? C.ouro : C.corrida }}>
                          {p.categoriaPos}º lugar na categoria{p.geral != null ? `, ${p.geral}º na geral` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* ── Percurso ───────────────────────────────────────────────────── */}
        {timeline.length > 0 && (
          <section className="mt-12">
            <CordaRaia className="mb-8" />
            <Titulo sub="Os marcos da caminhada até aqui.">O percurso</Titulo>
            <ol className="relative pl-1">
              {/* traçado em três modalidades */}
              <div aria-hidden className="absolute left-[17px] top-3 bottom-3 w-[4px] rounded-full"
                style={{ background: `linear-gradient(180deg, ${C.aguaFunda} 0 33%, ${C.noite} 33% 66%, ${C.corrida} 66% 100%)` }} />
              {timeline.map((ev) => {
                const m = MARCO[ev.tipo]
                return (
                  <li key={ev.key} className="resumo-bloco relative flex items-start gap-4 py-2">
                    <span className="z-10 w-[30px] h-[30px] shrink-0 rounded-full flex items-center justify-center text-[13px] text-white font-[family-name:var(--font-anton)]"
                      style={{ background: m.cor, boxShadow: `0 0 0 4px ${C.piscina}` }}>
                      {m.marca}
                    </span>
                    <div className="pt-0.5 min-w-0">
                      <p className="text-[13px]" style={{ color: C.cinza }}>{dataBR(ev.data)}</p>
                      <p className="font-semibold leading-snug" style={{ color: C.noite }}>{ev.titulo}</p>
                      {ev.descricao && <p className="text-[14px]" style={{ color: C.cinza }}>{ev.descricao}</p>}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        )}

        {/* ── Fotos ──────────────────────────────────────────────────────── */}
        {fotos.length > 0 && (
          <section className="resumo-fotos mt-12">
            <CordaRaia className="mb-8" />
            <Titulo>Momentos do ano</Titulo>
            <div className="grid grid-cols-3 gap-2">
              {fotos.map((f, i) => (
                <figure key={f.url} className={`relative overflow-hidden rounded-[12px] bg-[#D5DAE6] ${i === 0 ? 'col-span-2 row-span-2' : ''} aspect-square`}>
                  <img src={f.url} alt={f.titulo ?? `Treino de ${dataBR(f.data)}`} className="absolute inset-0 w-full h-full object-cover" />
                  <figcaption className="absolute bottom-1.5 left-2 text-[11px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.6)]">
                    {dataBR(f.data, { day: 'numeric', month: 'short' })}
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* ── Recado do treinador ─────────────────────────────────────────── */}
        {mensagem && (
          <section className="resumo-bloco mt-12">
            <figure className="relative rounded-[22px] px-6 sm:px-9 pt-16 pb-7 text-white overflow-hidden" style={{ background: C.noite }}>
              <span aria-hidden className="absolute top-5 left-6 sm:left-9 font-[family-name:var(--font-anton)] text-[72px] leading-[0.8]" style={{ color: C.agua }}>“</span>
              <blockquote className="relative text-[18px] sm:text-[20px] leading-[1.55] whitespace-pre-line">{mensagem.texto}</blockquote>
              {mensagem.autor && <figcaption className="relative mt-4 font-semibold" style={{ color: C.agua }}>{mensagem.autor}</figcaption>}
            </figure>
          </section>
        )}

        {/* ── Chegada ────────────────────────────────────────────────────── */}
        <footer className="resumo-bloco mt-14 flex flex-col items-center text-center">
          <img src="/logo-escolinha.png" alt="Escolinha de Triathlon ADTRISC" width={110} height={104} className="w-[120px] h-auto rounded-[20px] bg-white p-2 shadow-[0_6px_20px_-8px_rgba(12,20,61,.35)]" />
          <p className="mt-3 font-[family-name:var(--font-anton)] text-[30px] leading-none" style={{ color: C.noite }}>Nos vemos em {ano + 1}</p>
          <p className="mt-2 text-[15px] max-w-[420px]" style={{ color: C.cinza }}>
            Obrigado por fazer parte da temporada, {aluno.primeiroNome}. A família ADTRISC tem orgulho de você.
          </p>
          <p className="mt-6 text-[11px]" style={{ color: '#A4AAC0' }}>
            Associação Desportiva Triatlética de Santa Catarina. Resumo gerado em {new Date(r.geradoEm).toLocaleDateString('pt-BR')}.
          </p>
        </footer>
      </div>
    </article>
  )
}
