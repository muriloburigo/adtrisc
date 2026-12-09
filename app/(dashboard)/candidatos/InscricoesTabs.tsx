import Link from 'next/link'
import { cn } from '@/lib/utils'

/** Abas do menu Inscrições: Candidatos | Sorteios. */
export default function InscricoesTabs({ ativa }: { ativa: 'candidatos' | 'sorteios' }) {
  const abas = [
    { id: 'candidatos', href: '/candidatos', label: 'Candidatos' },
    { id: 'sorteios', href: '/candidatos/sorteios', label: 'Sorteios' },
  ] as const
  return (
    <div className="flex gap-1 border-b border-gray-200 mb-5">
      {abas.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          className={cn(
            'px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors',
            ativa === a.id ? 'border-sky-400 text-navy-500' : 'border-transparent text-gray-400 hover:text-navy-500',
          )}
        >
          {a.label}
        </Link>
      ))}
    </div>
  )
}
