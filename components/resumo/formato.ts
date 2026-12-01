import type { LinhaTeste, Formato, Modalidade } from '@/lib/resumoAnual'
import { secondsToMmss } from '@/lib/utils'

// Cores e formatação comuns ao resumo longo (tela/link) e ao resumo de uma página A4.
// As três cores do escudo são as modalidades: ciano = natação, azul-noite = ciclismo, vermelho = corrida.

export const C = {
  noite: '#0C143D',
  agua: '#3CC8EA',
  aguaFunda: '#2AABE1',
  corrida: '#EB2127',
  ouro: '#E3A008',
  piscina: '#EDF7FB',
  tinta: '#1E2540',
  cinza: '#6B7391',
}

export const COR_MODALIDADE: Record<Modalidade, string> = {
  natacao: C.aguaFunda, ciclismo: C.noite, corrida: C.corrida, ouro: C.ouro,
}

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function dataBR(d: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', opts).replace(/\./g, '')
}

export function fmt(v: number, f: Formato) {
  if (f === 'mmss') return secondsToMmss(v)
  const casas = f === 'int' ? 0 : f === 'dec1' ? 1 : 2
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}
export const valor = (v: number, l: LinhaTeste) => `${fmt(v, l.formato)}${l.unidade ? ` ${l.unidade}` : ''}`

/** Iniciais para quando não há foto: primeiro e último nome (Óliver Augusto Kurtz → ÓK). */
export function iniciais(nome: string) {
  const p = nome.split(' ').filter(Boolean)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

/** "na Turma 2 - Matutino desde out de 2026": turma atual + entrada nela (matrícula ou migração). */
export function naTurmaDesde(turma: string | null, desde: string | null, mes: 'long' | 'short' = 'short') {
  if (!turma) return 'ADTRISC'
  return desde ? `na ${turma} desde ${dataBR(desde, { month: mes, year: 'numeric' })}` : turma
}
