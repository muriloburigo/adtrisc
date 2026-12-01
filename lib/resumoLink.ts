import 'server-only'

type Db = any // eslint-disable-line @typescript-eslint/no-explicit-any

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Linha do resumo pelo token do link público; null se o token não existe ou foi desativado. */
export async function resumoPorToken(db: Db, token: string): Promise<{ aluno_id: string; ano: number } | null> {
  if (!UUID.test(token)) return null
  const { data } = await db.from('resumos_anuais').select('aluno_id, ano').eq('token', token).maybeSingle()
  return data ?? null
}
