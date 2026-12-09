import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import BackButton from '@/components/ui/BackButton'
import PageHeader from '@/components/layout/PageHeader'
import Card from '@/components/ui/Card'
import Badge, { statusAlunoVariant, statusTurmaVariant } from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import EmptyState from '@/components/ui/EmptyState'
import Avatar from '@/components/ui/Avatar'
import FichasTurmaButton from './FichasTurmaButton'
import ConvitesPortalButton from './ConvitesPortalButton'
import { convitesDaTurma } from '@/lib/portalConvite'
import AdicionarAtletaButton from './AdicionarAtletaButton'
import DesempenhoTurma, { DIRECAO_PADRAO, type OrdemDesempenho, type Direcao } from './DesempenhoTurma'
import AlunoActionsMenu from '@/app/(dashboard)/alunos/AlunoActionsMenu'
import EntradasPendentes from './EntradasPendentes'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTurmaIdsForCoach } from '@/lib/turmas'
import { entradasPendentes, executarPendentes, filaDaTurma, vagasDaTurma } from '@/lib/sorteios'
import { Users, Pencil, FileDown } from 'lucide-react'
import { formatarDiasSemana, formatarHorario, calcularIdade, formatFaixaEtaria, formatSemestre } from '@/lib/utils'
import type { TurmaRow, DiaSemana } from '@/types/database'

type TurmaWithCoach = TurmaRow & { coaches: { full_name: string | null } | null }
type AlunoBasic = { id: string; nome: string; sexo: string | null; data_nascimento: string | null; status: string; foto_url: string | null; telefone: string | null }

const ORDENS: OrdemDesempenho[] = ['nome', 'avaliacao', 'maturacao', 'corrida', 'ciclismo', 'natacao', 'proesp', 'treinos']

export default async function TurmaDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ aba?: string; ordem?: string; dir?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const aba = sp.aba === 'desempenho' ? 'desempenho' : 'cadastro'
  const ordem: OrdemDesempenho = ORDENS.includes(sp.ordem as OrdemDesempenho) ? (sp.ordem as OrdemDesempenho) : 'nome'
  const dir: Direcao = sp.dir === 'asc' || sp.dir === 'desc' ? sp.dir : DIRECAO_PADRAO[ordem]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = (await createClient()) as any

  const [{ data: turmaRaw }, { data: alunosRaw }, { data: auxRaw }, { data: semTurmaRaw }] = await Promise.all([
    supabase.from('turmas').select('*, coaches:coach_id ( full_name )').eq('id', id).single(),
    supabase.from('alunos').select('id, nome, sexo, data_nascimento, status, foto_url, telefone').eq('turma_id', id).order('nome'),
    supabase.from('turma_coaches').select('coach:profiles(full_name)').eq('turma_id', id),
    supabase.from('alunos').select('id, nome, sexo, data_nascimento').is('turma_id', null).order('nome'),
  ])

  if (!turmaRaw) notFound()

  // Sorteio: entradas pendentes e lista de espera (admin ou treinador da turma).
  const { data: { user } } = await supabase.auth.getUser()
  const { data: perfil } = user ? await supabase.from('profiles').select('role').eq('id', user.id).single() : { data: null }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminDb = createAdminClient() as any
  const equipeDaTurma = perfil?.role === 'admin' || (perfil?.role === 'coach' && (await getTurmaIdsForCoach(adminDb, user!.id)).includes(id))
  let sorteio: { entradas: Awaited<ReturnType<typeof entradasPendentes>>; fila: Awaited<ReturnType<typeof filaDaTurma>>; vagas: Awaited<ReturnType<typeof vagasDaTurma>> } | null = null
  if (equipeDaTurma) {
    await executarPendentes(adminDb, [id])
    const [entradas, fila, vagas] = await Promise.all([entradasPendentes(adminDb, [id]), filaDaTurma(adminDb, id), vagasDaTurma(adminDb, id)])
    sorteio = { entradas, fila, vagas }
  }

  const turma = turmaRaw as TurmaWithCoach & { dias_semana: DiaSemana[] }
  const usaTreinos = Boolean((turma as { usa_treinos?: boolean }).usa_treinos)
  const alunos = (alunosRaw ?? []) as AlunoBasic[]
  const auxiliaryCoachNames = ((auxRaw ?? []) as { coach: { full_name: string | null } | null }[])
    .map((r) => r.coach?.full_name)
    .filter((n): n is string => Boolean(n))

  const semTurma = (semTurmaRaw ?? []) as { id: string; nome: string; sexo: string | null; data_nascimento: string | null }[]

  const alunosAtivos = alunos.filter((a) => a.status === 'ativo')
  const alunosAtivosIds = alunosAtivos.map((a) => a.id)

  let initialFichas: {
    alunoId: string; nome: string; token: string; url: string
    telefone: string | null; email: string | null; novo: boolean
  }[] = []

  if (alunosAtivosIds.length > 0) {
    const [{ data: fichasRaw }, { data: respsRaw }] = await Promise.all([
      supabase.from('fichas_inscricao').select('aluno_id, token').in('aluno_id', alunosAtivosIds).eq('status', 'pendente'),
      supabase.from('responsaveis').select('*, aluno_responsavel!inner(aluno_id)').in('aluno_responsavel.aluno_id', alunosAtivosIds),
    ])

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const respsByAluno = new Map<string, any[]>()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of (respsRaw ?? []) as any[]) {
      const links = Array.isArray(r.aluno_responsavel) ? r.aluno_responsavel : [r.aluno_responsavel]
      for (const link of links) {
        if (!link?.aluno_id) continue
        if (!respsByAluno.has(link.aluno_id)) respsByAluno.set(link.aluno_id, [])
        respsByAluno.get(link.aluno_id)!.push(r)
      }
    }

    const base = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ?? 'https://app.adtrisc.com.br'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fichaByAluno = new Map<string, string>((fichasRaw ?? []).map((f: any) => [f.aluno_id, f.token]))

    initialFichas = alunosAtivos.flatMap((aluno) => {
      const token = fichaByAluno.get(aluno.id)
      if (!token) return []
      const resps = respsByAluno.get(aluno.id) ?? []
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const mae = resps.find((r: any) => r.parentesco === 'mae')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pai = resps.find((r: any) => r.parentesco === 'pai')
      return [{
        alunoId: aluno.id, nome: aluno.nome, token, url: `${base}/ficha/${token}`,
        telefone: mae?.telefone ?? pai?.telefone ?? aluno.telefone ?? null,
        email: mae?.email ?? pai?.email ?? null,
        novo: false,
      }]
    })
  }

  return (
    <div className="p-4 sm:p-8">
      <BackButton />
      <PageHeader
        title={turma.nome}
        subtitle={`${turma.modalidade} · ${formatarDiasSemana(turma.dias_semana)}`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href={`/turmas/${id}/relatorio`}
              className="flex items-center gap-2 text-sm font-semibold text-navy-500 border border-gray-200 hover:border-sky-400 hover:text-sky-500 px-4 py-2 rounded-xl transition-colors"
            >
              <FileDown size={15} />
              Relatório
            </Link>
            <Link href={`/turmas/${id}/editar`}>
              <Button variant="secondary"><Pencil size={15} />Editar</Button>
            </Link>
          </div>
        }
      />

      {sorteio && (
        <EntradasPendentes turmaId={id} entradas={sorteio.entradas} proximo={sorteio.fila[0] ?? null} tamanhoFila={sorteio.fila.length} vagas={sorteio.vagas} />
      )}

      {/* Info */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <Card>
          <p className="text-xs text-gray-400 mb-1">Horário</p>
          <p className="text-sm font-semibold text-navy-500">
            {formatarHorario(turma.horario_inicio)}–{formatarHorario(turma.horario_fim)}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-gray-400 mb-1">Atletas / Cap.</p>
          <p className="text-sm font-semibold text-navy-500">{alunos.length} / {turma.capacidade}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-400 mb-1">Treinador(a)</p>
          <p className="text-sm font-semibold text-navy-500">{turma.coaches?.full_name ?? '—'}</p>
          {auxiliaryCoachNames.length > 0 && (
            <div className="mt-1 space-y-0.5">
              {auxiliaryCoachNames.map((nome) => (
                <p key={nome} className="text-xs text-gray-400">Auxiliar: {nome}</p>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <p className="text-xs text-gray-400 mb-1">Status</p>
          <Badge variant={statusTurmaVariant(turma.status)}>{turma.status}</Badge>
        </Card>
        {turma.ano && (
          <Card>
            <p className="text-xs text-gray-400 mb-1">Ano</p>
            <p className="text-sm font-semibold text-navy-500">{turma.ano}</p>
          </Card>
        )}
        {turma.semestre && (
          <Card>
            <p className="text-xs text-gray-400 mb-1">Semestre</p>
            <p className="text-sm font-semibold text-navy-500">{formatSemestre(turma.semestre)}</p>
          </Card>
        )}
        {(turma.idade_min != null || turma.idade_max != null) && (
          <Card>
            <p className="text-xs text-gray-400 mb-1">Faixa etária</p>
            <p className="text-sm font-semibold text-navy-500">
              {formatFaixaEtaria(turma.idade_min, turma.idade_max)}
            </p>
          </Card>
        )}
      </div>

      {/* Alunos */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-base font-semibold text-navy-500">Atletas da turma</h2>
          <div className="flex gap-1">
            {(['cadastro', 'desempenho'] as const).map((a) => (
              <Link
                key={a}
                href={a === 'cadastro' ? `/turmas/${id}` : `/turmas/${id}?aba=desempenho`}
                scroll={false}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                  aba === a ? 'bg-navy-500 text-white' : 'text-gray-500 hover:bg-gray-100'
                }`}
              >
                {a === 'cadastro' ? 'Cadastro' : 'Desempenho'}
              </Link>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <FichasTurmaButton turmaId={id} initialResults={initialFichas} />
          {usaTreinos && <ConvitesPortalButton turmaId={id} inicial={await convitesDaTurma(id, false)} />}
          <AdicionarAtletaButton turmaId={id} semTurma={semTurma} />
        </div>
      </div>

      <Card padding={false}>
        {alunos.length === 0 ? (
          <EmptyState icon={Users} title="Nenhum(a) atleta nesta turma" />
        ) : aba === 'desempenho' ? (
          <DesempenhoTurma turmaId={id} alunos={alunos} ordem={ordem} dir={dir} usaTreinos={usaTreinos} />
        ) : (
          <>
            {/* Mobile */}
            <div className="md:hidden divide-y divide-gray-100">
              {alunos.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors">
                  <Link href={`/alunos/${a.id}`} className="flex items-center gap-3 flex-1 min-w-0">
                    <Avatar name={a.nome} url={a.foto_url} size={36} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-navy-500 truncate">{a.nome}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {a.sexo === 'M' ? 'Masc.' : a.sexo === 'F' ? 'Fem.' : '—'}
                        {a.data_nascimento ? ` · ${calcularIdade(a.data_nascimento)} anos` : ''}
                      </p>
                    </div>
                    <Badge variant={statusAlunoVariant(a.status)}>{a.status}</Badge>
                  </Link>
                  <AlunoActionsMenu alunoId={a.id} alunoNome={a.nome} turmaId={id} />
                </div>
              ))}
            </div>
            {/* Desktop */}
            <table className="hidden md:table w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="w-12 px-4 py-3" />
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Nome</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Sexo</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Idade</th>
                  <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
                  <th className="w-12 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {alunos.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5">
                      <Avatar name={a.nome} url={a.foto_url} size={32} />
                    </td>
                    <td className="px-4 py-3.5">
                      <Link href={`/alunos/${a.id}`} className="font-medium text-navy-500 hover:text-sky-400 transition-colors">
                        {a.nome}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-gray-500">
                      {a.sexo === 'M' ? 'Masculino' : a.sexo === 'F' ? 'Feminino' : a.sexo ?? '—'}
                    </td>
                    <td className="px-4 py-3.5 text-gray-500">
                      {a.data_nascimento ? `${calcularIdade(a.data_nascimento)} anos` : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={statusAlunoVariant(a.status)}>{a.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <AlunoActionsMenu alunoId={a.id} alunoNome={a.nome} turmaId={id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </div>
  )
}
