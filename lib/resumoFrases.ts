// Frases de efeito das imagens do resumo anual (Instagram).

export const FRASES = [
  'Nadar, pedalar, correr. E nunca desistir.',
  'Treino a treino, o atleta aparece.',
  'A temporada acabou. A evolução continua.',
  'Cada treino conta. Cada conquista também.',
  'Do primeiro treino à linha de chegada.',
]

/** Frase padrão de cada atleta: estável (mesma toda vez), mas varia entre os atletas da turma. */
export function fraseDoAtleta(alunoId: string) {
  let h = 0
  for (const ch of alunoId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % FRASES.length
}
