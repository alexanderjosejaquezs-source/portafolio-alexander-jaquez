/* ==========================
  assets/app.js — Filtros, Lightbox, Agrupación mensual y Gantt dinámico (sin librerías externas)
============================= */
(function(){
  // Año mostrado
  document.querySelectorAll('#anio').forEach(n=> n.textContent = '2025–2026');

  // Aparición suave
  const onReveal = () => {
    document.querySelectorAll('.reveal:not(.revealed), .event:not(.revealed), .evidence:not(.revealed)')
      .forEach(el=>{ const r = el.getBoundingClientRect(); if (r.top < innerHeight - 60) el.classList.add('revealed'); });
  };
  addEventListener('scroll', onReveal, {passive:true});
  addEventListener('load', onReveal);

  // Lightbox (imágenes) + PDFs
  const lightbox = document.getElementById('lightbox');
  if (lightbox){
    const img = document.getElementById('lightboxImg');
    const cap = document.getElementById('lightboxCap');
    const close = lightbox.querySelector('.close');
    const open = (src, caption) => { img.src = src; cap.textContent = caption || ''; lightbox.style.display = 'flex'; lightbox.setAttribute('aria-hidden','false'); document.body.style.overflow = 'hidden'; };
    const hide = () => { lightbox.style.display = 'none'; lightbox.setAttribute('aria-hidden','true'); document.body.style.overflow = ''; img.src = ''; };
    close.addEventListener('click', hide);
    lightbox.addEventListener('click', e=>{ if (e.target===lightbox) hide(); });
    document.addEventListener('keydown', e=>{ if (e.key==='Escape') hide(); });
    document.querySelectorAll('.carousel, .gallery').forEach(gal=>{
      gal.addEventListener('click', e=>{
        const fig = e.target.closest('.evidence'); if (!fig) return;
        const type = fig.getAttribute('data-type');
        const caption = fig.querySelector('figcaption')?.textContent || '';
        if (type==='img') open(fig.querySelector('img').getAttribute('src'), caption);
        else if (type==='pdf'){ const link = fig.getAttribute('data-link'); if (link) window.open(link, '_blank', 'noopener'); }
      });
    });
  }

  // Carruseles de evidencias (autoplay eficiente)
  const carousels = document.querySelectorAll('.carousel');
  carousels.forEach(section =>{
    const track = section.querySelector('.track');
    const slides = section.querySelectorAll('.slide');
    const prev = section.querySelector('.nav.prev');
    const next = section.querySelector('.nav.next');
    const interval = parseInt(section.getAttribute('data-interval')||'4000',10);
    let idx = 0, timer = null;
    const update = ()=>{ if (!slides.length) return; track.style.transform = `translateX(${-idx*(slides[0].offsetWidth+12)}px)`; };
    const go = i=>{ idx = (i+slides.length)%slides.length; update(); };
    const start = ()=>{ stop(); timer = setInterval(()=> go(idx+1), interval); };
    const stop = ()=>{ if (timer) clearInterval(timer); timer=null; };
    if (next) next.addEventListener('click', ()=> go(idx+1));
    if (prev) prev.addEventListener('click', ()=> go(idx-1));
    section.addEventListener('mouseenter', stop);
    section.addEventListener('mouseleave', start);
    update(); if (section.getAttribute('data-autoplay')==='true') start();
    addEventListener('resize', update);
  });

  // ---------- Cronograma: datos (HTML fallback + JSON opcional) ----------
  const timeline = document.getElementById('timeline');
  const monthList = document.getElementById('lista-mensual');
  const ganttDiv = document.getElementById('gantt');

  function readEventsFromHTML(){
    if (!timeline) return [];
    return Array.from(timeline.querySelectorAll('.event')).map((ev,i)=>({
      id: i+1,
      title: ev.querySelector('h3')?.textContent.trim() || 'Actividad',
      desc: ev.querySelector('.desc')?.textContent.trim() || '',
      dz: ev.getAttribute('data-dz') || 'A',
      state: ev.classList.contains('done') ? 'done' : ev.classList.contains('progress') ? 'progress' : 'planned',
      start: ev.getAttribute('data-start'),
      end: ev.getAttribute('data-end') || ev.getAttribute('data-start')
    }));
  }

  async function readEvents(){
    try{ const r = await fetch('assets/cronograma.json', {cache:'no-store'}); if (r.ok)
      { const json = await r.json(); if (Array.isArray(json) && json.length) return json; } }catch(e){}
    return readEventsFromHTML();
  }

  // Filtros
  function setupFilters(events){
    const checksDz = Array.from(document.querySelectorAll('.filter-dz'));
    const checksState = Array.from(document.querySelectorAll('.filter-state'));
    const apply = () => {
      const dzOn = new Set(checksDz.filter(c=>c.checked).map(c=>c.value));
      const stOn = new Set(checksState.filter(c=>c.checked).map(c=>c.value));
      const filtered = events.filter(e=> dzOn.has(e.dz) && stOn.has(e.state));
      renderMonthList(filtered);
      renderGantt(filtered);
    };
    checksDz.concat(checksState).forEach(c=> c.addEventListener('change', apply));
    apply();
  }

  // Agrupar por mes
  const ym = date => { const d = new Date(date+'T00:00:00'); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; };
  const monthName = d => d.toLocaleString('es-DO',{month:'long', year:'numeric'});
  function renderMonthList(events){
    if (!monthList) return;
    const groups = {};
    events.forEach(e=>{ const key = ym(e.start); (groups[key] ||= []).push(e); });
    const months = Object.keys(groups).sort();
    const frag = document.createDocumentFragment();
    months.forEach(key=>{
      const d = new Date(key+'-01T00:00:00');
      const wrap = document.createElement('div'); wrap.className='month-group';
      const h = document.createElement('h4'); h.className='month-title techno'; h.textContent = monthName(d).replace(/^./, s=>s.toUpperCase());
      const ul = document.createElement('ul'); ul.className='timeline';
      groups[key].forEach(e=>{
        const li = document.createElement('li'); li.className=`event ${e.state}`; li.setAttribute('data-dz', e.dz);
        li.innerHTML = `
          <div class="event-badge">${e.dz}</div>
          <div class="event-body">
            <h3>${e.title}</h3>
            <p><strong>Fecha:</strong> ${e.start}${e.end && e.end!==e.start?` al ${e.end}`:''}</p>
            ${e.desc?`<p class="desc">${e.desc}</p>`:''}
          </div>`;
        ul.appendChild(li);
      });
      wrap.appendChild(h); wrap.appendChild(ul); frag.appendChild(wrap);
    });
    monthList.innerHTML = '';
    const header = document.createElement('h3'); header.className='muted tiny'; header.textContent = 'Vista mensual';
    monthList.appendChild(header);
    monthList.appendChild(frag);
  }

  // Gantt (SVG)
  function renderGantt(events){
    if (!ganttDiv) return; ganttDiv.innerHTML = '';
    if (!events.length){ ganttDiv.textContent = 'No hay actividades para mostrar.'; return; }
    const toDate = s => new Date(s+'T00:00:00');
    const minStart = new Date(Math.min(...events.map(e=> toDate(e.start))));
    const maxEnd = new Date(Math.max(...events.map(e=> toDate(e.end))));
    const padStart = new Date(minStart); padStart.setDate(padStart.getDate()-3);
    const padEnd = new Date(maxEnd); padEnd.setDate(padEnd.getDate()+3);
    const rowH = 34, pad = 48, w = Math.max(860, innerWidth*0.9), h = pad*0.6 + rowH*events.length + 40;
    const t0 = padStart.getTime(), t1 = padEnd.getTime();
    const x = t => pad + (w - pad*1.5) * ((t - t0)/(t1 - t0));
    const svgns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(svgns,'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const grid = document.createElementNS(svgns,'g'); grid.setAttribute('class','grid');
    const months = []; const mStart = new Date(padStart.getFullYear(), padStart.getMonth(), 1);
    for (let d = new Date(mStart); d <= padEnd; d.setMonth(d.getMonth()+1)) months.push(new Date(d));
    months.forEach(m=>{ const xM = x(new Date(m.getFullYear(), m.getMonth(), 1).getTime());
      const line = document.createElementNS(svgns,'line'); line.setAttribute('x1', xM); line.setAttribute('y1', 0); line.setAttribute('x2', xM); line.setAttribute('y2', h); grid.appendChild(line);
      const label = document.createElementNS(svgns,'text'); label.setAttribute('class','axis'); label.setAttribute('x', xM + 6); label.setAttribute('y', 16); label.textContent = m.toLocaleString('es-DO',{month:'short', year:'2-digit'}); grid.appendChild(label);
    });
    svg.appendChild(grid);
    events.sort((a,b)=> new Date(a.start)-new Date(b.start));
    events.forEach((e,i)=>{ const y = 28 + i*rowH; const x0 = x(toDate(e.start).getTime()); const x1 = x(toDate(e.end).getTime());
      const bar = document.createElementNS(svgns,'rect'); bar.setAttribute('class',`bar ${e.state}`); bar.setAttribute('x', x0); bar.setAttribute('y', y); bar.setAttribute('width', Math.max(8, x1 - x0)); bar.setAttribute('height', 18); svg.appendChild(bar);
      const txt = document.createElementNS(svgns,'text'); txt.setAttribute('class','bar-label'); txt.setAttribute('x', x0 + 6); txt.setAttribute('y', y + 13); txt.textContent = `${e.dz} · ${e.title}`; svg.appendChild(txt);
    });
    ganttDiv.appendChild(svg);
  }

  // === EFECTO MATRIX === //
/*const canvas = document.createElement('canvas');
canvas.id = 'bg-grid';
document.body.prepend(canvas);

const ctx = canvas.getContext('2d');
canvas.style.position = 'fixed';
canvas.style.top = '0';
canvas.style.left = '0';
canvas.style.width = '100%';
canvas.style.height = '100%';
canvas.style.zIndex = '-1';
canvas.style.background = 'black';
canvas.style.pointerEvents = 'none';

let w = window.innerWidth;
let h = window.innerHeight;
canvas.width = w;
canvas.height = h;

let letters = Array(256).join(1).split('');
function drawMatrix() {
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0F0'; // Verde Matrix
  ctx.font = '15pt monospace';
  letters.map((y_pos, index) => {
    const text = String.fromCharCode(1000 + Math.random() * 33);
    const x_pos = index * 15;
    ctx.fillText(text, x_pos, y_pos);
    letters[index] = y_pos > 758 + Math.random() * 1e4 ? 0 : y_pos + 15;
  });
}
setInterval(drawMatrix, 50);

window.addEventListener('resize', () => {
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = w;
  canvas.height = h;
});*/
// === EFECTO MALLA DIGITAL EN CANVAS === //
const gridCanvas = document.createElement('canvas');
gridCanvas.id = 'grid-bg';
document.body.prepend(gridCanvas);

const gtx = gridCanvas.getContext('2d');
gridCanvas.style.position = 'fixed';
gridCanvas.style.top = '0';
gridCanvas.style.left = '0';
gridCanvas.style.width = '100%';
gridCanvas.style.height = '100%';
gridCanvas.style.zIndex = '-1';
gridCanvas.style.background = 'radial-gradient(circle at center, #001d1d, #000)';
gridCanvas.style.pointerEvents = 'none';

let gw = window.innerWidth;
let gh = window.innerHeight;
gridCanvas.width = gw;
gridCanvas.height = gh;

let t = 0;
function drawGrid() {
  gtx.clearRect(0, 0, gw, gh);
  gtx.strokeStyle = 'rgba(0, 255, 136, 0.25)';
  gtx.lineWidth = 0.5;
  
  // Cuadrícula principal
  const spacing = 40;
  for (let x = 0; x < gw; x += spacing) {
    gtx.beginPath();
    gtx.moveTo(x + Math.sin(t/40 + x/100)*4, 0);
    gtx.lineTo(x + Math.sin(t/40 + x/100)*4, gh);
    gtx.stroke();
  }
  gtx.strokeStyle = 'rgba(0, 123, 255, 0.2)';
  for (let y = 0; y < gh; y += spacing) {
    gtx.beginPath();
    gtx.moveTo(0, y + Math.cos(t/50 + y/120)*4);
    gtx.lineTo(gw, y + Math.cos(t/50 + y/120)*4);
    gtx.stroke();
  }

  // Puntos de luz
  for (let i = 0; i < 60; i++) {
    const x = (i * 60 + (t * 2)) % gw;
    const y = (Math.sin(i + t/30) * 100 + gh/2) % gh;
    gtx.fillStyle = `rgba(0, 255, 136, ${Math.sin(t/15 + i)*0.3 + 0.5})`;
    gtx.fillRect(x, y, 2, 2);
  }

  t += 1;
  requestAnimationFrame(drawGrid);
}
drawGrid();

window.addEventListener('resize', () => {
  gw = window.innerWidth;
  gh = window.innerHeight;
  gridCanvas.width = gw;
  gridCanvas.height = gh;
});

  // Cargar y renderizar
  readEvents().then(events=>{
    const norm = s => (s||'').slice(0,10);
    events = events.map(e=> ({...e, start: norm(e.start), end: norm(e.end||e.start)}));
    setupFilters(events);
  });
})();