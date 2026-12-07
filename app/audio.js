/* Beliyona Studio mobile: music and sound effects, generated on the phone (no music files to download). */
(function(){
'use strict';
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
function rrect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath(); }
const MUSIC = [['upbeat','Upbeat pop','🎉'],['groove','Afro groove','🥁'],['chill','Chill lo-fi','☕'],['corporate','Bright business','💼'],['playful','Playful (kids)','🧸'],['off','No music','🔇']];
const SR = 44100;
const mtof = m => 440*Math.pow(2, (m-69)/12);
const SONGS = {
  upbeat:   {bpm:112, prog:[[60,64,67],[55,59,62],[57,60,64],[53,57,60]], kick:[0,4,8,12], snare:[4,12], hat:[2,6,10,14], bass:[0,3,6,8,11,14], bassWave:'triangle', pad:true, pluck:[0,3,6,10,12], pluckWave:'triangle', lp:5200},
  groove:   {bpm:106, prog:[[57,60,64],[53,57,60],[60,64,67],[55,59,62]], kick:[0,7,8,14], rim:[4,12], shaker:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15], log:[3,6,10,13], pad:true, pluck:[2,9], pluckWave:'sine', lp:4200},
  chill:    {bpm:80, swing:0.14, prog:[[62,65,69,72],[55,59,62,65],[60,64,67,71],[57,60,64,67]], kick:[0,10], snare:[4,12], hat:[0,2,4,6,8,10,12,14], bass:[0,10], bassWave:'sine', keys:true, lp:2400},
  corporate:{bpm:118, prog:[[60,64,67],[57,60,64],[53,57,60],[55,59,62]], kick:[0,8], snare:[4,12], hat:[2,6,10,14], bass:[0,4,8,12], bassWave:'triangle', pad:true, pluck:[0,2,4,6,8,10,12,14], pluckWave:'triangle', lp:6000},
  playful:  {bpm:124, prog:[[60,64,67],[65,69,72],[67,71,74],[60,64,67]], kick:[0,8], snare:[4,12], bass:[0,4,8,12], bassWave:'square', bassShort:true, xylo:[0,2,3,6,8,10,11,14], lp:5000},
};
function nzBuf(oc){ if(oc._nz) return oc._nz; const b = oc.createBuffer(1, SR, SR), d = b.getChannelData(0); for(let i=0;i<d.length;i++) d[i] = Math.random()*2 - 1; return (oc._nz = b); }
function envGain(oc, t, a, peak, dec){ const g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); return g; }
function tone(oc, out, t, f, type, peak, dec, a, f2){
  a = a || 0.005; const o = oc.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if(f2) o.frequency.exponentialRampToValueAtTime(f2, t + Math.min(dec, 0.12));
  const g = envGain(oc, t, a, peak, dec); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dec + 0.05);
}
function noise(oc, out, t, ftype, freq, q, peak, dec){
  const s = oc.createBufferSource(); s.buffer = nzBuf(oc); const f = oc.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
  const g = envGain(oc, t, 0.002, peak, dec); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()*0.5); s.stop(t + dec + 0.05);
}
const sKick = (oc,o,t) => tone(oc,o,t,140,'sine',0.9,0.32,0.002,42);
const sSnare = (oc,o,t) => { noise(oc,o,t,'bandpass',1800,0.7,0.42,0.16); tone(oc,o,t,200,'triangle',0.2,0.08); };
const sRim = (oc,o,t) => { tone(oc,o,t,1700,'square',0.05,0.03); noise(oc,o,t,'bandpass',3000,4,0.18,0.04); };
const sHat = (oc,o,t,v) => noise(oc,o,t,'highpass',8000,0.5,0.16*v,0.045);
const sShaker = (oc,o,t,v) => noise(oc,o,t,'bandpass',6000,1.2,0.11*v,0.05);
function sPad(oc, out, t, notes, len){
  notes.forEach(m => [-8, 8].forEach(dt => {
    const o = oc.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt;
    const f = oc.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.35); g.gain.setValueAtTime(0.03, t + len - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
  }));
}
function sKeys(oc, out, t, notes, len){ notes.forEach(m => { tone(oc,out,t,mtof(m),'sine',0.08,Math.min(len,1.8),0.01); tone(oc,out,t,mtof(m)*2,'sine',0.018,0.5,0.01); }); }
function buildSong(oc, out, total, key){
  const S = SONGS[key] || SONGS.upbeat, st = 60/S.bpm/4, steps = Math.ceil(total/st) + 1, has = (arr, k) => !!arr && arr.indexOf(k) >= 0;
  for(let s = 0; s < steps; s++){
    let t = s*st; if(S.swing && s % 2) t += st*S.swing; if(t > total) break;
    const bar = Math.floor(s/16), k = s % 16, ch = S.prog[bar % S.prog.length], root = ch[0];
    if(has(S.kick, k)) sKick(oc, out, t);
    if(has(S.snare, k)) sSnare(oc, out, t);
    if(has(S.rim, k)) sRim(oc, out, t);
    if(has(S.hat, k)) sHat(oc, out, t, k % 4 === 2 ? 1 : 0.6);
    if(has(S.shaker, k)) sShaker(oc, out, t, k % 4 === 0 ? 1 : 0.55);
    if(has(S.bass, k)){ const f = mtof(root - 24); tone(oc,out,t,f,S.bassWave,0.3,S.bassShort ? 0.12 : st*2.2); tone(oc,out,t,f*2,'sine',0.08,S.bassShort ? 0.1 : st*1.6); }
    if(has(S.log, k)) tone(oc, out, t, mtof(root - 24 + (k === 10 ? 7 : 0))*1.6, 'sine', 0.5, 0.38, 0.003, mtof(root - 24 + (k === 10 ? 7 : 0)));
    if(k === 0 && S.pad) sPad(oc, out, t, ch, st*16);
    if(S.keys && (k === 0 || k === 8)) sKeys(oc, out, t, k === 0 ? ch : ch.slice(1), st*8);
    if(has(S.pluck, k)){ const m = ch[S.pluck.indexOf(k) % ch.length] + 12; tone(oc,out,t,mtof(m),S.pluckWave,0.08,0.28); }
    if(has(S.xylo, k)){ const m = ch[(S.xylo.indexOf(k) + bar) % ch.length] + 24; tone(oc,out,t,mtof(m),'sine',0.11,0.22,0.002); tone(oc,out,t,mtof(m)*4,'sine',0.018,0.05,0.001); }
  }
}
function sWhoosh(oc, out, t){
  const s = oc.createBufferSource(); s.buffer = nzBuf(oc); const f = oc.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
  f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.22); f.frequency.exponentialRampToValueAtTime(600, t + 0.45);
  const g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
  s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + 0.5);
}

/* tube() is only used for drawing in the desktop app; not needed here */
const voiceBuffers = new Map();
async function decodeVoice(ac, data){
  if(!data) return null; if(voiceBuffers.has(data)) return voiceBuffers.get(data);
  const res = await fetch(data); const ab = await res.arrayBuffer(); const buf = await ac.decodeAudioData(ab);
  voiceBuffers.set(data, buf); return buf;
}
let cache = {key:'', buf:null};
/* builds one stereo track with music (quieter under the voice) and sound effects for the whole video */
async function getBed(P){
  const tl = BSE.timeline(P), music = P.music || 'off', sfxOn = P.sfx !== false;
  if((music === 'off') && !sfxOn) return null;
  if(typeof OfflineAudioContext === 'undefined' || !tl.total) return null;
  const voices = P.scenes.map((sc, i) => sc.voice && sc.voice.dur ? [Math.round((tl.list[i].start + 0.35)*100)/100, Math.round(sc.voice.dur*100)/100] : null);
  const ev = sfxOn ? BSE.sfxEvents(P) : [];
  const key = JSON.stringify([Math.round(tl.total*100), music, P.musicVol, sfxOn, voices, ev]);
  if(cache.key === key) return cache.buf;
  const total = tl.total + 0.4;
  const oc = new OfflineAudioContext(2, Math.ceil(total*SR), SR);
  const master = oc.createGain(); master.connect(oc.destination);
  if(music !== 'off'){
    const duck = oc.createGain(), base = 0.6*(P.musicVol != null ? Number(P.musicVol) : 0.6), low = base*0.28, end = Math.max(1, total - 1.6);
    duck.gain.setValueAtTime(0.0001, 0); duck.gain.linearRampToValueAtTime(base, 0.7);
    voices.forEach(v => { if(!v) return; const a = Math.max(0.75, v[0] - 0.05), b = v[0] + v[1]; if(a >= end) return;
      duck.gain.setValueAtTime(base, a); duck.gain.linearRampToValueAtTime(low, a + 0.2); duck.gain.setValueAtTime(low, Math.min(end, b)); duck.gain.linearRampToValueAtTime(base, Math.min(end, b + 0.45)); });
    duck.gain.setValueAtTime(base, end); duck.gain.linearRampToValueAtTime(0.0001, total - 0.05);
    duck.connect(master);
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = (SONGS[music] || SONGS.upbeat).lp || 5000;
    const comp = oc.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    lp.connect(comp); comp.connect(duck);
    buildSong(oc, lp, total, music);
  }
  if(sfxOn){
    const fx = oc.createGain(); fx.gain.value = 0.55; fx.connect(master);
    ev.forEach(([kind, t]) => {
      if(kind === 'whoosh') sWhoosh(oc, fx, t);
      else if(kind === 'pop'){ tone(oc, fx, t, 520, 'sine', 0.3, 0.09, 0.002, 980); noise(oc, fx, t, 'highpass', 4000, 0.7, 0.06, 0.015); }
      else if(kind === 'tick'){ tone(oc, fx, t, 1200, 'square', 0.06, 0.04, 0.001); }
      else if(kind === 'rise'){ tone(oc, fx, t, 300, 'sine', 0.2, 1.4, 0.05, 900); }
      else if(kind === 'ding'){ tone(oc, fx, t, 1046.5, 'sine', 0.22, 0.9); tone(oc, fx, t, 1568, 'sine', 0.1, 0.7); }
    });
  }
  const buf = await oc.startRendering();
  cache = {key, buf};
  return buf;
}
/* a 4-second taste of a music style, for the picker */
async function sample(style){
  const P = {music:style, sfx:false, musicVol:0.8, scenes:[{type:'title', title:'x', dur:4.2}], transition:'fade'};
  return getBed(P);
}
window.BSA = {MUSIC, getBed, sample, decodeVoice};
})();
