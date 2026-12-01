/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- JSX do Satori (next/og), não é DOM */
import 'server-only'

import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import type { ResumoAnual } from '@/lib/resumoAnual'
import { FRASES } from '@/lib/resumoFrases'

// Imagem do resumo anual para o Instagram: Story (1080×1920) e Feed (1080×1350).
// Mesma linguagem da página: o número de peito sobre a piscina, as cores do
// escudo (natação/ciclismo/corrida) e uma frase de efeito. Satori só faz
// flexbox: todo <div> com mais de um filho precisa de display:flex.

export type FormatoImagem = 'story' | 'feed'

const C = { noite: '#0C143D', agua: '#3CC8EA', aguaFunda: '#2AABE1', corrida: '#EB2127', cinza: '#6B7391' }

const raiz = process.cwd()
const fontes = Promise.all([
  readFile(join(raiz, 'assets/fonts/Anton-Regular.ttf')),
  readFile(join(raiz, 'assets/fonts/Barlow-SemiBold.ttf')),
  readFile(join(raiz, 'assets/fonts/Barlow-Bold.ttf')),
])
const logo = readFile(join(raiz, 'public/logo.png')).then((b) => `data:image/png;base64,${b.toString('base64')}`)

/** Baixa a foto e entrega um PNG quadrado; qualquer falha vira null (cai nas iniciais). */
async function fotoQuadrada(url: string | null, lado: number): Promise<string | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!res.ok) return null
    // Recorte quadrado previsível: em foto vertical o rosto costuma ficar perto
    // de 40% da altura (o recorte "attention" do sharp escolhia o fundo).
    const img = sharp(await sharp(Buffer.from(await res.arrayBuffer())).rotate().toBuffer())
    const { width = 0, height = 0 } = await img.metadata()
    const q = Math.min(width, height)
    const top = height > width ? Math.round(Math.min(height - q, Math.max(0, height * 0.42 - q / 2))) : 0
    const left = width > height ? Math.round((width - q) / 2) : 0
    const png = await img.extract({ left, top, width: q, height: q }).resize(lado, lado).png().toBuffer()
    return `data:image/png;base64,${png.toString('base64')}`
  } catch {
    return null
  }
}

/** Três números abaixo do peito (o total de treinos já é o número do peito, não repete). */
function numeros(r: ResumoAnual) {
  const out: { valor: string; label: string }[] = []
  // Com poucas chamadas lançadas, presença não aparece (subestimaria o atleta).
  const treinos = r.presenca.suficiente
  if (treinos && r.presenca.percentual != null) out.push({ valor: `${r.presenca.percentual}%`, label: 'de presença' })
  if (r.provas.length > 0) out.push({ valor: String(r.provas.length), label: r.provas.length === 1 ? 'prova' : 'provas' })
  if (out.length < 3 && r.avaliacoes.melhorias > 0) out.push({ valor: String(r.avaliacoes.melhorias), label: r.avaliacoes.melhorias === 1 ? 'teste melhor' : 'testes melhores' })
  if (out.length < 3 && treinos && r.presenca.maiorSequencia >= 3) out.push({ valor: String(r.presenca.maiorSequencia), label: 'treinos seguidos' })
  if (out.length < 3 && r.avaliacoes.quantidade > 0) out.push({ valor: String(r.avaliacoes.quantidade), label: r.avaliacoes.quantidade === 1 ? 'avaliação' : 'avaliações' })
  return out.slice(0, 3)
}

export async function imagemResumo(r: ResumoAnual, formato: FormatoImagem, fraseIdx: number) {
  const story = formato === 'story'
  const W = 1080
  const H = story ? 1920 : 1350
  const s = story ? 1 : 0.8                       // escala do número de peito
  const [[anton, barlowSemi, barlowBold], logoSrc, foto] = await Promise.all([fontes, logo, fotoQuadrada(r.aluno.fotoUrl, 480)])
  const frase = FRASES[((fraseIdx % FRASES.length) + FRASES.length) % FRASES.length]
  const nums = numeros(r)
  const mostraTreinos = r.presenca.suficiente && r.presenca.presentes > 0
  const numeroPeito = mostraTreinos ? String(r.presenca.presentes) : String(r.ano)
  const partes = r.aluno.nome.split(' ').filter(Boolean)
  const iniciais = ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
  const nome = r.aluno.nome.toUpperCase()
  const tamNome = nome.length > 26 ? 64 : nome.length > 18 ? 76 : 92

  const lado = Math.round(300 * s)

  const el = (
    <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', position: 'relative', background: C.noite, fontFamily: 'Barlow', color: 'white' }}>
      {/* raias da piscina */}
      {Array.from({ length: Math.ceil(H / 150) }, (_, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: 110 + i * 150, height: 5, background: C.agua, opacity: 0.06 }} />
      ))}
      {/* faixas do escudo */}
      <div style={{ position: 'absolute', right: -160, top: -120, width: 120, height: 900, background: C.aguaFunda, transform: 'rotate(28deg)', opacity: 0.95 }} />
      <div style={{ position: 'absolute', right: -60, top: -150, width: 60, height: 900, background: C.corrida, transform: 'rotate(28deg)' }} />

      {/* topo */}
      <div style={{ display: 'flex', alignItems: 'center', padding: story ? '90px 80px 0' : '64px 72px 0' }}>
        <img src={logoSrc} width={110} height={110} style={{ borderRadius: 22, background: 'white', padding: 6 }} />
        <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 26 }}>
          <span style={{ fontSize: 30, fontWeight: 600, opacity: 0.8 }}>Escolinha de Triathlon</span>
          <span style={{ fontSize: 40, fontWeight: 700 }}>ADTRISC</span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', padding: story ? '70px 80px 0' : '36px 72px 0' }}>
        <span style={{ fontFamily: 'Anton', fontSize: story ? 64 : 52, color: C.agua, lineHeight: 1 }}>Temporada {r.ano}</span>
      </div>

      {/* número de peito */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: story ? 56 : 34 }}>
        <div style={{
          display: 'flex', flexDirection: 'column', width: Math.round(920 * (story ? 1 : 0.94)), background: 'white', borderRadius: 26,
          transform: 'rotate(-2deg)', boxShadow: '0 30px 60px rgba(0,0,0,.45)', overflow: 'hidden', color: C.noite,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', background: C.corrida, color: 'white', padding: '14px 56px', fontSize: 30, fontWeight: 700 }}>
            <span>ADTRISC {r.ano}</span>
            <span>São José / SC</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', padding: `${Math.round(34 * s)}px 48px ${Math.round(10 * s)}px` }}>
            {foto ? (
              <img src={foto} width={lado} height={lado} style={{ borderRadius: 22, border: `8px solid ${C.agua}` }} />
            ) : (
              <div style={{ display: 'flex', width: lado, height: lado, borderRadius: 22, background: C.noite, color: 'white', alignItems: 'center', justifyContent: 'center', fontFamily: 'Anton', fontSize: 120 * s, border: `8px solid ${C.agua}` }}>
                {iniciais}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexGrow: 1 }}>
              <span style={{ fontFamily: 'Anton', fontSize: Math.round((numeroPeito.length > 3 ? 230 : 290) * s), lineHeight: 0.9 }}>{numeroPeito}</span>
              {mostraTreinos && <span style={{ fontSize: 32 * s, fontWeight: 600, color: C.cinza }}>treinos na temporada</span>}
            </div>
          </div>
          <div style={{ display: 'flex', padding: `0 48px ${Math.round(26 * s)}px`, fontFamily: 'Anton', fontSize: Math.round(tamNome * s), lineHeight: 1.05 }}>
            {nome}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', background: C.noite, color: 'white', padding: '16px 56px', fontSize: 28 }}>
            <span style={{ fontWeight: 700 }}>{r.aluno.turma ?? 'Escolinha de Triathlon'}</span>
            <span style={{ opacity: 0.75 }}>{r.aluno.idade != null ? `${r.aluno.idade} anos` : ''}</span>
          </div>
        </div>
      </div>

      {/* números */}
      {nums.length > 0 && (
        <div style={{ display: 'flex', justifyContent: nums.length === 3 ? 'space-between' : 'center', gap: nums.length === 3 ? 0 : 80, padding: story ? '90px 90px 0' : '44px 90px 0' }}>
          {nums.map((n) => (
            <div key={n.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 280 }}>
              <span style={{ fontFamily: 'Anton', fontSize: story ? 104 : 76, lineHeight: 1, color: 'white' }}>{n.valor}</span>
              <span style={{ fontSize: story ? 32 : 28, fontWeight: 600, color: C.agua, marginTop: 6 }}>{n.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* frase de efeito */}
      <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', padding: story ? '40px 80px' : '20px 72px' }}>
        <span style={{ fontFamily: 'Anton', fontSize: story ? 92 : 64, lineHeight: 1.08, color: 'white' }}>{frase}</span>
      </div>

      {/* corda da raia */}
      <div style={{ display: 'flex', height: 18, marginBottom: story ? 90 : 56, marginLeft: story ? 80 : 72, marginRight: story ? 80 : 72, borderRadius: 9, overflow: 'hidden' }}>
        {Array.from({ length: 24 }, (_, i) => (
          <div key={i} style={{ flexGrow: 1, background: [C.corrida, '#FFFFFF', C.aguaFunda, '#FFFFFF'][i % 4] }} />
        ))}
      </div>
    </div>
  )

  return new ImageResponse(el, {
    width: W,
    height: H,
    fonts: [
      { name: 'Anton', data: anton, weight: 400, style: 'normal' },
      { name: 'Barlow', data: barlowSemi, weight: 600, style: 'normal' },
      { name: 'Barlow', data: barlowBold, weight: 700, style: 'normal' },
    ],
    headers: {
      'Cache-Control': 'private, no-store',
      'Content-Disposition': `inline; filename="adtrisc-${r.ano}-${formato}-${r.aluno.primeiroNome.normalize('NFD').replace(/[^\w]/g, '').toLowerCase()}.png"`,
    },
  })
}
