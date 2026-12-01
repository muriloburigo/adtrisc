'use client'

import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'

type Formato = 'story' | 'feed'

/**
 * Story e Feed do Instagram. No celular abre o compartilhamento nativo com o
 * arquivo (dá para mandar direto ao Instagram ou ao WhatsApp); sem suporte,
 * baixa o PNG.
 */
export default function BotoesImagem({ urlBase, nomeArquivo, variante = 'claro' }: {
  urlBase: string            // rota da imagem, sem ?formato
  nomeArquivo: string
  variante?: 'claro' | 'escuro'
}) {
  const [gerando, setGerando] = useState<Formato | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function gerar(formato: Formato) {
    setErro(null)
    setGerando(formato)
    try {
      const sep = urlBase.includes('?') ? '&' : '?'
      const res = await fetch(`${urlBase}${sep}formato=${formato}`)
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      const arquivo = new File([blob], `${nomeArquivo}-${formato}.png`, { type: 'image/png' })
      const toque = window.matchMedia('(pointer: coarse)').matches
      if (toque && navigator.canShare?.({ files: [arquivo] })) {
        try { await navigator.share({ files: [arquivo] }); return } catch (e) {
          if ((e as Error).name === 'AbortError') return
        }
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = arquivo.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch {
      setErro('Não foi possível gerar a imagem. Tente de novo.')
    } finally {
      setGerando(null)
    }
  }

  const estilo = variante === 'escuro'
    ? 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
    : 'bg-white hover:bg-gray-50 text-navy-500 border border-gray-200'

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {(['story', 'feed'] as const).map((f) => (
          <button key={f} type="button" onClick={() => gerar(f)} disabled={gerando != null}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${estilo}`}>
            {gerando === f ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {f === 'story' ? 'Story (9:16)' : 'Feed (4:5)'}
          </button>
        ))}
      </div>
      {erro && <p className="mt-1.5 text-xs text-red-500">{erro}</p>}
    </div>
  )
}
