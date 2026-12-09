'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireStaff, requireAdmin, type Actor } from '@/lib/assert'
import { logAudit } from '@/lib/audit'
import { getTurmaIdsForCoach } from '@/lib/turmas'
import { mesmaPessoa, type Motivo } from '@/lib/nomes'
import { DRAND, ALGORITMO, iniciais, listaCanonica, rodadaParaHorario, sha256Hex } from '@/lib/sorteio'
import { MOTIVOS_EXCLUSAO, candidatosParaSorteio, executarSeDevido, proximoDaFila, vagasDaTurma, type MotivoExclusao } from '@/lib/sorteios'

// Sorteio de vagas por turma: quem pode é o admin ou o treinador (titular ou
// auxiliar) da turma. Tudo com service role, autorizado aqui turma a turma.
// A entrada do sorteado na turma é sempre uma ação manual (adicionarATurma).

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

async function contexto() {
  const actor = await requireStaff()
  const admin = createAdminClient() as Db
  const { data: perfil } = await admin.from('profiles').select('role').eq('id', actor.id).single()
  const ehAdmin = perfil?.role === 'admin'
  const minhas = ehAdmin ? null : new Set(await getTurmaIdsForCoach(admin, actor.id))
  const acesso = (turmaId: string | null) => ehAdmin || (!!turmaId && minhas!.has(turmaId))
  return { actor, admin, ehAdmin, acesso }
}

const limpa = (s?: string | null, max = 500) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max) || null
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

function revalidar(turmaId?: string | null) {
  revalidatePath('/candidatos', 'layout')
  if (turmaId) revalidatePath(`/turmas/${turmaId}`)
  revalidatePath('/', 'layout') // números do menu
}

// ── Agendar / cancelar / executar ─────────────────────────────────────────────

export type Exclusao = { candidatoId: string; motivo: MotivoExclusao; detalhe?: string }

export async function agendarSorteio(input: {
  turmaId: string
  vagas: number
  justificativaVagas?: string
  agendadoPara: string // ISO
  prazoDias: number
  exclusoes: Exclusao[]
}): Promise<{ error?: string; sorteioId?: string }> {
  const { actor, admin, acesso } = await contexto()
  if (!acesso(input.turmaId)) return { error: 'Você só pode sortear vagas das suas turmas.' }

  const { data: turma } = await admin.from('turmas').select('id, nome, status, sorteio_vagas').eq('id', input.turmaId).maybeSingle()
  if (!turma || turma.status !== 'ativa') return { error: 'Turma não encontrada ou inativa.' }
  if (!turma.sorteio_vagas) return { error: 'Esta turma não preenche vagas por sorteio.' }

  const quando = new Date(input.agendadoPara)
  const agora = Date.now()
  if (Number.isNaN(quando.getTime())) return { error: 'Informe a data e a hora do sorteio.' }
  if (quando.getTime() < agora + 60_000) return { error: 'O sorteio precisa ser agendado para pelo menos 1 minuto à frente (a lista é publicada antes do número sorteado existir).' }
  if (quando.getTime() > agora + 60 * 86_400_000) return { error: 'Agende para no máximo 60 dias à frente.' }

  const prazoDias = Math.round(input.prazoDias)
  if (!(prazoDias >= 1 && prazoDias <= 60)) return { error: 'O prazo para entrar na turma deve ser de 1 a 60 dias.' }

  const vagasInfo = await vagasDaTurma(admin, turma.id)
  const vagas = Math.round(input.vagas)
  if (!(vagas >= 0 && vagas <= 200)) return { error: 'Número de vagas inválido.' }
  const justificativa = limpa(input.justificativaVagas)
  if (vagas !== vagasInfo.paraSorteio && !justificativa) {
    return { error: `As vagas calculadas são ${vagasInfo.paraSorteio}. Para sortear ${vagas}, escreva a justificativa.` }
  }

  // A lista vem do banco (não do navegador): todos os pendentes da turma.
  const candidatos = await candidatosParaSorteio(admin, turma.id)
  if (!candidatos.length) return { error: 'Não há candidatos aguardando sorteio nesta turma.' }
  const exclusoes = new Map<string, Exclusao>()
  for (const e of input.exclusoes ?? []) {
    if (!(e.motivo in MOTIVOS_EXCLUSAO)) return { error: 'Motivo de exclusão inválido.' }
    if (!candidatos.some((c) => c.id === e.candidatoId)) continue
    if (e.motivo === 'outro' && !limpa(e.detalhe)) return { error: 'Explique o "outro motivo" de cada exclusão.' }
    exclusoes.set(e.candidatoId, e)
  }
  const concorrem = candidatos.filter((c) => !exclusoes.has(c.id))
  if (!concorrem.length) return { error: 'Todos os candidatos foram excluídos; não há quem sortear.' }

  const rodada = rodadaParaHorario(quando)
  const ordemDe = new Map(candidatos.map((c, i) => [c.id, i + 1]))
  const lista = listaCanonica({
    turmaId: turma.id, vagas, drandChain: DRAND.chain, drandRodada: rodada,
    participantes: concorrem.map((c) => ({ ordem: ordemDe.get(c.id)!, protocolo: c.protocolo })),
  })
  const hash = await sha256Hex(lista)

  const { data: sorteio, error } = await admin.from('sorteios').insert({
    turma_id: turma.id, turma_nome: turma.nome, vagas, vagas_calculadas: vagasInfo.paraSorteio,
    justificativa_vagas: vagas !== vagasInfo.paraSorteio ? justificativa : null,
    prazo_dias: prazoDias, agendado_para: quando.toISOString(),
    drand_chain: DRAND.chain, drand_round: rodada, lista_canonica: lista, lista_hash: hash, algoritmo: ALGORITMO,
    criado_por: actor.id, criado_por_nome: actor.name,
  }).select('id').single()
  if (error || !sorteio) {
    return { error: error?.code === '23505' ? 'Esta turma já tem um sorteio agendado.' : 'Não foi possível agendar o sorteio.' }
  }

  const { error: erroPart } = await admin.from('sorteio_participantes').insert(candidatos.map((c) => {
    const e = exclusoes.get(c.id)
    return {
      sorteio_id: sorteio.id, candidato_id: c.id, protocolo: c.protocolo, iniciais: iniciais(c.nome),
      ordem_inscricao: ordemDe.get(c.id), excluido: !!e,
      motivo_exclusao: e?.motivo ?? null, detalhe_exclusao: e ? limpa(e.detalhe) : null,
    }
  }))
  if (erroPart) {
    // Sem participantes o sorteio não vale: cancela (não dá para apagar).
    await admin.from('sorteios').update({
      status: 'cancelado', cancelado_em: new Date().toISOString(), cancelado_por: actor.id,
      cancelado_por_nome: actor.name, motivo_cancelamento: 'Falha ao gravar a lista de participantes.',
    }).eq('id', sorteio.id)
    return { error: 'Não foi possível gravar a lista do sorteio. Tente de novo.' }
  }

  await logAudit({
    userId: actor.id, userName: actor.name, action: 'sorteio', resource: 'sorteio',
    resourceId: sorteio.id, resourceLabel: turma.nome,
    metadata: {
      etapa: 'agendado', turma_id: turma.id, vagas, vagas_calculadas: vagasInfo.paraSorteio,
      justificativa_vagas: vagas !== vagasInfo.paraSorteio ? justificativa : null,
      agendado_para: quando.toISOString(), drand_round: rodada, lista_hash: hash,
      concorrem: concorrem.length, excluidos: exclusoes.size,
    },
  })
  revalidar(turma.id)
  return { sorteioId: sorteio.id }
}

export async function cancelarSorteio(sorteioId: string, motivo: string): Promise<{ error?: string }> {
  const { actor, admin, acesso } = await contexto()
  const { data: s } = await admin.from('sorteios').select('id, turma_id, turma_nome, status').eq('id', sorteioId).maybeSingle()
  if (!s || !acesso(s.turma_id)) return { error: 'Sorteio não encontrado.' }
  if (s.status !== 'agendado') return { error: 'Só um sorteio agendado pode ser cancelado.' }
  const m = limpa(motivo)
  if (!m) return { error: 'Escreva o motivo do cancelamento.' }
  // Evita cancelar depois do horário (o número já pode ter saído).
  const { data: atual } = await admin.from('sorteios').select('agendado_para').eq('id', sorteioId).single()
  if (new Date(atual.agendado_para).getTime() <= Date.now()) return { error: 'O horário do sorteio já passou; ele não pode mais ser cancelado.' }

  const { error } = await admin.from('sorteios').update({
    status: 'cancelado', cancelado_em: new Date().toISOString(), cancelado_por: actor.id,
    cancelado_por_nome: actor.name, motivo_cancelamento: m,
  }).eq('id', sorteioId).eq('status', 'agendado')
  if (error) return { error: 'Não foi possível cancelar.' }
  await logAudit({
    userId: actor.id, userName: actor.name, action: 'sorteio', resource: 'sorteio',
    resourceId: sorteioId, resourceLabel: s.turma_nome, metadata: { etapa: 'cancelado', motivo: m },
  })
  revalidar(s.turma_id)
  return {}
}

/** Botão "Realizar agora" (depois do horário). O resultado é o mesmo, seja quem for que dispare. */
export async function realizarSorteio(sorteioId: string): Promise<{ error?: string }> {
  const { actor, admin, acesso } = await contexto()
  const { data: s } = await admin.from('sorteios').select('turma_id').eq('id', sorteioId).maybeSingle()
  if (!s || !acesso(s.turma_id)) return { error: 'Sorteio não encontrado.' }
  const r = await executarSeDevido(admin, sorteioId, actor)
  revalidar(s.turma_id)
  if (r === 'aguardando_horario') return { error: 'Ainda não chegou o horário do sorteio.' }
  if (r === 'aguardando_drand') return { error: 'O número público (drand) ainda não está disponível. Tente em alguns segundos.' }
  if (r === 'erro') return { error: 'Não foi possível realizar o sorteio.' }
  return {}
}

// ── Depois do sorteio ─────────────────────────────────────────────────────────

async function candidatoDaTurma(admin: Db, candidatoId: string) {
  const { data } = await admin.from('candidatos').select('*').eq('id', candidatoId).maybeSingle()
  return data
}

/** Sorteio em que o candidato participou com resultado (o mais recente). */
async function sorteioDoCandidato(admin: Db, candidatoId: string): Promise<{ sorteio_id: string; prazo_dias: number } | null> {
  const { data } = await admin.from('sorteio_participantes')
    .select('sorteio_id, sorteios!inner ( executado_em, prazo_dias )')
    .eq('candidato_id', candidatoId).not('resultado', 'is', null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ultimo = ((data ?? []) as any[]).sort((a, b) => (a.sorteios.executado_em < b.sorteios.executado_em ? 1 : -1))[0]
  return ultimo ? { sorteio_id: ultimo.sorteio_id, prazo_dias: ultimo.sorteios.prazo_dias } : null
}

async function evento(admin: Db, actor: Actor, sorteioId: string | null, candidatoId: string, tipo: string, extra: Record<string, unknown> = {}) {
  if (!sorteioId) return
  await admin.from('sorteio_eventos').insert({
    sorteio_id: sorteioId, candidato_id: candidatoId, tipo, criado_por: actor.id, criado_por_nome: actor.name, ...extra,
  })
}

/** Chama o próximo da lista de espera (fila fixa do ranking) para uma vaga livre. */
export async function chamarProximo(turmaId: string): Promise<{ error?: string; nome?: string }> {
  const { actor, admin, acesso } = await contexto()
  if (!acesso(turmaId)) return { error: 'Você só pode chamar candidatos das suas turmas.' }
  const vagas = await vagasDaTurma(admin, turmaId)
  if (vagas.livres <= 0) return { error: 'Não há vaga livre na turma (contando quem já foi chamado e ainda não entrou).' }
  const prox = await proximoDaFila(admin, turmaId)
  if (!prox) return { error: 'A lista de espera desta turma está vazia.' }

  const { data: upd } = await admin.from('candidatos').update({ status: 'sorteado', updated_at: new Date().toISOString() })
    .eq('id', prox.candidatoId).eq('status', 'nao_sorteado').select('id')
  if (!upd?.length) return { error: 'A fila mudou enquanto você chamava. Atualize a página.' }
  const prazo = new Date(Date.now() + prox.prazoDias * 86_400_000).toISOString()
  await evento(admin, actor, prox.sorteioId, prox.candidatoId, 'chamado', { prazo_em: prazo })
  await logAudit({
    userId: actor.id, userName: actor.name, action: 'sorteio', resource: 'candidato',
    resourceId: prox.candidatoId, resourceLabel: prox.nome,
    before: { status: 'nao_sorteado' }, after: { status: 'sorteado' },
    metadata: { etapa: 'chamado_da_fila', sorteio_id: prox.sorteioId, posicao: prox.posicao, prazo_em: prazo },
  })
  revalidar(turmaId)
  return { nome: prox.nome }
}

/** Desistiu (sorteado/chamado ou na fila) ou não entrou no prazo. */
export async function registrarSaida(candidatoId: string, tipo: 'desistiu' | 'expirou', detalhe?: string): Promise<{ error?: string }> {
  const { actor, admin, acesso } = await contexto()
  const c = await candidatoDaTurma(admin, candidatoId)
  if (!c || !acesso(c.turma_id)) return { error: 'Candidato não encontrado.' }
  const permitido = tipo === 'expirou' ? ['sorteado'] : ['sorteado', 'nao_sorteado']
  if (!permitido.includes(c.status)) return { error: 'Este candidato não está aguardando entrada.' }
  const novo = tipo === 'desistiu' ? 'desistente' : 'expirado'
  const { data: upd } = await admin.from('candidatos').update({ status: novo, updated_at: new Date().toISOString() })
    .eq('id', candidatoId).eq('status', c.status).select('id')
  if (!upd?.length) return { error: 'O candidato mudou de situação. Atualize a página.' }
  const s = await sorteioDoCandidato(admin, candidatoId)
  await evento(admin, actor, s?.sorteio_id ?? null, candidatoId, tipo, { detalhe: limpa(detalhe) })
  await logAudit({
    userId: actor.id, userName: actor.name, action: 'status', resource: 'candidato',
    resourceId: candidatoId, resourceLabel: c.nome, before: { status: c.status }, after: { status: novo },
    metadata: { sorteio_id: s?.sorteio_id ?? null, detalhe: limpa(detalhe) },
  })
  revalidar(c.turma_id)
  return {}
}

export type DuplicadoAtleta = { id: string; nome: string; turma: string | null; status: string; data_nascimento: string | null; motivo: Motivo }

const digitos = (s?: string | null) => (s ?? '').replace(/\D/g, '')
const normaliza = (s?: string | null) => (s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Responsável já cadastrado (mesmo CPF, ou mesmo nome + mesmo telefone/e-mail) — irmãos dividem o cadastro. */
async function responsavelExistente(admin: Db, r: { nome: string; cpf: string | null; telefone: string | null; email: string | null }) {
  const { data } = await admin.from('responsaveis').select('id, nome, cpf, telefone, email')
  // Sempre o mesmo nome: dado vindo do formulário público não pode "puxar" o
  // cadastro (CPF/RG) de outra pessoa só por acertar um CPF ou telefone.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).find((x) =>
    normaliza(x.nome) === normaliza(r.nome) && (
      (digitos(r.cpf).length === 11 && digitos(x.cpf) === digitos(r.cpf)) ||
      (digitos(r.telefone).length >= 10 && digitos(x.telefone).endsWith(digitos(r.telefone).slice(-9))) ||
      (!!r.email && normaliza(x.email) === normaliza(r.email)))) ?? null
}

async function vincularResponsaveis(admin: Db, alunoId: string, c: any): Promise<string[]> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const lista: { parentesco: 'mae' | 'pai' | 'outro'; nome: string; cpf: string | null; rg: string | null; email: string | null; telefone: string | null }[] = []
  if (limpa(c.mae_nome)) lista.push({ parentesco: 'mae', nome: limpa(c.mae_nome)!, cpf: c.mae_cpf, rg: c.mae_rg, email: c.mae_email, telefone: c.mae_telefone })
  if (limpa(c.pai_nome)) lista.push({ parentesco: 'pai', nome: limpa(c.pai_nome)!, cpf: c.pai_cpf, rg: c.pai_rg, email: c.pai_email, telefone: c.pai_telefone })
  if (!lista.length && limpa(c.responsavel_nome)) {
    lista.push({ parentesco: 'outro', nome: limpa(c.responsavel_nome)!, cpf: null, rg: null, email: c.responsavel_email ?? c.email_responsavel, telefone: c.responsavel_telefone })
  }
  const { data: jaLigados } = await admin.from('aluno_responsavel').select('responsavel_id').eq('aluno_id', alunoId)
  const ligados = new Set(((jaLigados ?? []) as { responsavel_id: string }[]).map((x) => x.responsavel_id))
  const erros: string[] = []
  for (const [i, r] of lista.entries()) {
    let id = (await responsavelExistente(admin, r))?.id as string | undefined
    if (!id) {
      const { data: novo, error } = await admin.from('responsaveis').insert(r).select('id').single()
      if (error || !novo) { erros.push(`não foi possível cadastrar ${r.nome}`); continue }
      id = novo.id
    }
    if (ligados.has(id!)) continue
    const { error } = await admin.from('aluno_responsavel').insert({
      aluno_id: alunoId, responsavel_id: id, principal: ligados.size === 0 && i === 0,
    })
    if (error) erros.push(`não foi possível ligar ${r.nome} ao atleta`)
    else ligados.add(id!)
  }
  return erros
}

/**
 * "Adicionar à turma": transforma o sorteado em atleta da turma. Confere vaga e
 * cadastro parecido (devolve `duplicados` para a pessoa decidir); com
 * `alunoExistenteId`, usa o cadastro que já existe em vez de criar outro.
 */
export async function adicionarATurma(candidatoId: string, opcoes: { alunoExistenteId?: string; criarMesmoAssim?: boolean } = {}): Promise<{
  error?: string; duplicados?: DuplicadoAtleta[]; alunoId?: string; avisos?: string[]
}> {
  const { actor, admin, acesso } = await contexto()
  const c = await candidatoDaTurma(admin, candidatoId)
  if (!c || !acesso(c.turma_id)) return { error: 'Candidato não encontrado.' }
  if (c.status !== 'sorteado') return { error: 'Só sorteados (ou chamados da fila) podem entrar na turma.' }

  const { data: turma } = await admin.from('turmas').select('id, nome, capacidade, status').eq('id', c.turma_id).single()
  if (!turma || turma.status !== 'ativa') return { error: 'A turma não está ativa.' }
  const { count: ativos } = await admin.from('alunos').select('id', { count: 'exact', head: true }).eq('turma_id', turma.id).eq('status', 'ativo')
  if (turma.capacidade != null && (ativos ?? 0) >= turma.capacidade) {
    return { error: `A turma está cheia (${ativos}/${turma.capacidade}). Libere uma vaga ou aumente a capacidade antes.` }
  }

  let alunoId: string
  let avisos: string[] = []
  if (opcoes.alunoExistenteId) {
    const { data: a } = await admin.from('alunos').select('id, nome, status, turma_id, data_nascimento').eq('id', opcoes.alunoExistenteId).maybeSingle()
    if (!a) return { error: 'Atleta não encontrado.' }
    // Só o cadastro que o sistema apontou como a mesma pessoa; nunca um atleta qualquer.
    if (!mesmaPessoa({ nome: c.nome, data_nascimento: c.data_nascimento }, a)) return { error: 'Atleta não encontrado.' }
    // Atleta ativo em turma de outro treinador: passa pela transferência, não por aqui.
    if (a.status === 'ativo' && a.turma_id && a.turma_id !== turma.id && !acesso(a.turma_id)) {
      return { error: `${a.nome} está ativo(a) em outra turma. Peça a transferência pela aba Atletas.` }
    }
    if (a.status === 'ativo' && a.turma_id === turma.id) return { error: `${a.nome} já está nesta turma.` }
    const { data: anterior } = a.turma_id ? await admin.from('turmas').select('nome').eq('id', a.turma_id).maybeSingle() : { data: null }
    const { error } = await admin.from('alunos').update({ turma_id: turma.id, status: 'ativo', updated_at: new Date().toISOString() }).eq('id', a.id)
    if (error) return { error: 'Não foi possível colocar o atleta na turma.' }
    await admin.from('historico_atleta').insert({
      aluno_id: a.id, tipo: a.status !== 'ativo' ? 'reativacao' : a.turma_id ? 'mudanca_turma' : 'matricula', data: hoje(),
      turma_id: turma.id, turma_nome: turma.nome, turma_anterior_id: a.turma_id, turma_anterior_nome: anterior?.nome ?? null,
    })
    avisos = await vincularResponsaveis(admin, a.id, c)
    await logAudit({
      userId: actor.id, userName: actor.name, action: 'editar', resource: 'atleta', resourceId: a.id, resourceLabel: a.nome,
      before: { turma_id: a.turma_id, status: a.status }, after: { turma_id: turma.id, status: 'ativo' },
      metadata: { sorteio: { candidato_id: c.id, protocolo: c.protocolo } },
    })
    alunoId = a.id
  } else {
    if (!opcoes.criarMesmoAssim) {
      const { data: todos } = await admin.from('alunos').select('id, nome, status, data_nascimento, turmas:turma_id ( nome )')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const duplicados = ((todos ?? []) as any[]).flatMap((a) => {
        const motivo = mesmaPessoa({ nome: c.nome, data_nascimento: c.data_nascimento }, a)
        return motivo ? [{ id: a.id, nome: a.nome, turma: a.turmas?.nome ?? null, status: a.status, data_nascimento: a.data_nascimento, motivo }] : []
      })
      if (duplicados.length) return { duplicados }
    }
    const temEndereco = [c.rua, c.numero, c.bairro, c.cep, c.cidade].some(Boolean)
    const payload = {
      turma_id: turma.id, nome: (c.nome ?? '').replace(/\s+/g, ' ').trim(), status: 'ativo',
      telefone: c.telefone ?? null, sexo: c.sexo === 'M' || c.sexo === 'F' ? c.sexo : null, data_nascimento: c.data_nascimento ?? null,
      rua: temEndereco ? c.rua : limpa(c.endereco_completo), numero: temEndereco ? c.numero : null,
      bairro: temEndereco ? c.bairro : null, cep: temEndereco ? c.cep : null, cidade: temEndereco ? c.cidade : null,
    }
    const { data: novo, error } = await admin.from('alunos').insert(payload).select('id').single()
    if (error || !novo) return { error: 'Não foi possível cadastrar o atleta.' }
    alunoId = novo.id
    await admin.from('historico_atleta').insert({ aluno_id: alunoId, tipo: 'matricula', data: hoje(), turma_id: turma.id, turma_nome: turma.nome })
    avisos = await vincularResponsaveis(admin, alunoId, c)
    await logAudit({
      userId: actor.id, userName: actor.name, action: 'criar', resource: 'atleta', resourceId: alunoId, resourceLabel: payload.nome,
      after: payload, metadata: { sorteio: { candidato_id: c.id, protocolo: c.protocolo } },
    })
  }

  await admin.from('candidatos').update({ status: 'convertido', aluno_id: alunoId, updated_at: new Date().toISOString() }).eq('id', c.id)
  const s = await sorteioDoCandidato(admin, c.id)
  await evento(admin, actor, s?.sorteio_id ?? null, c.id, 'entrou', { aluno_id: alunoId })
  await logAudit({
    userId: actor.id, userName: actor.name, action: 'status', resource: 'candidato', resourceId: c.id, resourceLabel: c.nome,
    before: { status: 'sorteado' }, after: { status: 'convertido', aluno_id: alunoId }, metadata: { sorteio_id: s?.sorteio_id ?? null },
  })
  revalidar(turma.id)
  revalidatePath('/alunos')
  return { alunoId, avisos: avisos.length ? avisos : undefined }
}

/** Admin coloca um candidato (ainda aguardando sorteio) numa turma — ex.: inscrições "sem turma". */
export async function definirTurmaCandidato(candidatoId: string, turmaId: string): Promise<{ error?: string }> {
  const actor = await requireAdmin()
  const admin = createAdminClient() as Db
  const { data: c } = await admin.from('candidatos').select('id, nome, status, turma_id').eq('id', candidatoId).maybeSingle()
  if (!c) return { error: 'Candidato não encontrado.' }
  if (c.status !== 'pendente') return { error: 'Só candidatos aguardando sorteio podem mudar de turma.' }
  const { data: agendado } = await admin.from('sorteio_participantes').select('sorteio_id, sorteios!inner ( status )')
    .eq('candidato_id', candidatoId).eq('sorteios.status', 'agendado').limit(1)
  if (agendado?.length) return { error: 'Este candidato está num sorteio já agendado; cancele o sorteio antes de mudar a turma.' }
  const { data: t } = await admin.from('turmas').select('id, nome, status, sorteio_vagas').eq('id', turmaId).maybeSingle()
  if (!t || t.status !== 'ativa' || !t.sorteio_vagas) return { error: 'Turma inválida.' }
  await admin.from('candidatos').update({ turma_id: t.id, updated_at: new Date().toISOString() }).eq('id', c.id)
  await logAudit({
    userId: actor.id, userName: actor.name, action: 'editar', resource: 'candidato', resourceId: c.id, resourceLabel: c.nome,
    before: { turma_id: c.turma_id }, after: { turma_id: t.id, turma: t.nome },
  })
  revalidar(t.id)
  return {}
}
