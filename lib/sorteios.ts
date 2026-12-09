import 'server-only'

// Leitura e execução dos sorteios de vagas (as ações de quem usa a tela ficam
// em app/(dashboard)/candidatos/sorteios/actions.ts). Recebe o client de
// service role; quem chama já autorizou a turma.
import { logAudit } from '@/lib/audit'
import { mesmaPessoa } from '@/lib/nomes'
import { calcularIdade } from '@/lib/utils'
import { buscarDrand, horarioDaRodada, ordemSorteada } from '@/lib/sorteio'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

export const MOTIVOS_EXCLUSAO = {
  idade_fora_da_faixa: 'Idade fora da faixa da turma',
  inscricao_duplicada: 'Inscrição duplicada',
  ja_matriculado: 'Já é atleta da ADTRISC',
  desistiu_antes: 'Desistiu antes do sorteio',
  dados_invalidos: 'Dados inválidos',
  outro: 'Outro motivo',
} as const
export type MotivoExclusao = keyof typeof MOTIVOS_EXCLUSAO

export const STATUS_CANDIDATO: Record<string, { label: string; variant: 'gray' | 'green' | 'yellow' | 'sky' | 'red' }> = {
  pendente:     { label: 'Aguardando sorteio', variant: 'gray' },
  sorteado:     { label: 'Aguardando entrada', variant: 'green' },
  nao_sorteado: { label: 'Lista de espera',    variant: 'yellow' },
  convertido:   { label: 'Na turma',           variant: 'sky' },
  desistente:   { label: 'Desistiu',           variant: 'red' },
  expirado:     { label: 'Prazo expirado',     variant: 'red' },
}

export type Vagas = {
  capacidade: number
  ativos: number
  aguardando: number  // sorteados/chamados ainda sem entrar
  fila: number        // lista de espera de sorteios anteriores (tem prioridade)
  livres: number      // capacidade − ativos − aguardando
  paraSorteio: number // livres − fila (o que um novo sorteio pode oferecer)
}

export async function vagasDaTurma(admin: Db, turmaId: string): Promise<Vagas> {
  const [{ data: turma }, { count: ativos }, { count: aguardando }, { count: fila }] = await Promise.all([
    admin.from('turmas').select('capacidade').eq('id', turmaId).single(),
    admin.from('alunos').select('id', { count: 'exact', head: true }).eq('turma_id', turmaId).eq('status', 'ativo'),
    admin.from('candidatos').select('id', { count: 'exact', head: true }).eq('turma_id', turmaId).eq('status', 'sorteado'),
    admin.from('candidatos').select('id', { count: 'exact', head: true }).eq('turma_id', turmaId).eq('status', 'nao_sorteado'),
  ])
  const capacidade = turma?.capacidade ?? 0
  const livres = Math.max(0, capacidade - (ativos ?? 0) - (aguardando ?? 0))
  return {
    capacidade, ativos: ativos ?? 0, aguardando: aguardando ?? 0, fila: fila ?? 0,
    livres, paraSorteio: Math.max(0, livres - (fila ?? 0)),
  }
}

export type CandidatoPreparo = {
  id: string
  protocolo: number
  nome: string
  data_nascimento: string | null
  idade: number | null
  created_at: string
  sugestao: MotivoExclusao | null
  sugestaoDetalhe: string | null
}

/**
 * Candidatos que entrariam num sorteio da turma (status pendente), em ordem de
 * inscrição, com sugestão de exclusão: idade fora da faixa, já atleta, ou
 * inscrição repetida. A sugestão só aparece; quem decide é quem sorteia.
 */
export async function candidatosParaSorteio(admin: Db, turmaId: string): Promise<CandidatoPreparo[]> {
  const [{ data: turma }, { data: cands }, { data: alunos }] = await Promise.all([
    admin.from('turmas').select('idade_min, idade_max').eq('id', turmaId).single(),
    admin.from('candidatos').select('id, protocolo, nome, data_nascimento, created_at')
      .eq('turma_id', turmaId).eq('status', 'pendente').order('created_at').order('protocolo'),
    admin.from('alunos').select('nome, data_nascimento, status, turmas:turma_id ( nome )'),
  ])
  const lista = (cands ?? []) as Omit<CandidatoPreparo, 'idade' | 'sugestao' | 'sugestaoDetalhe'>[]
  return lista.map((c, i) => {
    const idade = c.data_nascimento ? calcularIdade(c.data_nascimento) : null
    let sugestao: MotivoExclusao | null = null
    let sugestaoDetalhe: string | null = null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const atleta = ((alunos ?? []) as any[]).find((a) => a.status === 'ativo' && mesmaPessoa(c, a))
    const repetido = lista.slice(0, i).find((o) => mesmaPessoa(c, o))
    if (atleta) {
      sugestao = 'ja_matriculado'
      sugestaoDetalhe = `Parece ser ${atleta.nome} (${atleta.turmas?.nome ?? 'sem turma'})`
    } else if (repetido) {
      sugestao = 'inscricao_duplicada'
      sugestaoDetalhe = `Mesmo nome da inscrição nº ${repetido.protocolo}`
    } else if (idade !== null && ((turma?.idade_min != null && idade < turma.idade_min) || (turma?.idade_max != null && idade > turma.idade_max))) {
      sugestao = 'idade_fora_da_faixa'
      sugestaoDetalhe = `${idade} anos; a turma é de ${turma?.idade_min ?? '?'} a ${turma?.idade_max ?? '?'}`
    }
    return { ...c, idade, sugestao, sugestaoDetalhe }
  })
}

export type ResultadoExecucao = 'executado' | 'ja_executado' | 'aguardando_horario' | 'aguardando_drand' | 'cancelado' | 'erro'

/**
 * Executa o sorteio se o horário já passou. Idempotente e seguro de chamar em
 * qualquer visita (página da equipe ou pública): o resultado depende só da
 * lista congelada e do número público do drand, não de quem dispara.
 */
export async function executarSeDevido(admin: Db, sorteioId: string, executor: { id: string; name: string } | null): Promise<ResultadoExecucao> {
  const { data: s } = await admin.from('sorteios').select('*').eq('id', sorteioId).maybeSingle()
  if (!s) return 'erro'
  if (s.status === 'executado') return 'ja_executado'
  if (s.status === 'cancelado') return 'cancelado'
  if (horarioDaRodada(s.drand_round).getTime() > Date.now()) return 'aguardando_horario'

  const beacon = await buscarDrand(s.drand_round)
  if (!beacon) return 'aguardando_drand'

  const { semente, protocolos, listaHash } = await ordemSorteada(s.lista_canonica, beacon.randomness)
  if (listaHash !== s.lista_hash) {
    console.error('[sorteio] hash da lista não confere', sorteioId)
    return 'erro'
  }
  const { data: parts } = await admin.from('sorteio_participantes')
    .select('candidato_id, protocolo').eq('sorteio_id', sorteioId).eq('excluido', false)
  const porProtocolo = new Map(((parts ?? []) as { candidato_id: string; protocolo: number }[]).map((p) => [p.protocolo, p.candidato_id]))
  const ordem = protocolos.map((p) => porProtocolo.get(p))
  if (ordem.some((x) => !x)) { console.error('[sorteio] protocolo sem participante', sorteioId); return 'erro' }

  const { data: ok, error } = await admin.rpc('executar_sorteio', {
    p_sorteio_id: sorteioId, p_randomness: beacon.randomness, p_signature: beacon.signature,
    p_semente: semente, p_ordem: ordem, p_executor: executor?.id ?? null,
  })
  if (error) { console.error('[sorteio] execução', error.message); return 'erro' }
  if (!ok) return 'ja_executado'

  await logAudit({
    userId: executor?.id ?? '', userName: executor?.name ?? 'Sistema (horário do sorteio)',
    action: 'sorteio', resource: 'sorteio', resourceId: sorteioId, resourceLabel: s.turma_nome,
    metadata: {
      etapa: 'executado', turma_id: s.turma_id, vagas: s.vagas, participantes: ordem.length,
      sorteados: Math.min(s.vagas, ordem.length), drand_round: s.drand_round, semente,
    },
  })
  return 'executado'
}

/** Executa os sorteios agendados cujo horário já passou (das turmas dadas, ou todos). */
export async function executarPendentes(admin: Db, turmaIds: string[] | null) {
  let q = admin.from('sorteios').select('id, drand_round').eq('status', 'agendado')
  if (turmaIds) q = q.in('turma_id', turmaIds.length ? turmaIds : ['00000000-0000-0000-0000-000000000000'])
  const { data } = await q
  for (const s of (data ?? []) as { id: string; drand_round: number }[]) {
    if (horarioDaRodada(s.drand_round).getTime() <= Date.now()) await executarSeDevido(admin, s.id, null)
  }
}

export type ProximoDaFila = { candidatoId: string; nome: string; protocolo: number; posicao: number; sorteioId: string; prazoDias: number }

/** Fila fixa: o próximo é o de menor posição no sorteio executado mais antigo da turma. */
export async function proximoDaFila(admin: Db, turmaId: string): Promise<ProximoDaFila | null> {
  const fila = await filaDaTurma(admin, turmaId)
  return fila[0] ?? null
}

export async function filaDaTurma(admin: Db, turmaId: string): Promise<ProximoDaFila[]> {
  const { data } = await admin.from('sorteio_participantes')
    .select('candidato_id, protocolo, posicao, sorteio_id, sorteios!inner ( turma_id, status, executado_em, prazo_dias ), candidatos!inner ( nome, status, turma_id )')
    .eq('resultado', 'espera')
    .eq('sorteios.turma_id', turmaId)
    .eq('candidatos.status', 'nao_sorteado')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[])
    .filter((p) => p.candidatos.turma_id === turmaId)
    .sort((a, b) => (a.sorteios.executado_em < b.sorteios.executado_em ? -1 : a.sorteios.executado_em > b.sorteios.executado_em ? 1 : a.posicao - b.posicao))
    .map((p) => ({ candidatoId: p.candidato_id, nome: p.candidatos.nome, protocolo: p.protocolo, posicao: p.posicao, sorteioId: p.sorteio_id, prazoDias: p.sorteios.prazo_dias }))
}

export type EntradaPendente = {
  candidatoId: string
  nome: string
  protocolo: number
  idade: number | null
  sorteioId: string | null
  posicao: number | null
  origem: 'sorteio' | 'chamado'
  prazoEm: string | null
  vencido: boolean
  responsavel: string | null
  telefone: string | null
}

/** Sorteados (ou chamados da fila) que ainda não entraram na turma. */
export async function entradasPendentes(admin: Db, turmaIds: string[] | null): Promise<(EntradaPendente & { turmaId: string })[]> {
  let q = admin.from('candidatos')
    .select('id, nome, protocolo, data_nascimento, turma_id, responsavel_nome, responsavel_telefone, mae_nome, mae_telefone, pai_nome, pai_telefone')
    .eq('status', 'sorteado').order('updated_at')
  if (turmaIds) q = q.in('turma_id', turmaIds.length ? turmaIds : ['00000000-0000-0000-0000-000000000000'])
  const { data: cands } = await q
  const lista = (cands ?? []) as any[] // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!lista.length) return []
  const ids = lista.map((c) => c.id)
  const [{ data: parts }, { data: evs }] = await Promise.all([
    admin.from('sorteio_participantes').select('candidato_id, sorteio_id, posicao, resultado, prazo_em').in('candidato_id', ids).not('resultado', 'is', null),
    admin.from('sorteio_eventos').select('candidato_id, sorteio_id, prazo_em, criado_em').in('candidato_id', ids).eq('tipo', 'chamado').order('criado_em'),
  ])
  return lista.map((c) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = ((parts ?? []) as any[]).find((x) => x.candidato_id === c.id)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chamado = ((evs ?? []) as any[]).filter((e) => e.candidato_id === c.id).pop()
    const prazoEm: string | null = chamado?.prazo_em ?? p?.prazo_em ?? null
    return {
      candidatoId: c.id, nome: c.nome, protocolo: c.protocolo, turmaId: c.turma_id,
      idade: c.data_nascimento ? calcularIdade(c.data_nascimento) : null,
      sorteioId: p?.sorteio_id ?? null, posicao: p?.posicao ?? null,
      origem: chamado ? 'chamado' : 'sorteio',
      prazoEm, vencido: !!prazoEm && new Date(prazoEm).getTime() < Date.now(),
      responsavel: c.mae_nome ?? c.pai_nome ?? c.responsavel_nome ?? null,
      telefone: c.mae_telefone ?? c.pai_telefone ?? c.responsavel_telefone ?? null,
    }
  })
}

/** Situação de cada candidato do sorteio depois do resultado (para as páginas). */
export function situacaoCandidato(status: string): string {
  return STATUS_CANDIDATO[status]?.label ?? status
}

export type LinhaSorteio = {
  candidatoId: string
  protocolo: number
  iniciais: string
  nome: string | null          // só na visão da equipe
  ordemInscricao: number
  excluido: boolean
  motivoExclusao: MotivoExclusao | null
  detalheExclusao: string | null // só na visão da equipe
  posicao: number | null
  resultado: 'sorteado' | 'espera' | null
  situacao: string               // status atual do candidato
  statusCandidato: string
}

export type EventoSorteio = { candidatoId: string; protocolo: number; quem: string; tipo: string; prazoEm: string | null; criadoEm: string; autor: string | null; detalhe: string | null }

export type SorteioCompleto = {
  id: string; turmaId: string; turmaNome: string; status: 'agendado' | 'executado' | 'cancelado'
  vagas: number; vagasCalculadas: number; justificativaVagas: string | null; prazoDias: number
  agendadoPara: string; drandChain: string; drandRound: number; listaCanonica: string; listaHash: string; algoritmo: string
  criadoPorNome: string | null; criadoEm: string
  drandRandomness: string | null; drandSignature: string | null; semente: string | null; executadoEm: string | null
  canceladoEm: string | null; canceladoPorNome: string | null; motivoCancelamento: string | null
  linhas: LinhaSorteio[]
  eventos: EventoSorteio[]
}

/** Tudo o que as páginas do sorteio mostram. `comNomes` = visão da equipe. */
export async function carregarSorteio(admin: Db, id: string, comNomes: boolean): Promise<SorteioCompleto | null> {
  const { data: s } = await admin.from('sorteios').select('*').eq('id', id).maybeSingle()
  if (!s) return null
  const [{ data: parts }, { data: evs }] = await Promise.all([
    admin.from('sorteio_participantes').select('*, candidatos ( nome, status )').eq('sorteio_id', id),
    admin.from('sorteio_eventos').select('*').eq('sorteio_id', id).order('criado_em'),
  ])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const linhas: LinhaSorteio[] = ((parts ?? []) as any[]).map((p) => ({
    candidatoId: p.candidato_id, protocolo: p.protocolo, iniciais: p.iniciais,
    nome: comNomes ? p.candidatos?.nome ?? null : null,
    ordemInscricao: p.ordem_inscricao, excluido: p.excluido, motivoExclusao: p.motivo_exclusao,
    detalheExclusao: comNomes ? p.detalhe_exclusao : null,
    posicao: p.posicao, resultado: p.resultado,
    statusCandidato: p.candidatos?.status ?? '', situacao: situacaoCandidato(p.candidatos?.status ?? ''),
  })).sort((a, b) => (a.posicao ?? 1e9) - (b.posicao ?? 1e9) || a.ordemInscricao - b.ordemInscricao)
  const porCand = new Map(linhas.map((l) => [l.candidatoId, l]))
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eventos: EventoSorteio[] = ((evs ?? []) as any[]).map((e) => {
    const l = porCand.get(e.candidato_id)
    return {
      candidatoId: e.candidato_id, protocolo: l?.protocolo ?? 0,
      quem: l ? (comNomes && l.nome ? l.nome : `nº ${l.protocolo} (${l.iniciais})`) : '—',
      tipo: e.tipo, prazoEm: e.prazo_em, criadoEm: e.criado_em,
      autor: comNomes ? e.criado_por_nome : null, detalhe: comNomes ? e.detalhe : null,
    }
  })
  return {
    id: s.id, turmaId: s.turma_id, turmaNome: s.turma_nome, status: s.status,
    vagas: s.vagas, vagasCalculadas: s.vagas_calculadas, justificativaVagas: s.justificativa_vagas, prazoDias: s.prazo_dias,
    agendadoPara: s.agendado_para, drandChain: s.drand_chain, drandRound: Number(s.drand_round),
    listaCanonica: s.lista_canonica, listaHash: s.lista_hash, algoritmo: s.algoritmo,
    criadoPorNome: s.criado_por_nome, criadoEm: s.criado_em,
    drandRandomness: s.drand_randomness, drandSignature: s.drand_signature, semente: s.semente, executadoEm: s.executado_em,
    canceladoEm: s.cancelado_em, canceladoPorNome: s.cancelado_por_nome, motivoCancelamento: s.motivo_cancelamento,
    linhas, eventos,
  }
}
