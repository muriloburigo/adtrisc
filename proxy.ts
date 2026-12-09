import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const AUTH_CHECK_TIMEOUT_MS = 5000
const DOMINIO_ANTIGO = 'adtrisc.vercel.app'
const DOMINIO_NOVO = 'https://app.adtrisc.com.br'

/** fetch com timeout: evita que uma Auth API lenta prenda o proxy até o limite da Vercel */
function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS)
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timeout))
}

export async function proxy(request: NextRequest) {
  // Endereço antigo (adtrisc.vercel.app) → domínio próprio, mesmo caminho. As rotas
  // /api/* ficam de fora: webhook do Intervals e cron da Vercel não seguem redirect.
  if (request.headers.get('host') === DOMINIO_ANTIGO && !request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.redirect(`${DOMINIO_NOVO}${request.nextUrl.pathname}${request.nextUrl.search}`, 308)
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
      global: {
        fetch: fetchWithTimeout,
      },
    }
  )

  let user = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch (error) {
    // Auth API lenta/indisponível: segue sem bloquear a request. As páginas do
    // dashboard e as Server Actions (requireStaff/requireAdmin) fazem sua própria
    // checagem de autenticação, então isso não abre brecha de acesso.
    console.error('[proxy] auth.getUser() falhou ou expirou:', error)
    return supabaseResponse
  }

  const isAuthRoute = request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/signup')

  const isPublicRoute = isAuthRoute ||
    request.nextUrl.pathname.startsWith('/politica') ||
    request.nextUrl.pathname.startsWith('/inscricao') ||
    request.nextUrl.pathname.startsWith('/regras-sorteio') ||
    // Resultado público de cada sorteio de vagas (só nº de inscrição + iniciais).
    request.nextUrl.pathname.startsWith('/sorteios/') ||
    request.nextUrl.pathname.startsWith('/ficha') ||
    request.nextUrl.pathname.startsWith('/convite') ||
    // Resultado do resumo anual enviado aos pais (link com token; inclui a imagem do Instagram).
    // A tela de gerar fica em /alunos/<id>/resumo, só para a equipe.
    request.nextUrl.pathname.startsWith('/resumo/') ||
    // Chamadas de servidor do Intervals.icu e do cron da Vercel (autenticadas por segredo na rota).
    request.nextUrl.pathname.startsWith('/api/webhooks/') ||
    request.nextUrl.pathname.startsWith('/api/cron/')

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
