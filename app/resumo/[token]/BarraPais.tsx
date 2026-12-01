'use client'

import { FileDown } from 'lucide-react'
import BotoesImagem from '@/components/resumo/BotoesImagem'

/** Barra fixa no link dos pais: salvar o PDF e baixar a imagem para o Instagram. */
export default function BarraPais({ token, ano, primeiroNome }: { token: string; ano: number; primeiroNome: string }) {
  return (
    <div className="print:hidden fixed bottom-0 inset-x-0 z-20 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-6"
      style={{ background: 'linear-gradient(to top, rgba(12,20,61,.98) 65%, rgba(12,20,61,0))' }}>
      <div className="mx-auto max-w-[780px] flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-white text-[#0C143D] px-4 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400">
          <FileDown size={15} /> Salvar PDF
        </button>
        <BotoesImagem variante="escuro" urlBase={`/resumo/${token}/imagem`} nomeArquivo={`adtrisc-${ano}-${primeiroNome.toLowerCase()}`} />
      </div>
    </div>
  )
}
