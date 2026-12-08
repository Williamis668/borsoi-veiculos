{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const BV = window.BV || {};
const brl = n => 'R$ ' + Math.round(n || 0).toLocaleString('pt-BR');
const pmt = (pv, n, i = BV.taxa || 0.0189) => pv <= 0 ? 0 : pv * i / (1 - Math.pow(1 + i, -n));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const wa = t => BV.wa ? `https://wa.me/${BV.wa}?text=${encodeURIComponent(t)}` : '';
// eventos para GA4 / Meta Pixel quando forem instalados
const track = (ev, data = {}) => { try { window.gtag && gtag('event', ev, data); window.fbq && fbq('track', 'Contact', data); (window.dataLayer = window.dataLayer || []).push({ event: ev, ...data }) } catch (e) {} };
document.addEventListener('click', e => { const a = e.target.closest('a[href*="wa.me"]'); if (a) track('whatsapp_click', { page: location.pathname }) });

// ---- filtros da listagem ----
const grid = $('#grid');
if (grid && $('.filters')) {
  if (matchMedia('(max-width:900px)').matches && $('#fw')) $('#fw').open = false;
  const F = {}, cards = $$('#grid .card');
  const q0 = new URLSearchParams(location.search).get('q') || '';
  if (q0) $('#sq').value = q0;
  const draw = () => {
    const q = norm($('#sq').value).replace(/^-|-$/g, '');
    let n = 0;
    for (const c of cards) {
      const d = c.dataset;
      const ok = (!q || d.q.includes(q)) && (!F.marca || d.marca === F.marca) && (!F.preco || +d.preco <= +F.preco) && (!F.ano || +d.ano >= +F.ano) && (!F.km || +d.km <= +F.km) && (!F.cambio || d.cambio === F.cambio) && (!F.comb || d.comb === F.comb) && (!F.carr || d.carr === F.carr);
      c.classList.toggle('hide', !ok); if (ok) n++;
    }
    const o = $('#ord').value, k = o.replace('-', ''), dir = o.startsWith('-') || o === 't' ? -1 : 1;
    cards.sort((a, b) => (+a.dataset[k] - +b.dataset[k]) * dir).forEach(c => grid.appendChild(c));
    $('#cnt').textContent = `${n} ${n === 1 ? 'carro encontrado' : 'carros encontrados'}`;
    $('#vazio').classList.toggle('hide', n > 0);
  };
  $$('[data-f]').forEach(s => s.onchange = () => { F[s.dataset.f] = s.value; draw() });
  $('#ord').onchange = draw;
  $('#sq').oninput = draw;
  $('#sf').onsubmit = e => { e.preventDefault(); draw(); $('#estoque').scrollIntoView({ behavior: 'smooth' }) };
  $('#limpar').onclick = () => { $$('[data-f]').forEach(s => { s.value = ''; F[s.dataset.f] = '' }); $('#sq').value = ''; draw() };
  if (q0) draw();
  const qp = $('#qp'), fp = $('[data-f="preco"]');
  if (qp && fp) qp.onchange = () => { fp.value = qp.value; F.preco = qp.value; draw() };
}
// capa sem estoque: busca vira pedido no WhatsApp
const qb = $('#qb');
if (qb) qb.onsubmit = e => {
  e.preventDefault();
  const m = $('#qm').value.trim(), p = $('#qp'), faixa = p.value ? p.options[p.selectedIndex].text.toLowerCase() : '';
  const t = `Olá! Vim pelo site da Borsoi Veículos. Procuro ${m || 'um carro'}${faixa ? ' ' + faixa : ''}. Podem me avisar quando tiver?`;
  track('whatsapp_click', { page: location.pathname, origem: 'capa' });
  window.open(wa(t), '_blank', 'noopener');
};

// ---- galeria ----
const g = $('#gal');
if (g) {
  const n = g.children.length, th = $$('.thumbs button'); let i = 0;
  const mark = j => th.forEach((b, k) => b.classList.toggle('on', k === j));
  const go = j => { i = (j + n) % n; g.scrollTo({ left: g.clientWidth * i, behavior: 'smooth' }); mark(i) };
  mark(0);
  $('#gp').onclick = () => go(i - 1); $('#gn').onclick = () => go(i + 1);
  th.forEach(b => b.onclick = () => go(+b.dataset.i));
  g.onkeydown = e => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1) };
  g.onscroll = () => { const j = Math.round(g.scrollLeft / g.clientWidth); if (j !== i) { i = j; mark(j) } };
}

// ---- simulador ----
const sim = $('#simular');
if (sim && $('#ent')) {
  const preco = +sim.dataset.preco;
  const upd = () => { const e = +$('#ent').value, p = +$('#prz').value; $('#ev').textContent = brl(e); $('#pv').textContent = `${p}x de ${brl(pmt(preco - e, p))}` };
  $('#ent').oninput = upd; $('#prz').onchange = upd; upd();
  $('#lf').onsubmit = e => {
    e.preventDefault();
    const ent = +$('#ent').value, p = +$('#prz').value;
    const t = `Olá! Sou ${$('#ln').value.trim()}${$('#lc').value.trim() ? ' de ' + $('#lc').value.trim() : ''}. Simulei no site o ${sim.dataset.carro}: entrada de ${brl(ent)} em ${p}x de ${brl(pmt(preco - ent, p))}. Pode me passar uma proposta?`;
    track('simulacao_enviada', { valor: preco });
    const u = wa(t); if (u) location.href = u;
  };
}

// ---- financiamento ----
const ff = $('#ff');
if (ff) ff.onsubmit = e => {
  e.preventDefault();
  const t = `Olá! Sou ${$('#fn').value.trim()} e quero financiar um seminovo.${$('#fc').value.trim() ? ' Procuro: ' + $('#fc').value.trim() + '.' : ''}${$('#fe').value.trim() ? ' Entrada: ' + $('#fe').value.trim() + '.' : ''}`;
  track('financiamento_enviado'); const u = wa(t); if (u) location.href = u;
};
}
