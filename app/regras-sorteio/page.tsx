import Image from 'next/image'
import Link from 'next/link'
import { ChevronLeft, Shuffle, ShieldCheck, ListOrdered, CheckCircle2, HelpCircle, Clock } from 'lucide-react'

const UPDATED = '09 de dezembro de 2026'

export default function RegrasSorteioPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header style={{ background: '#0C143D' }} className="sticky top-0 z-10 shadow">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3 sm:gap-4">
          <div className="w-9 h-9 bg-white rounded-lg overflow-hidden flex-shrink-0">
            <Image src="/logo-white.jpg" alt="ADTRISC" width={36} height={36} className="object-contain" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white font-bold text-sm leading-none">ADTRISC</p>
            <p className="text-xs mt-0.5" style={{ color: '#2AABE1' }}>Regras do Sorteio de Vagas</p>
          </div>
          <Link
            href="/inscricao"
            className="flex items-center gap-1 text-xs text-white/60 hover:text-white transition-colors"
          >
            <ChevronLeft size={14} /> Inscrição
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {/* Título */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            Regras e Funcionamento do Sorteio de Vagas
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Última atualização: {UPDATED} · ADTRISC — Associação Desportiva Triatlética de Santa Catarina
          </p>
        </div>

        <div className="space-y-8 text-sm text-gray-700 leading-relaxed">

          {/* 1 */}
          <Section icon={HelpCircle} title="1. Por que existe o sorteio?">
            <p>
              A <strong>ADTRISC</strong> tem um número limitado de vagas por turma para garantir
              a qualidade do atendimento e o acompanhamento individualizado de cada atleta.
              Quando a procura supera as vagas disponíveis, o preenchimento das vagas é decidido
              por <strong>sorteio público</strong> — e não por ordem de chegada, renda ou qualquer
              outro critério que possa gerar vantagem para determinados participantes.
            </p>
            <p className="mt-2">
              O sorteio assegura <strong>igualdade de oportunidades</strong> para todas as famílias
              interessadas.
            </p>
          </Section>

          {/* 2 */}
          <Section icon={ListOrdered} title="2. Quem pode se inscrever?">
            <p className="mb-3">
              Qualquer pessoa pode se inscrever para participar do sorteio de uma turma, desde que:
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>O formulário de inscrição seja preenchido de forma <strong>completa e verídica</strong>.</li>
              <li>O responsável legal aceite os <strong>termos de participação</strong> ao final do formulário.</li>
            </ul>
            <Callout type="info">
              O formulário de inscrição é <strong>permanentemente público</strong> — não há prazo de encerramento.
              Novos candidatos podem se inscrever a qualquer momento e participarão do próximo sorteio
              agendado para a turma. Inscrições duplicadas para a mesma turma serão desconsideradas.
            </Callout>
          </Section>

          {/* 3 */}
          <Section icon={Clock} title="3. Fluxo completo do processo">
            <ol className="space-y-4">
              {[
                {
                  n: '01',
                  title: 'Inscrição e número de protocolo',
                  desc: 'O formulário público está sempre aberto. Ao enviar, a família recebe o número da inscrição (protocolo). No resultado público, cada criança aparece só por esse número e pelas iniciais do nome.',
                },
                {
                  n: '02',
                  title: 'Agendamento e lista congelada',
                  desc: 'Quando há vagas, a ADTRISC (coordenação ou o treinador da turma) agenda o sorteio para uma data e hora. Nesse momento a lista de quem concorre é congelada e publicada, com a quantidade de vagas e o horário. Inscrições feitas depois ficam para o próximo sorteio.',
                },
                {
                  n: '03',
                  title: 'Sorteio no horário marcado',
                  desc: 'No horário, o sistema busca um número aleatório público (drand) que ninguém conhecia antes, e o resultado é calculado automaticamente. O sorteio não pode ser refeito nem alterado.',
                },
                {
                  n: '04',
                  title: 'Resultado e conferência',
                  desc: 'O resultado fica numa página pública, com a ordem completa do sorteio. Qualquer pessoa pode clicar em "Conferir o sorteio" e refazer a conta no próprio navegador.',
                },
                {
                  n: '05',
                  title: 'Entrada na turma',
                  desc: 'Os sorteados têm um prazo (informado no sorteio) para entrar na turma. A entrada é feita pela equipe, depois do contato com a família.',
                },
                {
                  n: '06',
                  title: 'Lista de espera em ordem fixa',
                  desc: 'Quem não foi sorteado fica na lista de espera, na ordem do sorteio. Quando sobra uma vaga (desistência, prazo vencido ou vaga nova), ela é oferecida ao próximo da lista, sem novo sorteio.',
                },
              ].map(({ n, title, desc }) => (
                <li key={n} className="flex gap-4">
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-white mt-0.5"
                    style={{ background: '#0C143D' }}
                  >
                    {n}
                  </span>
                  <div>
                    <p className="font-semibold text-gray-900">{title}</p>
                    <p className="mt-0.5 text-gray-600">{desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {/* 4 */}
          <Section icon={Shuffle} title="4. Como o sorteio é realizado?">
            <ol className="list-decimal list-inside space-y-2 pl-2">
              <li>
                <strong>Lista congelada.</strong> No agendamento, a lista de quem concorre (em ordem de inscrição, por número de
                protocolo), a quantidade de vagas e a rodada do drand viram um texto fixo. Desse texto é calculada uma
                “impressão digital” (hash SHA-256), publicada antes do sorteio. Qualquer mudança na lista mudaria o hash.
              </li>
              <li>
                <strong>Número público.</strong> O <strong>drand</strong> é um serviço mantido por universidades e empresas
                independentes (League of Entropy) que publica um número aleatório a cada 3 segundos, com assinatura digital.
                O sorteio usa o número de uma rodada futura, escolhida no agendamento: nem a ADTRISC nem ninguém sabe esse
                número antes do horário.
              </li>
              <li>
                <strong>Semente.</strong> semente = SHA-256(número do drand + &quot;:&quot; + hash da lista).
              </li>
              <li>
                <strong>Embaralhamento.</strong> A lista é embaralhada com o algoritmo <strong>Fisher–Yates</strong>; cada
                sorteio de posição usa SHA-256(semente + &quot;:&quot; + contador), sem viés.
              </li>
              <li>
                Os primeiros <em>N</em> da ordem final (onde <em>N</em> é o número de vagas publicado) são os
                <strong> sorteados</strong>; os demais formam a <strong>lista de espera</strong>, nessa ordem.
              </li>
            </ol>
            <Callout type="info" className="mt-4">
              <strong>Por que isso é justo?</strong> A lista e as vagas são fixadas antes de o número aleatório existir, e o
              número vem de fora da ADTRISC. Por isso não é possível “sortear de novo até dar o resultado desejado”, nem
              incluir ou tirar alguém depois.
            </Callout>
          </Section>

          {/* 5 */}
          <Section icon={ShieldCheck} title="5. Auditabilidade e transparência">
            <p className="mb-3">Cada sorteio tem uma página pública com:</p>
            <ul className="space-y-2">
              {[
                ['Turma, vagas e horário', 'Inclusive a justificativa, quando o número de vagas foi ajustado em relação ao cálculo automático.'],
                ['Lista congelada', 'Número de inscrição e iniciais de quem concorre, e o texto exato usado no hash.'],
                ['Quem não concorre', 'Número de inscrição, iniciais e o motivo (por exemplo, idade fora da faixa da turma ou inscrição repetida).'],
                ['Número do drand', 'A rodada e o número publicado, com link para o próprio drand.'],
                ['Semente e resultado', 'A semente calculada e a ordem completa do sorteio.'],
                ['O que aconteceu depois', 'Quem entrou na turma, quem desistiu, quem perdeu o prazo e quem foi chamado da lista de espera, com datas.'],
                ['Botão “Conferir o sorteio”', 'Refaz toda a conta no seu navegador, buscando o número direto no drand.'],
              ].map(([title, desc]) => (
                <li key={title} className="flex gap-2">
                  <CheckCircle2 size={14} className="text-emerald-500 flex-shrink-0 mt-0.5" />
                  <span><strong>{title}:</strong> {desc}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4">
              Um sorteio agendado só pode ser cancelado <strong>antes do horário</strong>, com justificativa, que também fica
              na página pública. Depois de realizado, nada pode ser alterado ou apagado.
            </p>
          </Section>

          {/* 6 */}
          <Section icon={CheckCircle2} title="6. O que acontece após o sorteio?">
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <p className="font-semibold text-emerald-700 mb-1">Se o(a) atleta for sorteado(a)</p>
                <ul className="list-disc list-inside space-y-1 text-emerald-800 text-sm">
                  <li>A ADTRISC entra em contato com o responsável.</li>
                  <li>Há um prazo, informado no sorteio, para efetivar a entrada na turma.</li>
                  <li>Se o prazo vencer sem a entrada, a vaga passa ao próximo da lista de espera.</li>
                </ul>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
                <p className="font-semibold text-indigo-700 mb-1">Se o(a) atleta não for sorteado(a) — Lista de Espera</p>
                <ul className="list-disc list-inside space-y-1 text-indigo-800 text-sm">
                  <li>O(a) atleta fica na <strong>lista de espera</strong> da turma, na posição em que saiu no sorteio.</li>
                  <li>Não é preciso se inscrever de novo.</li>
                  <li>Vagas que surgirem são oferecidas pela ordem da lista: quem saiu antes no sorteio é chamado antes.</li>
                  <li>Inscrições novas, feitas depois, entram num próximo sorteio e ficam depois de quem já está na lista.</li>
                </ul>
              </div>
            </div>
          </Section>

          {/* 7 */}
          <Section icon={HelpCircle} title="7. Perguntas frequentes">
            <div className="space-y-5">
              {[
                {
                  q: 'A ordem de inscrição influencia o resultado do sorteio?',
                  a: 'Não. Dentro de um sorteio, todos os que concorrem têm exatamente a mesma chance. A ordem de inscrição só organiza a lista publicada antes do sorteio.',
                },
                {
                  q: 'Preciso me inscrever novamente se não fui sorteado(a)?',
                  a: 'Não. A inscrição fica na lista de espera da turma, na posição do sorteio, até ser chamada ou até a família pedir para sair.',
                },
                {
                  q: 'Quem já está na lista de espera concorre de novo com os novos inscritos?',
                  a: 'Não. A lista de espera tem ordem fixa e prioridade: vagas novas vão primeiro para ela. Um novo sorteio só oferece as vagas que sobrarem depois de atender toda a lista de espera.',
                },
                {
                  q: 'Por que alguém pode não concorrer?',
                  a: 'Por exemplo, idade fora da faixa da turma, inscrição repetida ou quem já é atleta da ADTRISC. Cada exclusão aparece na página pública do sorteio, com o motivo.',
                },
                {
                  q: 'Posso inscrever meu filho(a) em mais de uma turma?',
                  a: 'Cada formulário de inscrição é vinculado a uma turma específica. É possível submeter inscrições separadas para turmas diferentes.',
                },
                {
                  q: 'Como acompanho o resultado?',
                  a: 'A ADTRISC envia o link da página do sorteio. Procure pelo número da sua inscrição, que aparece na tela de confirmação do formulário.',
                },
                {
                  q: 'O sorteio pode ser repetido?',
                  a: 'Não. Depois do horário, o resultado é definido pelo número público do drand e não pode ser refeito. Um sorteio só pode ser cancelado antes do horário, com justificativa pública.',
                },
                {
                  q: 'Posso contestar o resultado?',
                  a: 'Use o botão “Conferir o sorteio” na página pública: ele refaz a conta no seu navegador. Se tiver qualquer dúvida, entre em contato com a ADTRISC.',
                },
              ].map(({ q, a }) => (
                <div key={q} className="border-l-2 pl-4" style={{ borderColor: '#2AABE1' }}>
                  <p className="font-semibold text-gray-900 mb-1">{q}</p>
                  <p className="text-gray-600">{a}</p>
                </div>
              ))}
            </div>
          </Section>

          {/* 8 */}
          <Section icon={ShieldCheck} title="8. Contato">
            <p>
              Dúvidas sobre o processo de inscrição ou sorteio? Entre em contato com a ADTRISC:
            </p>
            <div className="mt-3 p-4 bg-gray-100 rounded-lg">
              <p className="font-semibold text-gray-800">ADTRISC — Associação Desportiva Triatlética de Santa Catarina</p>
              <p className="mt-1">
                <strong>E-mail:</strong>{' '}
                <a href="mailto:contato@adtrisc.com.br" className="text-sky-500 hover:underline">
                  contato@adtrisc.com.br
                </a>
              </p>
            </div>
          </Section>
        </div>

        {/* Footer */}
        <div className="mt-12 pt-6 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-gray-400">
            © {new Date().getFullYear()} ADTRISC — Associação Desportiva Triatlética de Santa Catarina
          </p>
          <Link
            href="/inscricao"
            className="text-xs font-medium text-sky-500 hover:text-sky-600 flex items-center gap-1"
          >
            <ChevronLeft size={13} /> Voltar à inscrição
          </Link>
        </div>
      </main>
    </div>
  )
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType
  title: string
  children: React.ReactNode
}) {
  return (
    <section>
      <h2 className="text-base font-bold mb-3 pb-2 border-b-2 flex items-center gap-2"
        style={{ color: '#0C143D', borderColor: '#2AABE1' }}>
        <Icon size={16} style={{ color: '#2AABE1' }} />
        {title}
      </h2>
      {children}
    </section>
  )
}

function Callout({ type, children, className = '' }: { type: 'info' | 'warning'; children: React.ReactNode; className?: string }) {
  const styles = {
    info: 'bg-sky-50 border-sky-200 text-sky-800',
    warning: 'bg-amber-50 border-amber-200 text-amber-800',
  }
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${styles[type]} ${className}`}>
      {children}
    </div>
  )
}
