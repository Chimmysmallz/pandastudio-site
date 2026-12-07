/* Beliyona Studio mobile: the app (screens, editing, preview, recording, download). */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const C = window.CHARS, E = window.BSE, A = window.BSA, ACC = window.BSAcct;
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms || 8); } catch(e){} };
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2600); }

/* ---------- projects (saved on this phone) ---------- */
const KEY = 'bs_projects_v1';
let store = {}; try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ store = {}; }
let P = null, sel = 0, tab = 'edit';
const DEFAULTS = {format:'9:16', theme:'sunset', font:'playful', charStyle:'clay', charOn:true, look:{}, transition:'mix', camera:true, captions:true, music:'upbeat', musicVol:0.6, sfx:true};
function uid(){ return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
let saveT = 0;
function save(){ if(!P) return; P.updated = Date.now(); store[P.id] = P; clearTimeout(saveT); saveT = setTimeout(() => {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch(e){ toast('Your phone storage is full. Delete an old draft or a voice recording.'); } }, 300); }
function changed(opts){ save(); thumbsDirty = true; if(!(opts && opts.keepTime)) loopStart = performance.now(); if(opts && opts.strip) renderStrip(); }
function fromTemplate(t){
  const p = Object.assign({}, DEFAULTS, JSON.parse(JSON.stringify(t.project)));
  p.look = Object.assign({}, t.project.look || {}); p.id = uid(); p.name = t.name; p.created = Date.now(); return p;
}

/* ---------- fonts ---------- */
let fontsReady = false;
Promise.all([new FontFace('BSDisplay','url(fonts/LilitaOne-Regular.ttf)').load(), new FontFace('BSBody','url(fonts/Fredoka.ttf)',{weight:'300 700'}).load()])
  .then(f => { f.forEach(x => document.fonts.add(x)); fontsReady = true; thumbsDirty = true; tplDirty = true; }).catch(() => { fontsReady = true; });

/* ---------- screens ---------- */
function show(id){ document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); $('dlbar').classList.toggle('on', id === 'editor'); $('backBtn').hidden = id !== 'editor'; window.scrollTo(0,0); if(id === 'home'){ stopAll(); renderHome(); } }
function openProject(p){ P = p; sel = 0; stopAll(); show('editor'); sizeStage(); renderStrip(); renderPanel(); loopStart = performance.now(); try { history.pushState({ed:1}, ''); } catch(e){} }
window.addEventListener('popstate', () => { if($('editor').classList.contains('on')) show('home'); });

/* ---------- home ---------- */
let tplDirty = true;
function renderHome(){
  const g = $('tplGrid');
  if(!g.children.length){ BST.forEach(t => { const b = document.createElement('button'); b.className = 'tcard'; b.innerHTML = `<canvas width="270" height="360"></canvas><span class="emo">${t.emoji}</span><div class="meta"><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></div>`;
    b.onclick = () => { buzz(); openProject(fromTemplate(t)); save(); toast('Tap anything in the video to change it'); }; b._tpl = t; g.appendChild(b); }); }
  const d = $('drafts'), list = Object.values(store).sort((a,b) => (b.updated||0) - (a.updated||0));
  d.innerHTML = list.length ? '' : '<div class="empty">Your videos will show here. Nothing to save: they keep on this phone automatically.</div>';
  list.slice(0, 20).forEach(p => { const r = document.createElement('div'); r.className = 'draft';
    r.innerHTML = `<b>${esc(p.name || 'My video')}</b><small>${E.FORMATS[p.format] ? E.FORMATS[p.format].short : ''} · ${p.scenes.length} scenes</small><button class="btn sm">Open</button><button class="x" aria-label="Delete">🗑</button>`;
    r.querySelector('.btn').onclick = () => openProject(p);
    r.querySelector('.x').onclick = () => { if(confirm('Delete "' + (p.name || 'My video') + '"?')){ delete store[p.id]; try { localStorage.setItem(KEY, JSON.stringify(store)); } catch(e){} renderHome(); } };
    d.appendChild(r); });
}
/* animated template thumbnails */
function drawTemplateThumbs(now){
  const cards = $('tplGrid').children; if(!$('home').classList.contains('on')) return;
  for(let k = 0; k < cards.length; k++){
    const b = cards[k], cv = b.querySelector('canvas'), t = b._tpl; if(!t) continue;
    const r = cv.getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight) continue;
    if(!b._p){ b._p = Object.assign({}, DEFAULTS, JSON.parse(JSON.stringify(t.project)), {format:'4:5'}); b._p.look = t.project.look; }
    const p = b._p, tl = E.timeline(p), T = ((now/1000 + k*1.7) % tl.total);
    const g = cv.getContext('2d'); const q = cv.width/1080; g.save(); E.render(g, p, T, {q}); g.restore();
  }
}

/* ---------- stage (preview) ---------- */
const cv = () => $('cv');
let playing = false, playT0 = 0, playAc = null, loopStart = performance.now(), paused = false, pausedT = 0, hits = [], lastScale = 0.5, thumbsDirty = true;
function fmt(){ return E.FORMATS[P.format] || E.FORMATS['9:16']; }
function sizeStage(){
  const F = fmt(), wrap = $('stagewrap'), maxW = Math.min(wrap.clientWidth - 24, 560), maxH = Math.max(260, innerHeight*0.5);
  let w = maxW, h = w*F.h/F.w; if(h > maxH){ h = maxH; w = h*F.w/F.h; }
  const st = $('stage'); st.style.width = Math.round(w) + 'px'; st.style.height = Math.round(h) + 'px';
  const dpr = Math.min(2, devicePixelRatio || 1), px = Math.min(F.w, Math.round(w*dpr), 720);
  lastScale = px/F.w; const c = cv(); c.width = Math.round(F.w*lastScale); c.height = Math.round(F.h*lastScale);
}
window.addEventListener('resize', () => { if(P && $('editor').classList.contains('on')) sizeStage(); });
function curT(){
  const tl = E.timeline(P);
  if(playing && playAc) return clamp(playAc.currentTime - playT0, 0, tl.total);
  const seg = tl.list[sel] || {start:0, dur:1};
  if(paused) return pausedT;
  /* loop the selected scene so edits show at once */
  const lt = ((performance.now() - loopStart)/1000) % (seg.dur + 0.6);
  return seg.start + Math.min(lt, seg.dur - 0.01);
}
function frame(now){
  requestAnimationFrame(frame);
  if($('home').classList.contains('on')){ if(fontsReady) drawTemplateThumbs(now); return; }
  if(!P || exporting) return;
  const T = curT(), tl = E.timeline(P);
  const g = cv().getContext('2d'); g.save();
  E.render(g, P, T, {q:lastScale, watermark:!ACC.status.active, hits, amp: playing ? liveAmp : null}); g.restore();
  if(playing){ const i = E.sceneAt(tl, T); if(i !== sel){ sel = i; markStrip(); } if(T >= tl.total - 0.01) stopPlay(); }
  $('scrub').value = Math.round(T/Math.max(tl.total, 0.01)*1000); $('tc').textContent = T.toFixed(1) + 's / ' + tl.total.toFixed(1) + 's';
  if(thumbsDirty && fontsReady){ thumbsDirty = false; drawThumbs(); }
}
requestAnimationFrame(frame);

/* tap anything to edit it */
function stagePoint(ev){ const r = $('stage').getBoundingClientRect(), F = fmt(); const t = ev.changedTouches ? ev.changedTouches[0] : ev; return {x:(t.clientX - r.left)/r.width*F.w, y:(t.clientY - r.top)/r.height*F.h, cx:t.clientX - r.left, cy:t.clientY - r.top}; }
let touch0 = null;
$('stage').addEventListener('touchstart', e => { const t = e.touches[0]; touch0 = {x:t.clientX, y:t.clientY, at:Date.now()}; }, {passive:true});
$('stage').addEventListener('touchend', e => { if(!touch0) return; const t = e.changedTouches[0], dx = t.clientX - touch0.x, dy = t.clientY - touch0.y;
  if(Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)*1.5){ selectScene(clamp(sel + (dx < 0 ? 1 : -1), 0, P.scenes.length - 1)); buzz(); touch0 = null; e.preventDefault(); return; }
  touch0 = null; }, {passive:false});
$('stage').addEventListener('click', e => {
  if(e.target.closest('.bigplay')) return;
  const p = stagePoint(e), h = hits.slice().reverse().find(h => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h);
  if(!h){ togglePause(); return; }
  buzz(); flashBox(h);
  if(playing) stopPlay();
  if(h.key === 'character'){ setTab('char'); return; }
  setTab('edit'); setTimeout(() => { const f = document.querySelector(`[data-k="${h.key}"]`); if(f){ f.scrollIntoView({block:'center', behavior:'smooth'}); f.focus({preventScroll:true}); if(f.select) try { f.select(); } catch(x){} } }, 60);
});
function flashBox(h){ const st = $('stage'), F = fmt(), r = st.getBoundingClientRect(), d = document.createElement('div'); d.className = 'flash';
  d.style.left = (h.x/F.w*r.width - 4) + 'px'; d.style.top = (h.y/F.h*r.height - 4) + 'px'; d.style.width = (h.w/F.w*r.width + 8) + 'px'; d.style.height = (h.h/F.h*r.height + 8) + 'px'; st.appendChild(d); setTimeout(() => d.remove(), 700); }
function togglePause(){ if(playing){ stopPlay(); return; } paused = !paused; if(paused) pausedT = curT(); else loopStart = performance.now(); $('bigPlay').textContent = '▶'; }
$('scrub').addEventListener('input', () => { if(playing) stopPlay(); const tl = E.timeline(P); paused = true; pausedT = Number($('scrub').value)/1000*tl.total; const i = E.sceneAt(tl, pausedT); if(i !== sel){ sel = i; markStrip(); renderPanel(); } });

/* ---------- playback with sound ---------- */
let ac = null, analyser = null, sources = [];
function audioCtx(){ if(!ac){ ac = new (window.AudioContext || window.webkitAudioContext)(); analyser = ac.createAnalyser(); analyser.fftSize = 512; analyser.connect(ac.destination); } return ac; }
const td = new Uint8Array(512);
let ampS = 0;
function liveAmp(T, i, lt){
  const sc = P.scenes[i];
  if(sc && sc.voice && sc.voice.dur){ analyser.getByteTimeDomainData(td); let s = 0; for(let k = 0; k < td.length; k++){ const v = (td[k]-128)/128; s += v*v; } const rms = Math.sqrt(s/td.length); ampS = ampS*0.5 + clamp(rms*6, 0, 1)*0.5; return ampS; }
  const w = E.speechWindow(sc); if(!w || lt < w.a || lt > w.b) return 0;
  const per = (w.b - w.a)/w.n, ph = ((lt - w.a) % per)/per; return clamp(Math.sin(ph*Math.PI)*(0.55 + 0.35*Math.sin(T*23)), 0, 1);
}
async function startPlay(fromT, dest){
  stopSources(); const a = audioCtx(); await a.resume();
  const tl = E.timeline(P);
  let bed = null; try { bed = await A.getBed(P); } catch(e){ console.warn(e); }
  playT0 = a.currentTime + 0.12 - fromT;
  if(bed){ const s = a.createBufferSource(); s.buffer = bed; s.connect(a.destination); if(dest) s.connect(dest); s.start(playT0 + fromT, fromT); sources.push(s); }
  for(let i = 0; i < P.scenes.length; i++){ const sc = P.scenes[i]; if(!sc.voice || !sc.voice.data) continue;
    try { const buf = await A.decodeVoice(a, sc.voice.data); const at = tl.list[i].start + 0.35; if(at + buf.duration < fromT) continue;
      const s = a.createBufferSource(); s.buffer = buf; s.connect(analyser); if(dest) s.connect(dest); s.start(Math.max(a.currentTime, playT0 + at), Math.max(0, fromT - at)); sources.push(s); } catch(e){} }
  playAc = a; playing = true; paused = false; $('bigPlay').textContent = '❚❚';
}
function stopSources(){ sources.forEach(s => { try { s.stop(); } catch(e){} }); sources = []; }
function stopPlay(){ stopSources(); playing = false; paused = false; loopStart = performance.now(); $('bigPlay').textContent = '▶'; }
function stopAll(){ stopPlay(); stopRec(); }
$('bigPlay').onclick = e => { e.stopPropagation(); buzz(); if(playing){ stopPlay(); return; } startPlay(0); };
$('playBtn').onclick = () => { buzz(); if(playing){ stopPlay(); return; } startPlay(0); };

/* ---------- scene strip ---------- */
const TYPES = {title:['🎬','Title','Big headline'], list:['📋','List / prices','Cards that slide in'], stat:['📈','Big number','Counts up with a ring'], quiz:['❓','Quiz','Countdown and reveal'], quote:['💬','Review / quote','Stars and a quote'], cta:['👉','Call to action','Button, handle, confetti']};
function renderStrip(){
  const s = $('strip'); s.innerHTML = '';
  P.scenes.forEach((sc, i) => { const d = document.createElement('button'); d.className = 'scard' + (i === sel ? ' sel' : ''); d.innerHTML = `<canvas width="148" height="148"></canvas><i class="n">${i+1}</i><span>${TYPES[sc.type] ? TYPES[sc.type][1] : sc.type}</span>`; d.onclick = () => { buzz(); selectScene(i); }; s.appendChild(d); });
  const add = document.createElement('button'); add.className = 'addscene'; add.textContent = '+'; add.setAttribute('aria-label','Add a scene'); add.onclick = addSceneSheet; s.appendChild(add);
  thumbsDirty = true;
}
function markStrip(){ [...$('strip').querySelectorAll('.scard')].forEach((d,i) => d.classList.toggle('sel', i === sel)); const c = $('strip').children[sel]; if(c) c.scrollIntoView({inline:'center', block:'nearest', behavior:'smooth'}); }
function drawThumbs(){
  const tl = E.timeline(P), F = fmt(); const cards = $('strip').querySelectorAll('.scard canvas');
  const tmp = document.createElement('canvas'); tmp.width = Math.round(F.w*0.2); tmp.height = Math.round(F.h*0.2); const tg = tmp.getContext('2d');
  cards.forEach((c, i) => { const seg = tl.list[i]; if(!seg) return; E.render(tg, P, seg.start + Math.min(seg.dur - 0.4, 2.6), {q:0.2, still:true}); tg.setTransform(1,0,0,1,0,0);
    const g = c.getContext('2d'), s = Math.max(c.width/tmp.width, c.height/tmp.height); g.drawImage(tmp, (c.width - tmp.width*s)/2, (c.height - tmp.height*s)/2, tmp.width*s, tmp.height*s); });
}
function selectScene(i){ if(playing) stopPlay(); sel = i; paused = false; loopStart = performance.now(); markStrip(); renderPanel(); }
function addSceneSheet(){
  sheet(`<h3>Add a scene</h3><p>Pick what this part of the video should show.</p><div class="addtypes">${Object.entries(TYPES).map(([k,v]) => `<button data-t="${k}"><span style="font-size:24px">${v[0]}</span><b>${v[1]}</b><small>${v[2]}</small></button>`).join('')}</div>`);
  document.querySelectorAll('.addtypes button').forEach(b => b.onclick = () => {
    const t = b.dataset.t, sc = {title:{type:'title', title:'Your *big* headline', sub:'A short line here', pose:'wave', say:''}, list:{type:'list', title:'Your *list*', items:[{label:'First thing', value:'1000', prefix:'₦'},{label:'Second thing', value:'2000', prefix:'₦'}], pose:'point', say:''},
      stat:{type:'stat', items:[{value:'90', suffix:'%', label:'happy customers'}], pose:'cheer', say:''}, quiz:{type:'quiz', title:'Your question?', options:['Answer A','Answer B','Answer C'], answer:0, pose:'think', say:''},
      quote:{type:'quote', title:'What people *say*', quote:'Write a short review here.', author:'Name, City', stars:5, pose:'present', say:''}, cta:{type:'cta', title:'Ready? *Get started*', button:'Order now', handle:'@yourname', pose:'cheer', say:''}}[t];
    P.scenes.splice(sel + 1, 0, sc); sel = sel + 1; closeSheet(); changed({strip:true}); renderPanel(); markStrip(); buzz(15); toast('Scene added'); });
}

/* ---------- panel tabs ---------- */
function setTab(t){ tab = t; document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); renderPanel(); }
document.querySelectorAll('.tab').forEach(b => b.onclick = () => { buzz(); setTab(b.dataset.tab); });
function field(label, html, hint){ return `<div class="field"><label>${label}</label>${html}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`; }
function input(k, v, ph, type){ return `<input data-k="${k}" type="${type||'text'}" value="${esc(v)}" placeholder="${esc(ph||'')}" ${type==='text'||!type?'maxlength="90"':''}>`; }
function renderPanel(){
  if(!P) return; const el = $('panel'), sc = P.scenes[sel] || P.scenes[0];
  if(tab === 'edit') el.innerHTML = editPanel(sc);
  if(tab === 'style') el.innerHTML = stylePanel();
  if(tab === 'char') el.innerHTML = charPanel();
  if(tab === 'sound') el.innerHTML = soundPanel();
  if(tab === 'size') el.innerHTML = sizePanel();
  bindPanel(sc);
}
function editPanel(sc){
  if(!sc) return '';
  const T = TYPES[sc.type] || ['','Scene',''], it = sc.items || [];
  let h = `<div class="row" style="margin-bottom:12px"><b style="flex:1;font-size:17px">${T[0]} Scene ${sel+1}: ${T[1]}</b><button class="btn sm" data-act="up" ${sel?'':'disabled'}>↑</button><button class="btn sm" data-act="down" ${sel<P.scenes.length-1?'':'disabled'}>↓</button><button class="btn sm" data-act="dup">⧉</button><button class="btn sm" data-act="del" ${P.scenes.length>1?'':'disabled'}>🗑</button></div>`;
  const star = 'Put *stars* around words to colour them.';
  if(sc.type === 'title') h += field('Headline', input('title', sc.title, 'Your big headline'), star) + field('Small line under it', input('sub', sc.sub, 'Optional')) + field('Sticker', input('badge', sc.badge, 'e.g. NEW, 50% OFF (optional)'));
  else h += field(sc.type === 'quiz' ? 'Question' : 'Heading', input('title', sc.title, 'Heading'), star);
  if(sc.type === 'list'){ h += `<div class="lbl">Items (up to 5)</div>` + it.map((x,k) => `<div class="item"><input data-k="item${k}" data-f="label" value="${esc(x.label)}" placeholder="Item"><div class="pre"><select data-i="${k}" data-f="prefix" style="padding:11px 4px;width:44px">${['','₦','$','£','#'].map(p => `<option ${p===(x.prefix||'')?'selected':''}>${p}</option>`).join('')}</select><input data-i="${k}" data-f="value" value="${esc(x.value)}" placeholder="Price" inputmode="decimal"></div><button class="x" data-del="${k}">×</button></div>`).join('') + (it.length < 5 ? `<button class="btn sm" data-act="additem">+ Add item</button>` : '') + `<div class="hint">Numbers count up in the video. Leave the price empty for a plain list.</div><br>`; }
  if(sc.type === 'stat'){ const x = it[0] || {}; h += `<div class="grid3">${field('Before', `<input data-i="0" data-f="prefix" value="${esc(x.prefix||'')}" placeholder="₦">`)}${field('Number', `<input data-k="item0" data-i="0" data-f="value" value="${esc(x.value||'')}" inputmode="decimal">`)}${field('After', `<input data-i="0" data-f="suffix" value="${esc(x.suffix||'')}" placeholder="% or +">`)}</div>` + field('What the number means', `<input data-k="label0" data-i="0" data-f="label" value="${esc(x.label||'')}">`, 'Use % after the number to show a progress ring.'); }
  if(sc.type === 'quiz'){ const op = sc.options || []; h += `<div class="lbl">Answers (tap ✓ on the right one)</div>` + op.map((o,k) => `<div class="row" style="margin-bottom:8px"><input data-k="opt${k}" data-o="${k}" value="${esc(o)}"><button class="pill ${Number(sc.answer)===k?'on':''}" data-ans="${k}">✓</button>${op.length > 2 ? `<button class="x" data-odel="${k}">×</button>` : ''}</div>`).join('') + (op.length < 4 ? `<button class="btn sm" data-act="addopt">+ Add answer</button><br><br>` : ''); }
  if(sc.type === 'quote') h += field('Review', `<textarea data-k="quote" maxlength="220">${esc(sc.quote)}</textarea>`) + field('Who said it', input('author', sc.author)) + field('Stars', `<div class="pills">${[0,1,2,3,4,5].map(n => `<button class="pill ${Number(sc.stars)===n?'on':''}" data-stars="${n}">${n ? '★'.repeat(n) : 'None'}</button>`).join('')}</div>`);
  if(sc.type === 'cta') h += field('Button text', input('button', sc.button, 'Order now')) + field('Handle, link or phone', input('handle', sc.handle, '@yourname'));
  h += `<hr style="border:0;border-top:1px solid var(--line);margin:18px 0">`;
  h += field('What the presenter says', `<textarea data-k="say" maxlength="240" placeholder="Shown as captions, word by word">${esc(sc.say)}</textarea>`, 'This shows as captions. Record your voice to make the presenter speak it.');
  h += `<div class="field"><label>Your voice for this scene</label>${voiceBox(sc)}</div>`;
  h += field('Presenter pose', `<div class="pills">${C.POSE_NAMES.map(([k,n]) => `<button class="pill ${(sc.pose||'idle')===k?'on':''}" data-pose="${k}">${n}</button>`).join('')}</div>`);
  h += field('Scene length', `<div class="row"><input type="range" min="0" max="20" step="0.5" data-dur value="${sc.dur||0}" style="flex:1;padding:0;border:0;background:none;accent-color:#ff4f9a"><b id="durLab" style="min-width:70px;text-align:right">${sc.dur ? sc.dur + 's' : 'Auto'}</b></div>`, 'Auto fits the words and your voice.');
  return h;
}
function voiceBox(sc){
  if(recState && recState.scene === sel) return `<div class="rec"><span class="dot"></span><b style="flex:1" id="recTime">Recording… 0.0s</b><button class="btn sm primary" data-act="recstop">Stop</button></div>`;
  if(sc.voice && sc.voice.data) return `<div class="rec"><span style="font-size:20px">🎙️</span><b style="flex:1">${sc.voice.dur.toFixed(1)}s recorded</b><button class="btn sm" data-act="recplay">▶</button><button class="btn sm" data-act="rec">Redo</button><button class="x" data-act="recdel">×</button></div>`;
  return `<button class="btn block" data-act="rec">🎙️ Record your voice (up to 20s)</button>`;
}
function stylePanel(){
  return field('Colour theme', `<div class="grid2">${Object.entries(E.THEMES).map(([k,t]) => `<button class="theme ${P.theme===k?'on':''}" data-theme="${k}" style="background:linear-gradient(135deg,${t.bg[0]},${t.bg[1]});color:${t.text}">${t.name}<span style="margin-left:auto;width:16px;height:16px;border-radius:50%;background:${t.accent}"></span></button>`).join('')}</div>`)
    + field('Text style', `<div class="grid3">${Object.entries(E.FONTS).map(([k,f]) => `<button class="opt ${P.font===k?'on':''}" data-font="${k}"><span style="font:${f.headW} 28px ${f.head}">Aa</span><b>${f.name}</b></button>`).join('')}</div>`)
    + field('Move between scenes', `<div class="pills">${E.TRANSITIONS.map(([k,n]) => `<button class="pill ${P.transition===k?'on':''}" data-trans="${k}">${n}</button>`).join('')}</div>`)
    + toggleRow('camera', 'Slow camera zoom', 'Gentle movement on every scene', P.camera !== false)
    + toggleRow('captions', 'Captions', 'Word-by-word subtitles of what the presenter says', P.captions !== false);
}
function toggleRow(k, t, s, on){ return `<label class="toggle"><span>${t}<small>${s}</small></span><input type="checkbox" data-tog="${k}" ${on?'checked':''}></label>`; }
function charPanel(){
  const L = P.look || {}, st = P.charStyle || 'clay';
  let h = toggleRow('charOn', 'Show a presenter', 'Turn off for text-only videos', P.charOn !== false);
  h += field('Style', `<div class="grid2">${C.STYLES.map(([k,n]) => `<button class="opt ${st===k?'on':''}" data-style="${k}"><canvas width="240" height="200" data-cprev="${k}"></canvas><b>${n}</b></button>`).join('')}</div>`);
  if(st === 'mascot') h += field('Character', `<div class="pills">${C.MASCOTS.map(([k,n]) => `<button class="pill ${(L.mascot||'panda')===k?'on':''}" data-mascot="${k}">${n}</button>`).join('')}</div>`);
  else { h += field('Skin tone', `<div class="swatches">${C.SKINS.map(c => `<button class="sw ${L.skin===c?'on':''}" data-skin="${c}" style="background:${c}"></button>`).join('')}</div>`);
    h += field('Hair', `<div class="pills">${C.HAIR_STYLES.map(([k,n]) => `<button class="pill ${(L.hairStyle||'bun')===k?'on':''}" data-hairstyle="${k}">${n}</button>`).join('')}</div>`);
    h += field('Hair colour', `<div class="swatches">${C.HAIRS.map(c => `<button class="sw ${L.hair===c?'on':''}" data-hair="${c}" style="background:${c}"></button>`).join('')}</div>`); }
  h += field(st === 'mascot' ? 'Scarf colour' : 'Outfit colour', `<div class="swatches">${C.OUTFITS.map(c => `<button class="sw ${L.outfit===c?'on':''}" data-outfit="${c}" style="background:${c}"></button>`).join('')}</div>`);
  if(st !== 'mascot') h += field('Accent (head wrap, platform)', `<div class="swatches">${['#7a4dff','#e84393','#ff5a4e','#00b3a4','#ffd23f','#2b6cb0'].map(c => `<button class="sw ${L.accent===c?'on':''}" data-accent="${c}" style="background:${c}"></button>`).join('')}</div>`);
  return h;
}
function soundPanel(){
  return field('Background music', A.MUSIC.map(([k,n,e]) => `<button class="musiccard ${(P.music||'off')===k?'on':''}" data-music="${k}"><span class="e">${e}</span><b>${n}</b><span class="pv">${k==='off'?'':'▶ Listen'}</span></button>`).join(''), 'It gets quieter by itself while your voice plays.')
    + field('Music volume', `<input type="range" min="0" max="1" step="0.05" data-vol value="${P.musicVol != null ? P.musicVol : 0.6}" style="padding:0;border:0;background:none;accent-color:#ff4f9a">`)
    + toggleRow('sfx', 'Sound effects', 'Whoosh between scenes, pops, ticks and a ding on answers', P.sfx !== false)
    + `<div class="hint">To add your voice, go to Edit and tap Record on each scene.</div>`;
}
function sizePanel(){
  return field('Video size', `<div class="grid3">${Object.entries(E.FORMATS).map(([k,f]) => { const s = 46/Math.max(f.w,f.h); return `<button class="opt fmt ${P.format===k?'on':''}" data-fmt="${k}"><i style="width:${Math.round(f.w*s)}px;height:${Math.round(f.h*s)}px"></i><b>${f.short}</b><small>${f.name}</small></button>`; }).join('')}</div>`, 'Change the size any time. Everything rearranges to fit.')
    + field('Video name', input('pname', P.name, 'My video'));
}
function bindPanel(sc){
  const el = $('panel');
  el.querySelectorAll('[data-k]').forEach(f => { const k = f.dataset.k; if(f.dataset.f || f.dataset.o != null) return;
    f.addEventListener('input', () => { if(k === 'pname'){ P.name = f.value; save(); return; } if(k === 'say'){ sc.say = f.value; } else sc[k] = f.value; changed({keepTime: true}); }); });
  el.querySelectorAll('[data-f]').forEach(f => f.addEventListener(f.tagName === 'SELECT' ? 'change' : 'input', () => {
    const k = f.dataset.i != null ? Number(f.dataset.i) : Number((f.dataset.k || '').replace(/\D/g,'')); sc.items = sc.items || []; sc.items[k] = sc.items[k] || {};
    let v = f.value; if(f.dataset.f === 'value' && /^[\d,. ]+$/.test(v)) v = v.replace(/[, ]/g,''); sc.items[k][f.dataset.f] = v; changed({keepTime:true}); }));
  el.querySelectorAll('[data-o]').forEach(f => f.addEventListener('input', () => { sc.options[Number(f.dataset.o)] = f.value; changed({keepTime:true}); }));
  el.querySelectorAll('[data-ans]').forEach(b => b.onclick = () => { sc.answer = Number(b.dataset.ans); changed(); renderPanel(); buzz(); });
  el.querySelectorAll('[data-odel]').forEach(b => b.onclick = () => { sc.options.splice(Number(b.dataset.odel), 1); if(Number(sc.answer) >= sc.options.length) sc.answer = 0; changed(); renderPanel(); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { sc.items.splice(Number(b.dataset.del), 1); changed(); renderPanel(); });
  el.querySelectorAll('[data-stars]').forEach(b => b.onclick = () => { sc.stars = Number(b.dataset.stars); changed(); renderPanel(); });
  el.querySelectorAll('[data-pose]').forEach(b => b.onclick = () => { sc.pose = b.dataset.pose; changed(); renderPanel(); buzz(); });
  const dur = el.querySelector('[data-dur]'); if(dur) dur.oninput = () => { const v = Number(dur.value); sc.dur = v >= 2 ? v : 0; $('durLab').textContent = sc.dur ? sc.dur + 's' : 'Auto'; changed(); };
  el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act(b.dataset.act, sc));
  el.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { P.theme = b.dataset.theme; changed({keepTime:true}); renderPanel(); buzz(); });
  el.querySelectorAll('[data-font]').forEach(b => b.onclick = () => { P.font = b.dataset.font; changed({keepTime:true}); renderPanel(); buzz(); });
  el.querySelectorAll('[data-trans]').forEach(b => b.onclick = () => { P.transition = b.dataset.trans; changed(); renderPanel(); buzz(); if(!playing) toast('Press ▶ to see the moves between scenes'); });
  el.querySelectorAll('[data-tog]').forEach(c => c.onchange = () => { P[c.dataset.tog] = c.checked; changed({keepTime:true}); if(c.dataset.tog === 'charOn') renderPanel(); });
  el.querySelectorAll('[data-style]').forEach(b => b.onclick = () => { P.charStyle = b.dataset.style; P.charOn = true; changed({keepTime:true}); renderPanel(); buzz(); });
  ['mascot','skin','hairstyle','hair','outfit','accent'].forEach(k => el.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => { P.look = P.look || {}; P.look[k === 'hairstyle' ? 'hairStyle' : k] = b.dataset[k]; changed({keepTime:true}); renderPanel(); buzz(); }));
  el.querySelectorAll('[data-music]').forEach(b => b.onclick = async () => { P.music = b.dataset.music; changed({keepTime:true}); renderPanel(); buzz(); if(P.music !== 'off') previewMusic(P.music); });
  const vol = el.querySelector('[data-vol]'); if(vol) vol.oninput = () => { P.musicVol = Number(vol.value); save(); };
  el.querySelectorAll('[data-fmt]').forEach(b => b.onclick = () => { P.format = b.dataset.fmt; sizeStage(); changed({keepTime:true}); renderPanel(); renderStrip(); buzz(); });
}
function act(a, sc){
  buzz();
  if(a === 'up' && sel > 0){ [P.scenes[sel-1], P.scenes[sel]] = [P.scenes[sel], P.scenes[sel-1]]; sel--; changed({strip:true}); renderPanel(); }
  if(a === 'down' && sel < P.scenes.length - 1){ [P.scenes[sel+1], P.scenes[sel]] = [P.scenes[sel], P.scenes[sel+1]]; sel++; changed({strip:true}); renderPanel(); }
  if(a === 'dup'){ P.scenes.splice(sel + 1, 0, JSON.parse(JSON.stringify(sc))); sel++; changed({strip:true}); renderPanel(); toast('Scene copied'); }
  if(a === 'del' && P.scenes.length > 1 && confirm('Delete this scene?')){ P.scenes.splice(sel, 1); sel = Math.max(0, sel - 1); changed({strip:true}); renderPanel(); }
  if(a === 'additem'){ sc.items = sc.items || []; sc.items.push({label:'New item', value:'', prefix:(sc.items[0] && sc.items[0].prefix) || ''}); changed(); renderPanel(); }
  if(a === 'addopt'){ sc.options.push('New answer'); changed(); renderPanel(); }
  if(a === 'rec') startRec();
  if(a === 'recstop') stopRec(true);
  if(a === 'recdel'){ sc.voice = null; changed(); renderPanel(); }
  if(a === 'recplay'){ const tl = E.timeline(P); startPlay(tl.list[sel].start); }
}
let musicSrc = null;
async function previewMusic(style){ try { const a = audioCtx(); await a.resume(); if(musicSrc) try { musicSrc.stop(); } catch(e){} const b = await A.sample(style); if(!b) return; musicSrc = a.createBufferSource(); musicSrc.buffer = b; musicSrc.connect(a.destination); musicSrc.start(); } catch(e){} }
/* live mini previews of each character style */
function drawCharPreviews(now){
  if(tab !== 'char' || !$('editor').classList.contains('on')) return;
  document.querySelectorAll('[data-cprev]').forEach((c, k) => { const g = c.getContext('2d'); g.setTransform(1,0,0,1,0,0); g.fillStyle = '#211c3d'; g.fillRect(0,0,c.width,c.height);
    const st = c.dataset.cprev, look = Object.assign({}, P.look, st === 'mascot' ? {mascot:(P.look && P.look.mascot) || 'panda'} : {});
    C.drawChar(g, {x:c.width/2, y:c.height - 12, h:c.height*0.8, t:now/1000 + k, lt:9, amp:0.35 + 0.35*Math.sin(now/90 + k), pose:['wave','present','explain','cheer'][k % 4], style:st, look}); });
}
(function loop(now){ requestAnimationFrame(loop); drawCharPreviews(now); })(0);

/* ---------- voice recording ---------- */
let recState = null;
async function startRec(){
  if(!navigator.mediaDevices || !window.MediaRecorder){ toast('This browser cannot record. Try Chrome or Safari.'); return; }
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}}); } catch(e){ toast('Allow the microphone to record your voice.'); return; }
  if(playing) stopPlay();
  const types = ['audio/mp4','audio/webm;codecs=opus','audio/webm','audio/ogg'], mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, mime ? {mimeType:mime, audioBitsPerSecond:64000} : undefined), chunks = [];
  rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
  recState = {rec, stream, chunks, at:Date.now(), scene:sel, mime};
  rec.onstop = async () => {
    stream.getTracks().forEach(t => t.stop()); const st = recState; recState = null; if(!st || st.cancel){ renderPanel(); return; }
    const blob = new Blob(chunks, {type: mime || 'audio/webm'});
    const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    let dur = (Date.now() - st.at)/1000; try { const b = await A.decodeVoice(audioCtx(), data); dur = b.duration; } catch(e){}
    const sc = P.scenes[st.scene]; sc.voice = {data, dur:Math.round(dur*100)/100}; changed(); renderPanel(); toast('Voice saved. Press ▶ to hear it.');
  };
  rec.start(); renderPanel(); buzz(20);
  const tick = () => { if(!recState) return; const s = (Date.now() - recState.at)/1000; const el = $('recTime'); if(el) el.textContent = 'Recording… ' + s.toFixed(1) + 's'; if(s >= 20){ stopRec(true); return; } requestAnimationFrame(tick); }; tick();
}
function stopRec(keep){ if(!recState) return; if(!keep) recState.cancel = true; try { recState.rec.stop(); } catch(e){} }

/* ---------- sheets ---------- */
function sheet(html){ $('sheetBody').innerHTML = html; $('sheet').classList.add('on'); }
function closeSheet(){ $('sheet').classList.remove('on'); }
$('sheet').addEventListener('click', e => { if(e.target === $('sheet') || e.target.closest('.sheet-x')) { if(!exporting) closeSheet(); } });

/* ---------- account + plans ---------- */
function planChip(){
  const s = ACC.status, el = $('planChip');
  if(!ACC.user()){ el.className = 'chip free'; el.textContent = 'Free preview'; $('acctBtn').textContent = 'Sign in'; return; }
  $('acctBtn').textContent = '👤';
  if(!s.active){ el.className = 'chip free'; el.textContent = 'Free preview'; return; }
  el.className = 'chip paid'; el.textContent = s.left < 0 ? '∞ Unlimited' : `${s.left} download${s.left === 1 ? '' : 's'} left`;
}
ACC.onChange(() => { planChip(); });
$('acctBtn').onclick = () => { buzz(); ACC.user() ? accountSheet() : signInSheet(); };
$('planChip').onclick = () => { buzz(); ACC.status.active ? accountSheet() : plansSheet(); };
function signInSheet(after){
  sheet(`<h3>Sign in</h3><p>Your plan follows your account on any phone.</p>
    <button class="btn block gbtn" id="gBtn"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>
    <div class="or">or use email</div>
    <div class="field"><input id="em" type="email" autocomplete="email" placeholder="you@email.com"></div>
    <div class="field"><input id="pw" type="password" autocomplete="current-password" placeholder="Password (8+ characters)"></div>
    <div class="grid2"><button class="btn primary" id="inBtn">Sign in</button><button class="btn" id="upBtn">Create account</button></div>
    <button class="btn sm" id="fgBtn" style="margin-top:10px;background:none;color:var(--muted)">Forgot password?</button>
    <div class="msg" id="msg"></div>`);
  const msg = (t, ok) => { const m = $('msg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
  const done = () => { msg('Signed in ✓', true); setTimeout(() => { closeSheet(); if(after) after(); }, 500); };
  if(!ACC.ready()){ msg('Sign-in could not load. Check your connection and reopen the app.'); return; }
  $('gBtn').onclick = () => ACC.google().then(done).catch(e => msg(ACC.errText(e)));
  const creds = () => { const e = $('em').value.trim(), p = $('pw').value; if(!e || e.indexOf('@') < 1){ msg('Enter your email.'); return null; } if(p.length < 8){ msg('Use at least 8 characters for your password.'); return null; } return [e, p]; };
  $('inBtn').onclick = () => { const c = creds(); if(c) { msg('Signing in…', true); ACC.signIn(...c).then(done).catch(e => msg(ACC.errText(e))); } };
  $('upBtn').onclick = () => { const c = creds(); if(c) { msg('Creating your account…', true); ACC.create(...c).then(done).catch(e => msg(ACC.errText(e))); } };
  $('fgBtn').onclick = () => { const e = $('em').value.trim(); if(!e){ msg('Type your email first.'); return; } ACC.reset(e).then(() => msg('Password reset email sent.', true)).catch(x => msg(ACC.errText(x))); };
}
function plansSheet(reason){
  const P2 = ACC.PLANS;
  sheet(`<h3>Download your video</h3><p>${esc(reason || 'Pick a monthly plan to download videos in full HD with no watermark.')}</p>
    <button class="plan" data-plan="lite"><span class="price">₦${P2.lite.price.toLocaleString()}<small> / month</small></span><b style="display:block;margin-top:2px">${P2.lite.name}</b><ul>${P2.lite.perks.map(x => `<li>${x}</li>`).join('')}</ul></button>
    <button class="plan best" data-plan="unlimited"><span class="tag">Best value</span><span class="price">₦${P2.unlimited.price.toLocaleString()}<small> / month</small></span><b style="display:block;margin-top:2px">${P2.unlimited.name}</b><ul>${P2.unlimited.perks.map(x => `<li>${x}</li>`).join('')}</ul></button>
    <div class="msg" id="msg"></div>
    <p class="legal">Plans last 30 days and do not renew on their own. Pay by card, bank transfer or USSD with Paystack. <a href="../terms.html#plans" target="_blank">Plan terms</a></p>`);
  document.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => {
    const plan = b.dataset.plan; buzz();
    if(!ACC.user()){ signInSheet(() => plansSheet(reason)); return; }
    const m = $('msg'); m.className = 'msg ok'; m.textContent = 'Opening Paystack…';
    ACC.buy(plan, s => { closeSheet(); planChip(); confettiToast(s); }, err => { m.className = 'msg err'; m.textContent = err; });
  });
}
function confettiToast(s){ toast(s.left < 0 ? '🎉 Unlimited is on. The watermark is gone!' : `🎉 You're on Lite. ${s.left} downloads this month.`); buzz(40); }
function accountSheet(){
  const s = ACC.status, u = ACC.user();
  sheet(`<h3>Your account</h3><p>${esc(u ? u.email : '')}</p>
    <div class="toggle"><span>${s.active ? (s.left < 0 ? 'Unlimited plan' : 'Lite plan') : 'Free preview'}<small>${s.active ? `${s.left < 0 ? 'Unlimited downloads' : s.left + ' downloads left'} · until ${new Date(s.expiresAt).toLocaleDateString()}` : 'Preview only, with a watermark'}</small></span></div>
    <button class="btn block primary" id="plBtn">${s.active ? 'Renew or upgrade' : 'See plans'}</button>
    <button class="btn block" id="soBtn" style="margin-top:10px">Sign out</button>`);
  $('plBtn').onclick = () => plansSheet(); $('soBtn').onclick = () => { ACC.signOut(); closeSheet(); toast('Signed out'); };
}

/* ---------- download (real-time recording of the canvas + sound) ---------- */
let exporting = false;
function vidId(){ const s = JSON.stringify([P.format, P.theme, P.charStyle, P.scenes.map(x => [x.type, x.title, x.sub, x.items, x.options, x.quote, x.button, x.handle, x.say, x.voice ? x.voice.dur : 0])]); let h = 2166136261; for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (P.id + '-' + (h >>> 0).toString(36)).slice(0, 80); }
$('dlBtn').onclick = async () => {
  buzz(); if(exporting) return;
  if(!ACC.user()){ signInSheet(() => $('dlBtn').click()); return; }
  await ACC.refresh();
  if(!ACC.status.active){ plansSheet(); return; }
  if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream){ sheet('<h3>Can’t save video here</h3><p>This browser cannot save videos. Please open studio.beliyona.com/app in Chrome (Android) or Safari (iPhone).</p>'); return; }
  const tl = E.timeline(P);
  sheet(`<h3>Download video</h3><p>${E.FORMATS[P.format].short} · ${E.FORMATS[P.format].name} · ${tl.total.toFixed(0)} seconds</p>
    <p>${ACC.status.left < 0 ? 'Unlimited plan.' : `This uses 1 of your ${ACC.status.left} downloads left. Saving the same video again within 2 hours is free.`}</p>
    <button class="btn block primary" id="goBtn">⬇ Make my video</button><div class="msg" id="msg"></div>`);
  $('goBtn').onclick = async () => {
    const m = $('msg'); m.className = 'msg ok'; m.textContent = 'Checking your plan…';
    let r; try { r = await ACC.claimDownload(vidId()); } catch(e){ r = {ok:false, error:'No connection. Try again.'}; }
    if(!r.ok){ if(r.needPlan) plansSheet(r.error); else { m.className = 'msg err'; m.textContent = r.error || 'Could not start. Try again.'; } return; }
    ACC.status.left = r.left; planChip(); doExport();
  };
};
async function doExport(){
  exporting = true; stopPlay();
  const F = fmt(), tl = E.timeline(P);
  sheet(`<h3>Making your video…</h3><p>Keep this screen open. It plays through once (${tl.total.toFixed(0)}s).</p><div class="progress"><i id="pg"></i></div><div class="msg ok" id="msg">Starting…</div>`);
  let wake = null; try { wake = await navigator.wakeLock.request('screen'); } catch(e){}
  const out = document.createElement('canvas'); out.width = F.w; out.height = F.h; out.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px'; document.body.appendChild(out);
  const g = out.getContext('2d');
  const a = audioCtx(); await a.resume(); const dest = a.createMediaStreamDestination();
  const keep = a.createConstantSource ? a.createConstantSource() : a.createOscillator(); const kz = a.createGain(); kz.gain.value = 0; keep.connect(kz); kz.connect(dest); keep.start();
  E.render(g, P, 0, {q:1});
  const vs = out.captureStream(30), stream = new MediaStream([...vs.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1,mp4a','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '', ext = mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
  const rec = new MediaRecorder(stream, {mimeType: mime || undefined, videoBitsPerSecond: F.w*F.h > 1.5e6 ? 8e6 : 5e6, audioBitsPerSecond:160000}), chunks = [];
  rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
  const finished = new Promise(r => rec.onstop = r);
  await startPlay(0, dest);
  rec.start(500);
  await new Promise(res => { const step = () => { const T = clamp(a.currentTime - playT0, 0, tl.total);
      g.save(); E.render(g, P, T, {q:1, amp:liveAmp}); g.restore();
      const pg = $('pg'); if(pg) pg.style.width = Math.round(T/tl.total*100) + '%'; const m = $('msg'); if(m) m.textContent = `Recording ${T.toFixed(1)}s of ${tl.total.toFixed(1)}s`;
      if(T >= tl.total){ setTimeout(res, 350); return; } requestAnimationFrame(step); }; requestAnimationFrame(step); });
  rec.stop(); await finished; stopPlay(); try { keep.stop(); } catch(e){} out.remove(); try { wake && wake.release(); } catch(e){}
  exporting = false;
  const blob = new Blob(chunks, {type: mime || 'video/webm'}), name = (P.name || 'beliyona-video').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase() + '-' + P.format.replace(/[:.]/g,'x') + '.' + ext;
  const file = new File([blob], name, {type: blob.type}), url = URL.createObjectURL(blob);
  sheet(`<h3>Your video is ready 🎉</h3><video src="${url}" controls playsinline style="width:100%;max-height:50vh;border-radius:14px;background:#000"></video>
    <div class="grid2" style="margin-top:12px"><button class="btn primary" id="shBtn">Share / Save</button><a class="btn" id="svBtn" href="${url}" download="${esc(name)}">Download file</a></div>
    ${ext === 'webm' ? '<p class="hint" style="margin-top:10px">This browser saved a WebM video. For MP4, use the latest Chrome or Safari.</p>' : ''}`);
  const canShare = navigator.canShare && navigator.canShare({files:[file]});
  $('shBtn').onclick = async () => { if(canShare){ try { await navigator.share({files:[file], title:P.name}); } catch(e){} } else $('svBtn').click(); };
  if(!canShare) $('shBtn').textContent = 'Save video';
  buzz(40);
}

/* ---------- start ---------- */
$('backBtn').onclick = () => { if(history.state && history.state.ed) history.back(); else show('home'); };
$('newBlank').onclick = () => { buzz(); openProject(fromTemplate({name:'My video', project:{theme:'grape', charStyle:'mascot', look:{mascot:'panda', outfit:'#ff4f9a'}, scenes:[{type:'title', title:'Your *big* idea', sub:'Tap any text to change it', pose:'wave', say:'Hi! Tap me to change what I say.'},{type:'cta', title:'Follow for *more*', button:'Follow', handle:'@yourname', pose:'cheer', say:'Follow for more.'}]}})); save(); };
planChip(); renderHome();
const startTpl = new URLSearchParams(location.search).get('t'); if(startTpl){ const t = BST.find(x => x.id === startTpl); if(t){ openProject(fromTemplate(t)); save(); } }
window.BSApp = {get P(){ return P; }, openProject, fromTemplate, setTab, show};
})();
