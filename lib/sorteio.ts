// Algoritmo do sorteio de vagas (adtrisc-sorteio-v1). Roda igual no servidor e
// no navegador (botão "Conferir" da página pública), só com Web Crypto — não
// importe nada de servidor aqui.
//
// 1. Lista congelada → texto canônico (listaCanonica) → SHA-256 = lista_hash,
//    publicado ANTES do sorteio, junto com a rodada futura do drand.
// 2. Na hora, o drand publica `randomness` daquela rodada (ninguém sabe antes).
// 3. semente = SHA-256("<randomness>:<lista_hash>").
// 4. Fisher–Yates de trás para frente; cada índice sai de
//    SHA-256("<semente>:<contador>") (4 primeiros bytes, com rejeição para não
//    ter viés). Os N primeiros da ordem final são os sorteados.

export const ALGORITMO = 'adtrisc-sorteio-v1'

// drand "quicknet" (League of Entropy): uma rodada a cada 3 s.
export const DRAND = {
  chain: '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971',
  genesis: 1692803367, // segundos
  periodo: 3,
  relays: ['https://api.drand.sh', 'https://drand.cloudflare.com', 'https://api2.drand.sh'],
}

/** Primeira rodada publicada no horário dado ou depois dele. */
export function rodadaParaHorario(data: Date): number {
  const t = Math.floor(data.getTime() / 1000)
  return Math.max(1, Math.ceil((t - DRAND.genesis) / DRAND.periodo) + 1)
}

/** Quando a rodada é publicada. */
export function horarioDaRodada(rodada: number): Date {
  return new Date((DRAND.genesis + (rodada - 1) * DRAND.periodo) * 1000)
}

/** A rodada já foi (ou deveria ter sido) publicada? */
export function rodadaJaSaiu(rodada: number): boolean {
  return horarioDaRodada(rodada).getTime() <= Date.now()
}

export function urlDrand(rodada: number, relay = DRAND.relays[0]): string {
  return `${relay}/${DRAND.chain}/public/${rodada}`
}

const PARTICULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e'])

/** "Ana Luíza Costa do Lago" → "A. L. C. L." (sem partículas). */
export function iniciais(nome: string): string {
  return nome
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .split(/\s+/)
    .filter((p) => p && !PARTICULAS.has(p.toLowerCase()))
    .map((p) => p[0].toUpperCase() + '.')
    .join(' ')
}

export type ParticipanteCanonico = { ordem: number; protocolo: number }

/** Texto exato que é publicado e "hasheado" antes do sorteio. */
export function listaCanonica(p: {
  turmaId: string
  vagas: number
  drandChain: string
  drandRodada: number
  participantes: ParticipanteCanonico[] // só os que concorrem
}): string {
  const linhas = [...p.participantes]
    .sort((a, b) => a.ordem - b.ordem)
    .map((x) => `${x.ordem};${x.protocolo}`)
  return [
    ALGORITMO,
    `turma:${p.turmaId}`,
    `vagas:${p.vagas}`,
    `drand:${p.drandChain}:${p.drandRodada}`,
    `participantes:${linhas.length}`,
    ...linhas,
  ].join('\n')
}

/** Protocolos (na ordem de inscrição) lidos de volta do texto canônico. */
export function participantesDaLista(lista: string): ParticipanteCanonico[] {
  return lista.split('\n').slice(5).filter(Boolean).map((l) => {
    const [ordem, protocolo] = l.split(';').map(Number)
    return { ordem, protocolo }
  })
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function hexParaBytes(h: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(h.length / 2))
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16)
  return out
}

export async function sha256Hex(texto: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))
}

export async function calcularSemente(randomness: string, listaHash: string): Promise<string> {
  return sha256Hex(`${randomness}:${listaHash}`)
}

/** Fisher–Yates determinístico a partir da semente. Não altera a entrada. */
export async function embaralhar<T>(itens: T[], semente: string): Promise<T[]> {
  const a = [...itens]
  let contador = 0
  const proximo32 = async () => {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${semente}:${contador++}`))
    return new DataView(h).getUint32(0)
  }
  for (let i = a.length - 1; i > 0; i--) {
    const n = i + 1
    const limite = Math.floor(0x100000000 / n) * n // rejeição: evita viés do módulo
    let r: number
    do { r = await proximo32() } while (r >= limite)
    const j = r % n
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Ordem sorteada (protocolos) a partir da lista publicada e do número do drand.
 * É exatamente o que a página pública recalcula no navegador.
 */
export async function ordemSorteada(lista: string, randomness: string): Promise<{ semente: string; protocolos: number[]; listaHash: string }> {
  const listaHash = await sha256Hex(lista)
  const semente = await calcularSemente(randomness, listaHash)
  const protocolos = (await embaralhar(participantesDaLista(lista), semente)).map((p) => p.protocolo)
  return { semente, protocolos, listaHash }
}

export type BeaconDrand = { round: number; randomness: string; signature: string }

/**
 * Busca a rodada no drand (tenta os relays em ordem). Confere que a rodada é a
 * pedida e que randomness = SHA-256(assinatura), como o quicknet define.
 * `null` = ainda não publicada (ou nenhum relay respondeu).
 */
export async function buscarDrand(rodada: number): Promise<BeaconDrand | null> {
  for (const relay of DRAND.relays) {
    try {
      const res = await fetch(urlDrand(rodada, relay), { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (!res.ok) continue
      const b = (await res.json()) as BeaconDrand
      if (b.round !== rodada || !/^[0-9a-f]{64}$/.test(b.randomness) || !/^[0-9a-f]+$/.test(b.signature)) continue
      const confere = hex(await crypto.subtle.digest('SHA-256', hexParaBytes(b.signature)))
      if (confere !== b.randomness) continue
      return { round: b.round, randomness: b.randomness, signature: b.signature }
    } catch { /* próximo relay */ }
  }
  return null
}
