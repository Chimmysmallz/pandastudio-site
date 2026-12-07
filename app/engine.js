/* Beliyona Studio mobile: video engine. Draws any frame of a project at any size.
   render(g, project, T, opts) draws time T (seconds). opts: {q: pixel scale, watermark: bool, still: bool, hits: [] (filled with tap areas), amp: fn(T) -> 0..1 mouth} */
(function(){
'use strict';
const C = window.CHARS;
const TAU = Math.PI*2;
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
const ease = p => { p = clamp(p,0,1); return p < 0.5 ? 4*p*p*p : 1 - Math.pow(-2*p+2, 3)/2; };
const easeOut = p => 1 - Math.pow(1 - clamp(p,0,1), 3);
/* damped spring: 0 -> 1 with a little overshoot. t in seconds since start */
function spring(t, speed){ if(t <= 0) return 0; const p = t*(speed||1); return 1 - Math.exp(-6.2*p)*Math.cos(9.5*p); }
function appear(lt, start, speed){ return spring(lt - start, speed || 1.6); }

const FORMATS = {
  '9:16':   {w:1080, h:1920, name:'Reels, TikTok, Status', short:'9:16'},
  '4:5':    {w:1080, h:1350, name:'Instagram post', short:'4:5'},
  '1:1':    {w:1080, h:1080, name:'Square post', short:'1:1'},
  '16:9':   {w:1920, h:1080, name:'YouTube, landscape', short:'16:9'},
  '1.91:1': {w:1080, h:566,  name:'Instagram landscape', short:'1.91:1'},
};
const THEMES = {
  sunset: {name:'Sunset',  bg:['#ff9a62','#ff4f81'], text:'#ffffff', soft:'rgba(255,255,255,0.82)', accent:'#ffe14d', card:'#ffffff', cardText:'#2a1530', deco:'bokeh'},
  grape:  {name:'Grape',   bg:['#3a1c71','#7f5af0'], text:'#ffffff', soft:'rgba(255,255,255,0.8)',  accent:'#ffd166', card:'#ffffff', cardText:'#24124a', deco:'bokeh'},
  mint:   {name:'Mint',    bg:['#e3fff6','#a8eedb'], text:'#0d3b33', soft:'rgba(13,59,51,0.75)',     accent:'#ff5a5f', card:'#ffffff', cardText:'#0d3b33', deco:'bokeh'},
  paper:  {name:'Paper',   bg:['#fbf6ea','#f3ead6'], text:'#222222', soft:'rgba(34,34,34,0.72)',     accent:'#e4572e', card:'#ffffff', cardText:'#222222', deco:'grid'},
  night:  {name:'Neon',    bg:['#0e0f24','#2b1a55'], text:'#ffffff', soft:'rgba(255,255,255,0.75)',  accent:'#3df5c8', card:'#3a3480', cardText:'#ffffff', deco:'stars'},
  lagos:  {name:'Lagos',   bg:['#ffd23f','#ffb100'], text:'#141414', soft:'rgba(20,20,20,0.78)',     accent:'#008751', card:'#ffffff', cardText:'#141414', deco:'rays'},
  comic:  {name:'Comic',   bg:['#fff06a','#ffd23f'], text:'#121212', soft:'rgba(18,18,18,0.78)',     accent:'#ff3b3b', card:'#ffffff', cardText:'#121212', deco:'halftone'},
  ocean:  {name:'Ocean',   bg:['#0f9bd7','#0b4f8a'], text:'#ffffff', soft:'rgba(255,255,255,0.8)',   accent:'#ffe14d', card:'#ffffff', cardText:'#0b2f52', deco:'bokeh'},
};
const FONTS = {
  playful: {name:'Playful', head:'BSDisplay, "Arial Rounded MT Bold", sans-serif', headW:'400', body:'BSBody, system-ui, sans-serif', bodyW:'600'},
  clean:   {name:'Clean', head:'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', headW:'800', body:'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', bodyW:'500'},
  classic: {name:'Classic', head:'Georgia, "Times New Roman", serif', headW:'700', body:'system-ui, -apple-system, Roboto, sans-serif', bodyW:'500'},
};
const TRANSITIONS = [['mix','Mixed'],['push','Slide'],['rise','Slide up'],['zoom','Zoom'],['whip','Whip pan'],['circle','Circle'],['fade','Fade']];
const TRANS_LIST = ['push','zoom','rise','whip','circle'];
const TR_HALF = 0.3;

/* ---------- timing ---------- */
function words(s){ return String(s || '').replace(/\*/g,'').trim().split(/\s+/).filter(Boolean); }
function baseDur(sc){
  const n = (sc.items || []).length;
  return ({title:3.6, list:3.2 + n*0.7, stat:4.2, quiz:7.5, quote:4.8, cta:4.2})[sc.type] || 4;
}
function sceneDur(sc){
  if(sc.dur) return clamp(Number(sc.dur), 2, 30);
  const talk = sc.voice && sc.voice.dur ? sc.voice.dur + 1.0 : words(sc.say).length*0.36 + 1.2;
  return clamp(Math.max(baseDur(sc), talk), 2.5, 20);
}
function timeline(P){ let t = 0; const list = P.scenes.map(sc => { const d = sceneDur(sc), s = {start:t, dur:d}; t += d; return s; }); return {list, total:t}; }
function sceneAt(tl, T){ let i = tl.list.findIndex(s => T < s.start + s.dur); if(i < 0) i = tl.list.length - 1; return i; }
function speechWindow(sc){ const n = words(sc.say).length; if(!n) return null; const a = 0.35; const d = sc.voice && sc.voice.dur ? sc.voice.dur : n*0.36; return {a, b:a + d, n}; }
/* fake talking for scenes with captions but no recorded voice: opens and closes per word */
function synthAmp(sc, lt, T){
  const w = speechWindow(sc); if(!w || (sc.voice && sc.voice.dur) || lt < w.a || lt > w.b) return 0;
  const per = (w.b - w.a)/w.n, ph = ((lt - w.a) % per)/per;
  const env = Math.sin(ph*Math.PI);
  return clamp(env*(0.55 + 0.35*Math.sin(T*23) + 0.1*Math.sin(T*9)), 0, 1);
}

/* ---------- layout per size ---------- */
function layout(W, H, charOn){
  const ar = W/H, P = Math.round(Math.min(W,H)*0.07);
  if(ar < 0.7) return {ar, P, fs:W/1080, text:{x:P, y:H*0.095, w:W-2*P}, content:{x:P, y:H*0.33, w:W-2*P, h:H*0.32}, ch:{x:W*0.76, y:H*0.985, h:H*0.36}, cap:{x:P, y:H*0.73, w:charOn ? W*0.54 : W-2*P}, titleLines:4, listEnd:charOn ? H*0.545 : H*0.7};
  if(ar < 1.1){ const cw = charOn ? W*0.63 : W-2*P, port = ar < 0.9;
    return {ar, P, fs:W/1080*(port ? 0.9 : 0.82), text:{x:P, y:H*0.085, w:cw}, content:{x:P, y:H*(port ? 0.36 : 0.38), w:cw, h:H*0.38}, ch:{x:W*0.83, y:H*0.975, h:H*(port ? 0.46 : 0.5)}, cap:{x:P, y:H*0.83, w:cw}, titleLines:3, listEnd:H*0.8}; }
  const cw = charOn ? W*0.62 : W-2*P;
  return {ar, P, fs:H/1080*(ar > 1.85 ? 1.02 : 0.95), text:{x:P, y:H*0.1, w:cw}, content:{x:P, y:H*0.42, w:cw, h:H*0.42}, ch:{x:W*0.82, y:H*0.97, h:H*0.7}, cap:{x:P, y:H*0.84, w:cw}, titleLines:2, listEnd:H*0.82};
}

/* ---------- drawing helpers ---------- */
function rr(g, x, y, w, h, r){ r = Math.min(r, w/2, h/2); g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
function tokens(s){ const out = []; String(s || '').split(/(\*[^*]+\*)/).forEach(part => { const acc = /^\*[^*]+\*$/.test(part); (acc ? part.slice(1,-1) : part).split(/\s+/).filter(Boolean).forEach(w => out.push({w, acc})); }); return out; }
function wrap(g, toks, maxW){ const lines = []; let cur = [], cw = 0; const sp = g.measureText(' ').width;
  toks.forEach(t => { const w = g.measureText(t.w).width; if(cur.length && cw + sp + w > maxW){ lines.push(cur); cur = []; cw = 0; } t.width = w; cur.push(t); cw += (cur.length > 1 ? sp : 0) + w; });
  if(cur.length) lines.push(cur); return lines; }
function fitText(g, s, maxW, size, minSize, maxLines, font, weight){
  const toks = tokens(s); let fsz = size, lines;
  for(;;){ g.font = `${weight} ${fsz}px ${font}`; lines = wrap(g, toks.map(t => Object.assign({}, t)), maxW); if(lines.length <= maxLines || fsz <= minSize) break; fsz -= 4; }
  return {lines, size:fsz};
}
/* words pop up one by one with a spring; accent words get colour + a hand-drawn underline */
function drawWords(g, fit, x, y, color, accent, lt, start, stagger, font, weight, align, boxW, hits, key){
  const lh = fit.size*1.08; g.font = `${weight} ${fit.size}px ${font}`; g.textBaseline = 'alphabetic';
  const sp = g.measureText(' ').width; let k = 0;
  fit.lines.forEach((line, li) => {
    const lw = line.reduce((a,t) => a + t.width, 0) + sp*(line.length-1);
    let cx = align === 'center' ? x + (boxW - lw)/2 : x; const by = y + fit.size*0.92 + li*lh;
    line.forEach(t => {
      const s = appear(lt, start + k*stagger, 1.5); k++;
      if(s > 0.001){
        g.save(); g.globalAlpha = clamp(s, 0, 1); g.translate(cx + t.width/2, by + (1-s)*fit.size*0.5); g.scale(0.6 + 0.4*s, 0.6 + 0.4*s);
        g.fillStyle = t.acc ? accent : color; g.fillText(t.w, -t.width/2, 0);
        if(t.acc){ const u = clamp((lt - start - k*stagger - 0.2)/0.4, 0, 1); if(u > 0){ g.strokeStyle = accent; g.lineWidth = fit.size*0.08; g.lineCap = 'round'; g.beginPath(); g.moveTo(-t.width/2, fit.size*0.18); g.quadraticCurveTo(0, fit.size*0.3, -t.width/2 + t.width*u, fit.size*0.14); g.stroke(); } }
        g.restore();
      }
      cx += t.width + sp;
    });
  });
  const h = fit.lines.length*lh;
  if(hits) hits.push({key, x, y, w:boxW, h});
  return h;
}
function numFmt(v, dec){ return Number(v).toLocaleString('en-US', {minimumFractionDigits:dec||0, maximumFractionDigits:dec||0}); }
function isNum(v){ return v !== '' && v != null && !isNaN(Number(String(v).replace(/,/g,''))); }
function countUp(v, p){ const n = Number(String(v).replace(/,/g,'')); const dec = (String(v).split('.')[1] || '').length; return numFmt(n*easeOut(p), dec); }

/* ---------- backgrounds ---------- */
const bgCache = {};
function bgBase(theme, W, H){
  const k = theme + W + 'x' + H; if(bgCache[k]) return bgCache[k];
  const th = THEMES[theme] || THEMES.sunset, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W*0.4, H); gr.addColorStop(0, th.bg[0]); gr.addColorStop(1, th.bg[1]); g.fillStyle = gr; g.fillRect(0,0,W,H);
  if(th.deco === 'grid'){ g.strokeStyle = 'rgba(80,60,30,0.07)'; g.lineWidth = 2; const s = Math.min(W,H)/18; for(let x = 0; x < W; x += s){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,H); g.stroke(); } for(let y = 0; y < H; y += s){ g.beginPath(); g.moveTo(0,y); g.lineTo(W,y); g.stroke(); } }
  if(th.deco === 'halftone'){ g.fillStyle = 'rgba(255,120,0,0.18)'; const s = Math.min(W,H)/40; for(let y = 0; y < H; y += s) for(let x = 0; x < W; x += s){ const r = s*0.36*clamp(1 - Math.hypot(x - W, y)/Math.hypot(W,H)*1.3, 0, 1); if(r > 0.5){ g.beginPath(); g.arc(x + (y/s % 2 ? s/2 : 0), y, r, 0, TAU); g.fill(); } } }
  const vg = g.createRadialGradient(W/2, H*0.45, Math.min(W,H)*0.2, W/2, H/2, Math.max(W,H)*0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.16)'); g.fillStyle = vg; g.fillRect(0,0,W,H);
  return (bgCache[k] = c);
}
function drawBg(g, P, T, W, H){
  const th = THEMES[P.theme] || THEMES.sunset; g.drawImage(bgBase(P.theme, W, H), 0, 0);
  const m = Math.min(W,H);
  if(th.deco === 'bokeh'){ for(let i = 0; i < 7; i++){ const x = (i*0.37 % 1)*W + Math.sin(T*0.25 + i)*m*0.05, y = ((i*0.61 + 0.1) % 1)*H + Math.cos(T*0.2 + i*1.7)*m*0.05, r = m*(0.06 + (i%3)*0.05);
    g.fillStyle = 'rgba(255,255,255,' + (0.06 + (i%2)*0.04) + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } }
  if(th.deco === 'stars'){ for(let i = 0; i < 40; i++){ const x = (i*0.618 % 1)*W, y = (i*0.377 % 1)*H, tw = 0.4 + 0.6*Math.abs(Math.sin(T*1.5 + i)); g.fillStyle = 'rgba(255,255,255,' + (0.5*tw) + ')'; g.beginPath(); g.arc(x, y, m*0.0035*(1 + i%3), 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(61,245,200,0.08)'; g.beginPath(); g.arc(W*0.85 + Math.sin(T*0.3)*m*0.03, H*0.18, m*0.25, 0, TAU); g.fill(); }
  if(th.deco === 'rays'){ g.save(); g.translate(W*0.85, H*0.12); g.rotate(T*0.06); g.fillStyle = 'rgba(255,255,255,0.16)'; for(let i = 0; i < 12; i++){ g.rotate(TAU/12); g.beginPath(); g.moveTo(0,0); g.lineTo(Math.max(W,H)*1.4, -m*0.07); g.lineTo(Math.max(W,H)*1.4, m*0.07); g.closePath(); g.fill(); } g.restore(); }
  if(th.deco === 'grid'){ g.fillStyle = 'rgba(228,87,46,0.12)'; g.beginPath(); g.arc(W*0.9 + Math.sin(T*0.4)*m*0.02, H*0.08, m*0.12, 0, TAU); g.fill(); }
}

/* ---------- scene content (foreground) ---------- */
function headSize(L){ return 112*L.fs; }
function drawScene(g, P, sc, i, lt, dur, W, H, o){
  const th = THEMES[P.theme] || THEMES.sunset, F = FONTS[P.font] || FONTS.playful, L = layout(W, H, P.charOn !== false);
  const hits = o.hits, T = L.text, Cn = L.content;
  if(sc.type === 'title'){
    const ar = L.ar, y0 = ar < 0.7 ? H*0.2 : T.y + H*0.06;
    const fit = fitText(g, sc.title || 'Your title', T.w, Math.round(headSize(L)*(ar < 0.7 ? 1.6 : 1.35)), 48*L.fs, L.titleLines + 1, F.head, F.headW);
    const h = drawWords(g, fit, T.x, y0, th.text, th.accent, lt, 0.25, 0.07, F.head, F.headW, 'left', T.w, hits, 'title');
    if(sc.sub){ const s = appear(lt, 0.9, 1.3); g.globalAlpha = clamp(s,0,1); const f2 = fitText(g, sc.sub, T.w*0.95, Math.round(48*L.fs), 30*L.fs, 3, F.body, F.bodyW);
      g.save(); g.translate(0, (1-s)*30*L.fs); drawWords(g, f2, T.x, y0 + h + 30*L.fs, th.soft, th.accent, lt, 0.9, 0.03, F.body, F.bodyW, 'left', T.w, hits, 'sub'); g.restore(); g.globalAlpha = 1; }
    if(sc.badge){ const s = appear(lt, 1.4, 1.4); if(s > 0.01){ g.font = `${F.headW} ${Math.round(44*L.fs)}px ${F.head}`; const bw = g.measureText(sc.badge).width + 60*L.fs, bh = 84*L.fs, bx = T.x, by = y0 - bh - 30*L.fs;
      g.save(); g.translate(bx + bw/2, by + bh/2); g.rotate(-0.06); g.scale(s, s); g.fillStyle = th.accent; rr(g, -bw/2, -bh/2, bw, bh, bh/2); g.fill(); g.fillStyle = th.cardText === '#ffffff' ? '#111' : th.cardText; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sc.badge, 0, 2*L.fs); g.restore(); g.textAlign = 'left'; hits && hits.push({key:'badge', x:bx, y:by, w:bw, h:bh}); } }
    return;
  }
  /* every other type has a heading at the top */
  let top = T.y;
  if(sc.title){ const fit = fitText(g, sc.title, T.w, Math.round(headSize(L)), 44*L.fs, L.titleLines, F.head, F.headW); top += drawWords(g, fit, T.x, T.y, th.text, th.accent, lt, 0.15, 0.06, F.head, F.headW, 'left', T.w, hits, 'title') + 36*L.fs; }
  if(sc.type === 'list'){
    const items = (sc.items || []).slice(0, 5), n = Math.max(1, items.length);
    const y0 = Math.max(top, Cn.y - 20*L.fs), avail = L.listEnd - y0, gap = 18*L.fs, ch = Math.min(150*L.fs, (avail - gap*(n-1))/n);
    items.forEach((it, k) => {
      const st = 0.7 + k*0.32, s = appear(lt, st, 1.4); if(s <= 0.001) return;
      const x = Cn.x + (1 - s)*W*0.6, y = y0 + k*(ch + gap), w = Cn.w;
      g.save(); g.globalAlpha = clamp(s*1.4, 0, 1);
      g.fillStyle = 'rgba(0,0,0,0.12)'; rr(g, x + 6*L.fs, y + 10*L.fs, w, ch, 26*L.fs); g.fill();
      g.fillStyle = th.card; rr(g, x, y, w, ch, 26*L.fs); g.fill();
      g.fillStyle = th.accent; rr(g, x, y, 16*L.fs, ch, 8*L.fs); g.fill();
      const fsz = Math.min(56*L.fs, ch*0.42);
      g.fillStyle = th.cardText; g.font = `${F.bodyW} ${fsz}px ${F.body}`; g.textBaseline = 'middle';
      let label = String(it.label || ''); const hasV = it.value !== '' && it.value != null; g.save(); g.font = `${F.headW} ${Math.min(64*L.fs, ch*0.5)}px ${F.head}`; const vW = hasV ? g.measureText((it.prefix||'') + (isNum(it.value) ? numFmt(Number(String(it.value).replace(/,/g,'')), (String(it.value).split('.')[1]||'').length) : String(it.value)) + (it.suffix||'')).width + 30*L.fs : 0; g.restore(); while(label.length > 1 && g.measureText(label).width > w - vW - 90*L.fs) label = label.slice(0,-2) + '…';
      g.fillText(label, x + 46*L.fs, y + ch/2);
      if(it.value !== '' && it.value != null){
        const p = clamp((lt - st - 0.15)/0.9, 0, 1), val = isNum(it.value) ? countUp(it.value, p) : String(it.value);
        const txt = (it.prefix || '') + val + (it.suffix || ''); g.font = `${F.headW} ${Math.min(64*L.fs, ch*0.5)}px ${F.head}`; g.textAlign = 'right';
        const pulse = p >= 1 ? 1 + 0.08*Math.max(0, 1 - (lt - st - 1.05)/0.3)*Math.sin(clamp((lt - st - 1.05)/0.3,0,1)*Math.PI) : 1;
        g.save(); g.translate(x + w - 36*L.fs, y + ch/2); g.scale(pulse, pulse); g.fillStyle = th.cardText === '#ffffff' ? th.accent : shadeAccent(th); g.fillText(txt, 0, 2*L.fs); g.restore(); g.textAlign = 'left';
      }
      g.restore();
      hits && hits.push({key:'item' + k, x:Cn.x, y, w:Cn.w, h:ch});
    });
    return;
  }
  if(sc.type === 'stat'){
    const it = (sc.items || [])[0] || {value:'72', suffix:'%', label:'of customers come back'};
    const ring = it.suffix === '%' && isNum(it.value);
    const s = appear(lt, 0.5, 1.3), p = clamp((lt - 0.6)/1.6, 0, 1);
    const val = (it.prefix || '') + (isNum(it.value) ? countUp(it.value, p) : it.value) + (it.suffix || '');
    const bottom = L.ar < 0.7 ? L.listEnd : L.cap.y - 20*L.fs, areaH = bottom - top;
    const ringR = Math.min(areaH*(it.label ? 0.3 : 0.4), Cn.w*0.36);
    let fsz = Math.round(ring ? ringR*0.62 : Math.min(areaH*0.45, (L.ar < 0.7 ? 260 : 230)*L.fs)); g.font = `${F.headW} ${fsz}px ${F.head}`;
    const maxW = ring ? ringR*1.6 : Cn.w*0.95; while(g.measureText(val.replace(/[0-9]/g,'8')).width > maxW && fsz > 40){ fsz -= 6; g.font = `${F.headW} ${fsz}px ${F.head}`; }
    const cx = L.ar < 0.7 ? W/2 : Cn.x + Cn.w/2, cy = top + areaH*(it.label ? 0.42 : 0.5);
    if(ring){ g.lineWidth = fsz*0.12; g.strokeStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.arc(cx, cy, ringR, 0, TAU); g.stroke();
      g.strokeStyle = th.accent; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, ringR, -Math.PI/2, -Math.PI/2 + TAU*clamp(Number(it.value)/100,0,1)*easeOut(p)); g.stroke(); }
    g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = th.text; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(val, 0, fsz*0.04); g.restore(); g.textAlign = 'left';
    hits && hits.push({key:'item0', x:cx - Cn.w/2, y:cy - fsz, w:Cn.w, h:fsz*2});
    if(it.label){ const lw = Math.min(Cn.w, W - 2*L.P), f2 = fitText(g, it.label, lw, Math.round(58*L.fs), 32*L.fs, 2, F.body, F.bodyW);
      drawWords(g, f2, cx - lw/2, cy + (ring ? ringR + fsz*0.35 : fsz*0.6), th.text, th.accent, lt, 1.3, 0.04, F.body, F.bodyW, 'center', lw, hits, 'label0'); }
    return;
  }
  if(sc.type === 'quiz'){
    const opts = (sc.options || []).slice(0, 4), reveal = Math.max(3.2, dur - 2.4), n = Math.max(1, opts.length);
    const y0 = Math.max(top, Cn.y - 10*L.fs), avail = L.listEnd - y0, gap = 18*L.fs, oh = Math.min(120*L.fs, (avail - gap*(n-1))/n);
    opts.forEach((op, k) => {
      const s = appear(lt, 0.8 + k*0.18, 1.5); if(s <= 0.001) return; const y = y0 + k*(oh + gap), right = k === Number(sc.answer || 0);
      const rv = clamp((lt - reveal)/0.35, 0, 1);
      g.save(); g.globalAlpha = clamp(s, 0, 1)*(right ? 1 : 1 - rv*0.55); g.translate(Cn.x + Cn.w/2, y + oh/2); const pop = right && rv > 0 ? 1 + 0.06*Math.sin(rv*Math.PI) : 1; g.scale(s*pop, s*pop);
      g.fillStyle = right && rv > 0 ? '#22c55e' : th.card; rr(g, -Cn.w/2, -oh/2, Cn.w, oh, oh/2); g.fill();
      g.fillStyle = right && rv > 0 ? '#ffffff' : th.cardText; g.font = `${F.bodyW} ${Math.min(52*L.fs, oh*0.42)}px ${F.body}`; g.textBaseline = 'middle';
      g.fillText(String.fromCharCode(65 + k) + '.  ' + op, -Cn.w/2 + 40*L.fs, 2*L.fs);
      if(right && rv > 0.5){ g.font = `${F.headW} ${oh*0.5}px ${F.head}`; g.textAlign = 'right'; g.fillText('✓', Cn.w/2 - 36*L.fs, 2*L.fs); g.textAlign = 'left'; }
      g.restore(); hits && hits.push({key:'opt' + k, x:Cn.x, y, w:Cn.w, h:oh});
    });
    /* countdown ring */
    const cdStart = reveal - 3; if(lt > cdStart && lt < reveal + 0.2){ const left = Math.ceil(reveal - lt), r = 70*L.fs, cx = Cn.x + Cn.w - r, cy = top - r*0.2 - 20*L.fs;
      const frac = clamp((reveal - lt)/3, 0, 1); g.fillStyle = th.card; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.strokeStyle = th.accent; g.lineWidth = 12*L.fs; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, r - 12*L.fs, -Math.PI/2, -Math.PI/2 + TAU*frac); g.stroke();
      g.fillStyle = th.cardText; g.font = `${F.headW} ${r}px ${F.head}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(left > 0 ? String(left) : '!', cx, cy + 4*L.fs); g.textAlign = 'left'; }
    if(lt > reveal) confetti(g, Cn.x + Cn.w/2, y0, lt - reveal, Math.min(W,H), th);
    return;
  }
  if(sc.type === 'quote'){
    const s = appear(lt, 0.3, 1.2); g.save(); g.globalAlpha = clamp(s,0,1)*0.9; g.fillStyle = th.accent; g.font = `${F.headW} ${Math.round(260*L.fs)}px Georgia, serif`; g.fillText('“', Cn.x - 10*L.fs, top + 170*L.fs); g.restore();
    const fit = fitText(g, sc.quote || '', Cn.w, Math.round(70*L.fs), 36*L.fs, L.ar < 0.7 ? 6 : 4, F.body, '700');
    const h = drawWords(g, fit, Cn.x, top + 150*L.fs, th.text, th.accent, lt, 0.6, 0.05, F.body, '700', 'left', Cn.w, hits, 'quote');
    const yA = top + 150*L.fs + h + 40*L.fs, sA = appear(lt, 1.2 + words(sc.quote).length*0.05, 1.3);
    if(sc.author && sA > 0.01){ g.globalAlpha = clamp(sA,0,1); g.fillStyle = th.soft; g.font = `${F.bodyW} ${Math.round(44*L.fs)}px ${F.body}`; g.textBaseline = 'top'; g.fillText('— ' + sc.author, Cn.x, yA); g.globalAlpha = 1; hits && hits.push({key:'author', x:Cn.x, y:yA, w:Cn.w, h:50*L.fs}); }
    const stars = Number(sc.stars || 5); for(let k = 0; k < stars; k++){ const ss = appear(lt, 1.6 + k*0.12, 1.8); if(ss <= 0.01) continue; drawStar(g, Cn.x + 30*L.fs + k*70*L.fs, yA + 110*L.fs, 28*L.fs*ss, '#ffc53d'); }
    return;
  }
  if(sc.type === 'cta'){
    const y0 = Math.max(top, Cn.y), s = appear(lt, 0.8, 1.3), pulse = 1 + 0.04*Math.sin(Math.max(0, lt - 1.5)*5);
    const label = sc.button || 'Order now'; g.font = `${F.headW} ${Math.round(72*L.fs)}px ${F.head}`; const bw = Math.min(Cn.w, g.measureText(label).width + 140*L.fs), bh = 150*L.fs;
    if(s > 0.01){ g.save(); g.translate(Cn.x + bw/2, y0 + bh/2); g.scale(s*pulse, s*pulse); g.fillStyle = 'rgba(0,0,0,0.18)'; rr(g, -bw/2 + 8*L.fs, -bh/2 + 12*L.fs, bw, bh, bh/2); g.fill(); g.fillStyle = th.accent; rr(g, -bw/2, -bh/2, bw, bh, bh/2); g.fill();
      g.fillStyle = contrast(th.accent); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 4*L.fs); g.restore(); g.textAlign = 'left'; hits && hits.push({key:'button', x:Cn.x, y:y0, w:bw, h:bh}); }
    const s2 = appear(lt, 1.3, 1.3); if(sc.handle && s2 > 0.01){ g.globalAlpha = clamp(s2,0,1); g.fillStyle = th.text; g.font = `${F.bodyW} ${Math.round(54*L.fs)}px ${F.body}`; g.textBaseline = 'top'; g.fillText(sc.handle, Cn.x, y0 + bh + 40*L.fs); g.globalAlpha = 1; hits && hits.push({key:'handle', x:Cn.x, y:y0 + bh + 30*L.fs, w:Cn.w, h:70*L.fs}); }
    /* bouncing arrow */
    if(s > 0.5){ const ax = Cn.x + bw + 50*L.fs + Math.sin(lt*6)*14*L.fs, ay = y0 + bh/2; if(ax < Cn.x + Cn.w){ g.strokeStyle = th.text; g.lineWidth = 10*L.fs; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax + 60*L.fs, ay); g.lineTo(ax, ay); g.moveTo(ax + 24*L.fs, ay - 24*L.fs); g.lineTo(ax, ay); g.lineTo(ax + 24*L.fs, ay + 24*L.fs); g.stroke(); } }
    if(lt > 1.2) confetti(g, Cn.x + bw/2, y0, lt - 1.2, Math.min(W,H), th);
  }
}
function shadeAccent(th){ return C.shade(th.accent, -0.25); }
function contrast(hex){ const c = String(hex).replace('#',''), n = parseInt(c.length === 3 ? c.split('').map(x=>x+x).join('') : c, 16), r = n>>16&255, g2 = n>>8&255, b = n&255; return (r*0.299 + g2*0.587 + b*0.114) > 150 ? '#141414' : '#ffffff'; }
function drawStar(g, x, y, r, col){ g.fillStyle = col; g.beginPath(); for(let k = 0; k < 10; k++){ const a = -Math.PI/2 + k*Math.PI/5, rr2 = k%2 ? r*0.45 : r; g.lineTo(x + Math.cos(a)*rr2, y + Math.sin(a)*rr2); } g.closePath(); g.fill(); }
function confetti(g, x, y, t, m, th){
  if(t > 2.2) return; const cols = [th.accent, '#ffffff', '#ff5a8a', '#4dd4ff', '#ffd23f'];
  for(let k = 0; k < 36; k++){ const a = (k/36)*TAU + k, v = m*(0.35 + (k%5)*0.08), px = x + Math.cos(a)*v*t, py = y + Math.sin(a)*v*t*0.7 + m*0.5*t*t;
    g.save(); g.globalAlpha = clamp(1 - t/2.2, 0, 1); g.translate(px, py); g.rotate(t*6 + k); g.fillStyle = cols[k % cols.length]; g.fillRect(-m*0.008, -m*0.004, m*0.016, m*0.008); g.restore(); }
}

/* ---------- captions (karaoke style) ---------- */
function drawCaptions(g, P, sc, lt, W, H){
  if(P.captions === false || !sc.say) return;
  const w = speechWindow(sc); if(!w || lt < w.a - 0.1 || lt > w.b + 0.6) return;
  const L = layout(W, H, P.charOn !== false), F = FONTS[P.font] || FONTS.playful, th = THEMES[P.theme] || THEMES.sunset;
  const ws = words(sc.say), per = (w.b - w.a)/ws.length, cur = clamp(Math.floor((lt - w.a)/per), 0, ws.length - 1);
  const chunk = 5, c0 = Math.floor(cur/chunk)*chunk, part = ws.slice(c0, c0 + chunk);
  const fsz = Math.round(50*L.fs); g.font = `700 ${fsz}px ${F.body}`;
  const sp = g.measureText(' ').width, widths = part.map(x => g.measureText(x).width);
  const lines = []; let line = [], lw = 0; part.forEach((x, k) => { if(line.length && lw + sp + widths[k] > L.cap.w - 50*L.fs){ lines.push(line); line = []; lw = 0; } line.push(k); lw += (line.length > 1 ? sp : 0) + widths[k]; }); if(line.length) lines.push(line);
  const lh = fsz*1.25, bh = lines.length*lh + 30*L.fs, bw = Math.max(...lines.map(l => l.reduce((a,k) => a + widths[k], 0) + sp*(l.length-1))) + 50*L.fs;
  const fade = clamp((w.b + 0.6 - lt)/0.3, 0, 1)*clamp((lt - w.a + 0.1)/0.2, 0, 1);
  g.save(); g.globalAlpha = fade; g.fillStyle = 'rgba(12,10,20,0.78)'; rr(g, L.cap.x, L.cap.y, bw, bh, 22*L.fs); g.fill();
  g.textBaseline = 'middle';
  lines.forEach((l, li) => { let x = L.cap.x + 25*L.fs; l.forEach(k => { const idx = c0 + k, on = idx === cur && lt <= w.b;
    if(on){ g.fillStyle = th.accent; rr(g, x - 8*L.fs, L.cap.y + 15*L.fs + li*lh + 2, widths[k] + 16*L.fs, lh - 4, 12*L.fs); g.fill(); g.fillStyle = contrast(th.accent); }
    else g.fillStyle = idx < cur ? '#ffffff' : 'rgba(255,255,255,0.7)';
    g.fillText(part[k], x, L.cap.y + 15*L.fs + li*lh + lh/2 + 2); x += widths[k] + sp; }); });
  g.restore();
}

/* ---------- watermark for free accounts (big and hard to crop) ---------- */
function drawWatermark(g, W, H){
  const m = Math.min(W,H); g.save();
  g.translate(W/2, H/2); g.rotate(-0.42);
  g.font = `900 ${Math.round(m*0.075)}px system-ui, -apple-system, Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const txt = 'BELIYONA STUDIO • PREVIEW', step = m*0.24, span = Math.hypot(W,H);
  for(let y = -span; y < span; y += step){ const off = (Math.round(y/step) % 2) * m*0.35;
    for(let x = -span; x < span; x += g.measureText(txt).width + m*0.12){ g.lineWidth = m*0.006; g.strokeStyle = 'rgba(0,0,0,0.28)'; g.strokeText(txt, x + off, y); g.fillStyle = 'rgba(255,255,255,0.34)'; g.fillText(txt, x + off, y); } }
  g.restore();
  const bw = Math.min(W*0.9, m*0.95), bh = m*0.1, bx = (W - bw)/2, by = H*0.5 - bh/2;
  g.save(); g.fillStyle = 'rgba(20,14,40,0.78)'; rr(g, bx, by, bw, bh, bh/2); g.fill();
  g.fillStyle = '#ffffff'; g.font = `800 ${Math.round(bh*0.36)}px system-ui, -apple-system, Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Made free with Beliyona Studio', W/2, by + bh*0.36); g.fillStyle = '#ffd23f'; g.font = `700 ${Math.round(bh*0.26)}px system-ui, -apple-system, Roboto, sans-serif`; g.fillText('studio.beliyona.com', W/2, by + bh*0.72);
  g.restore();
}

/* ---------- transitions between scene layers ---------- */
let layers = {};
function layer(name, w, h){ let c = layers[name]; if(!c || c.width !== w || c.height !== h){ c = document.createElement('canvas'); c.width = w; c.height = h; layers[name] = c; } return c; }
function transitionOf(P, j){ const t = P.transition || 'mix'; return t === 'mix' ? TRANS_LIST[(j - 1) % TRANS_LIST.length] : t; }
function compose(g, A, B, p, kind, W, H){
  const e = ease(p);
  if(kind === 'push'){ g.drawImage(A, -W*e, 0, W, H); g.drawImage(B, W*(1 - e), 0, W, H); return; }
  if(kind === 'rise'){ g.drawImage(A, 0, -H*e, W, H); g.drawImage(B, 0, H*(1 - e), W, H); return; }
  if(kind === 'whip'){ const blur = Math.sin(p*Math.PI)*Math.min(W,H)*0.025; if(blur > 1) g.filter = `blur(${blur.toFixed(1)}px)`; g.drawImage(A, -W*1.1*e, 0, W, H); g.drawImage(B, W*1.1*(1 - e), 0, W, H); g.filter = 'none'; return; }
  if(kind === 'zoom'){ g.save(); g.globalAlpha = 1 - e; g.translate(W/2, H/2); g.scale(1 + 0.5*e, 1 + 0.5*e); g.drawImage(A, -W/2, -H/2, W, H); g.restore();
    g.save(); g.globalAlpha = e; g.translate(W/2, H/2); const s = 0.75 + 0.25*e; g.scale(s, s); g.drawImage(B, -W/2, -H/2, W, H); g.restore(); return; }
  if(kind === 'circle'){ const r = e*Math.hypot(W,H)*0.6, cx = W*0.5, cy = H*0.45;
    g.save(); g.beginPath(); g.rect(0,0,W,H); g.arc(cx, cy, Math.max(0.1, r), 0, TAU, true); g.clip('evenodd'); g.drawImage(A, 0, 0, W, H); g.restore();
    g.save(); g.beginPath(); g.arc(cx, cy, Math.max(0.1, r), 0, TAU); g.clip(); g.drawImage(B, 0, 0, W, H); g.restore(); return; }
  g.globalAlpha = 1 - e; g.drawImage(A, 0, 0, W, H); g.globalAlpha = e; g.drawImage(B, 0, 0, W, H); g.globalAlpha = 1;
}

/* draws one scene's foreground (content only) into a layer, with the slow camera push */
function sceneLayer(name, P, i, lt, dur, W, H, q, o, exitOff){
  const c = layer(name, Math.round(W*q), Math.round(H*q)), g = c.getContext('2d');
  g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,c.width,c.height); g.setTransform(q,0,0,q,0,0);
  const sc = P.scenes[i];
  if(P.camera !== false && !o.still){ const z = 1 + 0.035*ease(lt/Math.max(dur, 0.01)); g.translate(W*0.4, H*0.4); g.scale(z, z); g.translate(-W*0.4, -H*0.4); }
  const exitK = exitOff ? 0 : clamp((lt - (dur - 0.35))/0.35, 0, 1);
  if(exitK > 0){ g.globalAlpha = 1 - ease(exitK); g.translate(0, -ease(exitK)*H*0.03); }
  drawScene(g, P, sc, i, lt, dur, W, H, o);
  g.globalAlpha = 1;
  return c;
}

/* ---------- main entry ---------- */
function render(g, P, T, o){
  o = o || {}; const fmt = FORMATS[P.format] || FORMATS['9:16'], W = fmt.w, H = fmt.h, q = o.q || 1;
  g.setTransform(q,0,0,q,0,0);
  drawBg(g, P, T, W, H);
  const tl = timeline(P), n = tl.list.length; if(!n){ if(o.watermark) drawWatermark(g, W, H); return; }
  const i = sceneAt(tl, T), lt = T - tl.list[i].start, moving = (P.transition || 'mix') !== 'fade';
  let j = -1;
  if(!o.still && n > 1 && moving){ if(i > 0 && lt < TR_HALF) j = i; else if(i < n - 1 && tl.list[i+1].start - T < TR_HALF) j = i + 1; }
  if(o.hits) o.hits.length = 0;
  if(j > 0){
    const p = clamp((T - (tl.list[j].start - TR_HALF))/(2*TR_HALF), 0, 1);
    const A = sceneLayer('A', P, j-1, T - tl.list[j-1].start, tl.list[j-1].dur, W, H, q, {still:o.still}, true);
    const B = sceneLayer('B', P, j, Math.max(0, T - tl.list[j].start), tl.list[j].dur, W, H, q, {still:o.still, hits:o.hits}, true);
    compose(g, A, B, p, transitionOf(P, j), W, H);
  } else {
    const A = sceneLayer('A', P, i, lt, tl.list[i].dur, W, H, q, o, !o.still && moving && i < n - 1 ? true : !!o.still);
    g.drawImage(A, 0, 0, W, H);
  }
  /* the presenter stays on screen and changes pose between scenes */
  const sc = P.scenes[i];
  if(P.charOn !== false){
    const L = layout(W, H, true), prev = i > 0 ? P.scenes[i-1].pose : null;
    const amp = o.amp ? o.amp(T, i, lt) : synthAmp(sc, lt, T);
    C.drawChar(g, {x:L.ch.x, y:L.ch.y, h:L.ch.h, t:T, enter:o.still ? 9 : T, lt:o.still ? 9 : lt, amp, pose:sc.pose || 'idle', prevPose:prev, style:P.charStyle || 'clay', look:P.look || {}, facing:-1});
    if(o.hits) o.hits.push({key:'character', x:L.ch.x - L.ch.h*0.3, y:L.ch.y - L.ch.h, w:L.ch.h*0.6, h:L.ch.h});
  }
  if(j < 0) drawCaptions(g, P, sc, lt, W, H);
  if(o.watermark) drawWatermark(g, W, H);
}

/* sound-effect moments, for the music engine */
function sfxEvents(P){
  const tl = timeline(P), ev = [], moving = (P.transition || 'mix') !== 'fade';
  P.scenes.forEach((sc, i) => { const st = tl.list[i].start, dur = tl.list[i].dur;
    if(i > 0 && moving) ev.push(['whoosh', st - 0.22]);
    if(sc.type === 'title') ev.push(['pop', st + 0.3]);
    if(sc.type === 'list') (sc.items || []).slice(0,5).forEach((it, k) => ev.push(['pop', st + 0.75 + k*0.32]));
    if(sc.type === 'stat') ev.push(['rise', st + 0.6]);
    if(sc.type === 'quiz'){ const rv = Math.max(3.2, dur - 2.4); for(let k = 3; k >= 1; k--) ev.push(['tick', st + rv - k]); ev.push(['ding', st + rv]); }
    if(sc.type === 'cta') ev.push(['ding', st + 0.85]);
  });
  return ev.map(e => [e[0], Math.max(0, Math.round(e[1]*100)/100)]);
}

window.BSE = {FORMATS, THEMES, FONTS, TRANSITIONS, timeline, sceneAt, sceneDur, render, sfxEvents, speechWindow, layout, words};
})();
