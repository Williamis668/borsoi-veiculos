// Função "painel" do Supabase: confere o login (e-mail e senha do Supabase Auth)
// e repassa ao GitHub só os pedidos do painel. A chave do GitHub fica aqui, nunca no navegador.
// Segredos (Edge Functions > Secrets):
//   GH_TOKEN        token fine-grained do GitHub (só o repositório do site, Contents: Read and write)
//   REPO            Williamis668/borsoi-veiculos
//   ORIGIN          https://williamis668.github.io
//   ALLOWED_EMAILS  (opcional) e-mails liberados, separados por vírgula
// SUPABASE_URL e SUPABASE_ANON_KEY já existem automaticamente.
// Na tela da função, deixe "Verify JWT" DESLIGADO: a conferência é feita abaixo.

Deno.serve(async (req) => {
  const origin = Deno.env.get('ORIGIN') || 'https://williamis668.github.io';
  const cors = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Vary': 'Origin',
  };
  const json = (obj: unknown, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: cors });
  const o = req.headers.get('Origin');
  if (o && o !== origin) return json({ message: 'Origem não permitida' }, 403);

  // 1. Quem está pedindo? O próprio Supabase Auth valida o token de sessão.
  const auth = req.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return json({ message: 'Entre com e-mail e senha.' }, 401);
  const u = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', {
    headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') || '' },
  });
  if (!u.ok) return json({ message: 'Sessão expirada. Entre de novo.' }, 401);
  const user = await u.json();
  const lista = (Deno.env.get('ALLOWED_EMAILS') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (lista.length && !lista.includes(String(user.email || '').toLowerCase())) return json({ message: 'Este e-mail não tem acesso ao painel.' }, 403);

  // 2. Só caminhos do repositório que o painel usa.
  const path = new URL(req.url).pathname;
  const i = path.indexOf('/gh/');
  const resto = i >= 0 ? path.slice(i + 3) : '';
  if (!/^\/(contents|git)\//.test(resto)) return json({ message: 'Caminho não permitido' }, 403);
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return json({ message: 'Método não permitido' }, 405);

  const r = await fetch(`https://api.github.com/repos/${Deno.env.get('REPO')}${resto}${new URL(req.url).search}`, {
    method: req.method,
    headers: {
      Authorization: 'Bearer ' + Deno.env.get('GH_TOKEN'),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'painel-borsoi',
      ...(req.method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
    },
    body: req.method === 'GET' ? undefined : await req.text(),
  });
  return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
});
