/* eslint-disable @next/next/no-img-element -- <img> simples: sai igual na impressão */
import type { ResumoAnual } from '@/lib/resumoAnual'
import { secondsToMmss } from '@/lib/utils'
import { anton, barlow } from './fontes'
import { C, COR_MODALIDADE, MESES, dataBR, valor, iniciais } from './formato'

// Resumo anual em UMA folha A4: é o que sai no "Baixar PDF" / "Salvar PDF".
// Fica escondido na tela (a página longa é a versão de tela) e é o único
// conteúdo impresso. Medidas em mm, folha fixa de 210 × 297 mm com overflow
// cortado: o conteúdo é limitado (conquistas, testes, provas, fotos) para
// nunca passar de uma página.

const MAX_CONQUISTAS = 4

/**
 * Orçamento da coluna da direita (~92 mm úteis): cada teste ocupa ~9 mm e cada
 * prova ~14 mm. Com muitas provas, mostra menos testes (os que melhoraram
 * primeiro) e no máximo 3 provas, com "e mais N".
 */
function orcamento(nTestes: number, nProvas: number) {
  let provas = Math.min(nProvas, 3)
  let testes = Math.min(nTestes, 8, Math.floor((92 - provas * 14) / 9))
  if (testes < Math.min(nTestes, 5) && provas > 2) {
    provas = 2
    testes = Math.min(nTestes, 8, Math.floor((92 - provas * 14) / 9))
  }
  return { testes, provas }
}

function TituloA4({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-[family-name:var(--font-anton)] text-[15pt] leading-none mb-[3mm]" style={{ color: C.noite }}>
      {children}
    </h2>
  )
}

export default function ResumoA4({ r }: { r: ResumoAnual }) {
  const { aluno, presenca, avaliacoes, provas, fotos, mensagem, ano, conquistas } = r
  // Com poucas chamadas lançadas, treinos/presença não aparecem (subestimariam o atleta).
  const mostraTreinos = presenca.suficiente && presenca.presentes > 0
  const numeroPeito = mostraTreinos ? presenca.presentes : ano
  const meses = mostraTreinos ? presenca.meses.filter((m) => m.aulas > 0) : []
  const comparou = avaliacoes.testes.some((t) => t.melhora != null)
  // Na folha: primeiro os testes em que melhorou, depois os de nível bom ou melhor, depois os demais.
  const peso = (t: (typeof avaliacoes.testes)[number]) =>
    (t.melhora != null && t.melhora > 0 ? 0 : ['Bom', 'Muito bom', 'Excelência'].includes(t.classificacao?.desempenho ?? '') ? 1 : 2)
  const lim = orcamento(avaliacoes.testes.length, provas.length)
  const testes = [...avaliacoes.testes].sort((a, b) => peso(a) - peso(b)).slice(0, lim.testes)
  const estatura = avaliacoes.medidas.find((m) => m.key === 'estatura')
  const numeros = [
    ...(mostraTreinos ? [
      { v: String(presenca.presentes), l: 'treinos' },
      { v: presenca.percentual != null ? `${presenca.percentual}%` : '—', l: 'de presença' },
    ] : []),
    { v: String(avaliacoes.quantidade), l: avaliacoes.quantidade === 1 ? 'avaliação física' : 'avaliações físicas' },
    { v: String(provas.length), l: provas.length === 1 ? 'prova' : 'provas' },
    ...(!mostraTreinos ? [{ v: String(conquistas.length), l: conquistas.length === 1 ? 'conquista' : 'conquistas' }] : []),
  ]
  // Faixa de baixo: recado (se houver) e fotos de treinos em que esteve presente.
  const fotosFaixa = fotos.slice(0, mensagem ? 2 : 4)
  const temFaixa = !!mensagem || fotosFaixa.length > 0
  // Pontos menores quando o mês tem muitos treinos, para caber na coluna.
  const maxAulas = Math.max(1, ...meses.map((m) => m.aulas))
  const ponto = maxAulas > 20 ? 1.9 : maxAulas > 14 ? 2.4 : 2.9

  return (
    <div className={`resumo-a4 hidden print:block ${anton.variable} ${barlow.variable} font-[family-name:var(--font-barlow)]`}>
      <style>{`
        @media print {
          @page { size: A4; margin: 0; }
          html, body { background: #fff !important; }
          .resumo-a4, .resumo-a4 * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="relative w-[210mm] h-[297mm] overflow-hidden flex flex-col" style={{ background: C.piscina, color: C.tinta }}>

        {/* ── Cabeçalho com o número de peito ─────────────────────────── */}
        <header className="relative overflow-hidden px-[12mm] pt-[9mm] pb-[8mm]" style={{ background: C.noite }}>
          <div aria-hidden className="absolute inset-0 opacity-[0.08]"
            style={{ background: `repeating-linear-gradient(180deg, transparent 0 13mm, ${C.agua} 13mm 13.6mm)` }} />
          <div aria-hidden className="absolute -right-[18mm] -top-[10mm] w-[16mm] h-[110mm] rotate-[28deg]" style={{ background: C.aguaFunda }} />
          <div aria-hidden className="absolute -right-[5mm] -top-[12mm] w-[7mm] h-[110mm] rotate-[28deg]" style={{ background: C.corrida }} />

          <div className="relative flex items-start gap-[8mm]">
            <div className="w-[52mm] shrink-0 text-white">
              <div className="flex items-center gap-[3mm]">
                <img src="/logo.png" alt="ADTRISC" className="w-[12mm] h-[12mm] rounded-[2.5mm] bg-white p-[0.6mm]" />
                <p className="text-[8.5pt] leading-tight text-white/80">Escolinha de Triathlon<br /><span className="text-white font-semibold">ADTRISC · São José</span></p>
              </div>
              <p className="mt-[7mm] font-[family-name:var(--font-anton)] text-[26pt] leading-[0.95]" style={{ color: C.agua }}>Temporada<br />{ano}</p>
              <p className="mt-[3mm] text-[9pt] leading-snug text-white/75">Retrospectiva de {aluno.primeiroNome} na Escolinha de Triathlon ADTRISC.</p>
            </div>

            {/* número de peito */}
            <div className="relative flex-1 -rotate-[1.5deg] rounded-[3mm] bg-white overflow-hidden shadow-[0_3mm_6mm_-2mm_rgba(0,0,0,.5)]">
              {['left-[2mm] top-[2mm]', 'right-[2mm] top-[2mm]', 'left-[2mm] bottom-[2mm]', 'right-[2mm] bottom-[2mm]'].map((pos) => (
                <span key={pos} aria-hidden className={`absolute ${pos} z-10 w-[2.2mm] h-[2.2mm] rounded-full border-[0.4mm]`} style={{ borderColor: '#C9CEDD', background: C.piscina }} />
              ))}
              <div className="flex justify-between px-[6mm] py-[1.4mm] text-white text-[8pt] font-semibold" style={{ background: C.corrida }}>
                <span>ADTRISC {ano}</span><span>Escolinha de Triathlon</span>
              </div>
              <div className="flex items-center gap-[4mm] px-[5mm] pt-[3mm]">
                {aluno.fotoUrl ? (
                  <img src={aluno.fotoUrl} alt={aluno.nome} className="w-[30mm] h-[30mm] rounded-[2mm] object-cover object-[50%_40%] shrink-0"
                    style={{ outline: `0.8mm solid ${C.agua}`, outlineOffset: '0.4mm' }} />
                ) : (
                  <div className="w-[30mm] h-[30mm] rounded-[2mm] shrink-0 flex items-center justify-center text-white font-[family-name:var(--font-anton)] text-[26pt]"
                    style={{ background: C.noite, outline: `0.8mm solid ${C.agua}`, outlineOffset: '0.4mm' }}>
                    {iniciais(aluno.nome)}
                  </div>
                )}
                <div className="flex-1 text-right">
                  <p className="font-[family-name:var(--font-anton)] text-[60pt] leading-[0.85]" style={{ color: C.noite }}>{numeroPeito}</p>
                  {mostraTreinos && <p className="text-[8.5pt] font-semibold" style={{ color: C.cinza }}>treinos na temporada</p>}
                </div>
              </div>
              <p className="px-[5mm] pt-[2mm] pb-[2.5mm] font-[family-name:var(--font-anton)] uppercase leading-[1.02]"
                style={{ color: C.noite, fontSize: aluno.nome.length > 28 ? '15pt' : aluno.nome.length > 20 ? '18pt' : '21pt' }}>
                {aluno.nome}
              </p>
              <div className="flex justify-between px-[6mm] py-[1.6mm] text-white text-[8pt]" style={{ background: C.noite }}>
                <span className="font-semibold">{aluno.turma ?? 'ADTRISC'}</span>
                <span className="text-white/75">{aluno.idade != null ? `${aluno.idade} anos` : ''}{aluno.desde ? `${aluno.idade != null ? ', ' : ''}na equipe desde ${dataBR(aluno.desde, { month: 'short', year: 'numeric' })}` : ''}</span>
              </div>
            </div>
          </div>
        </header>

        {/* ── Números do ano ───────────────────────────────────────────── */}
        <div className={`grid ${numeros.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} mx-[12mm] -mt-[4mm] relative rounded-[3mm] bg-white shadow-[0_1mm_3mm_rgba(12,20,61,.08)]`}>
          {numeros.map((n, i) => (
            <div key={n.l} className={`py-[3mm] text-center ${i ? 'border-l border-[#EEF0F5]' : ''}`}>
              <p className="font-[family-name:var(--font-anton)] text-[22pt] leading-none" style={{ color: n.l === 'de presença' ? C.aguaFunda : C.noite }}>{n.v}</p>
              <p className="mt-[1mm] text-[8pt] font-semibold" style={{ color: C.cinza }}>{n.l}</p>
            </div>
          ))}
        </div>

        {/* ── Duas colunas ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-[8mm] px-[12mm] pt-[7mm] shrink-0">
          <div className="min-w-0 flex flex-col gap-[6mm]">
            {conquistas.length > 0 && (
              <section>
                <TituloA4>Conquistas da temporada</TituloA4>
                <ul className="space-y-[2.4mm]">
                  {conquistas.slice(0, MAX_CONQUISTAS).map((c, i) => (
                    <li key={i} className="flex items-start gap-[2.5mm]">
                      <span className="mt-[0.3mm] w-[6mm] h-[6mm] shrink-0 rounded-full flex items-center justify-center text-white text-[8pt]"
                        style={{ background: COR_MODALIDADE[c.modalidade], boxShadow: `0 0 0 0.5mm ${COR_MODALIDADE[c.modalidade]}, inset 0 0 0 0.5mm rgba(255,255,255,.35)` }}>★</span>
                      <div className="min-w-0">
                        <p className="text-[9.5pt] font-bold leading-tight" style={{ color: C.noite }}>{c.titulo}</p>
                        {c.detalhe && <p className="text-[7.5pt] leading-snug truncate" style={{ color: C.cinza }}>{c.detalhe}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {meses.length > 0 && (
              <section>
                <TituloA4>Treino a treino</TituloA4>
                <div className="rounded-[2.5mm] bg-white px-[3.5mm] py-[3mm]">
                  <div className="space-y-[1.4mm]">
                    {meses.map((m) => (
                      <div key={m.mes} className="flex items-center gap-[2mm]">
                        <span className="w-[6mm] shrink-0 text-[7.5pt] font-semibold capitalize" style={{ color: C.cinza }}>{MESES[m.mes - 1]}</span>
                        <div className="flex flex-wrap gap-[0.8mm] flex-1">
                          {Array.from({ length: m.aulas }, (_, i) => (
                            <span key={i} className="block rounded-full" style={{
                              width: `${ponto}mm`, height: `${ponto}mm`,
                              ...(i < m.presentes ? { background: C.aguaFunda } : { boxShadow: 'inset 0 0 0 0.35mm #C9CEDD' }),
                            }} />
                          ))}
                        </div>
                        <span className="w-[5mm] text-right font-[family-name:var(--font-anton)] text-[9pt]" style={{ color: C.noite }}>{m.presentes}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-[2mm] text-[7.5pt]" style={{ color: C.cinza }}>
                    Cada ponto é um treino: azul presente, vazio ausente.
                    {presenca.maiorSequencia >= 3 ? ` Melhor sequência: ${presenca.maiorSequencia} seguidos.` : ''}
                  </p>
                </div>
              </section>
            )}
          </div>

          <div className="min-w-0 flex flex-col gap-[6mm]">
            {testes.length > 0 && (
              <section>
                <TituloA4>{comparou ? 'Evolução física' : 'Avaliação física'}</TituloA4>
                <div className="rounded-[2.5mm] bg-white overflow-hidden">
                  {testes.map((t, i) => {
                    const d = t.classificacao?.desempenho
                    const nivel = d === 'Bom' || d === 'Muito bom' || d === 'Excelência' ? d : null
                    const melhorou = t.melhora != null && t.melhora > 0
                    const mod = t.key.startsWith('natacao') ? 'natacao' : t.key.startsWith('ciclismo') ? 'ciclismo' : 'corrida'
                    return (
                      <div key={t.key} className={`flex items-center gap-[2mm] px-[3mm] py-[1.6mm] ${i ? 'border-t border-[#EEF0F5]' : ''}`}>
                        <span className="w-[0.9mm] self-stretch rounded-full shrink-0" style={{ background: COR_MODALIDADE[mod] }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-[8.5pt] font-semibold leading-tight truncate" style={{ color: C.noite }}>{t.label}</p>
                          {nivel && <p className="text-[7pt]" style={{ color: nivel === 'Excelência' ? C.ouro : C.cinza }}>Nível {nivel.toLowerCase()}</p>}
                        </div>
                        <p className="text-right whitespace-nowrap">
                          {melhorou && t.primeiro && <span className="text-[7.5pt] mr-[1mm]" style={{ color: '#A4AAC0' }}>{valor(t.primeiro.valor, t)} →</span>}
                          <span className="font-[family-name:var(--font-anton)] text-[11pt]" style={{ color: melhorou ? C.aguaFunda : C.noite }}>{t.ultimo ? valor(t.ultimo.valor, t) : '—'}</span>
                        </p>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-[1.2mm] text-[6.5pt]" style={{ color: C.cinza }}>
                  {estatura?.ultimo ? `Altura atual: ${valor(estatura.ultimo.valor, estatura)}. ` : ''}Níveis do PROESP-Br para sexo e idade.
                </p>
              </section>
            )}

            {provas.length > 0 && (
              <section>
                <TituloA4>Provas</TituloA4>
                <div className="space-y-[2mm]">
                  {provas.slice(-lim.provas).map((p) => {
                    const podio = p.categoriaPos != null && p.categoriaPos <= 3
                    return (
                      <div key={p.id} className="flex items-center gap-[3mm] rounded-[2.5mm] bg-white px-[3mm] py-[2mm]">
                        <span className="w-[10mm] h-[10mm] shrink-0 rounded-full flex items-center justify-center text-white font-[family-name:var(--font-anton)] text-[11pt]"
                          style={{ background: podio ? C.ouro : C.noite, boxShadow: `inset 0 0 0 0.6mm rgba(255,255,255,.35)` }}>
                          {p.categoriaPos != null ? `${p.categoriaPos}º` : '✓'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[8.5pt] font-bold leading-tight line-clamp-2" style={{ color: C.noite }}>{p.nome}</p>
                          <p className="text-[7.5pt]" style={{ color: C.cinza }}>
                            {dataBR(p.data, { day: 'numeric', month: 'short' })}{p.tempo != null ? ` · ${secondsToMmss(p.tempo)}` : ''}{p.categoriaPos != null ? ` · ${p.categoriaPos}º na categoria` : ''}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                  {provas.length > lim.provas && (
                    <p className="text-[7.5pt]" style={{ color: C.cinza }}>e mais {provas.length - lim.provas} {provas.length - lim.provas === 1 ? 'prova' : 'provas'} na temporada.</p>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* ── Recado e fotos ───────────────────────────────────────────── */}
        {temFaixa ? (
          <div className={`flex gap-[3mm] px-[12mm] pt-[6mm] flex-1 min-h-[34mm] items-stretch ${mensagem ? 'max-h-[50mm]' : 'max-h-[78mm]'}`}>
            {mensagem && (
              <figure className="flex-1 min-w-0 self-start max-h-full rounded-[3mm] px-[5mm] py-[3.5mm] text-white overflow-hidden" style={{ background: C.noite }}>
                <blockquote className="text-[9pt] leading-[1.45] line-clamp-5 whitespace-pre-line">“{mensagem.texto}”</blockquote>
                {mensagem.autor && <figcaption className="mt-[1.5mm] text-[8pt] font-semibold" style={{ color: C.agua }}>{mensagem.autor}</figcaption>}
              </figure>
            )}
            {fotosFaixa.map((f) => (
              <img key={f.url} src={f.url} alt={f.titulo ?? `Treino de ${dataBR(f.data)}`}
                className={`${mensagem ? 'w-[44mm]' : 'flex-1 min-w-0'} h-full min-h-0 rounded-[3mm] object-cover`} />
            ))}
          </div>
        ) : <div className="flex-1" />}

        {/* ── Rodapé ───────────────────────────────────────────────────── */}
        <footer className="mt-auto flex items-center gap-[4mm] px-[12mm] pt-[5mm] pb-[8mm] shrink-0">
          <img src="/logo-escolinha.png" alt="Escolinha de Triathlon ADTRISC" className="w-[15mm] h-auto rounded-[2mm] bg-white p-[0.8mm]" />
          <div className="flex-1">
            <p className="font-[family-name:var(--font-anton)] text-[14pt] leading-none" style={{ color: C.noite }}>Nos vemos em {ano + 1}</p>
            <p className="mt-[1mm] text-[8pt]" style={{ color: C.cinza }}>Associação Desportiva Triatlética de Santa Catarina. Gerado em {new Date(r.geradoEm).toLocaleDateString('pt-BR')}.</p>
          </div>
          <div aria-hidden className="w-[42mm] h-[1.6mm] rounded-full"
            style={{ background: `repeating-linear-gradient(90deg, ${C.corrida} 0 3mm, #fff 3mm 4.5mm, ${C.aguaFunda} 4.5mm 7.5mm, #fff 7.5mm 9mm)` }} />
        </footer>
      </div>
    </div>
  )
}
