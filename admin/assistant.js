// Assistente IA do painel Borsoi Veículos.
// Roda no navegador com a chave da API da Anthropic que o lojista salva neste aparelho.
// Pode consultar o estoque, cadastrar/editar/excluir veículos (sempre pedindo confirmação), pesquisar preços na web e escrever posts.
const SDK_URL = './vendor/anthropic-sdk-1.13.0.mjs';
const MODELOS = {
  'claude-opus-5-5': { nome: 'Claude Opus 5.5 (mais inteligente)', in: 4, out: 20, cr: 0.2, cw: 5 },
  'claude-sonnet-5-5': { nome: 'Claude Sonnet 5.5 (mais econômico)', in: 2, out: 10, cr: 0.1, cw: 2.5 },
};
const LS = { get: k => { try { return localStorage.getItem(k) || '' } catch (e) { return '' } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch (e) {} } };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + Math.round(Number(n) || 0).toLocaleString('pt-BR');

let Anthropic = null, client = null, hist = [], att = [], fotos = {}, nFoto = 0, busy = false, stream = null, custo = 0;
let apiKey = LS.get('bv_ai_key'), modelo = LS.get('bv_ai_model') || 'claude-opus-5-5';
if (!MODELOS[modelo]) modelo = 'claude-opus-5-5';

// ---------- interface ----------
const fab = document.createElement('button');
fab.className = 'ai-fab'; fab.type = 'button';
fab.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7zM19 15l1 2.6 2.6 1-2.6 1L19 22l-1-2.4-2.6-1 2.6-1z"/></svg> Assistente IA';
const box = document.createElement('aside');
box.className = 'ai'; box.setAttribute('aria-label', 'Assistente IA');
box.innerHTML = `<div class="ai-h"><b>Assistente IA</b><button type="button" id="aiNew" title="Nova conversa">Nova</button><button type="button" id="aiCfg" title="Configurar">Configurar</button><button type="button" id="aiX" aria-label="Fechar">✕</button></div>
<div class="ai-set" id="aiSet" hidden>
  <label>Chave da API da Anthropic<input id="aiKey" type="password" autocomplete="off" placeholder="sk-ant-..."></label>
  <label>Modelo<select id="aiModel">${Object.entries(MODELOS).map(([k, m]) => `<option value="${k}">${m.nome}</option>`).join('')}</select></label>
  <div class="note">A chave fica salva só neste navegador. Crie em <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a> e defina um limite de gasto mensal na conta.</div>
  <div style="display:flex;gap:8px"><button class="btn sm" type="button" id="aiSave">Salvar</button><button class="btn ghost sm" type="button" id="aiDel">Apagar chave</button></div>
</div>
<div class="ai-msgs" id="aiMsgs" aria-live="polite"></div>
<div class="ai-att" id="aiAtt"></div>
<form class="ai-in" id="aiForm"><label class="clip" title="Anexar fotos" aria-label="Anexar fotos"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11l-9 9a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3"/></svg><input type="file" id="aiFile" accept="image/*" multiple hidden></label>
<textarea id="aiTxt" rows="1" placeholder="Peça algo ou anexe fotos do carro"></textarea><button class="btn" id="aiSend">Enviar</button></form>
<div class="ai-foot"><span id="aiCost"></span><span id="aiModelName"></span></div>`;
document.body.append(fab, box);
const $ = s => box.querySelector(s), msgs = $('#aiMsgs');

const scroll = () => { msgs.scrollTop = msgs.scrollHeight };
function md(t) {
  let h = esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(https:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return h.split(/\n{2,}/).map(p => /^\s*[-•] /m.test(p) ? '<ul>' + p.split('\n').map(l => l.replace(/^\s*[-•] /, '')).filter(Boolean).map(l => `<li>${l}</li>`).join('') + '</ul>' : `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}
function add(cls, html) { const d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; msgs.append(d); scroll(); return d }
const status = t => add('s', `<span class="dots">${esc(t)}</span>`);
function setCost() { $('#aiCost').textContent = custo ? `Custo desta conversa: ~US$ ${custo.toFixed(2).replace('.', ',')}` : ''; $('#aiModelName').textContent = MODELOS[modelo].nome.split(' (')[0] }
function boasVindas() {
  msgs.innerHTML = '';
  const d = add('a', md('Olá! Sou o assistente do painel da Borsoi Veículos. Posso cadastrar carros a partir das fotos, ajustar preços e status, analisar o estoque, pesquisar preço de mercado e escrever posts para Instagram e WhatsApp.\n\nAnexe as fotos de um carro pelo clipe e me diga ano, km e preço, ou escolha um atalho:'));
  const c = document.createElement('div'); c.className = 'chips';
  ['Quero cadastrar um carro novo', 'Quais carros estão há mais tempo no estoque?', 'Crie um post de Instagram para o carro em destaque', 'Pesquise o preço de mercado do Jeep Compass do estoque'].forEach(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { $('#aiTxt').value = t; send() }; c.append(b) });
  d.append(c);
  if (!apiKey) add('s', 'Para começar, clique em Configurar e cole a chave da API.');
}
function abrirCfg(on = true) { $('#aiSet').hidden = !on; $('#aiKey').value = apiKey; $('#aiModel').value = modelo }
fab.onclick = () => { box.classList.add('on'); fab.hidden = true; if (!msgs.children.length) boasVindas(); if (!apiKey) abrirCfg(); setCost(); $('#aiTxt').focus() };
$('#aiX').onclick = () => { box.classList.remove('on'); fab.hidden = false };
$('#aiCfg').onclick = () => abrirCfg($('#aiSet').hidden);
$('#aiSave').onclick = () => { apiKey = $('#aiKey').value.trim(); modelo = $('#aiModel').value; LS.set('bv_ai_key', apiKey); LS.set('bv_ai_model', modelo); client = null; abrirCfg(false); setCost(); add('s', apiKey ? 'Configuração salva.' : 'Sem chave salva.') };
$('#aiDel').onclick = () => { apiKey = ''; LS.set('bv_ai_key', ''); client = null; $('#aiKey').value = ''; add('s', 'Chave apagada deste navegador.') };
$('#aiNew').onclick = () => { if (busy) return; hist = []; att = []; fotos = {}; nFoto = 0; custo = 0; drawAtt(); boasVindas(); setCost() };
$('#aiFile').onchange = e => { for (const f of e.target.files) if (f.type.startsWith('image/')) { nFoto++; fotos[nFoto] = f; att.push({ n: nFoto, f, u: URL.createObjectURL(f) }) } e.target.value = ''; drawAtt() };
box.ondragover = e => e.preventDefault();
box.ondrop = e => { e.preventDefault(); for (const f of e.dataTransfer.files) if (f.type.startsWith('image/')) { nFoto++; fotos[nFoto] = f; att.push({ n: nFoto, f, u: URL.createObjectURL(f) }) } drawAtt() };
function drawAtt() {
  const a = $('#aiAtt'); a.innerHTML = '';
  att.forEach((x, i) => { const s = document.createElement('span'); s.innerHTML = `<img src="${x.u}" alt="Foto ${x.n}"><button type="button" aria-label="Remover foto">✕</button>`; s.querySelector('button').onclick = () => { delete fotos[x.n]; att.splice(i, 1); drawAtt() }; a.append(s) });
}
const txt = $('#aiTxt');
txt.oninput = () => { txt.style.height = 'auto'; txt.style.height = Math.min(160, txt.scrollHeight) + 'px' };
txt.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } };
$('#aiForm').onsubmit = e => { e.preventDefault(); busy && stream ? stream.abort() : send() };

// ---------- ferramentas ----------
const CAMPOS = {
  marca: { type: 'string' }, modelo: { type: 'string' }, versao: { type: 'string' }, anoFab: { type: 'integer' }, anoMod: { type: 'integer' }, km: { type: 'integer' },
  preco: { type: 'number', description: 'Preço à vista em reais' }, precoAnterior: { type: 'number', description: 'Preço "de" riscado, opcional; 0 remove' },
  cambio: { type: 'string', enum: ['Automático', 'Manual', 'CVT', 'Automatizado'] }, combustivel: { type: 'string', enum: ['Flex', 'Gasolina', 'Diesel', 'Híbrido', 'Elétrico'] },
  motor: { type: 'string' }, cor: { type: 'string' }, portas: { type: 'integer' }, carroceria: { type: 'string', enum: ['Hatch', 'Sedan', 'SUV', 'Picape', 'Minivan', 'Cupê', 'Utilitário'] },
  finalPlaca: { type: 'string' }, opcionais: { type: 'array', items: { type: 'string' } }, descricao: { type: 'string' },
  status: { type: 'string', enum: ['disponivel', 'reservado', 'vendido', 'pausado'] }, destaque: { type: 'boolean' },
};
const TOOLS = [
  { name: 'listar_estoque', description: 'Lista todos os veículos cadastrados (id, ref, marca, modelo, versão, ano, km, preço, status, número de fotos, dias em estoque, link). Use antes de responder qualquer pergunta sobre o estoque.', input_schema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'ver_veiculo', description: 'Mostra a ficha completa de um veículo pelo id.', input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } },
  { name: 'salvar_veiculo', description: 'Cadastra um veículo novo (sem id) ou altera um existente (com id; envie só os campos que mudam). O lojista vê um resumo e precisa confirmar antes de publicar. Para fotos, passe os números das fotos anexadas na conversa, na ordem desejada; a primeira vira a capa.', eager_input_streaming: true,
    input_schema: { type: 'object', properties: { id: { type: 'string', description: 'id do veículo existente; omita para cadastrar novo' }, dados: { type: 'object', properties: CAMPOS, additionalProperties: false }, fotos_anexadas: { type: 'array', items: { type: 'integer' }, description: 'Números das fotos anexadas ([Foto N]) a adicionar, em ordem' }, resumo: { type: 'string', description: 'Uma frase dizendo o que será feito' } }, required: ['dados', 'resumo'], additionalProperties: false } },
  { name: 'excluir_veiculo', description: 'Exclui um veículo e as fotos dele. O lojista precisa confirmar. Prefira status "vendido" ou "pausado" quando o lojista só quer tirar do site.', input_schema: { type: 'object', properties: { id: { type: 'string' }, motivo: { type: 'string' } }, required: ['id'], additionalProperties: false } },
  { type: 'web_search_20260318', name: 'web_search', max_uses: 5, user_location: { type: 'approximate', country: 'BR', region: 'Maranhão', city: 'Imperatriz', timezone: 'America/Fortaleza' } },
];
function valida(schema, v, p = 'input') {
  if (schema.type === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `${p} deve ser um objeto`;
    for (const r of schema.required || []) if (!(r in v)) return `falta ${p}.${r}`;
    for (const [k, x] of Object.entries(v)) { const s = (schema.properties || {})[k]; if (!s) return `campo desconhecido ${p}.${k}`; const e = valida(s, x, `${p}.${k}`); if (e) return e }
    return '';
  }
  if (schema.type === 'array') { if (!Array.isArray(v)) return `${p} deve ser uma lista`; for (const [i, x] of v.entries()) { const e = valida(schema.items, x, `${p}[${i}]`); if (e) return e } return '' }
  if (schema.type === 'integer' && !Number.isInteger(v)) return `${p} deve ser número inteiro`;
  if (schema.type === 'number' && typeof v !== 'number') return `${p} deve ser número`;
  if (schema.type === 'string' && typeof v !== 'string') return `${p} deve ser texto`;
  if (schema.type === 'boolean' && typeof v !== 'boolean') return `${p} deve ser verdadeiro/falso`;
  if (schema.enum && !schema.enum.includes(v)) return `${p} deve ser um de: ${schema.enum.join(', ')}`;
  return '';
}
const LBL = { marca: 'Marca', modelo: 'Modelo', versao: 'Versão', anoFab: 'Ano fab.', anoMod: 'Ano modelo', km: 'Km', preco: 'Preço', precoAnterior: 'Preço "de"', cambio: 'Câmbio', combustivel: 'Combustível', motor: 'Motor', cor: 'Cor', portas: 'Portas', carroceria: 'Carroceria', finalPlaca: 'Final placa', opcionais: 'Opcionais', descricao: 'Descrição', status: 'Status', destaque: 'Destaque' };
const fmt = (k, v) => k === 'preco' || k === 'precoAnterior' ? brl(v) : k === 'km' ? Number(v).toLocaleString('pt-BR') + ' km' : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : String(v);
function confirmar(titulo, linhas, imgs = []) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'cf';
    d.innerHTML = `<h4>${esc(titulo)}</h4>${imgs.length ? `<div class="ims" style="display:flex;gap:4px;flex-wrap:wrap">${imgs.map((u, i) => `<img src="${u}" alt="Foto ${i + 1}" style="width:64px;height:48px;object-fit:cover;border-radius:6px">`).join('')}</div>` : ''}${linhas.length ? `<table>${linhas.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>` : ''}<div class="acts"><button class="btn sm" type="button">Confirmar e publicar</button><button class="btn ghost sm" type="button">Cancelar</button></div>`;
    const [ok, no] = d.querySelectorAll('button');
    const fim = r => { ok.disabled = no.disabled = true; d.querySelector('.acts').innerHTML = `<span class="note">${r ? 'Confirmado' : 'Cancelado'}</span>`; res(r) };
    ok.onclick = () => fim(true); no.onclick = () => fim(false);
    msgs.append(d); scroll();
  });
}
async function executar(nome, input) {
  const B = window.BVA; if (!B || !B.ready()) throw new Error('Painel ainda não carregou o estoque. Entre com a chave do GitHub primeiro.');
  if (nome === 'listar_estoque') return JSON.stringify(B.cars().map(v => ({ id: v.id, ref: v.ref, marca: v.marca, modelo: v.modelo, versao: v.versao, ano: `${v.anoFab}/${v.anoMod}`, km: v.km, preco: v.preco, precoAnterior: v.precoAnterior || undefined, status: v.status, destaque: v.destaque || undefined, fotos: (v.fotos || []).length, diasEmEstoque: Math.round((Date.now() - (v.criadoEm || Date.now())) / 864e5), link: B.url(v) })));
  if (nome === 'ver_veiculo') { const v = B.cars().find(c => c.id === input.id); if (!v) return `Não existe veículo com id ${input.id}.`; return JSON.stringify({ ...v, link: B.url(v) }) }
  if (nome === 'salvar_veiculo') {
    const atual = input.id ? B.cars().find(c => c.id === input.id) : null;
    if (input.id && !atual) return `Não existe veículo com id ${input.id}. Use listar_estoque para achar o id certo.`;
    const nums = input.fotos_anexadas || [], falt = nums.filter(n => !fotos[n]);
    if (falt.length) return `As fotos ${falt.join(', ')} não estão anexadas nesta conversa.`;
    if (!atual && (!input.dados.marca || !input.dados.modelo)) return 'Para cadastrar, informe pelo menos marca e modelo.';
    const linhas = Object.entries(input.dados).map(([k, v]) => [LBL[k] || k, atual && atual[k] !== undefined && JSON.stringify(atual[k]) !== JSON.stringify(v) ? `${fmt(k, atual[k])} → ${fmt(k, v)}` : fmt(k, v)]);
    if (nums.length) linhas.push(['Fotos novas', String(nums.length)]);
    const ok = await confirmar(input.resumo || (atual ? 'Alterar veículo' : 'Cadastrar veículo'), linhas, nums.map(n => URL.createObjectURL(fotos[n])));
    if (!ok) return 'O lojista cancelou. Pergunte o que precisa ajustar.';
    const s = status('Publicando no site');
    try { const r = await B.save({ id: input.id, dados: input.dados, files: nums.map(n => fotos[n]) }); s.remove(); add('s', 'Publicado. O site atualiza em cerca de 1 minuto.'); return JSON.stringify({ ok: true, ...r, aviso: 'O site atualiza em cerca de 1 minuto.' }) }
    catch (e) { s.remove(); throw e }
  }
  if (nome === 'excluir_veiculo') {
    const v = B.cars().find(c => c.id === input.id); if (!v) return `Não existe veículo com id ${input.id}.`;
    const ok = await confirmar(`Excluir ${v.marca} ${v.modelo} ${v.anoFab}/${v.anoMod} (${v.ref})?`, [['Motivo', input.motivo || 'não informado'], ['Fotos apagadas', String((v.fotos || []).length)]]);
    if (!ok) return 'O lojista cancelou a exclusão.';
    return JSON.stringify(await B.remove(input.id));
  }
  return `Ferramenta desconhecida: ${nome}`;
}

// ---------- conversa ----------
function sistema() {
  const c = (window.BVA && window.BVA.cfg()) || {};
  const lojas = (c.lojas || []).map(l => `- ${l.nome}: ${[l.endereco, l.cidade, l.uf, l.cep].filter(Boolean).join(', ')}`).join('\n');
  return `Você é o assistente do painel do lojista da Borsoi Veículos, revenda de carros seminovos no Maranhão. Você conversa com o dono e os vendedores da loja, em português do Brasil, de forma direta e simpática. Não use travessão. Respostas curtas, com listas quando ajudar.

Dados da loja:
${lojas}
- WhatsApp de vendas: ${c.telefoneExibicao || c.whatsapp || ''}
- Instagram: ${c.instagram || ''}
- Taxa usada no simulador do site: ${c.taxaMensal || 1.89}% ao mês

O que você faz:
- Cadastrar veículos a partir das fotos anexadas e das informações do lojista. Pelas fotos você pode identificar marca, modelo, carroceria, cor e itens visíveis. Ano, km, preço e versão exata o lojista precisa informar ou confirmar: pergunte de uma vez só o que faltar, sem adivinhar.
- Escrever a descrição do anúncio: honesta, 3 a 6 frases, destacando estado, versão e opcionais. Nunca invente revisões, laudo, garantia, único dono ou itens que não foram informados ou não aparecem nas fotos.
- Ordenar as fotos: a capa deve ser a frente em ângulo 3/4 com o carro inteiro; depois laterais, traseira, interior e detalhes.
- Alterar preço, status (disponivel, reservado, vendido, pausado), destaque e ficha técnica de carros existentes. Sempre consulte listar_estoque para achar o id antes de alterar.
- Analisar o estoque: dias parados, faixa de preço, carros sem foto, sugestões de ação.
- Pesquisar preço de mercado com a busca na web (tabela FIPE, anúncios em Imperatriz e região). Diga sempre que é uma estimativa e de onde veio.
- Escrever posts depois de publicar: legenda de Instagram (com emojis moderados e hashtags locais como #Imperatriz #Açailândia #seminovos), texto para status do WhatsApp e roteiro curto de story. Inclua o link do carro no site e o WhatsApp da loja.

Regras:
- As ferramentas salvar_veiculo e excluir_veiculo mostram um resumo e só publicam quando o lojista confirma. Monte os dados completos numa única chamada.
- Fotos anexadas aparecem como [Foto N] antes de cada imagem. Use esses números em fotos_anexadas.
- Opcionais devem usar estes nomes quando couber: Ar-condicionado, Ar digital, Direção elétrica, Vidros elétricos, Travas elétricas, Central multimídia, Apple CarPlay / Android Auto, Câmera de ré, Sensor de estacionamento, Bancos de couro, Teto solar, Rodas de liga leve, Piloto automático, Controle de estabilidade, Airbags laterais, Faróis de LED, Chave presencial, Carregador por indução, Tração 4x4, Engate.
- Para tirar um carro do site, prefira status vendido ou pausado em vez de excluir.
- Depois de publicar, informe o link do carro e que o site atualiza em cerca de 1 minuto.
Hoje é ${new Date().toLocaleDateString('pt-BR')}.`;
}
async function imgB64(f) {
  const bm = await createImageBitmap(f), sc = Math.min(1, 1280 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * sc); c.height = Math.round(bm.height * sc); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .85).split(',')[1];
}
function somaCusto(u) {
  const m = MODELOS[modelo] || MODELOS['claude-opus-5-5'];
  custo += ((u.input_tokens || 0) * m.in + (u.output_tokens || 0) * m.out + (u.cache_read_input_tokens || 0) * m.cr + (u.cache_creation_input_tokens || 0) * m.cw) / 1e6 + ((u.server_tool_use && u.server_tool_use.web_search_requests) || 0) * 0.01;
  setCost();
}
function erroAmigavel(e) {
  if (Anthropic && e instanceof Anthropic.AuthenticationError) return 'A chave da API não foi aceita. Confira em Configurar.';
  if (Anthropic && e instanceof Anthropic.PermissionDeniedError) return 'A chave não tem permissão para usar este modelo.';
  if (Anthropic && e instanceof Anthropic.RateLimitError) return 'Muitas mensagens em pouco tempo ou limite de gasto atingido. Tente de novo em instantes.';
  if (Anthropic && e instanceof Anthropic.APIUserAbortError) return 'Resposta interrompida.';
  if (Anthropic && e instanceof Anthropic.APIConnectionError) return 'Sem conexão com a IA. Verifique a internet.';
  if (Anthropic && e instanceof Anthropic.APIError) return `A IA retornou um erro (${e.status || ''}): ${e.message}`;
  return 'Erro: ' + (e && e.message ? e.message : e);
}
async function cliente() {
  if (!Anthropic) Anthropic = (await import(SDK_URL)).default;
  if (!client) client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  return client;
}
const NOMES = { listar_estoque: 'Consultando o estoque', ver_veiculo: 'Abrindo a ficha do carro', salvar_veiculo: 'Preparando o cadastro', excluir_veiculo: 'Preparando a exclusão', web_search: 'Pesquisando na web' };

async function send() {
  if (busy) return;
  const t = txt.value.trim();
  if (!t && !att.length) return;
  if (!apiKey) { abrirCfg(); add('s', 'Cole a chave da API em Configurar para usar o assistente.'); return }
  busy = true; $('#aiSend').textContent = 'Parar';
  const enviados = att.splice(0); drawAtt(); txt.value = ''; txt.oninput();
  add('u', (enviados.length ? `<div class="ims">${enviados.map(x => `<img src="${x.u}" alt="Foto ${x.n}">`).join('')}</div>` : '') + esc(t || 'Fotos anexadas.'));
  try {
    const content = [];
    for (const x of enviados) content.push({ type: 'text', text: `[Foto ${x.n}]` }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await imgB64(x.f) } });
    content.push({ type: 'text', text: t || 'Anexei estas fotos.' });
    hist.push({ role: 'user', content });
    await loop();
  } catch (e) { add('e', esc(erroAmigavel(e))) }
  busy = false; stream = null; $('#aiSend').textContent = 'Enviar';
}
async function loop() {
  const c = await cliente();
  let retries = 0;
  for (let volta = 0; volta < 15; volta++) {
    let bolha = null, st = status('Pensando');
    stream = c.beta.messages.stream({
      model: modelo, max_tokens: 64000, system: sistema(), tools: TOOLS, messages: hist,
      output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    });
    stream.on('streamEvent', ev => {
      if (ev.type !== 'content_block_start') return;
      const b = ev.content_block;
      if (b.type === 'text') { if (st) { st.remove(); st = null } bolha = add('a', '') }
      else if (b.type === 'tool_use' || b.type === 'server_tool_use') { if (st) st.remove(); st = status(NOMES[b.name] || 'Trabalhando'); bolha = null }
    });
    stream.on('text', (d, snap) => { if (bolha) { bolha.innerHTML = md(snap); scroll() } });
    let msg;
    try { msg = await stream.finalMessage(); retries = 0 }
    catch (e) { if (st) st.remove(); if ((Anthropic && e instanceof Anthropic.APIError) || retries++ >= 2) throw e; continue }
    if (st) st.remove();
    somaCusto(msg.usage || {});
    if (msg.stop_reason === 'refusal') { add('e', 'A IA não pôde responder a este pedido. Tente reformular.'); hist.pop(); return }
    hist.push({ role: 'assistant', content: msg.content });
    if (msg.stop_reason === 'end_turn' || msg.stop_reason === 'stop_sequence') return;
    if (msg.stop_reason === 'pause_turn') continue;
    if (msg.stop_reason === 'max_tokens') { add('e', 'A resposta ficou longa demais e foi cortada. Peça em partes.'); return }
    const usos = msg.content.filter(b => b.type === 'tool_use');
    if (!usos.length) return;
    const resultados = [];
    for (const u of usos) {
      const tool = TOOLS.find(x => x.name === u.name);
      const erro = tool && tool.input_schema ? valida(tool.input_schema, u.input) : 'ferramenta desconhecida';
      if (erro) { resultados.push({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'Entrada inválida: ' + erro }); continue }
      try { resultados.push({ type: 'tool_result', tool_use_id: u.id, content: await executar(u.name, u.input) }) }
      catch (e) { resultados.push({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: String(e.message || e) }) }
    }
    hist.push({ role: 'user', content: resultados });
  }
  add('s', 'Parei depois de muitas etapas. Me diga como continuar.');
}
