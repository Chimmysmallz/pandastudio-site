/* Beliyona Studio mobile: presenter characters.
   Four drawing styles share one skeleton (poses, lip-sync, blinking, entrance), so any style can play any scene.
   drawChar(g, opts): opts = {x, y (feet), h (height in px), t (seconds), lt (seconds into the scene), amp (0..1 mouth),
   pose, style, look:{skin, outfit, hair, hairStyle, accent, mascot}, facing (1 or -1)} */
(function(){
'use strict';
const TAU = Math.PI*2;
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp = (a,b,t) => a + (b-a)*t;
function backOut(p){ p = clamp(p,0,1); const c = 1.9; return 1 + (c+1)*Math.pow(p-1,3) + c*Math.pow(p-1,2); }
function shade(hex, amt){ /* amt -1..1: darken / lighten */
  let c = String(hex||'#888').replace('#',''); if(c.length === 3) c = c.split('').map(x => x+x).join('');
  const n = parseInt(c,16); let r = n>>16 & 255, gg = n>>8 & 255, b = n & 255;
  const f = v => Math.round(amt < 0 ? v*(1+amt) : v + (255-v)*amt);
  return '#' + [f(r),f(gg),f(b)].map(v => clamp(v,0,255).toString(16).padStart(2,'0')).join('');
}
function rgba(hex, a){ let c = String(hex).replace('#',''); if(c.length===3) c = c.split('').map(x=>x+x).join(''); const n = parseInt(c,16); return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`; }
/* tiny seeded noise for the hand-drawn "boil" */
function hash(n){ n = Math.sin(n*127.1 + 311.7)*43758.5453; return n - Math.floor(n); }

/* ---------- poses: [backUpper, backFore, frontUpper, frontFore] in radians; 0 = hanging down, + = away from body ---------- */
const POSES = {
  idle:    t => [0.18 + Math.sin(t*1.6)*0.04, 0.12, 0.18 + Math.sin(t*1.6+1)*0.04, 0.12],
  wave:    t => [0.18, 0.12, 2.55, 0.35 + Math.sin(t*9)*0.45],
  point:   t => [2.05 + Math.sin(t*2)*0.04, 0.12, 0.2, 0.15],
  present: t => [0.95 + Math.sin(t*2.2)*0.05, 0.55, 0.95 + Math.sin(t*2.2+1.5)*0.05, 0.55],
  cheer:   t => [2.75 + Math.sin(t*7)*0.12, 0.25, 2.75 + Math.sin(t*7+2)*0.12, 0.25],
  think:   t => [0.18, 0.12, 0.55, -2.35],
  explain: t => [0.25, 0.1, 1.15 + Math.sin(t*3.2)*0.25, 1.0 + Math.sin(t*3.2)*0.3],
};
const POSE_NAMES = [['idle','Relaxed'],['wave','Wave'],['point','Point up'],['present','Open arms'],['explain','Explain'],['cheer','Celebrate'],['think','Thinking']];
function poseAngles(pose, t, prevPose, lt){
  const a = (POSES[pose] || POSES.idle)(t);
  if(prevPose && prevPose !== pose && lt != null && lt < 0.45){ const b = (POSES[prevPose] || POSES.idle)(t), k = backOut(lt/0.45); return a.map((v,i) => lerp(b[i], v, k)); }
  return a;
}
/* joint positions for an arm: side -1 = screen left, +1 = screen right */
function arm(sx, sy, side, up, fore, l1, l2){
  const ex = sx + side*Math.sin(up)*l1, ey = sy + Math.cos(up)*l1;
  const a2 = up + fore, hx = ex + side*Math.sin(a2)*l2, hy = ey + Math.cos(a2)*l2;
  return {sx, sy, ex, ey, hx, hy};
}
function blinkAmt(t, seed){ const p = (t + seed*1.7) % 3.9; return p < 0.13 ? Math.sin(p/0.13*Math.PI) : 0; }

const SKINS = ['#f6d5b8','#e8b98f','#d39b6c','#b97a4f','#9a6342','#7a4a30','#5c3a28','#3f2a1e'];
const OUTFITS = ['#ff5a4e','#7a4dff','#00b3a4','#ffb703','#2b6cb0','#e84393','#2d6a4f','#1d1d27'];
const HAIRS = ['#1b1210','#3b2416','#6b3e1f','#b5651d','#e0b252','#8c8c8c'];
const MASCOTS = [['panda','Panda'],['cat','Cat'],['robot','Robot'],['blob','Blob'],['owl','Owl']];
const STYLES = [['clay','3D / isometric'],['doodle','Hand-drawn doodle'],['comic','Comic / editorial'],['mascot','Mascot / avatar']];
const HAIR_STYLES = [['bun','Bun'],['afro','Afro'],['short','Short'],['braids','Braids'],['wrap','Head wrap'],['bald','Bald / low cut']];

/* ===================================================== 3D / ISOMETRIC (clay) ===================================================== */
function sphere(g, x, y, r, col, light){
  const gr = g.createRadialGradient(x - r*0.38, y - r*0.42, r*0.08, x, y, r*1.05);
  gr.addColorStop(0, shade(col, light == null ? 0.45 : light)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.38));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function tube(g, x1, y1, x2, y2, w, col){
  const dx = x2-x1, dy = y2-y1, L = Math.hypot(dx,dy) || 1, nx = -dy/L, ny = dx/L;
  const gr = g.createLinearGradient(x1 + nx*w/2, y1 + ny*w/2, x1 - nx*w/2, y1 - ny*w/2);
  gr.addColorStop(0, shade(col, -0.32)); gr.addColorStop(0.45, shade(col, 0.22)); gr.addColorStop(1, shade(col, -0.15));
  g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke();
}
function rrect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
function drawClay(g, o){
  const L = o.look, t = o.t, amp = o.amp, skin = L.skin, outfit = L.outfit, acc = L.accent || '#7a4dff';
  /* isometric platform */
  const pw = 46, ph = 13, th = 7;
  g.fillStyle = shade(acc, -0.45); g.beginPath(); g.moveTo(-pw,0); g.lineTo(0,ph); g.lineTo(0,ph+th); g.lineTo(-pw,th); g.closePath(); g.fill();
  g.fillStyle = shade(acc, -0.25); g.beginPath(); g.moveTo(pw,0); g.lineTo(0,ph); g.lineTo(0,ph+th); g.lineTo(pw,th); g.closePath(); g.fill();
  const tg = g.createLinearGradient(-pw,-ph,pw,ph); tg.addColorStop(0, shade(acc,0.35)); tg.addColorStop(1, acc);
  g.fillStyle = tg; g.beginPath(); g.moveTo(-pw,0); g.lineTo(0,-ph); g.lineTo(pw,0); g.lineTo(0,ph); g.closePath(); g.fill();
  g.strokeStyle = rgba('#ffffff',0.35); g.lineWidth = 0.8; g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(2, 1, 20, 6, 0, 0, TAU); g.fill();
  /* body sway */
  g.save(); g.rotate(Math.sin(t*1.3)*0.02 + amp*Math.sin(t*6.5)*0.015);
  const [bu, bf, fu, ff] = o.angles;
  const A = arm(-13, -60, -1, bu, bf, 13, 12), B = arm(13, -60, 1, fu, ff, 13, 12);
  /* back arm */
  tube(g, A.sx, A.sy, A.ex, A.ey, 8.5, outfit); tube(g, A.ex, A.ey, A.hx, A.hy, 7, skin); sphere(g, A.hx, A.hy, 4.6, skin);
  /* legs + shoes */
  tube(g, -6, -33, -7, -4, 9, shade(outfit,-0.55)); tube(g, 6, -33, 7, -4, 9, shade(outfit,-0.55));
  sphere(g, -8, -2.5, 5.2, '#2a2a33', 0.35); sphere(g, 8, -2.5, 5.2, '#2a2a33', 0.35);
  /* torso */
  const tgr = g.createRadialGradient(-8, -62, 3, 0, -50, 30); tgr.addColorStop(0, shade(outfit,0.4)); tgr.addColorStop(0.6, outfit); tgr.addColorStop(1, shade(outfit,-0.35));
  g.fillStyle = tgr; rrect(g, -17, -70, 34, 40, 15); g.fill();
  g.fillStyle = rgba('#ffffff',0.18); g.beginPath(); g.ellipse(-8, -62, 5, 8, -0.4, 0, TAU); g.fill();
  /* collar */
  g.fillStyle = shade(skin,-0.1); g.beginPath(); g.ellipse(0, -70, 6, 3, 0, 0, TAU); g.fill();
  /* front arm */
  tube(g, B.sx, B.sy, B.ex, B.ey, 8.5, outfit); tube(g, B.ex, B.ey, B.hx, B.hy, 7, skin); sphere(g, B.hx, B.hy, 4.6, skin);
  /* head */
  g.save(); g.translate(0, -88); g.rotate(Math.sin(t*1.1)*0.03 + amp*Math.sin(t*7)*0.05);
  hairBack(g, L, 'clay');
  sphere(g, -17, 2, 4, skin); sphere(g, 17, 2, 4, skin);
  sphere(g, 0, 0, 17.5, skin);
  hairFront(g, L, 'clay');
  /* eyes */
  const bl = blinkAmt(t, 0.3);
  [-6.5, 6.5].forEach(ex => {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, 0, 4.3, 5.2*(1-bl*0.92), 0, 0, TAU); g.fill();
    if(bl < 0.6){ g.fillStyle = '#2b1d16'; g.beginPath(); g.arc(ex + 0.6, 0.6, 2.9, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 0.5, -0.9, 1.1, 0, TAU); g.fill(); g.beginPath(); g.arc(ex + 1.6, 1.8, 0.5, 0, TAU); g.fill(); }
  });
  g.strokeStyle = shade(L.hair,-0.2); g.lineWidth = 1.4; g.lineCap = 'round';
  [-6.5, 6.5].forEach((ex,i) => { g.beginPath(); g.moveTo(ex-3.2, -7.5 - amp*1.2); g.quadraticCurveTo(ex, -9 - amp*1.5, ex+3.2, -7.8 - amp*1.2); g.stroke(); });
  g.fillStyle = rgba('#ff6b8a', 0.35); g.beginPath(); g.ellipse(-11, 6, 3.4, 2, 0, 0, TAU); g.ellipse(11, 6, 3.4, 2, 0, 0, TAU); g.fill();
  /* mouth */
  const mo = clamp(amp,0,1);
  g.fillStyle = '#5a1f22'; g.beginPath(); g.ellipse(0, 9, 4.6, 1.2 + mo*4.2, 0, 0, Math.PI*(mo > 0.08 ? 2 : 1)); g.fill();
  if(mo > 0.2){ g.fillStyle = '#ff7a8a'; g.beginPath(); g.ellipse(0, 10.5 + mo*1.5, 2.6, 1.3*mo + 0.5, 0, 0, TAU); g.fill(); }
  if(mo <= 0.08){ g.strokeStyle = '#5a1f22'; g.lineWidth = 1.3; g.beginPath(); g.arc(0, 6.5, 4, 0.2, Math.PI-0.2); g.stroke(); }
  g.restore();
  g.restore();
}

/* ===================================================== HAIR (shared, style-aware) ===================================================== */
function hairFill(g, L, style){ return style === 'clay' ? (() => { const gr = g.createLinearGradient(0,-20,0,8); gr.addColorStop(0, shade(L.hair,0.25)); gr.addColorStop(1, L.hair); return gr; })() : L.hair; }
function hairBack(g, L, style){
  const hs = L.hairStyle || 'bun'; g.fillStyle = hairFill(g, L, style);
  if(hs === 'afro'){ g.beginPath(); g.arc(0, -4, 24, 0, TAU); g.fill(); }
  else if(hs === 'braids'){ [-15,15].forEach(x => { for(let k=0;k<5;k++){ g.beginPath(); g.ellipse(x + (x<0?-1:1)*k*0.4, 4 + k*6.5, 3.8, 4, 0, 0, TAU); g.fill(); } }); }
  else if(hs === 'bun'){ g.beginPath(); g.arc(0, -21, 9, 0, TAU); g.fill(); }
}
function hairFront(g, L, style){
  const hs = L.hairStyle || 'bun'; g.fillStyle = hairFill(g, L, style);
  if(hs === 'bald') { g.fillStyle = rgba(L.hair, 0.35); g.beginPath(); g.arc(0, 0, 17.6, Math.PI*1.05, Math.PI*1.95); g.fill(); return; }
  if(hs === 'wrap'){ const c = L.accent || '#e84393'; g.fillStyle = style === 'clay' ? (() => { const gr = g.createLinearGradient(0,-28,0,0); gr.addColorStop(0, shade(c,0.3)); gr.addColorStop(1, shade(c,-0.2)); return gr; })() : c;
    g.beginPath(); g.moveTo(-19, -2); g.quadraticCurveTo(-24, -26, 0, -30); g.quadraticCurveTo(24, -26, 19, -2); g.quadraticCurveTo(0, -12, -19, -2); g.fill();
    g.beginPath(); g.ellipse(9, -27, 9, 6, 0.6, 0, TAU); g.fill(); return; }
  g.beginPath(); g.moveTo(-18, 2); g.quadraticCurveTo(-20, -20, 0, -19.5); g.quadraticCurveTo(20, -20, 18, 2);
  g.quadraticCurveTo(14, -9, 4, -10); g.quadraticCurveTo(-8, -6, -18, 2); g.fill();
  if(hs === 'short'){ g.beginPath(); g.ellipse(0, -13, 17, 7, 0, Math.PI, TAU); g.fill(); }
}

/* ===================================================== HAND-DRAWN DOODLE ===================================================== */
function boil(t){ return Math.floor(t*8); }
function wob(g, pts, closed, seed, amt){
  /* pts in units; draws a smooth jittery path through points */
  const j = (i,k) => (hash(seed*13.1 + i*7.7 + k) - 0.5)*amt;
  const P = pts.map((p,i) => [p[0] + j(i,1), p[1] + j(i,2)]);
  g.beginPath(); g.moveTo(P[0][0], P[0][1]);
  for(let i = 1; i < P.length + (closed ? 1 : 0); i++){
    const a = P[(i-1) % P.length], b = P[i % P.length], mx = (a[0]+b[0])/2, my = (a[1]+b[1])/2;
    g.quadraticCurveTo(a[0], a[1], mx, my);
  }
  if(closed) g.closePath(); else g.lineTo(P[P.length-1][0], P[P.length-1][1]);
}
function circlePts(cx, cy, rx, ry, n){ const p = []; for(let i=0;i<n;i++){ const a = i/n*TAU; p.push([cx + Math.cos(a)*rx, cy + Math.sin(a)*ry]); } return p; }
function inkStroke(g, w){ g.strokeStyle = '#241f1c'; g.lineWidth = w || 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
function drawDoodle(g, o){
  const L = o.look, t = o.t, amp = o.amp, s = boil(t), skin = L.skin, outfit = L.outfit;
  const fillOff = (fn, col) => { g.save(); g.translate(1.6, 1.4); g.fillStyle = col; fn(); g.fill(); g.restore(); };
  /* scribble ground */
  g.save(); wob(g, [[-26,1],[-10,0],[8,1.5],[26,0.5]], false, s+3, 1.6); inkStroke(g, 1.6); g.restore();
  g.save(); g.rotate(Math.sin(t*1.4)*0.025);
  const [bu, bf, fu, ff] = o.angles;
  const A = arm(-12, -60, -1, bu, bf, 14, 13), B = arm(12, -60, 1, fu, ff, 14, 13);
  const limb = (P, seed) => { wob(g, [[P.sx,P.sy],[P.ex,P.ey],[P.hx,P.hy]], false, seed, 1.4); inkStroke(g, 2.4);
    fillOff(() => { g.beginPath(); g.arc(P.hx, P.hy, 3.4, 0, TAU); }, skin); wob(g, circlePts(P.hx, P.hy, 3.4, 3.4, 7), true, seed+1, 0.9); inkStroke(g, 1.8); };
  limb(A, s+11);
  /* legs */
  wob(g, [[-6,-32],[-7,-16],[-8,-3]], false, s+21, 1.2); inkStroke(g, 2.4); wob(g, [[6,-32],[7,-16],[8,-3]], false, s+22, 1.2); inkStroke(g, 2.4);
  [[-10,-1.5],[10,-1.5]].forEach(([x,y],i) => { fillOff(() => { g.beginPath(); g.ellipse(x, y, 5.5, 2.8, 0, 0, TAU); }, '#3a3a46'); wob(g, circlePts(x, y, 5.5, 2.8, 8), true, s+30+i, 0.8); inkStroke(g, 1.8); });
  /* body: a-line top */
  const body = [[-11,-70],[11,-70],[16,-32],[-16,-32]];
  fillOff(() => { wob(g, body, true, 1, 0); }, outfit);
  wob(g, body, true, s+40, 1.4); inkStroke(g, 2.4);
  /* hatch shading */
  g.save(); wob(g, body, true, 1, 0); g.clip(); g.strokeStyle = rgba('#241f1c', 0.35); g.lineWidth = 1;
  for(let k = 0; k < 7; k++){ const y = -64 + k*4.6; g.beginPath(); g.moveTo(6 + hash(s+k)*2, y); g.lineTo(16, y - 5); g.stroke(); }
  g.restore();
  limb(B, s+12);
  /* head */
  g.save(); g.translate(0, -86); g.rotate(Math.sin(t*1.1)*0.04 + amp*Math.sin(t*7)*0.06);
  if((L.hairStyle||'bun') === 'afro'){ fillOff(() => { g.beginPath(); g.arc(0, -4, 21, 0, TAU); }, L.hair); wob(g, circlePts(0,-4,21,21,12), true, s+50, 1.6); inkStroke(g, 2); }
  if((L.hairStyle||'bun') === 'bun'){ fillOff(() => { g.beginPath(); g.arc(0, -19, 7.5, 0, TAU); }, L.hair); wob(g, circlePts(0,-19,7.5,7.5,8), true, s+51, 1); inkStroke(g, 2); }
  fillOff(() => { g.beginPath(); g.ellipse(0, 0, 15, 16, 0, 0, TAU); }, skin);
  wob(g, circlePts(0, 0, 15, 16, 12), true, s+52, 1.3); inkStroke(g, 2.4);
  /* hair scribble on top */
  if((L.hairStyle||'bun') === 'afro'){ g.strokeStyle = rgba('#000',0.25); g.lineWidth = 1; for(let k=0;k<9;k++){ const a = Math.PI*1.1 + k*0.11*Math.PI, r = 15.5; g.beginPath(); g.arc(Math.cos(a)*r, -4 + Math.sin(a)*r, 2.2, 0, TAU); g.stroke(); } }
  if((L.hairStyle||'bun') !== 'bald' && (L.hairStyle||'bun') !== 'afro'){
    const hs = L.hairStyle === 'wrap' ? (L.accent || '#e84393') : L.hair;
    fillOff(() => { g.beginPath(); g.moveTo(-15,-2); g.quadraticCurveTo(-16,-19,0,-17.5); g.quadraticCurveTo(16,-19,15,-2); g.quadraticCurveTo(6,-11,-15,-2); }, hs);
    wob(g, [[-15,-2],[-13,-13],[0,-17.5],[13,-13],[15,-2],[5,-9]], false, s+53, 1.1); inkStroke(g, 2);
    if(L.hairStyle === 'wrap'){ wob(g, circlePts(8,-21,7,5,8), true, s+54, 1); g.save(); g.fillStyle = hs; g.fill(); g.restore(); inkStroke(g, 2); }
  }
  /* face */
  const bl = blinkAmt(t, 0.7);
  g.fillStyle = '#241f1c';
  [-5.5, 5.5].forEach(ex => { if(bl > 0.5){ g.beginPath(); g.moveTo(ex-2.5, 1); g.lineTo(ex+2.5, 1); inkStroke(g, 1.8); } else { g.beginPath(); g.ellipse(ex, 0.5, 1.9, 2.5, 0, 0, TAU); g.fill(); } });
  g.fillStyle = rgba('#ff6b6b', 0.45); g.beginPath(); g.ellipse(-9.5, 6, 2.8, 1.6, 0, 0, TAU); g.ellipse(9.5, 6, 2.8, 1.6, 0, 0, TAU); g.fill();
  if(amp > 0.1){ g.fillStyle = '#6a2a2a'; wob(g, circlePts(0, 8.5, 3.4, 1 + amp*3.6, 8), true, s+60, 0.6); g.fill(); inkStroke(g, 1.6); }
  else { wob(g, [[-3.5,7.5],[0,9.5],[3.5,7.5]], false, s+61, 0.5); inkStroke(g, 1.8); }
  g.restore();
  g.restore();
}

/* ===================================================== COMIC / EDITORIAL ===================================================== */
function halftone(g, clipFn, col, fromX, toX, top, bottom, step){
  g.save(); clipFn(); g.clip(); g.fillStyle = col;
  for(let y = top; y < bottom; y += step) for(let x = fromX; x < toX; x += step){
    const k = clamp((x - fromX)/(toX - fromX), 0, 1), r = step*0.42*k; if(r < 0.15) continue;
    g.beginPath(); g.arc(x + ((y/step)%2 ? step/2 : 0), y, r, 0, TAU); g.fill();
  }
  g.restore();
}
function drawComic(g, o){
  const L = o.look, t = o.t, amp = o.amp, skin = L.skin, outfit = L.outfit, INK = '#15131a', W2 = 2.2;
  const ink = () => { g.strokeStyle = INK; g.lineWidth = W2; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(0, 0, 22, 4, 0, 0, TAU); g.fill();
  g.save(); g.rotate(Math.sin(t*1.3)*0.018);
  const [bu, bf, fu, ff] = o.angles;
  const A = arm(-10, -68, -1, bu, bf, 17, 16), B = arm(10, -68, 1, fu, ff, 17, 16);
  const limb = (P, col) => {
    g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = 8.4; g.beginPath(); g.moveTo(P.sx,P.sy); g.lineTo(P.ex,P.ey); g.lineTo(P.hx,P.hy); g.stroke();
    g.strokeStyle = col; g.lineWidth = 4.6; g.beginPath(); g.moveTo(P.sx,P.sy); g.lineTo(P.ex,P.ey); g.stroke();
    g.strokeStyle = skin; g.beginPath(); g.moveTo(P.ex,P.ey); g.lineTo(P.hx,P.hy); g.stroke();
    g.fillStyle = skin; g.beginPath(); g.arc(P.hx, P.hy, 3.4, 0, TAU); g.fill(); ink();
  };
  limb(A, shade(outfit,-0.15));
  /* long legs, trousers */
  const pants = L.pants || '#23233a';
  [[-5,-1],[5,1]].forEach(([x,d]) => { g.fillStyle = pants; g.beginPath(); g.moveTo(x-4.5,-40); g.lineTo(x+4.5,-40); g.lineTo(x+3.2+d,-4); g.lineTo(x-3.2+d,-4); g.closePath(); g.fill(); ink(); });
  [[-6,-2],[7,-2]].forEach(([x,y]) => { g.fillStyle = '#f5f1ea'; g.beginPath(); g.ellipse(x + (x<0?-2:2), y, 6, 2.8, 0, 0, TAU); g.fill(); ink(); });
  /* torso: shirt */
  const torso = () => { g.beginPath(); g.moveTo(-12,-72); g.quadraticCurveTo(0,-76,12,-72); g.lineTo(14,-38); g.lineTo(-14,-38); g.closePath(); };
  g.fillStyle = outfit; torso(); g.fill();
  halftone(g, torso, rgba(INK, 0.55), 0, 15, -76, -36, 2.6);
  torso(); ink();
  /* collar v */
  g.fillStyle = skin; g.beginPath(); g.moveTo(-4,-73); g.lineTo(0,-66); g.lineTo(4,-73); g.closePath(); g.fill(); ink();
  limb(B, outfit);
  /* neck + head (small, editorial proportions) */
  g.fillStyle = skin; g.fillRect(-2.6, -80, 5.2, 7); g.strokeStyle = INK; g.lineWidth = W2; g.strokeRect(-2.6,-80,5.2,7);
  g.save(); g.translate(0, -90); g.rotate(Math.sin(t*1.1)*0.035 + amp*Math.sin(t*7)*0.06);
  const hs = L.hairStyle || 'bun';
  g.fillStyle = hs === 'wrap' ? (L.accent || '#e84393') : L.hair;
  if(hs === 'afro'){ g.beginPath(); g.arc(0,-3,15,0,TAU); g.fill(); ink(); }
  if(hs === 'bun'){ g.beginPath(); g.arc(3,-15,6,0,TAU); g.fill(); ink(); }
  if(hs === 'braids'){ g.beginPath(); g.moveTo(-9,0); g.quadraticCurveTo(-13,16,-6,24); g.lineTo(-3,22); g.quadraticCurveTo(-8,12,-6,0); g.fill(); ink(); }
  const head = () => { g.beginPath(); g.ellipse(0, 0, 10, 11.5, 0, 0, TAU); };
  g.fillStyle = skin; head(); g.fill();
  halftone(g, head, rgba(shade(skin,-0.5), 0.5), 2, 11, -12, 12, 2.2);
  head(); ink();
  /* hair cap */
  if(hs !== 'bald'){
    g.fillStyle = hs === 'wrap' ? (L.accent || '#e84393') : L.hair;
    g.beginPath(); g.moveTo(-10.5,1); g.quadraticCurveTo(-12,-13,0,-12.5); g.quadraticCurveTo(12,-13,10.5,-1); g.quadraticCurveTo(2,-7,-5,-6); g.quadraticCurveTo(-8,-3,-10.5,1); g.fill(); ink();
    if(hs === 'wrap'){ g.beginPath(); g.ellipse(6,-14,7,4.5,0.5,0,TAU); g.fill(); ink(); }
  }
  /* face: profile-ish 3/4 */
  const bl = blinkAmt(t, 1.1);
  g.strokeStyle = INK; g.lineWidth = 1.5;
  [[-3.2,0],[4,0]].forEach(([ex]) => { g.beginPath(); if(bl > 0.5){ g.moveTo(ex-1.8,1); g.lineTo(ex+1.8,1); g.stroke(); } else { g.fillStyle = INK; g.arc(ex, 0.8, 1.25, 0, TAU); g.fill(); } });
  g.beginPath(); g.moveTo(-5,-3.5 - amp); g.lineTo(-1.5,-4 - amp); g.moveTo(2.5,-4 - amp); g.lineTo(6,-3.5 - amp); g.stroke();
  g.beginPath(); g.moveTo(1, 2); g.lineTo(2, 4.6); g.lineTo(0.6, 5); g.stroke();
  if(amp > 0.1){ g.fillStyle = '#7a2230'; g.beginPath(); g.ellipse(0.5, 7.6, 2.8, 0.8 + amp*2.6, 0, 0, TAU); g.fill(); g.stroke(); }
  else { g.beginPath(); g.moveTo(-2, 7.2); g.quadraticCurveTo(0.5, 8.8, 3, 7.2); g.stroke(); }
  g.restore();
  g.restore();
}

/* ===================================================== MASCOTS / AVATARS ===================================================== */
function eyes(g, x, y, r, t, seed, amp, iris){
  const bl = blinkAmt(t, seed);
  [-1, 1].forEach(s => {
    const ex = x + s*r*1.25;
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, y, r, r*1.12*(1 - bl*0.9), 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.6; g.stroke();
    if(bl < 0.6){ g.fillStyle = iris || '#1c1530'; g.beginPath(); g.arc(ex + r*0.15, y + r*0.12, r*0.6, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - r*0.12, y - r*0.2, r*0.24, 0, TAU); g.fill(); }
  });
}
function mouthOpen(g, x, y, w, amp){
  if(amp > 0.1){ g.fillStyle = '#4a1824'; g.beginPath(); g.ellipse(x, y, w, 0.8 + amp*w*0.9, 0, 0, TAU); g.fill();
    g.fillStyle = '#ff7a95'; g.beginPath(); g.ellipse(x, y + amp*w*0.45, w*0.55, amp*w*0.35 + 0.3, 0, 0, TAU); g.fill(); }
  else { g.strokeStyle = '#2b1d2a'; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath(); g.arc(x, y - w*0.6, w*0.9, 0.35, Math.PI - 0.35); g.stroke(); }
}
function drawMascot(g, o){
  const L = o.look, t = o.t, amp = o.amp, kind = L.mascot || 'panda', acc = L.outfit || '#ff5a4e';
  const sq = 1 + amp*0.05*Math.sin(t*14), bounce = Math.abs(Math.sin(t*2.2))*2;
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(0, 0, 24 - bounce, 5, 0, 0, TAU); g.fill();
  g.save(); g.translate(0, -bounce); g.scale(1/sq, sq);
  const [bu, bf, fu, ff] = o.angles;
  if(kind === 'blob'){
    const col = acc, R = 30;
    const wob2 = a => R + Math.sin(a*3 + t*3)*1.6 + Math.sin(a*5 - t*2)*1.1;
    const gr = g.createRadialGradient(-10, -50, 4, 0, -36, 40); gr.addColorStop(0, shade(col,0.5)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col,-0.35));
    g.fillStyle = gr; g.beginPath();
    for(let i = 0; i <= 40; i++){ const a = i/40*TAU, r = wob2(a); const x = Math.cos(a)*r, y = -34 + Math.sin(a)*r*1.05; i ? g.lineTo(x, Math.min(y, -1)) : g.moveTo(x, Math.min(y,-1)); }
    g.closePath(); g.fill();
    [[-1,bu,bf],[1,fu,ff]].forEach(([s,u,f]) => { const P = arm(s*27, -30, s, u, f*0.5, 9, 7); g.strokeStyle = shade(col,-0.1); g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(P.sx,P.sy); g.quadraticCurveTo(P.ex,P.ey,P.hx,P.hy); g.stroke(); });
    eyes(g, 0, -44, 6.2, t, 0.2, amp); mouthOpen(g, 0, -28, 5, amp);
    g.fillStyle = rgba('#ffffff',0.35); g.beginPath(); g.ellipse(-14, -54, 5, 8, -0.5, 0, TAU); g.fill();
  } else if(kind === 'robot'){
    const body = '#cfd7e6', dark = '#4a5468';
    [[-1,bu,bf],[1,fu,ff]].forEach(([s,u,f]) => { const P = arm(s*16, -46, s, u, f, 13, 12); tube(g,P.sx,P.sy,P.ex,P.ey,5,'#8e99ad'); tube(g,P.ex,P.ey,P.hx,P.hy,5,'#8e99ad'); sphere(g,P.hx,P.hy,4.4,acc); });
    tube(g,-7,-24,-7,-4,6,'#8e99ad'); tube(g,7,-24,7,-4,6,'#8e99ad');
    const bg = g.createLinearGradient(-16,-50,16,-22); bg.addColorStop(0, '#eef2f8'); bg.addColorStop(1, '#aab4c6');
    g.fillStyle = bg; rrect(g, -16, -52, 32, 30, 6); g.fill();
    g.fillStyle = acc; rrect(g, -7, -44, 14, 9, 2); g.fill();
    g.save(); g.translate(0, -70); g.rotate(Math.sin(t*1.4)*0.05);
    g.strokeStyle = dark; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0,-15); g.lineTo(0,-23); g.stroke();
    sphere(g, 0, -24, 3.2, amp > 0.1 ? '#ff4d6d' : acc);
    const hg = g.createLinearGradient(-18,-15,18,15); hg.addColorStop(0,'#f5f8fc'); hg.addColorStop(1, body);
    g.fillStyle = hg; rrect(g, -19, -16, 38, 30, 9); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.15)'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = '#1b2233'; rrect(g, -15, -11, 30, 19, 6); g.fill();
    const bl = blinkAmt(t, 0.9);
    g.fillStyle = '#5ef2ff'; g.shadowColor = '#5ef2ff'; g.shadowBlur = 4;
    [-6, 6].forEach(x => { g.beginPath(); g.ellipse(x, -4, 3, 3.4*(1-bl*0.9), 0, 0, TAU); g.fill(); });
    for(let k = 0; k < 5; k++){ const h = 0.8 + amp*(2.5 + Math.sin(t*20 + k*1.7)*1.6); g.fillRect(-6 + k*2.8, 3.5 - h/2, 1.6, h); }
    g.shadowBlur = 0; g.restore();
  } else {
    /* animals: panda, cat, owl share a round body */
    const fur = kind === 'panda' ? '#f7f7f4' : kind === 'cat' ? '#f4a24b' : '#a77b52';
    const dark = kind === 'panda' ? '#202026' : kind === 'cat' ? '#c76b1c' : '#6b4a2e';
    const belly = kind === 'owl' ? '#f1dcc0' : kind === 'cat' ? '#fde3c4' : '#ffffff';
    [[-1,bu,bf],[1,fu,ff]].forEach(([s,u,f]) => { const P = arm(s*16, -38, s, u, f*0.7, 10, 9); tube(g,P.sx,P.sy,P.ex,P.ey,8,kind==='panda'?dark:fur); tube(g,P.ex,P.ey,P.hx,P.hy,8,kind==='panda'?dark:fur); });
    sphere(g, -9, -4, 6.5, kind==='panda'?dark:fur, 0.3); sphere(g, 9, -4, 6.5, kind==='panda'?dark:fur, 0.3);
    sphere(g, 0, -28, 21, fur, 0.35);
    g.fillStyle = belly; g.beginPath(); g.ellipse(0, -24, 13, 14, 0, 0, TAU); g.fill();
    /* scarf in the accent colour */
    g.fillStyle = acc; rrect(g, -15, -48, 30, 7, 3.5); g.fill(); g.fillRect(6, -44, 6, 12);
    g.save(); g.translate(0, -64); g.rotate(Math.sin(t*1.2)*0.05 + amp*Math.sin(t*7)*0.05);
    if(kind === 'cat'){ [[-1],[1]].forEach(([s]) => { g.fillStyle = fur; g.beginPath(); g.moveTo(s*8,-15); g.lineTo(s*18,-27); g.lineTo(s*19,-9); g.fill(); g.fillStyle = '#ffb4b4'; g.beginPath(); g.moveTo(s*11,-15); g.lineTo(s*17,-23); g.lineTo(s*17,-12); g.fill(); }); }
    if(kind === 'panda'){ sphere(g, -15, -15, 7, dark, 0.25); sphere(g, 15, -15, 7, dark, 0.25); }
    if(kind === 'owl'){ [[-1],[1]].forEach(([s]) => { g.fillStyle = dark; g.beginPath(); g.moveTo(s*10,-14); g.lineTo(s*17,-25); g.lineTo(s*19,-10); g.fill(); }); }
    sphere(g, 0, 0, 20, fur, 0.4);
    if(kind === 'cat'){ g.fillStyle = dark; [-1,0,1].forEach(k => { g.beginPath(); g.ellipse(k*5, -16, 1.4, 4, 0, 0, TAU); g.fill(); }); }
    if(kind === 'panda'){ g.fillStyle = dark; [-1,1].forEach(s => { g.beginPath(); g.ellipse(s*7.5, -1, 6, 7.5, s*0.5, 0, TAU); g.fill(); }); }
    if(kind === 'owl'){ g.fillStyle = belly; [-1,1].forEach(s => { g.beginPath(); g.arc(s*7.5, -1, 8, 0, TAU); g.fill(); }); }
    eyes(g, 0, -1, kind === 'owl' ? 5.6 : 4.6, t, 0.5, amp, kind === 'owl' ? '#3a2a10' : null);
    if(kind === 'owl'){ g.fillStyle = '#f0a030'; g.beginPath(); g.moveTo(-2.6,5); g.lineTo(2.6,5); g.lineTo(0,10); g.fill(); mouthOpen(g, 0, 13, 3, amp); }
    else { g.fillStyle = kind === 'cat' ? '#e0607a' : '#202026'; g.beginPath(); g.ellipse(0, 7, 2.6, 1.8, 0, 0, TAU); g.fill(); mouthOpen(g, 0, 12, 3.6, amp); }
    if(kind === 'cat'){ g.strokeStyle = 'rgba(60,30,10,0.6)'; g.lineWidth = 0.7; [-1,1].forEach(s => { for(let k=-1;k<=1;k++){ g.beginPath(); g.moveTo(s*6, 9 + k*1.6); g.lineTo(s*17, 8 + k*3.2); g.stroke(); } }); }
    g.fillStyle = rgba('#ff6b8a', 0.3); g.beginPath(); g.ellipse(-12, 8, 3.4, 2, 0, 0, TAU); g.ellipse(12, 8, 3.4, 2, 0, 0, TAU); g.fill();
    g.restore();
  }
  g.restore();
}

/* ===================================================== entry point ===================================================== */
const DRAW = {clay: drawClay, doodle: drawDoodle, comic: drawComic, mascot: drawMascot};
function drawChar(g, o){
  const style = DRAW[o.style] ? o.style : 'clay';
  const en = o.enter == null ? 9 : o.enter;
  const pop = en < 0.55 ? backOut(en/0.55) : 1;
  if(pop <= 0.001) return;
  const k = o.h/100;
  g.save(); g.translate(o.x, o.y); g.scale(k*(o.facing || 1)*pop, k*pop);
  const lt = o.lt == null ? 9 : o.lt, hop = lt < 0.5 ? Math.sin(clamp(lt/0.5,0,1)*Math.PI)*5 : 0;
  g.translate(0, -hop);
  const oo = Object.assign({}, o, {angles: poseAngles(o.pose, o.t, o.prevPose, o.lt), look: Object.assign({skin: SKINS[3], outfit: OUTFITS[0], hair: HAIRS[0], hairStyle:'bun', accent:'#7a4dff', mascot:'panda'}, o.look || {})});
  DRAW[style](g, oo);
  g.restore();
}
window.CHARS = {drawChar, STYLES, MASCOTS, SKINS, OUTFITS, HAIRS, HAIR_STYLES, POSE_NAMES, shade, rgba, backOut};
})();
