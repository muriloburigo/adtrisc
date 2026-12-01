import 'server-only'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Linha do resumo pelo token do link público; null se o token não existe ou foi desativado. */
export async function resumoPorToken(db: Db, token: string): Promise<{ aluno_id: string; ano: number } | null> {
  if (!UUID.test(token)) return null
  const { data } = await db.from('resumos_anuais').select('aluno_id, ano').eq('token', token).maybeSingle()
  return data ?? null
}

/**
 * Endereço base do link público. Em produção, o domínio oficial
 * (NEXT_PUBLIC_APP_URL). Em desenvolvimento, o endereço por onde a página foi
 * aberta: o .env.local aponta para localhost:3000, que pode ser outro app
 * quando o dev roda em outra porta.
 */
export async function baseDoLink(): Promise<string> {
  const oficial = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.adtrisc.com.br'
  if (process.env.NODE_ENV === 'production') return oficial
  const { headers } = await import('next/headers')
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  return host ? `${h.get('x-forwarded-proto') ?? 'http'}://${host}` : oficial
}
