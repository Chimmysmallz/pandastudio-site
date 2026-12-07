/* Beliyona Studio mobile: accounts (Firebase) and monthly plans (Paystack). Prices here are display only;
   the payment server (hype-pay Worker, STUDIO_PLANS) is the source of truth. Change both together. */
(function(){
'use strict';
const FIREBASE_CONFIG = {
  apiKey:"AIzaSyBpCIEYwYYcaQCoT3EjcOfnhoMKT5fgJEE", authDomain:"hypeactive-ba75d.firebaseapp.com",
  projectId:"hypeactive-ba75d", appId:"1:570520379606:web:5164a779a8ef048d686977", messagingSenderId:"570520379606"
};
const PAYSTACK_KEY = "pk_live_bb6b03ae080b4cf21a9826d4df30fbbd939d180f"; /* public key, safe to publish */
const WORKER = "https://hype-pay.chidexnwabulue.workers.dev";
const PLANS = {
  lite:      {name:'Lite', price:2000, kobo:200000, perks:['5 video downloads a month','No watermark, full HD','Every size, style and template']},
  unlimited: {name:'Unlimited', price:5000, kobo:500000, perks:['Unlimited video downloads','No watermark, full HD','Every size, style and template','Best for businesses and creators']},
};
let AUTH = null, user = null;
const status = {active:false, plan:'', left:0, expiresAt:0, checked:false};
const listeners = [];
function emit(){ listeners.forEach(f => { try { f(status, user); } catch(e){} }); }
function onChange(f){ listeners.push(f); }

try { if(window.firebase){ firebase.initializeApp(FIREBASE_CONFIG); AUTH = firebase.auth(); } } catch(e){ AUTH = null; }

async function call(path, body){
  if(!user) throw new Error('Sign in first.');
  const token = await user.getIdToken();
  const r = await fetch(WORKER + path, {method:'POST', headers:{'content-type':'application/json', authorization:'Bearer ' + token}, body:JSON.stringify(body || {})});
  let j = {}; try { j = await r.json(); } catch(e){}
  j.httpStatus = r.status; return j;
}
async function refresh(){
  if(!user){ Object.assign(status, {active:false, plan:'', left:0, expiresAt:0, checked:true}); emit(); return status; }
  try { const j = await call('/studio/me'); Object.assign(status, {active:!!j.active, plan:j.plan || '', left:j.left || 0, expiresAt:j.expiresAt || 0, checked:true}); }
  catch(e){ status.checked = true; }
  emit(); return status;
}
if(AUTH){ AUTH.onAuthStateChanged(u => { user = u && !u.isAnonymous ? u : null; refresh(); }); }
else setTimeout(() => { status.checked = true; emit(); }, 0);

function errText(e){
  const c = String((e && e.code) || ''); const m = {
    'auth/invalid-email':'That email address looks wrong.', 'auth/missing-password':'Enter your password.', 'auth/weak-password':'Use at least 8 characters, with a number.',
    'auth/email-already-in-use':'That email already has an account. Tap Sign in.', 'auth/wrong-password':'Wrong email or password.', 'auth/invalid-credential':'Wrong email or password.',
    'auth/invalid-login-credentials':'Wrong email or password.', 'auth/user-not-found':'No account with that email. Tap Create account.', 'auth/too-many-requests':'Too many tries. Wait a minute and try again.',
    'auth/network-request-failed':'No connection. Try again when you are online.', 'auth/popup-closed-by-user':'Sign-in was closed before it finished.', 'auth/cancelled-popup-request':'Sign-in was closed before it finished.',
    'auth/popup-blocked':'Your browser blocked the sign-in window. Allow pop-ups, or use email below.', 'auth/unauthorized-domain':'Sign-in is not set up for this website yet. Please try again later.',
    'auth/operation-not-allowed':'This sign-in method is not switched on yet. Use email instead.'};
  return m[c] || (e && e.message) || 'Something went wrong. Try again.';
}
async function google(){
  const p = new firebase.auth.GoogleAuthProvider();
  try { await AUTH.signInWithPopup(p); }
  catch(e){ if(String(e && e.code) === 'auth/popup-blocked' || String(e && e.code) === 'auth/operation-not-supported-in-this-environment'){ await AUTH.signInWithRedirect(p); return; } throw e; }
}
const signIn = (e, p) => AUTH.signInWithEmailAndPassword(e, p);
async function create(e, p){ const r = await AUTH.createUserWithEmailAndPassword(e, p); try { await r.user.sendEmailVerification(); } catch(x){} return r; }
const reset = (e) => AUTH.sendPasswordResetEmail(e);
const signOut = () => AUTH && AUTH.signOut();

/* Paystack checkout, then wait for the payment server to record the plan */
function buy(plan, onDone, onErr){
  const P = PLANS[plan]; if(!P) return onErr('Unknown plan.');
  if(!user) return onErr('Sign in first.');
  if(!window.PaystackPop) return onErr('Payments could not load. Check your connection and try again.');
  const before = status.expiresAt;
  try {
    const h = PaystackPop.setup({key:PAYSTACK_KEY, email:user.email, amount:P.kobo, currency:'NGN',
      metadata:{kind:'studio', plan, uid:user.uid, custom_fields:[{display_name:'Product', variable_name:'product', value:'Beliyona Studio ' + P.name}]},
      callback: function(){ let n = 0; const tick = () => { refresh().then(s => { if(s.active && (s.plan === plan) && s.expiresAt !== before) onDone(s); else if(++n < 20) setTimeout(tick, 2000); else onErr('Payment received. Your plan can take a minute to show. Pull down to refresh, or reopen the app.'); }); }; tick(); },
      onClose: function(){} });
    h.openIframe();
  } catch(e){ onErr('Could not open payment. Try again.'); }
}
/* asks the server for one download; Lite plans count down */
async function claimDownload(vid){ return call('/studio/download', {vid}); }

window.BSAcct = {PLANS, status, onChange, refresh, user: () => user, google, signIn, create, reset, signOut, buy, claimDownload, errText, ready: () => !!AUTH};
})();
