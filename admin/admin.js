// Painel do lojista: lê e grava data/veiculos.json, data/config.json e fotos/ direto no repositório do GitHub.
// Cada "Salvar" vira um commit; o GitHub Actions reconstrói e publica o site em ~1 minuto.
{
const C = window.BV_ADMIN || { repo: 'Williamis668/borsoi-veiculos', branch: 'main', base: '/borsoi-veiculos/' };
// Com C.auth (Supabase), o login é por e-mail e senha e a chave do GitHub fica no servidor.
const AUTH = C.auth && C.auth.url && C.auth.key && !/[?&]token\b/.test(location.search) ? { url: C.auth.url.replace(/\/$/, ''), key: C.auth.key } : null;
const API = AUTH ? AUTH.url + '/functions/v1/painel/gh' : 'https://api.github.com/repos/' + C.repo;
const sb = (p, body, tk) => fetch(AUTH.url + '/auth/v1' + p, { method: body ? (p === '/user' ? 'PUT' : 'POST') : 'GET', headers: { apikey: AUTH.key, 'Content-Type': 'application/json', ...(tk ? { Authorization: 'Bearer ' + tk } : {}) }, body: body ? JSON.stringify(body) : undefined }).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(d.msg || d.error_description || d.message || 'Erro'); e.status = r.status; throw e } return d });
const salvaSessao = d => { token = d.access_token; try { localStorage.setItem(KEY, token); localStorage.setItem('bv_refresh', d.refresh_token || '') } catch (e) {} };
async function renovar() { const rt = (() => { try { return localStorage.getItem('bv_refresh') } catch (e) { return '' } })(); if (!AUTH || !rt) return false; try { salvaSessao(await sb('/token?grant_type=refresh_token', { refresh_token: rt })); return true } catch (e) { return false } }
const RAW = `https://raw.githubusercontent.com/${C.repo}/${C.branch}/`;
const $ = s => document.querySelector(s), app = $('#app');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + Math.round(Number(n) || 0).toLocaleString('pt-BR');
const int = s => +String(s || '').replace(/[,.]\d{1,2}$/, '').replace(/\D/g, '') || 0;
const kmf = n => (Number(n) || 0).toLocaleString('pt-BR') + ' km';
const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titulo = v => `${v.marca} ${v.modelo}`, anos = v => `${v.anoFab || v.anoMod}/${v.anoMod}`;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200) };
const confirmar = (t, m) => new Promise(r => { const d = $('#dlg'); $('#dlgT').textContent = t; $('#dlgM').textContent = m; d.showModal(); $('#dlgY').onclick = () => { d.close(); r(true) }; $('#dlgN').onclick = () => { d.close(); r(false) } });
const status = m => $('#st').textContent = m;
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '' } }).observe(document, { childList: true, subtree: true });

const OPC = ['Ar-condicionado', 'Ar digital', 'Direção elétrica', 'Vidros elétricos', 'Travas elétricas', 'Central multimídia', 'Apple CarPlay / Android Auto', 'Câmera de ré', 'Sensor de estacionamento', 'Bancos de couro', 'Teto solar', 'Rodas de liga leve', 'Piloto automático', 'Controle de estabilidade', 'Airbags laterais', 'Faróis de LED', 'Chave presencial', 'Carregador por indução', 'Tração 4x4', 'Engate'];
const STATUS = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido', pausado: 'Pausado (fora do site)' };

let token = '', cars = [], cfg = {}, tab = 'estoque', draft = null, editId = null, pend = [], removed = [];
const KEY = AUTH ? 'bv_sessao' : 'bv_token';
try { token = localStorage.getItem(KEY) || '' } catch (e) {}
if (AUTH) try { localStorage.removeItem('bv_token') } catch (e) {}

// ---------- GitHub API ----------
async function gh(path, opt = {}, retry = true) {
  const r = await fetch(path.startsWith('http') ? path : API + path, { ...opt, headers: { Authorization: 'Bearer ' + token, ...(AUTH ? { apikey: AUTH.key } : { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }), ...(opt.body ? { 'Content-Type': 'application/json' } : {}), ...(opt.headers || {}) }, cache: 'no-store' });
  if (r.status === 401 && AUTH && retry && await renovar()) return gh(path, opt, false);
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).message || r.statusText); e.status = r.status; throw e }
  return r.status === 204 ? null : r.json();
}
const dec = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), c => c.charCodeAt(0)));
const enc = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o) };
const blob64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b) });
async function readJson(p) { const d = await gh(`/contents/${p}?ref=${C.branch}&t=${Date.now()}`); return JSON.parse(dec(d.content)) }

// Um commit com vários arquivos: changes = [{path, b64}] ou [{path, del:true}]
async function commit(message, changes) {
  status('Publicando…');
  const ref = await gh(`/git/ref/heads/${C.branch}`), head = ref.object.sha;
  const base = (await gh(`/git/commits/${head}`)).tree.sha;
  const tree = [];
  for (const c of changes) {
    if (c.del) { tree.push({ path: c.path, mode: '100644', type: 'blob', sha: null }); continue }
    const b = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: c.b64, encoding: 'base64' }) });
    tree.push({ path: c.path, mode: '100644', type: 'blob', sha: b.sha });
  }
  const t = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base, tree }) });
  const cm = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
  await gh(`/git/refs/heads/${C.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: cm.sha }) });
  status('Salvo. O site atualiza em cerca de 1 minuto.');
}
// Aplica uma alteração sobre a versão mais recente do estoque e grava (evita sobrescrever edição feita em outro aparelho)
async function mutate(message, fn, extra = []) {
  const fresh = await readJson('data/veiculos.json');
  const next = fn(fresh);
  await commit(message, [...extra, { path: 'data/veiculos.json', b64: enc(JSON.stringify(next, null, 1) + '\n') }]);
  cars = next;
}
const fotoUrl = (f, t = true) => RAW + f + (t ? '-t.webp' : '.webp');

// ---------- telas ----------
function loginSenha(msg, ok) {
  $('#sair').classList.add('hide');
  app.innerHTML = `<section class="band"><div class="wrap" style="max-width:480px"><h1 style="font-size:36px">Painel do lojista</h1><p>Entre com seu e-mail e senha.</p>
  ${msg ? `<p class="pill ${ok ? '' : 'red'}" style="white-space:normal">${esc(msg)}</p>` : ''}
  <form id="lg" class="box sim"><label class="note">E-mail<input id="em" type="email" autocomplete="username" required></label><label class="note">Senha<input id="pw" type="password" autocomplete="current-password" required></label><button class="btn">Entrar</button></form>
  <p style="margin-top:12px"><a href="#" id="esq">Esqueci minha senha</a></p></div></section>`;
  $('#lg').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Entrando…';
    try { salvaSessao(await sb('/token?grant_type=password', { email: $('#em').value.trim(), password: $('#pw').value })); start() }
    catch (er) { loginSenha(er.status === 400 ? 'E-mail ou senha incorretos.' : er.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos.' : 'Não foi possível entrar: ' + er.message) } };
  $('#esq').onclick = async e => { e.preventDefault(); const em = $('#em').value.trim(); if (!em) { $('#em').focus(); return toast('Digite seu e-mail primeiro') }
    try { await sb('/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { email: em }); loginSenha('Se este e-mail tiver acesso, chegou um link para criar nova senha.', true) } catch (er) { loginSenha('Não foi possível enviar: ' + er.message) } };
}
function novaSenha(tk) {
  app.innerHTML = `<section class="band"><div class="wrap" style="max-width:480px"><h1 style="font-size:32px">Criar nova senha</h1>
  <form id="ns" class="box sim"><label class="note">Nova senha (mínimo 10 caracteres)<input id="p1" type="password" minlength="10" autocomplete="new-password" required></label><label class="note">Repita a senha<input id="p2" type="password" minlength="10" autocomplete="new-password" required></label><button class="btn">Salvar senha</button></form></div></section>`;
  $('#ns').onsubmit = async e => { e.preventDefault(); if ($('#p1').value !== $('#p2').value) return toast('As senhas não são iguais');
    try { await sb('/user', { password: $('#p1').value }, tk); loginSenha('Senha alterada. Entre com a nova senha.', true) } catch (er) { toast('Erro: ' + er.message) } };
}
function login(msg) {
  if (AUTH) return loginSenha(msg && /inválida/.test(msg) ? 'Sua sessão expirou ou este e-mail não tem acesso. Entre de novo.' : msg);
  $('#sair').classList.add('hide');
  app.innerHTML = `<section class="band"><div class="wrap" style="max-width:620px"><h1 style="font-size:36px">Painel do lojista</h1><p>Entre com uma chave de acesso do GitHub. Ela fica salva só neste navegador.</p>
  ${msg ? `<p class="pill red" style="white-space:normal">${esc(msg)}</p>` : ''}
  <form id="lg" class="box sim"><label class="note">Chave de acesso (token)<input id="tk" type="password" autocomplete="off" required placeholder="github_pat_..."></label><button class="btn">Entrar</button></form>
  <details class="box" style="margin-top:16px"><summary><b>Como gerar a chave (uma vez só)</b></summary><ol class="steps">
  <li>Abra <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub › Novo token fine-grained</a>.</li>
  <li>Nome: <i>Painel Borsoi</i>. Validade: até 1 ano.</li>
  <li>Em <b>Repository access</b>, escolha <i>Only select repositories</i> e marque <b>${esc(C.repo)}</b>.</li>
  <li>Em <b>Permissions › Repository › Contents</b>, escolha <b>Read and write</b>.</li>
  <li>Clique em <b>Generate token</b>, copie e cole aqui.</li></ol>
  <p class="note">Cada vendedor pode ter a própria chave. Para bloquear alguém, apague a chave dele no GitHub.</p></details></div></section>`;
  $('#lg').onsubmit = e => { e.preventDefault(); token = $('#tk').value.trim(); try { localStorage.setItem('bv_token', token) } catch (er) {} start() };
}
async function start() {
  if (!token) return login();
  app.innerHTML = '<div class="band"><div class="wrap empty">Carregando estoque…</div></div>';
  try { [cars, cfg] = await Promise.all([readJson('data/veiculos.json'), readJson('data/config.json')]) }
  catch (e) { if (e.status === 401 || e.status === 403 || e.status === 404) { token = ''; try { localStorage.removeItem(KEY) } catch (er) {} return login('Chave inválida ou sem permissão de escrita neste repositório.') } return login('Erro ao carregar: ' + e.message) }
  $('#sair').classList.remove('hide'); route();
}
$('#sair').onclick = e => { e.preventDefault(); token = ''; try { localStorage.removeItem(KEY); localStorage.removeItem('bv_refresh') } catch (er) {} login() };
function route() { const h = location.hash.slice(1); if (!token) return login(); if (h.startsWith('editar-') || h === 'novo') return openEditor(h === 'novo' ? null : h.slice(7)); editId = null; painel() }
addEventListener('hashchange', route);

function painel() {
  const disp = cars.filter(v => v.status === 'disponivel'), dias = disp.length ? Math.round(disp.reduce((s, v) => s + (Date.now() - (v.criadoEm || Date.now())), 0) / disp.length / 864e5) : 0;
  app.innerHTML = `<section class="band"><div class="wrap"><div class="adm-h"><h1 style="font-size:clamp(28px,3.4vw,40px)">Painel do lojista</h1><a class="btn" href="#novo">+ Cadastrar veículo</a></div>
  <div class="kpis"><div class="kpi"><small>Disponíveis</small><b>${disp.length}</b></div><div class="kpi"><small>Reservados</small><b>${cars.filter(v => v.status === 'reservado').length}</b></div><div class="kpi"><small>Valor do estoque</small><b>${brl(disp.reduce((s, v) => s + (+v.preco || 0), 0))}</b></div><div class="kpi"><small>Média de dias em estoque</small><b>${dias} dias</b></div></div>
  <div class="tabs">${[['estoque', `Estoque (${cars.length})`], ['config', 'Configurações da loja']].map(([k, t]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div><div id="tab"></div></div></section>`;
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; painel() });
  const t = $('#tab');
  if (tab === 'estoque') {
    const l = [...cars].sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
    t.innerHTML = l.length ? `<input id="aq" type="search" placeholder="Filtrar por marca, modelo ou referência" style="margin-bottom:12px;max-width:420px"><div class="scroll"><table class="stack"><thead><tr><th>Foto</th><th>Veículo</th><th>Ano</th><th>Km</th><th>Preço (R$)</th><th>Status</th><th></th></tr></thead><tbody>${l.map(v => `<tr data-id="${esc(v.id)}" data-s="${esc(slug([v.marca, v.modelo, v.versao, v.ref].join(' ')))}"><td><span class="mini">${(v.fotos || [])[0] ? `<img src="${fotoUrl(v.fotos[0])}" alt="" loading="lazy">` : ''}</span></td><td><b>${esc(titulo(v))}</b>${v.destaque ? ' <span class="pill red">Destaque</span>' : ''}<div class="note">${esc(v.versao)} · ref. ${esc(v.ref || v.id)} · ${(v.fotos || []).length} fotos</div></td><td>${esc(anos(v))}</td><td class="num">${esc(kmf(v.km))}</td>
    <td class="num"><input class="pr" type="text" inputmode="numeric" value="${(+v.preco || 0).toLocaleString('pt-BR')}" aria-label="Preço"></td><td><select class="st" aria-label="Status">${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${v.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
    <td style="white-space:nowrap"><a class="btn ghost sm" href="#editar-${esc(v.id)}">Editar</a> <button class="btn ghost sm del">Excluir</button></td></tr>`).join('')}</tbody></table></div><p class="note">Preço e status salvam ao sair do campo. Baixar o preço mostra o selo "Baixou o preço" no site.</p>` : '<div class="empty">Nenhum veículo cadastrado. <a href="#novo">Cadastre o primeiro</a>.</div>';
    const aq = $('#aq'); if (aq) aq.oninput = () => { const q = slug(aq.value); t.querySelectorAll('tbody tr').forEach(r => r.classList.toggle('hide', !r.dataset.s.includes(q))) };
    t.querySelectorAll('tbody tr').forEach(r => {
      const id = r.dataset.id, v = cars.find(c => c.id === id);
      r.querySelector('.pr').onchange = async e => { const p = int(e.target.value); e.target.value = p.toLocaleString('pt-BR'); if (p === v.preco) return; try { await mutate(`Preço: ${titulo(v)} ${brl(p)}`, l => l.map(c => c.id === id ? { ...c, preco: p, precoAnterior: p < c.preco ? c.preco : (c.precoAnterior > p ? c.precoAnterior : 0), atualizadoEm: Date.now() } : c)); toast('Preço salvo') } catch (er) { toast('Erro: ' + er.message) } };
      r.querySelector('.st').onchange = async e => { try { await mutate(`Status: ${titulo(v)} ${e.target.value}`, l => l.map(c => c.id === id ? { ...c, status: e.target.value, atualizadoEm: Date.now() } : c)); toast('Status salvo') } catch (er) { toast('Erro: ' + er.message) } };
      r.querySelector('.del').onclick = async () => {
        if (!await confirmar('Excluir veículo', `Excluir ${titulo(v)} ${anos(v)} e as fotos dele? Para tirar do site sem apagar, use o status Vendido ou Pausado.`)) return;
        try { await mutate(`Remove ${titulo(v)} ${v.ref || id}`, l => l.filter(c => c.id !== id), (v.fotos || []).flatMap(f => [{ path: f + '.webp', del: true }, { path: f + '-t.webp', del: true }])); toast('Veículo excluído'); painel() } catch (er) { toast('Erro: ' + er.message) }
      };
    });
  }
  if (tab === 'config') {
    const L = structuredClone(cfg.lojas || []);
    const drawCfg = () => {
      t.innerHTML = `<form id="cf" class="box form" style="max-width:860px"><label>WhatsApp de vendas (DDI+DDD+número)<input id="cw" value="${esc(cfg.whatsapp)}" inputmode="tel" placeholder="5599992262481"></label><label>Telefone para exibir<input id="cx" value="${esc(cfg.telefoneExibicao)}" placeholder="(99) 9226-2481"></label><label>Instagram<input id="ci" value="${esc(cfg.instagram)}" placeholder="@borsoiveiculos"></label><label>Taxa mínima do simulador (% ao mês)<input id="ct" type="number" step="0.01" value="${esc(cfg.taxaMensal)}" placeholder="1.96"></label><label>Taxa máxima do simulador (% ao mês)<input id="ct2" type="number" step="0.01" value="${esc(cfg.taxaMax)}" placeholder="2.90"></label>
      <div class="full"><h3 style="margin:10px 0 4px">Banners da capa (2º e 3º)</h3><p class="note" style="margin:0 0 8px">O 1º banner é sempre a foto da fachada com a busca. Use *asteriscos* para pintar palavras de vermelho. Link: financiamento/, uma página https://... ou wa:mensagem para abrir o WhatsApp. Deixe o título vazio para usar o texto padrão.</p></div>
      ${[0, 1].map(k => { const b = (cfg.banners || [])[k] || {}; return `<div class="box form full" data-b="${k}" style="margin-bottom:6px"><label>Etiqueta<input data-bk="eyebrow" value="${esc(b.eyebrow)}" placeholder="${k ? 'Documentação em dia' : '+1 sonho realizado'}"></label><label>Texto do botão<input data-bk="botao" value="${esc(b.botao)}" placeholder="${k ? 'Quais carros têm IPVA pago?' : 'Simular minha parcela'}"></label><label class="full">Título<input data-bk="titulo" value="${esc(b.titulo)}" placeholder="${k ? '*IPVA 2027 pago* em carros selecionados' : 'Muitos sonhos já saíram daqui. *O próximo é o seu.*'}"></label><label class="full">Texto<input data-bk="sub" value="${esc(b.sub)}"></label><label class="full">Observação em letra pequena (opcional)<input data-bk="nota" value="${esc(b.nota)}"></label><label>Link do botão<input data-bk="link" value="${esc(b.link)}" placeholder="${k ? 'wa:Quais carros estão com IPVA 2027 pago?' : 'financiamento/'}"></label><label>Foto de fundo (opcional, link da imagem)<input data-bk="foto" value="${esc(b.foto)}" placeholder="https://..."></label></div>` }).join('')}
      <div class="full"><h3 style="margin:10px 0 4px">Avaliações do Google</h3></div>
      <label>Nota média<input id="gn" value="${esc((cfg.google || {}).nota)}" placeholder="4,9"></label><label>Total de avaliações<input id="gt" value="${esc((cfg.google || {}).total)}" inputmode="numeric" placeholder="120"></label>
      <label class="full">Link do perfil no Google<input id="gl" value="${esc((cfg.google || {}).link)}" placeholder="https://g.page/..."></label>
      <label class="full">Avaliações (uma por linha: Nome | texto | quando)<textarea id="ga" rows="6" placeholder="Maria Souza | Ótimo atendimento, carro impecável. | há 2 meses">${esc((cfg.avaliacoes || []).map(a => [a.nome, a.texto, a.quando].filter(Boolean).join(' | ')).join('\n'))}</textarea></label>
      <div class="full"><h3 style="margin:10px 0 4px">Instagram (números do perfil)</h3></div>
      <label>Posts<input id="ip" value="${esc((cfg.instagramPerfil || {}).posts)}" placeholder="350"></label><label>Seguidores<input id="is" value="${esc((cfg.instagramPerfil || {}).seguidores)}" placeholder="12,5 mil"></label><label>Seguindo<input id="ig2" value="${esc((cfg.instagramPerfil || {}).seguindo)}" placeholder="300"></label>
      <div class="full"><h3 style="margin:10px 0 4px">Rodapé e redes</h3></div>
      <label>Razão social<input id="rs" value="${esc(cfg.razaoSocial)}"></label><label>CNPJ<input id="cn" value="${esc(cfg.cnpj)}" placeholder="00.000.000/0001-00"></label>
      <label>Facebook (link)<input id="fb" value="${esc(cfg.facebook)}" placeholder="https://facebook.com/..."></label><label>YouTube (link)<input id="yt" value="${esc(cfg.youtube)}" placeholder="https://youtube.com/..."></label><label>TikTok (link)<input id="tt" value="${esc(cfg.tiktok)}" placeholder="https://tiktok.com/@..."></label>
      <div class="full"><h3 style="margin:10px 0">Lojas</h3>${L.map((l, i) => `<div class="box form" style="margin-bottom:10px" data-l="${i}"><label>Nome<input data-lk="nome" value="${esc(l.nome)}"></label><label class="full">Endereço (rua, número, bairro)<input data-lk="endereco" value="${esc(l.endereco)}"></label><label>Cidade<input data-lk="cidade" value="${esc(l.cidade)}"></label><label>UF<input data-lk="uf" value="${esc(l.uf)}" maxlength="2"></label><label>CEP<input data-lk="cep" value="${esc(l.cep)}" inputmode="numeric"></label><label>Telefone da loja (exibição)<input data-lk="telefone" value="${esc(l.telefone)}" placeholder="(99) 9226-2481"></label><label>WhatsApp da loja (só números)<input data-lk="whatsapp" value="${esc(l.whatsapp)}" inputmode="tel" placeholder="5599992262481"></label><label>Horário<input data-lk="horario" value="${esc(l.horario)}" placeholder="Seg a sex 8h às 18h, sáb 8h às 12h"></label><label class="full">Link do Google Maps<input data-lk="mapa" value="${esc(l.mapa)}" placeholder="https://maps.app.goo.gl/..."></label><div class="full"><button type="button" class="btn ghost sm" data-rm="${i}">Remover loja</button></div></div>`).join('')}<button type="button" class="btn ghost" id="addl">+ Adicionar loja</button></div>
      <div class="full"><button class="btn">Salvar configurações</button></div></form>`;
      t.querySelectorAll('[data-lk]').forEach(i => i.oninput = () => { L[+i.closest('[data-l]').dataset.l][i.dataset.lk] = i.value.trim() });
      t.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { L.splice(+b.dataset.rm, 1); drawCfg() });
      $('#addl').onclick = () => { L.push({ nome: '', endereco: '', cidade: '', uf: 'MA', mapa: '' }); drawCfg() };
      $('#cf').onsubmit = async e => { e.preventDefault(); const n = { ...cfg, whatsapp: $('#cw').value.replace(/\D/g, ''), telefoneExibicao: $('#cx').value.trim(), instagram: $('#ci').value.trim(), taxaMensal: +$('#ct').value || 1.96, taxaMax: +$('#ct2').value || 2.9, lojas: L.filter(l => l.nome).map(l => ({ ...l, whatsapp: String(l.whatsapp || '').replace(/\D/g, '') || undefined })),
        banners: [0, 1].map(k => { const b = {}; t.querySelectorAll(`[data-b="${k}"] [data-bk]`).forEach(i => { if (i.value.trim()) b[i.dataset.bk] = i.value.trim() }); return b }).filter(b => b.titulo),
        google: { nota: $('#gn').value.trim(), total: $('#gt').value.trim(), link: $('#gl').value.trim() },
        avaliacoes: $('#ga').value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a[0]).map(([nome, texto, quando]) => ({ nome, texto: texto || '', quando: quando || '', estrelas: 5 })),
        instagramPerfil: { ...(cfg.instagramPerfil || {}), posts: $('#ip').value.trim(), seguidores: $('#is').value.trim(), seguindo: $('#ig2').value.trim() },
        razaoSocial: $('#rs').value.trim(), cnpj: $('#cn').value.trim(), facebook: $('#fb').value.trim(), youtube: $('#yt').value.trim(), tiktok: $('#tt').value.trim() };
      if (!n.banners.length) delete n.banners; try { await commit('Configurações da loja', [{ path: 'data/config.json', b64: enc(JSON.stringify(n, null, 1) + '\n') }]); cfg = n; toast('Configurações salvas') } catch (er) { toast('Erro: ' + er.message) } };
    };
    drawCfg();
  }
}

const novo = () => ({ marca: '', modelo: '', versao: '', anoFab: new Date().getFullYear() - 2, anoMod: new Date().getFullYear() - 2, km: 0, preco: 0, precoAnterior: 0, cambio: 'Automático', combustivel: 'Flex', motor: '', cor: '', portas: 4, carroceria: 'Hatch', finalPlaca: '', opcionais: [], descricao: '', fotos: [], status: 'disponivel', destaque: false, ref: '' });
function openEditor(id) {
  const key = id || 'novo';
  if (editId !== key) { editId = key; const v = id && cars.find(c => c.id === id); if (id && !v) { location.hash = ''; return } draft = v ? structuredClone(v) : novo(); pend = []; removed = [] }
  editor();
}
function editor() {
  const v = draft, isNew = editId === 'novo';
  const f = (k, l, type = 'text', extra = '') => `<label>${l}<input data-k="${k}" type="${type}" value="${esc(v[k])}" ${extra}></label>`;
  const s = (k, l, arr) => `<label>${l}<select data-k="${k}">${arr.map(a => { const [val, txt] = Array.isArray(a) ? a : [a, a]; return `<option value="${esc(val)}" ${String(v[k]) === String(val) ? 'selected' : ''}>${esc(txt)}</option>` }).join('')}</select></label>`;
  const fotos = (v.fotos || []).map(fp => { const p = pend.find(x => x.base === fp); return { fp, src: p ? p.url : fotoUrl(fp), novo: !!p } });
  app.innerHTML = `<section class="band"><div class="wrap"><div class="crumbs"><a href="#">Painel</a> › ${isNew ? 'Novo veículo' : esc(titulo(v))}</div>
  <div class="adm-h"><h1 style="font-size:clamp(26px,3vw,36px)">${isNew ? 'Cadastrar veículo' : 'Editar ' + esc(titulo(v))}</h1><div style="display:flex;gap:8px"><a class="btn ghost" href="#">Cancelar</a><button class="btn" id="sv">Salvar e publicar</button></div></div>
  <div class="box" style="margin-bottom:16px"><h3 style="margin-bottom:12px">Dados principais</h3><div class="form">${f('marca', 'Marca *', 'text', 'required list="marcas"')}${f('modelo', 'Modelo *', 'text', 'required')}${f('versao', 'Versão')}${f('anoFab', 'Ano fabricação', 'number')}${f('anoMod', 'Ano modelo', 'number')}${f('km', 'Km', 'text', 'inputmode="numeric" data-int placeholder="ex.: 65000"')}${f('preco', 'Preço (R$)', 'text', 'inputmode="numeric" data-int placeholder="ex.: 65000"')}${f('precoAnterior', 'Preço "de" (R$, opcional)', 'text', 'inputmode="numeric" data-int placeholder="ex.: 65000"')}
  ${s('status', 'Status', Object.entries(STATUS))}${s('destaque', 'Destaque na home', [['false', 'Não'], ['true', 'Sim']])}${f('ref', 'Referência interna', 'text', 'placeholder="gerada automaticamente"')}</div>
  <datalist id="marcas">${['Chevrolet', 'Fiat', 'Ford', 'Honda', 'Hyundai', 'Jeep', 'Mitsubishi', 'Nissan', 'Peugeot', 'Renault', 'Toyota', 'Volkswagen', 'BYD', 'Caoa Chery', 'Citroën', 'Kia', 'BMW', 'Mercedes-Benz', 'Audi'].map(m => `<option value="${m}">`).join('')}</datalist></div>
  <div class="box" style="margin-bottom:16px"><h3 style="margin-bottom:12px">Ficha técnica</h3><div class="form">${s('cambio', 'Câmbio', ['Automático', 'Manual', 'CVT', 'Automatizado'])}${s('combustivel', 'Combustível', ['Flex', 'Gasolina', 'Diesel', 'Híbrido', 'Elétrico'])}${f('motor', 'Motor', 'text', 'placeholder="1.0 Turbo"')}${f('cor', 'Cor')}${f('portas', 'Portas', 'number')}${s('carroceria', 'Carroceria', ['Hatch', 'Sedan', 'SUV', 'Picape', 'Minivan', 'Cupê', 'Utilitário'])}${f('finalPlaca', 'Final da placa', 'text', 'maxlength="1"')}
  <label class="full">Descrição (revisões, laudo, dono, diferenciais)<textarea data-k="descricao">${esc(v.descricao)}</textarea></label></div>
  <h3 style="margin:18px 0 10px">Opcionais</h3><div class="chk">${OPC.map(o => `<label><input type="checkbox" data-o="${esc(o)}" ${(v.opcionais || []).includes(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div></div>
  <div class="box"><h3 style="margin-bottom:6px">Fotos (${fotos.length})</h3><p class="note" style="margin-top:0">A primeira é a capa. As fotos são reduzidas para 1600 px em WebP antes do envio, para o site carregar rápido. Recomendado: 20 a 40 fotos, começando pela frente 3/4.</p>
  <div class="photos">${fotos.map((x, i) => `<div class="photo"><div class="im"><img src="${esc(x.src)}" alt="Foto ${i + 1}">${i === 0 ? '<span class="pill red">Capa</span>' : x.novo ? '<span class="pill ok">Nova</span>' : ''}</div><div class="ac"><button data-a="l" data-i="${i}" aria-label="Mover para a esquerda">←</button><button data-a="c" data-i="${i}" aria-label="Usar como capa" title="Usar como capa">★</button><button data-a="x" data-i="${i}" aria-label="Remover foto">✕</button><button data-a="r" data-i="${i}" aria-label="Mover para a direita">→</button></div></div>`).join('')}</div>
  <label class="drop" id="drop">Arraste fotos aqui ou toque para escolher<input type="file" id="fi" accept="image/*" multiple class="hide"></label><div id="up" class="note"></div></div></div></section>`;
  app.querySelectorAll('[data-k]').forEach(i => i.onchange = () => { const k = i.dataset.k; draft[k] = i.hasAttribute('data-int') ? int(i.value) : i.type === 'number' ? +i.value : k === 'destaque' ? i.value === 'true' : i.value.trim() });
  app.querySelectorAll('[data-o]').forEach(c => c.onchange = () => { const o = c.dataset.o; draft.opcionais = c.checked ? [...new Set([...(draft.opcionais || []), o])] : draft.opcionais.filter(x => x !== o) });
  app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const i = +b.dataset.i, a = b.dataset.a, p = draft.fotos;
    if (a === 'x') { const [g] = p.splice(i, 1); if (pend.some(x => x.base === g)) pend = pend.filter(x => x.base !== g); else removed.push(g) }
    if (a === 'c') p.unshift(...p.splice(i, 1)); if (a === 'l' && i > 0) [p[i - 1], p[i]] = [p[i], p[i - 1]]; if (a === 'r' && i < p.length - 1) [p[i + 1], p[i]] = [p[i], p[i + 1]];
    editor();
  });
  const fi = $('#fi'), d = $('#drop');
  fi.onchange = () => add([...fi.files]);
  d.ondragover = e => { e.preventDefault(); d.classList.add('over') }; d.ondragleave = () => d.classList.remove('over');
  d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); add([...e.dataTransfer.files].filter(x => x.type.startsWith('image/'))) };
  $('#sv').onclick = salvar;
}
async function resize(file, max, q) {
  const bm = await createImageBitmap(file), sc = Math.min(1, max / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  return new Promise((r, j) => c.toBlob(b => b ? r(b) : j(new Error('falha ao converter')), 'image/webp', q));
}
async function add(files) {
  const up = $('#up'), dir = 'fotos/' + (editId === 'novo' ? (draft._tmp ||= 'v' + Date.now().toString(36)) : editId);
  for (const [i, f] of files.entries()) {
    up.textContent = `Preparando ${i + 1} de ${files.length}…`;
    try { const big = await resize(f, 1600, .82), thumb = await resize(f, 640, .78), base = `${dir}/${Date.now().toString(36)}${i}`; pend.push({ base, big, thumb, url: URL.createObjectURL(thumb) }); draft.fotos = [...(draft.fotos || []), base] }
    catch (e) { toast('Não foi possível ler ' + f.name) }
  }
  editor(); $('#up').textContent = `${files.length} foto(s) pronta(s). Clique em Salvar e publicar.`;
}
async function salvar() {
  const v = { ...draft }; if (!v.marca || !v.modelo) { toast('Preencha marca e modelo'); return }
  const btn = $('#sv'); btn.disabled = true; btn.textContent = 'Publicando…';
  try {
    const id = editId === 'novo' ? (v._tmp || 'v' + Date.now().toString(36)) : editId;
    delete v._tmp; v.id = id; v.ref = v.ref || 'BV-' + id.slice(-4).toUpperCase(); v.criadoEm = v.criadoEm || Date.now(); v.atualizadoEm = Date.now();
    const extra = [];
    for (const p of pend.filter(p => v.fotos.includes(p.base))) { $('#up').textContent = 'Enviando fotos…'; extra.push({ path: p.base + '.webp', b64: await blob64(p.big) }, { path: p.base + '-t.webp', b64: await blob64(p.thumb) }) }
    for (const r of removed) extra.push({ path: r + '.webp', del: true }, { path: r + '-t.webp', del: true });
    await mutate(`${editId === 'novo' ? 'Novo' : 'Atualiza'}: ${titulo(v)} ${anos(v)}`, l => l.some(c => c.id === id) ? l.map(c => c.id === id ? v : c) : [...l, v], extra);
    pend.forEach(p => URL.revokeObjectURL(p.url)); pend = []; removed = []; editId = null;
    toast('Veículo publicado. O site atualiza em cerca de 1 minuto.'); location.hash = '';
  } catch (e) { toast('Erro ao salvar: ' + e.message); btn.disabled = false; btn.textContent = 'Salvar e publicar' }
}
const rec = AUTH && new URLSearchParams(location.hash.slice(1));
if (rec && rec.get('type') === 'recovery' && rec.get('access_token')) { history.replaceState(null, '', location.pathname); novaSenha(rec.get('access_token')) }
else if (rec && rec.get('error_description')) { history.replaceState(null, '', location.pathname); login('O link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".') }
else start();
}
