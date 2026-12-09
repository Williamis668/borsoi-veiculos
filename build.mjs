// Gera o site estático em dist/ a partir de data/veiculos.json e data/config.json.
// Sem dependências: rode com `node build.mjs`. No GitHub Actions, SITE_URL e BASE_PATH vêm do configure-pages.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SITE = (process.env.SITE_URL || 'http://localhost:8080').replace(/\/$/, '');
const BASE = ((process.env.BASE_PATH || '').replace(/\/$/, '')) + '/';
const REPO = process.env.GITHUB_REPOSITORY || 'Williamis668/borsoi-veiculos';
const OUT = 'dist';
const cars = JSON.parse(readFileSync('data/veiculos.json', 'utf8')).map(v => { for (const k in v) if (typeof v[k] === 'string') v[k] = v[k].trim(); if (!Number.isInteger(v.km) && v.km < 1000) v.km = Math.round(v.km * 1000); return v; });
const cfg = JSON.parse(readFileSync('data/config.json', 'utf8'));
const TAXA = (Number(cfg.taxaMensal) || 1.96) / 100;
const TAXA_MAX = Math.max(TAXA, (Number(cfg.taxaMax) || 2.9) / 100);
const pct = t => (t * 100).toFixed(2).replace('.', ',') + '%';
const VER = Date.now().toString(36);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + Math.round(Number(n) || 0).toLocaleString('pt-BR');
const kmf = n => (Number(n) || 0).toLocaleString('pt-BR') + ' km';
const pmt = (pv, n, i = TAXA) => pv <= 0 ? 0 : pv * i / (1 - Math.pow(1 + i, -n));
const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titulo = v => `${v.marca} ${v.modelo}`;
const anos = v => `${v.anoFab || v.anoMod}/${v.anoMod}`;
const vslug = v => slug(`${v.marca} ${v.modelo} ${v.versao} ${v.anoMod} ${v.id}`);
const url = p => BASE + p;
const abs = p => SITE + BASE + p;
const pub = cars.filter(v => v.status === 'disponivel' || v.status === 'reservado');
const paged = cars.filter(v => v.status !== 'pausado');
const waNum = String(cfg.whatsapp || '').replace(/\D/g, '');
const wa = txt => waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent(txt)}` : '';
const waCar = v => wa(`Olá! Tenho interesse no ${titulo(v)} ${v.versao || ''} ${anos(v)} (ref. ${v.ref || v.id}), anunciado por ${brl(v.preco)}. Ainda está disponível?`);
const lojas = (cfg.lojas || []).filter(l => l.nome);
const lojaTxt = l => [l.endereco, l.cidade ? [l.cidade, l.uf].filter(Boolean).join(' - ') : '', l.cep].filter(Boolean).join(', ');
const pin = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
const vazioSec = () => { const ig = String(cfg.instagram || '').replace('@', ''); return `<section class="band" id="estoque"><div class="wrap"><div class="vazio-est"><img src="${url('assets/velocimetro.webp')}" alt="" width="110" height="110" loading="lazy"><h2>Novos seminovos chegando</h2><p>Nosso estoque está sendo renovado e os próximos carros entram aqui em breve, com fotos, ficha completa e simulação de parcela. Conte o que você procura e a gente avisa assim que chegar.</p><div class="acts">${waNum ? `<a class="btn" href="${wa('Olá! Vi o site da Borsoi Veículos. Estou procurando um carro, pode me avisar quando chegar?')}" target="_blank" rel="noopener">Falar no WhatsApp</a>` : ''}${ig ? `<a class="btn ghost" href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">Ver novidades no Instagram</a>` : ''}</div></div></div></section>`; };

const igUser = String(cfg.instagram || '').replace('@', '').trim();
const igUrl = igUser ? `https://www.instagram.com/${igUser}/` : '';
const ico = {
  search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s7-7.5 7-13a7 7 0 1 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  wa: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/></svg>',
  ig: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  wa18: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/></svg>',
  fb: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 8h3V4h-3a5 5 0 0 0-5 5v2H7v4h2v8h4v-8h3l1-4h-4V9a1 1 0 0 1 1-1z"/></svg>',
  yt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 8s-.2-1.6-.8-2.3c-.8-.8-1.7-.8-2.1-.9C16.2 4.6 12 4.6 12 4.6s-4.2 0-7.1.2c-.4.1-1.3.1-2.1.9C2.2 6.4 2 8 2 8s-.2 1.9-.2 3.8v1.7c0 1.9.2 3.8.2 3.8s.2 1.6.8 2.3c.8.8 1.9.8 2.4.9 1.7.2 6.8.2 6.8.2s4.2 0 7.1-.2c.4-.1 1.3-.1 2.1-.9.6-.7.8-2.3.8-2.3s.2-1.9.2-3.8v-1.7C22.2 9.9 22 8 22 8zM10 15.5v-7l6 3.5z"/></svg>',
  tt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 3c.4 2.4 1.9 4 4.5 4.2v3.3a8 8 0 0 1-4.5-1.4V15a6 6 0 1 1-6-6h.6v3.4a2.7 2.7 0 1 0 2.1 2.6V3z"/></svg>'
};
const redes = () => [['Instagram', igUrl, ico.ig], ['WhatsApp', waNum ? wa('Olá! Vim pelo site da Borsoi Veículos.') : '', ico.wa18], ['Facebook', cfg.facebook, ico.fb], ['YouTube', cfg.youtube, ico.yt], ['TikTok', cfg.tiktok, ico.tt]].filter(r => /^https:\/\//.test(r[1] || ''));
const lnk = l => String(l || '').startsWith('wa:') ? wa(String(l).slice(3)) : (/^https?:\/\//.test(l || '') ? l : url(String(l || '').replace(/^\//, '')));
const ext = l => /^(wa:|https?:)/.test(String(l || '')) ? ' target="_blank" rel="noopener"' : '';
const faixas = [[60000, 'Até R$ 60 mil'], [80000, 'Até R$ 80 mil'], [100000, 'Até R$ 100 mil'], [150000, 'Até R$ 150 mil'], [200000, 'Até R$ 200 mil']];
function megaMenu() {
  const marcas = [...new Set(pub.map(v => v.marca))].sort();
  const carr = [...new Set(pub.map(v => v.carroceria).filter(Boolean))].sort();
  const col = (h, items, all) => `<div><h4>${h}</h4>${items.length ? items.join('') : '<span class="note">Em breve</span>'}${all || ''}</div>`;
  return `<div class="mega">${col('Marcas', marcas.map(m => `<a href="${url('carros/' + slug(m) + '/')}">${esc(m)}</a>`))}${col('Carroceria', carr.map(c => `<a href="${url('')}?carr=${encodeURIComponent(c)}#estoque">${esc(c)}</a>`))}${col('Faixa de preço', faixas.map(([v, t]) => `<a href="${url('')}?preco=${v}#estoque">${t}</a>`))}${col('Atalhos', [`<a href="${url('')}?ord=preco#estoque">Menor preço</a>`, `<a href="${url('')}?ord=-ano#estoque">Mais novos</a>`, `<a href="${url('')}?ord=km#estoque">Menor km</a>`], `<a class="all" href="${url('')}#estoque">Ver todo o estoque →</a>`)}</div>`;
}
const MENU = () => [
  ['Início', url('')],
  ['Estoque', url('') + '#estoque', 'mega'],
  ['Financiamento', url('financiamento/')],
  ['Venda seu carro', 'wa:Olá! Quero avaliar meu carro para vender ou dar de entrada.'],
  ['Lojas', url('') + '#lojas'],
  ...(avaliacoesOn() ? [['Avaliações', url('') + '#avaliacoes']] : []),
  ['Contato', 'wa:Olá! Vim pelo site da Borsoi Veículos.']
];
const menuHref = h => h.startsWith('wa:') ? wa(h.slice(3)) : h;
const avaliacoesOn = () => !!((cfg.google && cfg.google.nota) || (cfg.avaliacoes || []).length);
function headerHtml() {
  const tel = cfg.telefoneExibicao || (waNum ? '+' + waNum : '');
  return `<div class="topbar"><div class="wrap"><span>Seminovos com procedência em Imperatriz e Açailândia (MA)</span>${waNum ? `<a class="tb-wa" href="${wa('Olá! Vim pelo site da Borsoi Veículos.')}" target="_blank" rel="noopener">${ico.wa} WhatsApp ${esc(tel)}</a>` : ''}</div></div>
<header class="top"><div class="wrap"><a class="logo" href="${url('')}" aria-label="Borsoi Veículos, página inicial"><img src="${url('assets/logo.webp')}" alt="Borsoi Veículos" width="520" height="196"></a>
<nav class="main" aria-label="Menu principal">${MENU().map(([t, h, x]) => `<div class="it"><a class="nl" href="${menuHref(h)}"${h.startsWith('wa:') ? ' target="_blank" rel="noopener"' : ''}>${t}${x ? ' <span aria-hidden="true">▾</span>' : ''}</a>${x ? megaMenu() : ''}</div>`).join('')}</nav>
<div class="hdr-r"><span class="loc">${ico.pin} Imperatriz – MA</span><button class="icon-btn" id="btnSearch" type="button" aria-label="Buscar carros" aria-expanded="false">${ico.search}</button>${waNum ? `<a class="btn sm wa hdr-wa" href="${wa('Olá! Vim pelo site da Borsoi Veículos.')}" target="_blank" rel="noopener">WhatsApp</a>` : ''}<button class="icon-btn burger" id="btnMenu" type="button" aria-label="Abrir menu">${ico.menu}</button></div></div>
<div class="searchbar" id="searchbar" hidden><form class="wrap" action="${url('')}" method="get" role="search"><input name="q" type="search" placeholder="Digite marca ou modelo: Onix, Argo, Compass..." aria-label="Buscar carro"><button class="btn sm" type="submit">Buscar</button></form></div></header>
<div class="drawer" id="drawer" hidden><div class="drawer-in"><button class="icon-btn" id="closeMenu" type="button" aria-label="Fechar menu">✕</button>${MENU().map(([t, h, x]) => `<a href="${menuHref(h)}"${h.startsWith('wa:') ? ' target="_blank" rel="noopener"' : ''}>${t}</a>${x ? `<div class="sub">${[...new Set(pub.map(v => v.marca))].sort().map(m => `<a href="${url('carros/' + slug(m) + '/')}">${esc(m)}</a>`).join('')}${faixas.slice(0, 3).map(([v, t2]) => `<a href="${url('')}?preco=${v}#estoque">${t2}</a>`).join('')}</div>` : ''}`).join('')}<p class="note" style="margin-top:16px">${ico.pin} Imperatriz e Açailândia – MA</p></div></div>`;
}
function footerHtml() {
  const m = lojas[0];
  return `<footer class="site-foot"><div class="wrap"><div class="f-grid">
<div><a href="${url('')}" class="flogo"><img src="${url('assets/logo.webp')}" alt="Borsoi Veículos" width="520" height="196" loading="lazy"></a>${cfg.razaoSocial ? `<p style="margin:0">${esc(cfg.razaoSocial)}</p>` : ''}${cfg.cnpj ? `<p style="margin:0">CNPJ ${esc(cfg.cnpj)}</p>` : ''}${m ? `<p style="margin:6px 0 0">Matriz: ${esc(lojaTxt(m))}</p>` : ''}</div>
<div><h4>Menu rápido</h4><a href="${url('')}#estoque">Estoque</a><a href="${url('financiamento/')}">Financiamento</a><a href="${url('')}#lojas">Nossas lojas</a>${avaliacoesOn() ? `<a href="${url('')}#avaliacoes">Avaliações</a>` : ''}</div>
<div><h4>Ajuda</h4>${waNum ? `<a href="${wa('Olá! Vim pelo site da Borsoi Veículos.')}" target="_blank" rel="noopener">Fale conosco</a><a href="${wa('Olá! Quero avaliar meu carro para vender ou dar de entrada.')}" target="_blank" rel="noopener">Venda seu carro</a>` : ''}${lojas.filter(l => /^https:\/\//.test(l.mapa || '')).map(l => `<a href="${esc(l.mapa)}" target="_blank" rel="noopener">Como chegar: ${esc(l.cidade || l.nome)}</a>`).join('')}<a href="${url('privacidade/')}">Política de privacidade</a></div>
<div><h4>Redes sociais</h4><div class="soc">${redes().map(([n, u, i]) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${n}">${i}</a>`).join('')}</div>${waNum ? `<p style="margin:14px 0 0">WhatsApp: ${esc(cfg.telefoneExibicao || '+' + waNum)}</p>` : ''}</div>
</div><div class="f-bottom"><span>© ${new Date().getFullYear()} Borsoi Veículos – Todos os direitos reservados. Preços e condições sujeitos a alteração sem aviso.</span><span>Seminovos com procedência</span></div></div></footer>`;
}
function unidadesSec() {
  if (!lojas.length) return '';
  const ufs = [...new Set(lojas.map(l => l.uf).filter(Boolean))];
  const card = (l, i) => {
    const num = String(l.whatsapp || cfg.whatsapp || '').replace(/\D/g, '');
    const tel = l.telefone || cfg.telefoneExibicao || (num ? '+' + num : '');
    const msg = `Olá! Vim pelo site e quero falar com a ${l.nome}.`;
    return `<article class="ucard${i === 0 ? ' main' : ''}" data-u="${esc([l.nome, l.cidade, l.uf].join(' ').toLowerCase())}" data-uf="${esc(l.uf || '')}"><div class="u-ph"${l.foto ? ` style="background-image:linear-gradient(180deg,rgba(14,14,16,0) 45%,rgba(14,14,16,.82)),url('${url(l.foto)}-640.webp');background-position:center,${/^[\w% ]+$/.test(l.fotoPos || '') ? l.fotoPos : 'center 40%'}"` : ''}>${i === 0 ? '<span class="u-badge">Matriz</span>' : ''}${l.foto ? '' : `<img class="u-el" src="${url('assets/elemento.webp')}" alt="" width="90" height="70" loading="lazy">`}<span class="uf">${esc(l.cidade || '')}${l.uf ? ' / ' + esc(l.uf) : ''}</span></div>
<div class="u-bd"><h3>${esc(l.nome)}</h3>${lojaTxt(l) ? `<p class="muted">${esc(lojaTxt(l))}</p>` : ''}${tel ? `<p><b>Telefone/WhatsApp:</b> ${esc(tel)}</p>` : ''}${l.horario ? `<p class="muted">${esc(l.horario)}</p>` : ''}
<div class="acts">${/^https:\/\//.test(l.mapa || '') ? `<a class="btn ghost sm" href="${esc(l.mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}${num ? `<a class="btn sm" href="https://wa.me/${num}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Enviar mensagem</a>` : ''}</div></div></article>`;
  };
  return `<section class="sec" id="lojas"><div class="wrap"><div class="sec-head"><div><div class="eyebrow">Matriz – Imperatriz / MA</div><h2>Nossas unidades</h2></div>${lojas[0] && /^https:\/\//.test(lojas[0].mapa || '') ? `<a class="link-more" href="${esc(lojas[0].mapa)}" target="_blank" rel="noopener">Ver no mapa →</a>` : ''}</div>
<div class="ufilters"><input id="uq" type="search" placeholder="Buscar por cidade" aria-label="Buscar unidade por cidade"><select id="uuf" aria-label="Filtrar por estado"><option value="">Todos os estados</option>${ufs.map(u => `<option>${esc(u)}</option>`).join('')}</select></div>
<div class="u-grid" id="ugrid">${lojas.map(card).join('')}</div><div class="empty hide" id="uvazio">Nenhuma unidade encontrada para essa busca.</div></div></section>`;
}
function avaliacoesSec() {
  if (!avaliacoesOn()) return '';
  const g = cfg.google || {}, deps = cfg.avaliacoes || [];
  const tg = g.link ? 'a' : 'span';
  const badge = g.nota ? `<${tg}${g.link ? ` href="${esc(g.link)}" target="_blank" rel="noopener"` : ''} class="g-badge" aria-label="Nota ${esc(g.nota)} de 5 no Google${g.total ? ', ' + esc(g.total) + ' avaliações' : ''}"><b>${esc(String(g.nota).replace('.', ','))}</b><span><span class="g-stars">★★★★★</span><span>${g.total ? esc(g.total) + ' avaliações no Google' : 'Nota no Google'}</span></span>${g.link ? '<span class="g-go">Ver todas →</span>' : ''}</${tg}>` : '';
  return `<section class="sec" id="avaliacoes"><div class="wrap"><div class="sec-head"><div><div class="eyebrow">Avaliações reais no Google</div><h2>Quem já comprou e recomenda</h2></div>${badge}</div>
${deps.length ? `<div class="dep-grid">${deps.map(d => { const e = Math.max(1, Math.min(5, +d.estrelas || 5)); return `<figure class="dep"><div class="stars" aria-label="${e} de 5 estrelas">${'★'.repeat(e)}<span>${'★'.repeat(5 - e)}</span></div>${d.texto ? `<p>${esc(d.texto)}</p>` : `<p class="muted">Avaliou com ${e} estrelas.</p>`}<figcaption><span class="av">${esc((String(d.nome || '?').trim()[0] || '?').toUpperCase())}</span><span><b>${esc(d.nome)}</b><br><span>Avaliação no Google${d.quando ? ' · ' + esc(d.quando) : ''}</span></span></figcaption></figure>`; }).join('')}</div>` : ''}</div></section>`;
}
function instagramSec() {
  if (!igUser) return '';
  const i = cfg.instagramPerfil || {}, posts = (cfg.instagramPosts || []).filter(p => p.img);
  const bio = i.bio && i.bio.length ? i.bio : ['Seminovos com procedência', '📍 Imperatriz e Açailândia – MA', '💬 Fale com a gente pelo WhatsApp'];
  const m = lojas[0];
  const stats = [[i.posts, 'posts'], [i.seguidores, 'seguidores'], [i.seguindo, 'seguindo']].filter(s => s[0] !== undefined && s[0] !== '');
  return `<section class="ig-sec" id="instagram"><div class="wrap"><div class="ig-head"><div class="eyebrow" style="color:#fff;opacity:.75">Siga a Borsoi Veículos</div></div>
<div class="ig-prof"><a class="ig-av" href="${igUrl}" target="_blank" rel="noopener" aria-label="Perfil ${esc(igUser)} no Instagram"><span><img src="${url(i.avatar || 'assets/icon-180.png')}" alt="Foto de perfil Borsoi Veículos" width="180" height="180" loading="lazy"></span></a>
<div class="ig-info"><div class="ig-row"><h2>${esc(igUser)}</h2><a class="ig-follow" href="${igUrl}" target="_blank" rel="noopener">Seguir</a></div><p class="ig-name">Borsoi Veículos</p>${stats.length ? `<ul class="ig-stats">${stats.map(s => `<li><b>${esc(s[0])}</b> ${s[1]}</li>`).join('')}</ul>` : ''}
<p class="ig-bio">${bio.map(esc).join('<br>')}${m ? `<br><span class="ig-addr">${esc(lojaTxt(m))}</span>` : ''}${/^https:\/\//.test(i.linkBio || '') ? `<br><a class="ig-link" href="${esc(i.linkBio)}" target="_blank" rel="noopener">🔗 ${esc(i.linkBio.replace(/^https?:\/\//, ''))}</a>` : ''}</p></div></div>
${posts.length ? `<div class="ig-tabs"><span>▦ Publicações</span></div><div class="ig-grid">${posts.slice(0, 12).map(p => `<a class="ig-post" href="${esc(p.link || igUrl)}" target="_blank" rel="noopener" aria-label="Abrir publicação no Instagram"><img src="${esc(/^https?:/.test(p.img) ? p.img : url(p.img))}" alt="${esc(p.legenda || 'Publicação da Borsoi Veículos')}" loading="lazy" decoding="async">${p.legenda ? `<span class="ig-ov"><span>${esc(p.legenda)}</span></span>` : ''}</a>`).join('')}</div>` : ''}
<div class="ig-more"><a href="${igUrl}" target="_blank" rel="noopener">Ver mais no Instagram →</a></div></div></section>`;
}
const lojasSec = () => unidadesSec();
const novo = v => Date.now() - (v.criadoEm || 0) < 10 * 864e5;

const CORES = { branco: '#eeeeec', preto: '#1d1f22', prata: '#b9bec4', cinza: '#6f757c', vermelho: '#c8102e', azul: '#1f4fa3', verde: '#2f6b3a', marrom: '#7a5a3e', bege: '#c9b48f', amarelo: '#d9a520', laranja: '#d9661f' };
const corHex = c => { const k = String(c || '').toLowerCase(); for (const n in CORES) if (k.includes(n)) return CORES[n]; return '#9aa0a6'; };
function carArt(v) {
  const c = corHex(v.cor), suv = /suv|picape|pick/i.test(v.carroceria || '');
  const body = suv ? 'M40 132 L48 98 Q58 82 92 79 L140 75 L172 47 Q182 40 198 40 L292 40 Q306 40 316 50 L342 76 Q366 80 369 100 L371 132 Z' : 'M30 134 L34 110 Q40 97 72 93 L130 87 L168 60 Q178 53 194 53 L266 53 Q282 53 293 63 L326 89 Q362 93 368 112 L370 134 Z';
  const w1 = suv ? 'M150 76 L180 49 L236 49 L236 76 Z' : 'M142 89 L174 61 L226 61 L226 89 Z', w2 = suv ? 'M244 49 L292 49 Q302 49 310 57 L330 76 L244 76 Z' : 'M234 61 L270 61 Q281 61 289 67 L313 89 L234 89 Z';
  return `<svg viewBox="0 0 400 300" role="img" aria-label="${esc(titulo(v))} (foto em breve)"><rect width="400" height="300" fill="#202020"/><rect y="200" width="400" height="100" fill="#171717"/><path d="M0 214 H400" stroke="#e20015" stroke-width="3"/><g transform="translate(0,60)"><ellipse cx="200" cy="140" rx="175" ry="12" fill="#000" opacity=".5"/><path d="${body}" fill="${c}"/><path d="${w1}" fill="#0e1114" opacity=".88"/><path d="${w2}" fill="#0e1114" opacity=".88"/><rect x="352" y="${suv ? 92 : 104}" width="14" height="6" rx="3" fill="#ffd27a"/><rect x="34" y="${suv ? 100 : 112}" width="10" height="6" rx="3" fill="#e20015"/>${[100, 300].map(x => `<circle cx="${x}" cy="132" r="27" fill="#111"/><circle cx="${x}" cy="132" r="15" fill="#8d939a"/><circle cx="${x}" cy="132" r="5" fill="#333"/>`).join('')}</g></svg>`;
}
const foto = (v, i = 0, { thumb = false, eager = false } = {}) => {
  const f = (v.fotos || [])[i];
  if (!f) return carArt(v);
  const alt = `${titulo(v)} ${v.versao || ''} ${anos(v)}, foto ${i + 1}`;
  return thumb
    ? `<img src="${url(f)}-t.webp" alt="${esc(alt)}" width="640" height="480" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`
    : `<img src="${url(f)}.webp" srcset="${url(f)}-t.webp 640w, ${url(f)}.webp 1600w" sizes="(max-width:900px) 100vw, 60vw" alt="${esc(alt)}" width="1600" height="1200" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
};

function card(v, eager) {
  const st = v.status === 'reservado' ? '<span class="pill warn">Reservado</span>' : v.precoAnterior > v.preco ? '<span class="pill red">Baixou o preço</span>' : novo(v) ? '<span class="pill ok">Novo no estoque</span>' : '';
  const d = { marca: v.marca, preco: v.preco, ano: v.anoMod, km: v.km, cambio: v.cambio, comb: v.combustivel, carr: v.carroceria, t: v.criadoEm || 0, q: slug([v.marca, v.modelo, v.versao, v.cor, v.carroceria].join(' ')) };
  return `<a class="card" href="${url('carros/' + vslug(v) + '/')}" ${Object.entries(d).map(([k, x]) => `data-${k}="${esc(x)}"`).join(' ')}><div class="ph">${foto(v, 0, { thumb: true, eager })}${st}</div><div class="bd"><h3>${esc(titulo(v))}</h3><div class="ver">${esc(v.versao)}</div><div class="specs"><span>${esc(anos(v))}</span><span>${esc(kmf(v.km))}</span><span>${esc(v.cambio)}</span></div><div>${v.precoAnterior > v.preco ? `<span class="old">${brl(v.precoAnterior)}</span>` : ''}<div class="price">${brl(v.preco)}</div><div class="parc">ou 48x de ${brl(pmt(v.preco * .7, 48))}*</div></div></div></a>`;
}

const waIcon = '<svg width="30" height="30" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>';

function page({ title, desc, path, body, ld = [], og = 'assets/og.jpg', noindex = false, bodyClass = '', mbar = '', head = '' }) {
  const canon = abs(path);
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canon}">${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${og.startsWith('http') ? og : abs(og)}"><meta property="og:locale" content="pt_BR"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#141414"><link rel="icon" href="${url('assets/favicon.png')}"><link rel="apple-touch-icon" href="${url('assets/icon-180.png')}">
<meta name="referrer" content="strict-origin-when-cross-origin"><link rel="stylesheet" href="${url('assets/fonts.css')}?v=${VER}">
<link rel="stylesheet" href="${url('assets/site.css')}?v=${VER}">${head}
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('')}
</head><body class="${bodyClass}">
${headerHtml()}
<main>${body}</main>
${footerHtml()}
${waNum ? `<a class="waf" href="${wa('Olá! Vim pelo site da Borsoi Veículos.')}" target="_blank" rel="noopener" aria-label="Falar no WhatsApp">${waIcon}</a>` : ''}
${mbar}
<script>window.BV={taxa:${TAXA},taxaMax:${TAXA_MAX},wa:${JSON.stringify(waNum)}}</script><script src="${url('assets/site.js')}?v=${VER}" defer></script>
</body></html>`;
}

const sel = (f, lbl, opts) => `<label>${lbl}<select data-f="${f}"><option value="">Todos</option>${opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
const uniq = k => [...new Set(pub.map(v => v[k]).filter(Boolean))].sort().map(x => [x, x]);
const lojaLd = l => ({ '@type': 'AutoDealer', name: `Borsoi Veículos - ${l.nome}`, url: abs(''), image: l.foto ? abs(l.foto + '-1200.webp') : abs('assets/og.jpg'), telephone: waNum ? '+' + waNum : undefined, hasMap: l.mapa || undefined, address: { '@type': 'PostalAddress', streetAddress: l.endereco || undefined, addressLocality: l.cidade || undefined, addressRegion: l.uf || undefined, postalCode: l.cep || undefined, addressCountry: 'BR' } });
const dealerLd = { '@context': 'https://schema.org', '@type': 'AutoDealer', name: 'Borsoi Veículos', url: abs(''), logo: abs('assets/logo.png'), image: abs('assets/og.jpg'), telephone: waNum ? '+' + waNum : undefined, sameAs: cfg.instagram ? ['https://instagram.com/' + String(cfg.instagram).replace('@', '')] : undefined, ...(lojas[0] ? { hasMap: lojas[0].mapa, address: lojaLd(lojas[0]).address, image: lojaLd(lojas[0]).image } : {}), department: lojas.slice(1).map(lojaLd) };

const capaFoto = (lojas.find(l => l.foto) || {}).foto;
const capaSrc = capaFoto ? { src: url(capaFoto) + '-1200.webp', set: `${url(capaFoto)}-640.webp 640w, ${url(capaFoto)}-1200.webp 1200w` } : null;
const capaHead = capaSrc ? `<link rel="preload" as="image" href="${capaSrc.src}" imagesrcset="${capaSrc.set}" imagesizes="100vw" fetchpriority="high">` : '';
function capaHero(list, fe) {
  const tem = list.length > 0;
  const faixas = [[60000, 'Até R$ 60 mil'], [80000, 'Até R$ 80 mil'], [100000, 'Até R$ 100 mil'], [150000, 'Até R$ 150 mil'], [200000, 'Até R$ 200 mil']];
  const marcas = [...new Set(list.map(v => v.marca))].sort();
  const slide1 = `<div class="slide on" data-n="1">${capaSrc ? `<img class="capa-bg" src="${capaSrc.src}" srcset="${capaSrc.set}" sizes="100vw" alt="" width="1200" height="900" fetchpriority="high" decoding="async">` : ''}<div class="wrap"><div>
<h1 class="h3l"><span>Seminovos com <em>3 meses</em></span> <span><em>de garantia</em> em Imperatriz</span> <span>e Açailândia</span></h1>
<p>Garantia sobre o carro todo* e procedência Grupo Borsoi. ${tem ? `${list.length === 1 ? 'Veja o carro disponível' : `Escolha entre ${list.length} carros`} e fale com um consultor.` : 'Diga o carro que você procura e um consultor te responde no WhatsApp.'}</p>
<form class="qbusca" id="${tem ? 'sf' : 'qb'}" role="search" action="${url('')}"><label for="${tem ? 'sq' : 'qm'}">Qual carro você procura?</label><div class="qrow"><input id="${tem ? 'sq' : 'qm'}" name="q" type="search" list="qml" placeholder="Marca ou modelo" autocomplete="off"><datalist id="qml">${marcas.map(m => `<option value="${esc(m)}">`).join('')}</datalist><select id="qp" aria-label="Faixa de preço"><option value="">Qualquer preço</option>${faixas.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select><button class="btn">${tem ? 'Buscar' : 'Pedir no WhatsApp'}</button></div></form>
${waNum ? `<a class="btn wa capa-wa" href="${wa('Olá! Vim pelo site da Borsoi Veículos e quero falar com um consultor.')}" target="_blank" rel="noopener">${waIcon.replace('width="30" height="30"', 'width="20" height="20"')} Falar com um consultor</a>` : ''}<p class="nota-capa">*Conforme as condições de garantia informadas pelo consultor.</p>
</div></div></div>`;
  const fotoCarro = v => v && (v.fotos || [])[0] ? url(v.fotos[0]) + '.webp' : '';
  const padrao = [
    { eyebrow: '+1 sonho realizado', titulo: 'Muitos sonhos já saíram daqui. *O próximo é o seu.*', sub: 'Você diz quanto pode pagar e a gente monta a parcela. Simule em 1 minuto, sem compromisso.', botao: 'Simular minha parcela', link: 'financiamento/', foto: 'assets/banners/entrega-full.webp', fotoM: 'assets/banners/entrega-m.webp', pos: '50% 42%', modo: 'fundo' },
    { eyebrow: 'Documentação em dia', titulo: '*IPVA 2027 pago* em carros selecionados', sub: 'Pergunte quais carros já saem com o IPVA do ano que vem quitado. Procedência Grupo Borsoi.', nota: 'Benefício válido só para os carros indicados pelo consultor.', botao: 'Quais carros têm IPVA pago?', link: 'wa:Olá! Quais carros estão com o IPVA 2027 pago?', foto: 'assets/banners/argo-ext.webp', fotoM: 'assets/banners/argo-m.webp', pos: '50% 60%', modo: 'fundo' }
  ];
  const extras = (cfg.banners && cfg.banners.length ? cfg.banners : padrao).slice(0, 4);
  const em = t => esc(t).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const slides = [slide1, ...extras.map((b, i) => { const f = b.foto ? (/^https?:/.test(b.foto) ? b.foto : (b.foto.startsWith('/') || b.foto.startsWith('assets') || b.foto.startsWith('fotos') ? url(b.foto.replace(/^\//, '')) : b.foto)) : ''; const lado = f && b.modo !== 'fundo' && !/^fotos\//.test(b.foto || ''); const pos = /^[\d% a-z]+$/.test(b.pos || '') ? b.pos : '50% 40%'; const fm = b.fotoM ? url(b.fotoM.replace(/^\//, '')) : ''; const img = f ? `${fm ? `<picture><source media="(max-width:900px)" srcset="${esc(fm)}">` : ''}<img class="${lado ? 'b-img' : 'capa-bg'}" src="${esc(f)}" alt="" loading="lazy" decoding="async" style="object-position:${pos}">${fm ? '</picture>' : ''}` : ''; return `<div class="slide${f ? (lado ? ' lado' + (b.largo ? ' largo' : '') : '') : ' sem-foto'}" data-n="${i + 2}">${lado ? '' : img}<div class="wrap">${lado ? `<div class="b-ph">${img}</div>` : ''}<div><div class="eyebrow">${esc(b.eyebrow || 'Borsoi Veículos')}</div><h2 class="h1">${em(b.titulo)}</h2>${b.sub ? `<p>${esc(b.sub)}</p>` : ''}${b.botao ? `<a class="btn" href="${esc(lnk(b.link))}"${ext(b.link)}>${esc(b.botao)}</a>` : ''}${b.nota ? `<p class="nota-capa">${esc(b.nota)}</p>` : ''}</div></div></div>`; })];
  return `<section class="hero capa carr" id="hero" aria-roledescription="carrossel" aria-label="Destaques">${slides.join('')}${slides.length > 1 ? `<button class="hero-nav p" type="button" data-dir="-1" aria-label="Banner anterior">‹</button><button class="hero-nav n" type="button" data-dir="1" aria-label="Próximo banner">›</button><div class="dots"><button type="button" class="pause-btn" data-pausa aria-pressed="false" aria-label="Pausar movimento automático">❚❚</button>${slides.map((_, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}" aria-label="Banner ${i + 1}"></button>`).join('')}</div>` : ''}</section>`;
}
function listing(list, { h1, intro, path, title, desc, crumbs = '', capa = false }) {
  const fe = list.filter(v => v.destaque).sort((a, b) => b.preco - a.preco)[0] || list[0];
  const sorted = [...list].sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0));
  const body = `${capa ? capaHero(list, fe) : `<section class="band hero"><div class="wrap"><div><img class="el" src="${url('assets/elemento.webp')}" alt="" width="180" height="139">${crumbs}<h1>${esc(h1)}</h1><p>${esc(intro)}</p>
${list.length ? `<form class="search" id="sf" role="search" action="${url('')}"><input id="sq" name="q" type="search" placeholder="Busque marca, modelo ou versão" aria-label="Buscar"><button class="btn">Buscar</button></form>` : ''}
<div class="brands">${[...new Set(pub.map(v => v.marca))].sort().map(m => `<a href="${url('carros/' + slug(m) + '/')}">${esc(m)}</a>`).join('')}</div></div>
${fe ? `<a class="feat" href="${url('carros/' + vslug(fe) + '/')}"><div class="ph">${foto(fe, 0, { eager: true })}</div><span class="tag">${brl(fe.preco)}</span><div style="margin-top:12px"><h3>${esc(titulo(fe))} ${esc(anos(fe))}</h3><div class="note" style="color:#aaa">${esc(fe.versao)} · ${esc(kmf(fe.km))}</div></div></a>` : ''}</div></section>`}
${list.length ? `<section class="band" id="estoque"><div class="wrap layout"><aside class="filters" aria-label="Filtros"><details class="fwrap" id="fw" open><summary>Filtrar carros <span>▾</span></summary><div class="fbody" style="display:grid;gap:14px">
${sel('marca', 'Marca', uniq('marca'))}
${sel('preco', 'Preço até', [[60000, 'R$ 60 mil'], [80000, 'R$ 80 mil'], [100000, 'R$ 100 mil'], [150000, 'R$ 150 mil'], [200000, 'R$ 200 mil']])}
${sel('ano', 'Ano a partir de', [2016, 2018, 2019, 2020, 2021, 2022, 2023, 2024].map(a => [a, a]))}
${sel('km', 'Km até', [[20000, '20 mil km'], [40000, '40 mil km'], [60000, '60 mil km'], [100000, '100 mil km']])}
${sel('cambio', 'Câmbio', uniq('cambio'))}${sel('comb', 'Combustível', uniq('combustivel'))}${sel('carr', 'Carroceria', uniq('carroceria'))}
<button class="btn ghost" id="limpar" type="button">Limpar filtros</button></div></details></aside>
<div><div class="bar"><h2 id="cnt">${list.length} ${list.length === 1 ? 'carro disponível' : 'carros disponíveis'}</h2><select id="ord" aria-label="Ordenar"><option value="t">Recém-chegados</option><option value="preco">Menor preço</option><option value="-preco">Maior preço</option><option value="km">Menor km</option><option value="-ano">Mais novo</option></select></div>
<div class="grid" id="grid">${sorted.map((v, i) => card(v, i < 3)).join('') || '<div class="empty">Estoque sendo atualizado. Fale com a gente no WhatsApp.</div>'}</div><div class="empty hide" id="vazio">Nenhum carro com esses filtros. Tente ampliar a busca ou <a href="${wa('Olá! Estou procurando um carro e não achei no site.')}" target="_blank" rel="noopener">peça pelo WhatsApp</a>.</div>
<p class="note">*Estimativa com 30% de entrada e taxa de ${pct(TAXA)} a.m. Não é proposta de crédito: a parcela real depende da análise do banco.</p></div></div></section>` : vazioSec()}${lojasSec()}${capa ? avaliacoesSec() + instagramSec() : ''}`;
  return page({ title, desc, path, body, head: capa ? capaHead : '', ld: [dealerLd, { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: sorted.map((v, i) => ({ '@type': 'ListItem', position: i + 1, url: abs('carros/' + vslug(v) + '/'), name: `${titulo(v)} ${anos(v)}` })) }] });
}

function vdp(v) {
  const n = Math.max(1, (v.fotos || []).length), vend = v.status === 'vendido', link = waCar(v), p = 'carros/' + vslug(v) + '/';
  const sim = pub.filter(c => c.id !== v.id).sort((a, b) => Math.abs(a.preco - v.preco) - Math.abs(b.preco - v.preco)).slice(0, 3);
  const fic = [['Ano', anos(v)], ['Km', kmf(v.km)], ['Câmbio', v.cambio], ['Combustível', v.combustivel], ['Motor', v.motor], ['Cor', v.cor], ['Portas', v.portas], ['Carroceria', v.carroceria], ['Final da placa', v.finalPlaca], ['Referência', v.ref || v.id]].filter(x => x[1]);
  const title = `${titulo(v)} ${v.versao || ''} ${anos(v)}, ${kmf(v.km)} | Borsoi Veículos`.replace(/\s+/g, ' ');
  const desc = `${titulo(v)} ${v.versao || ''} ${anos(v)} com ${kmf(v.km)}, câmbio ${v.cambio}, ${v.combustivel}, cor ${v.cor}. ${vend ? 'Vendido.' : 'Por ' + brl(v.preco) + '. Simule a parcela e fale no WhatsApp.'}`.replace(/\s+/g, ' ');
  const ld = { '@context': 'https://schema.org', '@type': 'Car', name: `${titulo(v)} ${v.versao || ''}`.trim(), url: abs(p), image: (v.fotos || []).slice(0, 5).map(f => abs(f + '.webp')), brand: { '@type': 'Brand', name: v.marca }, model: v.modelo, vehicleConfiguration: v.versao, vehicleModelDate: String(v.anoMod), productionDate: String(v.anoFab), mileageFromOdometer: { '@type': 'QuantitativeValue', value: v.km, unitCode: 'KMT' }, vehicleTransmission: v.cambio, fuelType: v.combustivel, color: v.cor, bodyType: v.carroceria, numberOfDoors: v.portas, vehicleEngine: v.motor ? { '@type': 'EngineSpecification', name: v.motor } : undefined, itemCondition: 'https://schema.org/UsedCondition', sku: v.ref, offers: { '@type': 'Offer', price: v.preco, priceCurrency: 'BRL', url: abs(p), availability: vend ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', seller: { '@type': 'AutoDealer', name: 'Borsoi Veículos' } } };
  const crumbLd = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Estoque', item: abs('') }, { '@type': 'ListItem', position: 2, name: v.marca, item: abs('carros/' + slug(v.marca) + '/') }, { '@type': 'ListItem', position: 3, name: `${titulo(v)} ${anos(v)}`, item: abs(p) }] };
  const body = `<section class="band"><div class="wrap"><nav class="crumbs" aria-label="Navegação"><a href="${url('')}">Estoque</a> › <a href="${url('carros/' + slug(v.marca) + '/')}">${esc(v.marca)}</a> › ${esc(v.modelo)}</nav><div class="vdp"><div>
<div class="gal" id="gal" tabindex="0" aria-label="Galeria de fotos">${Array.from({ length: n }, (_, i) => `<div>${foto(v, i, { eager: i === 0 })}</div>`).join('')}</div>
<div class="galnav"><button class="btn ghost sm" id="gp" aria-label="Foto anterior">‹</button><div class="thumbs">${n > 1 ? Array.from({ length: n }, (_, i) => `<button data-i="${i}" aria-label="Foto ${i + 1}">${foto(v, i, { thumb: true })}</button>`).join('') : '<span class="note">Fotos em breve</span>'}</div><button class="btn ghost sm" id="gn" aria-label="Próxima foto">›</button></div>
<div class="box" style="margin-top:20px"><h2 style="font-size:22px;margin-bottom:14px">Ficha técnica</h2><div class="ficha">${fic.map(([a, b]) => `<div><small>${a}</small><b>${esc(b)}</b></div>`).join('')}</div>
${(v.opcionais || []).length ? `<h3 style="margin:20px 0 8px">Opcionais</h3><ul class="opc">${v.opcionais.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
${v.descricao ? `<h3 style="margin:20px 0 8px">Sobre este carro</h3><p style="white-space:pre-line;margin:0">${esc(v.descricao)}</p>` : ''}</div></div>
<div class="aside"><div class="box"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${vend ? '<span class="pill gray">Vendido</span>' : v.status === 'reservado' ? '<span class="pill warn">Reservado</span>' : ''}${!vend && v.precoAnterior > v.preco ? '<span class="pill red">Baixou o preço</span>' : ''}</div>
<h1 style="font-size:clamp(28px,3.4vw,38px)">${esc(titulo(v))}</h1><div class="note" style="font-size:15px;margin:6px 0 14px">${esc(v.versao)} · ${esc(anos(v))} · ${esc(kmf(v.km))}</div>
${!vend && v.precoAnterior > v.preco ? `<span class="old">${brl(v.precoAnterior)}</span>` : ''}<div class="price" style="font-size:36px">${brl(v.preco)}</div>
${vend ? '<p>Este carro já foi vendido. Veja opções parecidas abaixo.</p>' : `<div style="display:grid;gap:8px;margin-top:16px">${link ? `<a class="btn wa" href="${link}" target="_blank" rel="noopener" data-ev="whatsapp">Chamar no WhatsApp</a>` : ''}<a class="btn ghost" href="#simular">Simular financiamento</a></div>`}</div>
${vend ? '' : `<div class="box sim" id="simular" data-preco="${v.preco}" data-carro="${esc(`${titulo(v)} ${v.versao || ''} ${anos(v)} (ref. ${v.ref || v.id})`)}"><h3>Simule sua parcela</h3>
<label class="note">Entrada: <b id="ev"></b><input type="range" id="ent" min="0" max="${v.preco}" step="1000" value="${Math.round(v.preco * .3 / 1000) * 1000}"></label>
<label class="note">Prazo<select id="prz">${[24, 36, 48, 60].map(x => `<option ${x === 48 ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
<div><span class="note">Parcela estimada (simulação)</span><div class="res" id="pv"></div></div>
<form id="lf" class="sim"><div class="row2"><input id="ln" required placeholder="Seu nome" autocomplete="name" aria-label="Nome"><input id="lc" placeholder="Sua cidade" autocomplete="address-level2" aria-label="Cidade"></div><button class="btn dark">Enviar simulação no WhatsApp</button><p class="aviso-priv">Seus dados vão só na mensagem do WhatsApp; o site não guarda nada. <a href="${url('privacidade/')}">Política de privacidade</a></p></form>
<p class="note sim-aviso" style="margin:0"><b>Isto é só uma simulação, não uma proposta.</b> Usamos taxas de ${pct(TAXA)} a ${pct(TAXA_MAX)} ao mês, perto da média de mercado do Banco Central. A parcela real depende da análise de crédito do banco e do seu perfil, pode incluir IOF, tarifa de cadastro e seguro, e pode ficar bem diferente.</p></div>`}</div></div>
${sim.length ? `<h2 style="margin:36px 0 16px">Carros parecidos</h2><div class="grid">${sim.map(c => card(c)).join('')}</div>` : ''}</div></section>${lojasSec()}`;
  const mbar = !vend && link ? `<div class="mbar"><div style="flex:1"><div class="price" style="font-size:20px">${brl(v.preco)}</div><div class="note">${esc(titulo(v))} ${esc(anos(v))}</div></div><a class="btn wa" href="${link}" target="_blank" rel="noopener" data-ev="whatsapp">WhatsApp</a></div>` : '';
  return page({ title, desc, path: p, body, ld: [ld, crumbLd], og: (v.fotos || [])[0] ? v.fotos[0] + '.webp' : 'assets/og.jpg', bodyClass: mbar ? 'has-mbar' : '', mbar });
}

function financiamento() {
  const body = `<section class="band"><div class="wrap" style="max-width:640px"><h1>Financie seu seminovo</h1><p>Escolha um carro no estoque e simule a parcela na página dele, ou mande seus dados e um consultor monta a proposta com você pelo WhatsApp.</p>
<form id="ff" class="box sim"><input id="fn" required placeholder="Seu nome" aria-label="Nome"><input id="fc" placeholder="Carro que procura (opcional)" aria-label="Carro que procura"><input id="fe" placeholder="Valor de entrada (opcional)" inputmode="numeric" aria-label="Entrada"><button class="btn wa">Enviar no WhatsApp</button><p class="aviso-priv">Seus dados vão só na mensagem do WhatsApp; o site não guarda nada. <a href="${url('privacidade/')}">Política de privacidade</a></p></form></div></section>${lojasSec()}`;
  return page({ title: 'Financiamento de seminovos | Borsoi Veículos', desc: 'Simule o financiamento do seu seminovo na Borsoi Veículos e receba a proposta pelo WhatsApp.', path: 'financiamento/', body, ld: [dealerLd] });
}

function privacidade() {
  const ctrl = [cfg.razaoSocial, cfg.cnpj ? 'CNPJ ' + cfg.cnpj : ''].filter(Boolean).join(', ') || 'Borsoi Veículos';
  const end = lojas[0] ? lojaTxt(lojas[0]) : '';
  const contato = waNum ? `<a href="${wa('Olá! Quero falar sobre meus dados pessoais (LGPD).')}" target="_blank" rel="noopener">WhatsApp ${esc(cfg.telefoneExibicao || '')}</a>` : 'nossas lojas';
  const body = `<section class="band"><div class="wrap texto-legal" style="max-width:760px"><h1>Política de privacidade</h1><p><em>Atualizada em 08/12/2026.</em></p>
<p>Esta página explica, de forma simples, como o site da Borsoi Veículos trata dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
<h2>Quem é o responsável</h2><p>${esc(ctrl)}${end ? ', ' + esc(end) : ''}, que opera a marca Borsoi Veículos.</p>
<h2>Quais dados o site coleta</h2><ul><li>O site <strong>não tem cadastro, login nem banco de dados de clientes</strong>.</li><li>Quando você preenche uma simulação, um pedido de financiamento ou a busca e toca em enviar, o site apenas monta uma mensagem e abre o seu WhatsApp. Nome, cidade, carro de interesse e valor de entrada só chegam até nós se você mesmo enviar essa mensagem.</li><li>O site guarda no seu próprio navegador apenas uma preferência técnica (se você pausou o carrossel de banners). Isso não identifica você e não é enviado a ninguém.</li><li>Não usamos cookies de publicidade nem ferramentas de rastreamento neste site.</li></ul>
<h2>Para que usamos</h2><p>Os dados que você nos manda pelo WhatsApp servem para responder seu contato, enviar propostas, simular financiamento e agendar visitas ou avaliação do seu carro. A base legal é o seu pedido (procedimentos preliminares a um contrato) e, quando for o caso, o nosso legítimo interesse em dar retorno ao atendimento.</p>
<h2>Com quem compartilhamos</h2><ul><li><strong>WhatsApp (Meta)</strong>, por onde a conversa acontece.</li><li><strong>Bancos e financeiras</strong>, somente quando você pede uma proposta de financiamento e autoriza a análise.</li><li><strong>Google Maps e Instagram</strong>, apenas se você clicar nos links dessas plataformas. Ao abrir esses serviços valem as políticas deles.</li></ul><p>Não vendemos dados pessoais.</p>
<h2>Por quanto tempo guardamos</h2><p>As conversas ficam guardadas enquanto houver atendimento ou negociação e pelo prazo exigido por lei para vendas e contratos. Você pode pedir a exclusão a qualquer momento, salvo quando a lei nos obrigar a manter.</p>
<h2>Seus direitos</h2><p>Você pode pedir para confirmar se tratamos seus dados, acessar, corrigir, apagar, saber com quem compartilhamos e revogar o consentimento. Basta falar com a gente pelo ${contato}. Você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).</p>
<h2>Avaliações e fotos</h2><p>As avaliações exibidas são públicas no Google e mostramos apenas o nome como aparece lá. As fotos de clientes vêm do nosso Instagram. Se você aparece em alguma e quer que ela seja retirada, é só pedir pelo mesmo contato.</p>
<h2>Segurança</h2><p>O site é servido apenas por conexão segura (HTTPS). A área de gestão do estoque é restrita à equipe e não aparece em buscadores.</p></div></section>`;
  return page({ title: 'Política de privacidade | Borsoi Veículos', desc: 'Como a Borsoi Veículos trata dados pessoais no site, conforme a LGPD.', path: 'privacidade/', body });
}

// ---------- escrita ----------
rmSync(OUT, { recursive: true, force: true });
const w = (p, html) => { mkdirSync(join(OUT, p), { recursive: true }); writeFileSync(join(OUT, p, 'index.html'), html); };
w('', listing(pub, { capa: true, h1: 'Seminovos Borsoi Veículos', intro: pub.length ? `${pub.length} carros em estoque com ficha completa e simulação de parcela. Fale com um consultor no WhatsApp em um toque.` : 'Carros seminovos com procedência em Imperatriz e Açailândia. Atendimento rápido pelo WhatsApp.', path: '', title: 'Borsoi Veículos | Carros seminovos com procedência', desc: pub.length ? `Estoque de carros seminovos da Borsoi Veículos: ${pub.length} veículos com fotos, ficha técnica e simulação de financiamento. Atendimento pelo WhatsApp.` : 'Borsoi Veículos: carros seminovos com procedência em Imperatriz e Açailândia (MA). Atendimento pelo WhatsApp.' }));
const marcas = [...new Set(pub.map(v => v.marca))];
for (const m of marcas) { const l = pub.filter(v => v.marca === m); w('carros/' + slug(m), listing(l, { h1: `${m} seminovos`, intro: `${l.length} ${m} em estoque na Borsoi Veículos, com ficha completa, fotos e simulação de parcela.`, path: 'carros/' + slug(m) + '/', title: `${m} seminovos à venda | Borsoi Veículos`, desc: `${l.length} carros ${m} seminovos à venda na Borsoi Veículos. Veja fotos, preços e simule o financiamento.`, crumbs: `<div class="note" style="color:#aaa;margin-bottom:8px"><a href="${url('')}" style="color:#fff">Estoque</a> › ${esc(m)}</div>` })); }
for (const v of paged) w('carros/' + vslug(v), vdp(v));
w('financiamento', financiamento());
w('privacidade', privacidade());
writeFileSync(join(OUT, '404.html'), page({ title: 'Página não encontrada | Borsoi Veículos', desc: 'Página não encontrada.', path: '404.html', noindex: true, body: `<section class="band"><div class="wrap empty"><h2>Este carro não está mais no site</h2><p>Ele pode ter sido vendido. <a href="${url('')}">Veja o estoque atualizado</a>.</p></div></section>` }));
cpSync('assets', join(OUT, 'assets'), { recursive: true });
if (existsSync('fotos')) cpSync('fotos', join(OUT, 'fotos'), { recursive: true });
cpSync('admin', join(OUT, 'admin'), { recursive: true });
writeFileSync(join(OUT, 'admin', 'index.html'), readFileSync('admin/index.html', 'utf8').replace(/(src|href)="(config\.js|admin\.js|\.\.\/assets\/[\w.-]+\.css)"/g, `$1="$2?v=${VER}"`));
writeFileSync(join(OUT, 'admin', 'config.js'), `window.BV_ADMIN=${JSON.stringify({ repo: REPO, branch: 'main', base: BASE, auth: cfg.painelLogin && cfg.painelLogin.url ? { url: cfg.painelLogin.url, key: cfg.painelLogin.key } : null })};`);
const urls = ['', 'financiamento/', 'privacidade/', ...marcas.map(m => 'carros/' + slug(m) + '/'), ...pub.map(v => 'carros/' + vslug(v) + '/')];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${abs(u)}</loc></url>`).join('')}</urlset>`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nDisallow: ${BASE}admin/\nSitemap: ${abs('sitemap.xml')}\n`);
writeFileSync(join(OUT, 'feed-meta.csv'), ['vehicle_id,title,description,make,model,year,mileage.value,mileage.unit,price,url,image[0].url,state_of_vehicle,body_style,transmission,fuel_type,exterior_color,availability', ...pub.map(v => [v.ref || v.id, `${titulo(v)} ${v.versao || ''}`, `${titulo(v)} ${v.versao || ''} ${anos(v)}`, v.marca, v.modelo, v.anoMod, v.km, 'KM', `${v.preco} BRL`, abs('carros/' + vslug(v) + '/'), (v.fotos || [])[0] ? abs(v.fotos[0] + '.webp') : abs('assets/og.jpg'), 'USED', v.carroceria, v.cambio, v.combustivel, v.cor, v.status === 'reservado' ? 'PENDING' : 'AVAILABLE'].map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','))].join('\n'));
console.log(`OK: ${paged.length} páginas de veículo, ${marcas.length} páginas de marca, base ${BASE}`);
