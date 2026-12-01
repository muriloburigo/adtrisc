import localFont from 'next/font/local'

// Fontes do resumo anual. Anton (condensada, a mesma do site da ADTRISC) é a voz
// de número de peito e placar; Barlow (grotesca de sinalização esportiva) é o
// texto. Os mesmos .ttf alimentam as imagens do Instagram (next/og).
export const anton = localFont({
  src: '../../assets/fonts/Anton-Regular.ttf',
  variable: '--font-anton',
  display: 'swap',
})

export const barlow = localFont({
  src: [
    { path: '../../assets/fonts/Barlow-Regular.ttf', weight: '400' },
    { path: '../../assets/fonts/Barlow-SemiBold.ttf', weight: '600' },
    { path: '../../assets/fonts/Barlow-Bold.ttf', weight: '700' },
  ],
  variable: '--font-barlow',
  display: 'swap',
})
