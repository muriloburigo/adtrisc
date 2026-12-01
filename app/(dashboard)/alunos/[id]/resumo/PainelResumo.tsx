'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Copy, FileDown, Link2, MessageCircle, Camera, PenLine, Unlink } from 'lucide-react'
import BotoesImagem from '@/components/resumo/BotoesImagem'
import { toWaNumber } from '@/lib/portal'
import { salvarRecadoResumo, gerarLinkResumo, desativarLinkResumo } from './actions'

type Contato = { nome: string; papel: string; telefone: string }

/** Painel da equipe sobre o resumo: ano, recado, PDF, link para os pais pelo WhatsApp e imagens do Instagram. */
export default function PainelResumo({ alunoId, ano, anos, primeiroNome, link, visitas, ultimaVisita, recado, contatos, frases, fraseInicial, chamadas, minimoChamadas }: {
  alunoId: string
  ano: number
  anos: number[]
  primeiroNome: string
  link: string | null
  visitas: number
  ultimaVisita: string | null
  recado: string
  contatos: Contato[]
  frases: string[]
  fraseInicial: number
  chamadas: number            // chamadas lançadas para o atleta no ano
  minimoChamadas: number
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [erro, setErro] = useState<string | null>(null)
  const [url, setUrl] = useState(link)
  const [copiado, setCopiado] = useState(false)
  const [texto, setTexto] = useState(recado)
  const [salvo, setSalvo] = useState(true)
  const [frase, setFrase] = useState(fraseInicial)

  const mensagem = (nomeResp: string, u: string) =>
    `Olá, ${nomeResp}! O ano de ${primeiroNome} na Escolinha de Triathlon ADTRISC foi especial, e preparamos a retrospectiva da temporada ${ano}: treinos, evolução e conquistas.\n\n${u}\n\nNa página dá para salvar em PDF e baixar uma imagem para o Instagram.`

  function gerar() {
    setErro(null)
    startTransition(async () => {
      const r = await gerarLinkResumo(alunoId, ano)
      if (r.error || !r.url) setErro(r.error ?? 'Erro ao gerar o link.')
      else setUrl(r.url)
    })
  }

  function desativar() {
    setErro(null)
    startTransition(async () => {
      const r = await desativarLinkResumo(alunoId, ano)
      if (r.error) setErro(r.error)
      else setUrl(null)
    })
  }

  function salvarRecado() {
    setErro(null)
    startTransition(async () => {
      const r = await salvarRecadoResumo(alunoId, ano, texto)
      if (r.error) setErro(r.error)
      else { setSalvo(true); router.refresh() }
    })
  }

  // Abre o WhatsApp do responsável; o link é criado na hora se ainda não existe.
  function enviar(c: Contato) {
    setErro(null)
    // Abre a janela já no clique (o navegador bloqueia pop-up aberto depois de um await).
    const janela = window.open('', '_blank')
    startTransition(async () => {
      let u = url
      if (!u) {
        const r = await gerarLinkResumo(alunoId, ano)
        if (r.error || !r.url) { janela?.close(); setErro(r.error ?? 'Erro ao gerar o link.'); return }
        u = r.url
        setUrl(u)
      }
      const wa = `https://wa.me/${toWaNumber(c.telefone)}?text=${encodeURIComponent(mensagem(c.nome.split(' ')[0], u))}`
      if (janela) janela.location.href = wa
      else window.location.href = wa
    })
  }

  const bloco = 'rounded-2xl border border-gray-200 bg-white p-4'
  const titulo = 'flex items-center gap-2 text-sm font-semibold text-navy-500 mb-3'

  return (
    <div className="print:hidden grid gap-4 lg:grid-cols-2 mb-6">
      {/* Ano + PDF */}
      <div className={bloco}>
        <p className={titulo}><FileDown size={16} className="text-sky-400" />Retrospectiva de {primeiroNome}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-gray-500" htmlFor="ano-resumo">Temporada</label>
          <select id="ano-resumo" value={ano} onChange={(e) => router.push(`?ano=${e.target.value}`)}
            className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400">
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <button type="button" onClick={() => window.print()}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-navy-500 hover:bg-navy-600 text-white text-sm font-semibold px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400">
            <FileDown size={15} /> Baixar PDF
          </button>
        </div>
        {chamadas < minimoChamadas && (
          <p className="mt-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            Só {chamadas} {chamadas === 1 ? 'chamada lançada' : 'chamadas lançadas'} para {primeiroNome} em {ano}. Com menos de {minimoChamadas}, o resumo não mostra
            número de treinos nem presença, para não subestimar o ano. Lance as chamadas que faltam em Presenças e o resumo passa a contar.
          </p>
        )}
        <p className="mt-2 text-xs text-gray-400">O PDF é um resumo de uma folha A4. Na janela de impressão, escolha “Salvar como PDF”.</p>
      </div>

      {/* Recado */}
      <div className={bloco}>
        <p className={titulo}><PenLine size={16} className="text-sky-400" />Recado do treinador</p>
        <textarea value={texto} onChange={(e) => { setTexto(e.target.value); setSalvo(false) }} rows={3} maxLength={1200}
          placeholder={`Uma mensagem sua para ${primeiroNome}. Aparece no fim do resumo, assinada por você.`}
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400" />
        <div className="mt-2 flex items-center gap-3">
          <button type="button" onClick={salvarRecado} disabled={pending || salvo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-400 hover:bg-sky-500 text-white text-sm font-semibold px-3 py-1.5 disabled:opacity-50">
            Salvar recado
          </button>
          {salvo && recado && <span className="text-xs text-gray-400">Salvo</span>}
        </div>
      </div>

      {/* Link + WhatsApp */}
      <div className={bloco}>
        <p className={titulo}><MessageCircle size={16} className="text-green-500" />Enviar aos pais pelo WhatsApp</p>
        {contatos.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {contatos.map((c) => (
              <button key={c.telefone} type="button" onClick={() => enviar(c)} disabled={pending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-green-500 hover:bg-green-600 text-white text-sm font-semibold px-3.5 py-2 disabled:opacity-60">
                <MessageCircle size={15} /> {c.papel}: {c.nome.split(' ')[0]}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Nenhum responsável com telefone. Gere o link e copie.</p>
        )}

        {url ? (
          <div className="mt-3 space-y-2">
            <div className="flex gap-1.5">
              <input readOnly value={url} aria-label="Link do resumo" className="flex-1 min-w-0 text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-gray-50" />
              <button type="button" title="Copiar link" onClick={() => { navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }}
                className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-sky-500">{copiado ? <Check size={14} /> : <Copy size={14} />}</button>
              <a href={url} target="_blank" rel="noopener noreferrer" title="Abrir como os pais veem"
                className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-sky-500"><Link2 size={14} /></a>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-gray-400">
              <span>{visitas > 0 ? `Aberto ${visitas} ${visitas === 1 ? 'vez' : 'vezes'}${ultimaVisita ? `, a última em ${new Date(ultimaVisita).toLocaleDateString('pt-BR')}` : ''}` : 'Ainda não foi aberto'}</span>
              <button type="button" onClick={desativar} disabled={pending} className="inline-flex items-center gap-1 text-gray-400 hover:text-red-500">
                <Unlink size={12} /> Desativar link
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={gerar} disabled={pending} className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-sky-600 hover:text-sky-700 disabled:opacity-50">
            <Link2 size={14} /> Gerar link sem enviar
          </button>
        )}
        <p className="mt-2 text-[11px] text-gray-400">O link abre sem login, só com este endereço. Quem o tiver vê o resumo até você desativar.</p>
      </div>

      {/* Instagram */}
      <div className={bloco}>
        <p className={titulo}><Camera size={16} className="text-pink-500" />Imagem para o Instagram</p>
        <label className="block text-xs text-gray-500 mb-1" htmlFor="frase-resumo">Frase</label>
        <select id="frase-resumo" value={frase} onChange={(e) => setFrase(Number(e.target.value))}
          className="w-full mb-3 rounded-lg border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400">
          {frases.map((f, i) => <option key={i} value={i}>{f}</option>)}
        </select>
        <BotoesImagem urlBase={`/alunos/${alunoId}/resumo/imagem?ano=${ano}&frase=${frase}`} nomeArquivo={`adtrisc-${ano}-${primeiroNome.toLowerCase()}`} />
      </div>

      {erro && <p className="lg:col-span-2 text-sm text-red-500">{erro}</p>}
    </div>
  )
}
