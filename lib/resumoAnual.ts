import 'server-only'

import { classificarProesp, type ClassificacaoTeste } from '@/lib/proesp'
import { calcularIdade, idadeNaData, secondsToMmss } from '@/lib/utils'
import type { AvaliacaoFisicaRow, HistoricoAtletaRow, SexoEnum } from '@/types/database'

// Resumo anual do atleta (ação de fim de ano para os pais). Uma única função
// monta tudo, para a página da equipe (/alunos/[id]/resumo) e a pública
// (/resumo/[token]) mostrarem exatamente o mesmo. Usa o service role: quem
// chama já autorizou (RLS na página da equipe, token na pública).

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

export type Formato = 'int' | 'dec1' | 'dec2' | 'mmss'

export type LinhaTeste = {
  key: string
  label: string
  unidade: string
  formato: Formato
  primeiro: { data: string; valor: number } | null
  ultimo: { data: string; valor: number } | null
  /** positivo = melhorou (testes de tempo já vêm com o sinal invertido); null = só um resultado ou medida corporal */
  melhora: number | null
  classificacao: ClassificacaoTeste | null
}

export type EventoResumo = {
  key: string
  tipo: HistoricoAtletaRow['tipo'] | 'avaliacao' | 'prova' | 'inicio'
  data: string
  titulo: string
  descricao?: string
}

/** Modalidade do triathlon que a conquista lembra — define a cor (cores do escudo). */
export type Modalidade = 'natacao' | 'ciclismo' | 'corrida' | 'ouro'

export type Conquista = { titulo: string; detalhe?: string; modalidade: Modalidade }

/**
 * Mínimo de chamadas lançadas no ano para o resumo mostrar treinos e presença.
 * Abaixo disso a contagem subestima o atleta (ex.: turma em que o treinador não
 * lançou as chamadas), então esses números somem em vez de aparecer baixos.
 */
export const MIN_CHAMADAS = 15

export type ResumoAnual = {
  ano: number
  conquistas: Conquista[]
  geradoEm: string
  aluno: {
    id: string
    nome: string
    primeiroNome: string
    fotoUrl: string | null
    sexo: SexoEnum | null
    idade: number | null
    turma: string | null
    status: string
    /** Entrada na turma atual (matrícula, mudança de turma ou retorno), pelo histórico; sem histórico, a matrícula/cadastro. */
    naTurmaDesde: string | null
  }
  presenca: {
    aulas: number                  // chamadas registradas para o atleta no ano
    presentes: number
    justificadas: number
    faltas: number
    percentual: number | null      // presentes / aulas
    meses: { mes: number; aulas: number; presentes: number }[]  // 12 posições
    maiorSequencia: number         // presenças seguidas (chamadas)
    /** false = poucas chamadas lançadas no ano: treinos e presença não aparecem no resumo. */
    suficiente: boolean
  }
  avaliacoes: {
    quantidade: number
    medidas: LinhaTeste[]
    testes: LinhaTeste[]
    melhorias: number              // testes que melhoraram entre a 1ª e a última do ano
  }
  provas: { id: string; nome: string; data: string; local: string | null; categoria: string | null; tempo: number | null; geral: number | null; categoriaPos: number | null }[]
  timeline: EventoResumo[]
  fotos: { url: string; data: string; titulo: string | null }[]
  mensagem: { texto: string; autor: string | null } | null
}

// Só a estatura: o resumo é para celebrar e circula entre familiares, então
// peso e IMC da criança ficam de fora (continuam no sistema, para a equipe).
const MEDIDAS: [string, string, string, Formato, number][] = [
  ['estatura', 'Estatura', 'cm', 'int', 100],
]
const TESTES: [string, string, string, Formato, number][] = [
  ['resistencia_6min', 'Corrida 6 min', 'm', 'int', 1],
  ['sentar_alcancar', 'Flexibilidade (sentar e alcançar)', 'cm', 'dec1', 1],
  ['forca_abdominal', 'Abdominais em 1 min', 'rep', 'int', 1],
  ['arremesso_medicineball', 'Arremesso de medicine ball', 'm', 'dec2', 1],
  ['salto_horizontal', 'Salto horizontal', 'm', 'dec2', 1],
  ['agilidade', 'Agilidade (quadrado)', 's', 'dec2', 1],
  ['corrida_20m', 'Velocidade 20 m', 's', 'dec2', 1],
  ['resistencia_5min_dabonneville', "Corrida 5 min (Dabonneville)", 'm', 'int', 1],
  ['ciclismo_2km_tempo', 'Ciclismo 2 km', '', 'mmss', 1],
  ['natacao_50m', 'Natação 50 m', '', 'mmss', 1],
  ['natacao_100m', 'Natação 100 m', '', 'mmss', 1],
  ['natacao_12min', 'Natação 12 min', 'm', 'int', 1],
]
const MENOR_MELHOR = new Set(['agilidade', 'corrida_20m', 'ciclismo_2km_tempo', 'natacao_50m', 'natacao_100m'])

const LABEL_HIST: Record<HistoricoAtletaRow['tipo'], string> = {
  matricula: 'Matrícula na ADTRISC',
  mudanca_turma: 'Mudança de turma',
  desligamento: 'Desligamento',
  reativacao: 'Retorno à escolinha',
}

function linhaTeste(
  avs: AvaliacaoFisicaRow[],             // do ano, data crescente
  [key, label, unidade, formato, fator]: [string, string, string, Formato, number],
  sexo: SexoEnum | null,
  nascimento: string | null,
  comparar: boolean,
): LinhaTeste | null {
  const com = avs.filter((a) => a[key as keyof AvaliacaoFisicaRow] != null)
  if (com.length === 0) return null
  const val = (a: AvaliacaoFisicaRow) => Number(a[key as keyof AvaliacaoFisicaRow]) * fator
  const p = com[0]
  const u = com[com.length - 1]
  // Evolução só entre avaliações de datas distintas (o chamador também exige ≥ 2 datas no ano).
  const primeiro = comparar && p.data !== u.data ? { data: p.data, valor: val(p) } : null
  const ultimo = { data: u.data, valor: val(u) }
  let melhora: number | null = null
  if (primeiro && !MEDIDAS.some(([k]) => k === key)) {
    const d = ultimo.valor - primeiro.valor
    melhora = MENOR_MELHOR.has(key) ? -d : d
  }
  const idade = nascimento ? idadeNaData(nascimento, u.data) : null
  const classificacao = classificarProesp(u, sexo, idade)[key] ?? null
  return { key, label, unidade, formato, primeiro, ultimo, melhora, classificacao }
}

/** Maior número de presenças seguidas, na ordem das chamadas (justificada não quebra nem soma). */
function maiorSequencia(chamadas: { presente: boolean; justificada: boolean }[]) {
  let max = 0, atual = 0
  for (const c of chamadas) {
    if (c.presente) { atual++; max = Math.max(max, atual) }
    else if (!c.justificada) atual = 0
  }
  return max
}

function modalidadeDoTeste(key: string): Modalidade {
  if (key.startsWith('natacao')) return 'natacao'
  if (key.startsWith('ciclismo')) return 'ciclismo'
  return 'corrida'
}

function fmtDiff(l: LinhaTeste) {
  const d = Math.abs(l.ultimo!.valor - l.primeiro!.valor)
  if (l.formato === 'mmss') return `${d.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`
  const casas = l.formato === 'int' ? 0 : l.formato === 'dec1' ? 1 : 2
  return `${d.toLocaleString('pt-BR', { maximumFractionDigits: casas })} ${l.unidade}`.trim()
}

const NOME_CURTO: Record<string, string> = {
  resistencia_6min: 'na corrida de 6 minutos',
  sentar_alcancar: 'na flexibilidade',
  forca_abdominal: 'nos abdominais',
  arremesso_medicineball: 'no arremesso de medicine ball',
  salto_horizontal: 'no salto horizontal',
  agilidade: 'na agilidade',
  corrida_20m: 'na velocidade de 20 m',
  resistencia_5min_dabonneville: 'na corrida de 5 minutos',
  ciclismo_2km_tempo: 'nos 2 km de bike',
  natacao_50m: 'nos 50 m de natação',
  natacao_100m: 'nos 100 m de natação',
  natacao_12min: 'na natação de 12 minutos',
}

/**
 * O que vale celebrar no ano, do mais forte para o mais comum. Só entra o que
 * os dados sustentam; o texto é para os pais, então fala de esforço e evolução,
 * nunca de comparação com outras crianças (exceto colocação oficial de prova).
 */
function montarConquistas({ percentual, presentes, sequencia, provas, medidas, testes }: {
  percentual: number | null
  presentes: number
  sequencia: number
  provas: ResumoAnual['provas']
  medidas: LinhaTeste[]
  testes: LinhaTeste[]
}): Conquista[] {
  const out: Conquista[] = []

  for (const p of provas) {
    if (p.categoriaPos != null && p.categoriaPos <= 3) {
      out.push({ titulo: `${p.categoriaPos}º lugar na categoria`, detalhe: p.nome, modalidade: 'ouro' })
    }
  }
  const semPodio = provas.filter((p) => !(p.categoriaPos != null && p.categoriaPos <= 3))
  if (semPodio.length === 1) out.push({ titulo: 'Cruzou a linha de chegada', detalhe: semPodio[0].nome, modalidade: 'corrida' })
  else if (semPodio.length > 1) out.push({ titulo: `Completou ${semPodio.length} provas`, detalhe: semPodio.map((p) => p.nome).join(', '), modalidade: 'corrida' })

  if (percentual != null && percentual >= 85 && presentes >= 10) {
    out.push({ titulo: `Esteve em ${percentual}% dos treinos`, detalhe: 'Constância é o que forma um atleta', modalidade: 'ciclismo' })
  }
  if (sequencia >= 8) out.push({ titulo: `${sequencia} treinos seguidos sem faltar`, modalidade: 'ciclismo' })

  // Maiores melhoras relativas (até duas).
  const melhoras = testes
    .filter((t) => t.melhora != null && t.melhora > 0 && t.primeiro && t.primeiro.valor !== 0)
    .map((t) => ({ t, rel: t.melhora! / Math.abs(t.primeiro!.valor) }))
    .sort((a, b) => b.rel - a.rel)
    .slice(0, 2)
  for (const { t } of melhoras) {
    out.push({
      titulo: `Melhorou ${fmtDiff(t)} ${NOME_CURTO[t.key] ?? t.label.toLowerCase()}`,
      detalhe: t.formato === 'mmss' ? `de ${secondsToMmss(t.primeiro!.valor)} para ${secondsToMmss(t.ultimo!.valor)}` : undefined,
      modalidade: modalidadeDoTeste(t.key),
    })
  }

  const excelentes = testes.filter((t) => t.classificacao?.desempenho === 'Excelência')
  for (const t of excelentes.slice(0, 2)) {
    out.push({ titulo: `Nível excelência ${NOME_CURTO[t.key] ?? t.label.toLowerCase()}`, detalhe: 'Pelas tabelas do PROESP-Br', modalidade: 'ouro' })
  }
  if (excelentes.length === 0) {
    const muitoBom = testes.find((t) => t.classificacao?.desempenho === 'Muito bom')
    if (muitoBom) out.push({ titulo: `Nível muito bom ${NOME_CURTO[muitoBom.key] ?? muitoBom.label.toLowerCase()}`, detalhe: 'Pelas tabelas do PROESP-Br', modalidade: modalidadeDoTeste(muitoBom.key) })
  }

  const estatura = medidas.find((m) => m.key === 'estatura')
  if (estatura?.primeiro && estatura.ultimo && estatura.ultimo.valor - estatura.primeiro.valor >= 2) {
    const cm = Math.round(estatura.ultimo.valor - estatura.primeiro.valor)
    out.push({ titulo: `Cresceu ${cm} cm`, detalhe: 'entre a primeira e a última avaliação', modalidade: 'natacao' })
  }

  return out.slice(0, 6)
}

export async function carregarResumoAnual(db: Db, alunoId: string, ano: number): Promise<ResumoAnual | null> {
  const ini = `${ano}-01-01`
  const fim = `${ano}-12-31`

  const { data: aluno } = await db
    .from('alunos')
    .select('id, nome, foto_url, sexo, data_nascimento, status, turma_id, created_at, turmas:turma_id ( nome )')
    .eq('id', alunoId)
    .maybeSingle()
  if (!aluno) return null

  const [{ data: presRaw }, { data: avsRaw }, { data: histRaw }, { data: resRaw }, { data: resumoRow }] = await Promise.all([
    db.from('presencas').select('data, presente, justificada, turma_id')
      .eq('aluno_id', alunoId).is('deleted_at', null).gte('data', ini).lte('data', fim).order('data'),
    db.from('avaliacoes_fisicas').select('*')
      .eq('aluno_id', alunoId).is('deleted_at', null).gte('data', ini).lte('data', fim).order('data'),
    db.from('historico_atleta').select('*').eq('aluno_id', alunoId).order('data').order('created_at'),
    db.from('resultados_prova')
      .select('id, tempo_total_segundos, colocacao_geral, colocacao_categoria, prova:prova_id ( id, nome, data, local ), categoria:categoria_id ( nome )')
      .eq('aluno_id', alunoId),
    db.from('resumos_anuais').select('mensagem, mensagem_autor').eq('aluno_id', alunoId).eq('ano', ano).maybeSingle(),
  ])

  // ── Presença ────────────────────────────────────────────────────────────
  const pres = (presRaw ?? []) as { data: string; presente: boolean; justificada: boolean; turma_id: string }[]
  const presentes = pres.filter((p) => p.presente).length
  const justificadas = pres.filter((p) => !p.presente && p.justificada).length
  const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, aulas: 0, presentes: 0 }))
  for (const p of pres) {
    const m = meses[Number(p.data.slice(5, 7)) - 1]
    m.aulas++
    if (p.presente) m.presentes++
  }

  // ── Avaliações ──────────────────────────────────────────────────────────
  const avs = (avsRaw ?? []) as AvaliacaoFisicaRow[]
  const sexo = aluno.sexo as SexoEnum | null
  const nasc = aluno.data_nascimento as string | null
  // Avaliações = datas distintas com algum resultado que o resumo mostra (altura
  // ou teste). Uma linha só com peso, por exemplo, não conta: nada dela aparece.
  const camposResumo = [...MEDIDAS, ...TESTES].map(([k]) => k as keyof AvaliacaoFisicaRow)
  const quantidade = new Set(avs.filter((a) => camposResumo.some((k) => a[k] != null)).map((a) => a.data)).size
  // Regra: só existe evolução com pelo menos duas avaliações em datas distintas.
  const comparar = quantidade >= 2
  const medidas = MEDIDAS.map((m) => linhaTeste(avs, m, sexo, nasc, comparar)).filter((x): x is LinhaTeste => x != null)
  const testes = TESTES.map((t) => linhaTeste(avs, t, sexo, nasc, comparar)).filter((x): x is LinhaTeste => x != null)

  // ── Provas do ano ───────────────────────────────────────────────────────
  type Res = {
    id: string; tempo_total_segundos: number | null; colocacao_geral: number | null; colocacao_categoria: number | null
    prova: { id: string; nome: string; data: string; local: string | null } | null; categoria: { nome: string } | null
  }
  const provas = ((resRaw ?? []) as Res[])
    .filter((r) => r.prova && r.prova.data >= ini && r.prova.data <= fim)
    .map((r) => ({
      id: r.id, nome: r.prova!.nome, data: r.prova!.data, local: r.prova!.local,
      categoria: r.categoria?.nome ?? null, tempo: r.tempo_total_segundos,
      geral: r.colocacao_geral, categoriaPos: r.colocacao_categoria,
    }))
    .sort((a, b) => a.data.localeCompare(b.data))

  // ── Linha do tempo (trajetória completa + o que aconteceu no ano) ───────
  const hist = (histRaw ?? []) as HistoricoAtletaRow[]
  const timeline: EventoResumo[] = []
  for (const h of hist) {
    let descricao: string | undefined
    if (h.tipo === 'mudanca_turma') descricao = `${h.turma_anterior_nome ?? '?'} → ${h.turma_nome ?? '?'}`
    else if (h.tipo === 'desligamento') descricao = h.turma_anterior_nome ?? undefined
    else descricao = h.turma_nome ?? undefined
    timeline.push({ key: h.id, tipo: h.tipo, data: h.data, titulo: LABEL_HIST[h.tipo], descricao })
  }
  if (!hist.some((h) => h.tipo === 'matricula')) {
    timeline.unshift({ key: 'inicio', tipo: 'inicio', data: String(aluno.created_at).slice(0, 10), titulo: 'Chegada à ADTRISC' })
  }
  if (pres.length >= MIN_CHAMADAS) {
    const primeira = pres.find((p) => p.presente)
    if (primeira) timeline.push({ key: 'primeira-aula', tipo: 'inicio', data: primeira.data, titulo: `Primeiro treino de ${ano}` })
  }
  for (const data of [...new Set(avs.filter((a) => camposResumo.some((k) => a[k] != null)).map((a) => a.data))]) {
    timeline.push({ key: `ava-${data}`, tipo: 'avaliacao', data, titulo: 'Avaliação física' })
  }
  for (const p of provas) {
    const partes = [p.categoria, p.categoriaPos != null ? `${p.categoriaPos}º na categoria` : null].filter(Boolean)
    timeline.push({ key: `prova-${p.id}`, tipo: 'prova', data: p.data, titulo: p.nome, descricao: partes.join(' · ') || undefined })
  }
  timeline.sort((a, b) => a.data.localeCompare(b.data))

  // ── Fotos: só de treinos em que o atleta estava presente ────────────────
  // Regra estrita: a foto entra apenas se existe presença do atleta NAQUELA
  // turma NAQUELE dia (presente = true). Sem foto assim, a seção não aparece.
  // Nunca completar com fotos de outros dias ou de outras turmas.
  const presencasComFoto = new Set(pres.filter((p) => p.presente).map((p) => `${p.turma_id}|${p.data}`))
  const turmasPresente = [...new Set(pres.filter((p) => p.presente).map((p) => p.turma_id))]
  let fotos: ResumoAnual['fotos'] = []
  if (turmasPresente.length > 0) {
    const { data: fotosRaw } = await db.from('turma_fotos').select('turma_id, url, data, titulo')
      .in('turma_id', turmasPresente).gte('data', ini).lte('data', fim).order('data', { ascending: false })
    fotos = ((fotosRaw ?? []) as { turma_id: string; url: string; data: string; titulo: string | null }[])
      .filter((f) => presencasComFoto.has(`${f.turma_id}|${f.data}`))
      .slice(0, 6)
      .map(({ url, data, titulo }) => ({ url, data, titulo }))
  }

  // "Na turma desde": último evento do histórico que colocou o atleta na turma
  // atual (ex.: Turma 1 → Turma 2). Exibido como "na <turma> desde <mês ano>".
  const entradaTurma = [...hist].reverse().find((h) =>
    h.turma_id === aluno.turma_id && (h.tipo === 'matricula' || h.tipo === 'mudanca_turma' || h.tipo === 'reativacao'))
  const naTurmaDesde = entradaTurma?.data
    ?? hist.find((h) => h.tipo === 'matricula')?.data
    ?? String(aluno.created_at).slice(0, 10)

  const percentual = pres.length ? Math.round((presentes / pres.length) * 100) : null
  const sequencia = maiorSequencia(pres)
  const suficiente = pres.length >= MIN_CHAMADAS
  // Sem registro suficiente, nada de conquista de presença (o número seria baixo demais).
  const conquistas = montarConquistas({ percentual: suficiente ? percentual : null, presentes: suficiente ? presentes : 0, sequencia: suficiente ? sequencia : 0, provas, medidas, testes })

  return {
    ano,
    conquistas,
    geradoEm: new Date().toISOString(),
    aluno: {
      id: aluno.id,
      nome: aluno.nome,
      primeiroNome: String(aluno.nome).split(' ')[0],
      fotoUrl: aluno.foto_url,
      sexo,
      idade: nasc ? calcularIdade(nasc) : null,
      turma: aluno.turmas?.nome ?? null,
      status: aluno.status,
      naTurmaDesde,
    },
    presenca: {
      aulas: pres.length,
      presentes,
      justificadas,
      faltas: pres.length - presentes - justificadas,
      percentual,
      meses,
      maiorSequencia: sequencia,
      suficiente,
    },
    avaliacoes: {
      quantidade,
      medidas,
      testes,
      melhorias: testes.filter((t) => t.melhora != null && t.melhora > 0).length,
    },
    provas,
    timeline,
    fotos,
    mensagem: resumoRow?.mensagem ? { texto: resumoRow.mensagem, autor: resumoRow.mensagem_autor } : null,
  }
}
