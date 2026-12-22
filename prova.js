// Prove automatiche con dati finti e un finto Google condiviso tra più dispositivi. Uso: node prova.js
const {chromium}=require('playwright'), fs=require('fs'), assert=require('assert');
const FB=`window.firebase={apps:[],initializeApp(){this.apps.push(1)}};
const snap=r=>({exists:!!r,metadata:{},data:()=>({dati:r})}), c={collection:()=>c,doc:()=>c,onSnapshot(f){window.arriva=async()=>f(snap(await rget()));return()=>{}},
  async runTransaction(f){let w;const r=await f({get:async()=>snap(await rget()),set:(_,d)=>{w=d.dati}});if(w)await rset(w);return r}};
firebase.firestore=Object.assign(()=>c,{FieldValue:{serverTimestamp:()=>0}});
firebase.auth=Object.assign(()=>({getRedirectResult:async()=>{},onAuthStateChanged:f=>setTimeout(()=>f({uid:'u',email:'prova'}),50)}),{GoogleAuthProvider:function(){}});`;
const cod=(id,o)=>({id,nome:id,categoria:'Presenza',colore:'#2563A8',lavorativo:true,attivo:true,...o});
const reg=(t,giorni={},extra={})=>{ const anni={'2026':{giorni:{}}}; for(const [d,r] of Object.entries(giorni)) (anni[d.slice(0,4)] ||= {giorni:{}}).giorni[d]=r;
  return {config:{dataInizio:'2025-09-25',codici:[cod('lavoro'),cod('scambi'),cod('congedo',{lavorativo:false,scalaCongedo:true}),cod('malattia',{lavorativo:false}),cod('riposo',{lavorativo:false}),cod('festivita',{lavorativo:false})],
    parametri:{'2026':{congedoSpettante:29,permessiMensiliOre:4}},migrazioni:['41bis-ordine-in-lavoro','permessi-mensili-4h'],...extra},anni,meta:{ultimaModifica:t}}; };
const g=(t,o)=>({codice:'lavoro',modificatoIl:t,...o});
let remoto=null; const nelCloud=d=>remoto.anni[d.slice(0,4)]?.giorni[d];
(async()=>{
  const b=await chromium.launch();
  const passa=async(p,n=8)=>{ for(let i=0;i<n;i++){ await p.clock.runFor(500); await p.waitForTimeout(40); } };
  const apri=async(dati,ora,rete=true)=>{
    const p=await (await b.newContext({viewport:{width:360,height:740}})).newPage(); p.rete=rete; p.on('pageerror',e=>{ console.error('ERRORE PAGINA',e.message); process.exitCode=1; });
    await p.exposeFunction('rget',()=>remoto); await p.exposeFunction('rset',d=>{ remoto=d; });
    await p.route('**/*',r=>{ const u=new URL(r.request().url());
      if(u.host.includes('gstatic')&&p.rete) return r.fulfill({contentType:'text/javascript',body:u.pathname.includes('app-compat')?FB:''});
      const f=__dirname+(u.pathname==='/'?'/index.html':u.pathname); return u.host==='app'&&fs.existsSync(f)?r.fulfill({path:f}):r.abort(); });
    await p.clock.install({time:new Date(ora)});
    await p.addInitScript(l=>{ if(location.host==='app'&&l&&!localStorage.getItem('registroPresenze.v1')) localStorage.setItem('registroPresenze.v1',l); },dati&&JSON.stringify(dati));
    await p.goto('http://app/'); await passa(p); return p; };
  const prova=async(nome,f)=>{ remoto=null; try{ await f(); console.log('ok  ',nome); }catch(e){ console.log('NO  ',nome,'\n    ',e.message.split('\n').slice(0,6).join('\n     ')); process.exitCode=1; } };
  const D1='2026-12-01T10:00:00Z', D2='2026-12-20T10:00:00Z', D3='2026-12-20T10:05:00Z';

  await prova('capodanno: un PC vecchio non cancella i dati nuovi',async()=>{
    remoto=reg('2026-12-31T18:00:00Z',{'2026-12-30':g('2026-12-30T18:00:00Z')}); remoto.anni['2027']={giorni:{}}; remoto.config.parametri['2027']={congedoSpettante:29};
    const p=await apri(reg(D1),'2027-01-02T09:00:00');
    assert(nelCloud('2026-12-30')); assert.equal(remoto.config.parametri['2027'].congedoSpettante,29); assert(await p.evaluate(()=>!!dayRec('2026-12-30'))); });
  await prova('due dispositivi si uniscono, vince la giornata più recente',async()=>{
    remoto=reg(D2,{'2026-12-18':g(D2),'2026-12-17':g(D3,{note:'nuova'})}); const p=await apri(reg(D3,{'2026-12-19':g(D3),'2026-12-17':g(D2,{note:'vecchia'})}),'2026-12-22T09:00:00');
    assert(nelCloud('2026-12-18')&&nelCloud('2026-12-19')); assert.equal(nelCloud('2026-12-17').note,'nuova');
    remoto.anni['2026'].giorni['2026-12-16']=g('2026-12-22T08:30:00Z'); await p.evaluate(()=>arriva()); assert(await p.evaluate(()=>!!dayRec('2026-12-16'))); });
  await prova('una giornata svuotata non ricompare',async()=>{
    const v=reg(D2,{'2026-12-18':g(D2)}); remoto=reg(D2,{'2026-12-18':g(D2)});
    const p=await apri(v,'2026-12-22T09:00:00'); await p.evaluate(()=>openDay('2026-12-18')); await p.click('#shClear'); await passa(p); assert(!nelCloud('2026-12-18'));
    await apri(v,'2026-12-22T10:00:00'); assert(!nelCloud('2026-12-18')); });
  await prova('il ripristino vince, ma le modifiche successive restano',async()=>{
    const cur=reg(D2,{'2026-12-10':g(D2)}); remoto=reg(D2,{'2026-12-10':g(D2)}); const p=await apri(cur,'2026-12-22T09:00:00');
    await p.evaluate(d=>Store.replaceAll(d),reg(D1,{'2026-12-01':g(D1)})); await passa(p); assert(!nelCloud('2026-12-10')&&nelCloud('2026-12-01'));
    cur.anni['2026'].giorni['2026-12-22']=g('2026-12-22T09:30:00Z'); await apri(cur,'2026-12-22T10:00:00'); assert(!nelCloud('2026-12-10')&&nelCloud('2026-12-22')); });
  await prova('un vecchio backup su un dispositivo vuoto non sovrascrive i dati online',async()=>{
    remoto=reg(D2,{'2026-12-18':g(D2)}); const p=await apri(null,'2026-12-22T09:00:00',false); await p.evaluate(d=>Store.replaceAll(d),reg(D1,{'2026-12-01':g(D1)}));
    p.rete=true; await p.evaluate(()=>dispatchEvent(new Event('online'))); await passa(p); assert(nelCloud('2026-12-18')&&nelCloud('2026-12-01')); });
  await prova('partenza senza rete: al ritorno si ricollega',async()=>{
    remoto=reg(D1); const p=await apri(reg(D1),'2026-12-22T09:00:00',false); await p.evaluate(()=>{ S.anni['2026'].giorni['2026-12-21']={codice:'lavoro',modificatoIl:new Date().toISOString()}; Store.touch('anno:2026'); }); await passa(p);
    p.rete=true; await p.evaluate(()=>dispatchEvent(new Event('online'))); await passa(p); assert(nelCloud('2026-12-21')); });
  await prova('unione: stesso risultato da entrambi i lati',async()=>{
    const p=await apri(reg(D1),'2026-12-22T09:00:00'); const ko=await p.evaluate(()=>{ let n=0; const T=['',1,2,3,4].map(x=>x&&'2026-12-0'+x), R=a=>a[Math.random()*a.length|0], m=()=>{ const x=clone(S);
        x.anni['2026'].giorni={}; for(const d of ['2026-12-01','2026-12-02','2026-12-03']) if(Math.random()<.7) x.anni['2026'].giorni[d]={modificatoIl:R(T),note:R(['a','b'])};
        x.meta.cancellati=Math.random()<.4?{'2026-12-02':R(T.slice(1))}:{}; if(Math.random()<.4) x.meta.ripristinatoIl=R(T); x.meta.configIl=R(T); x.config.dataInizio=R(['2025-09-25','2025-09-26']); return x; };
      for(let i=0;i<3000;i++){ const a=m(),b=m(),u=unisci(a,b); if(canon(u)!==canon(unisci(b,a))||canon(unisci(u,b))!==canon(u)) n++; } return n; }); assert.equal(ko,0); });
  const rot={rotazionePom:{rif:'2027-01-04',ciclo:3,dal:'2026-12-19'}};
  await prova('cambiare la rotazione non cambia i mesi passati',async()=>{
    const p=await apri(reg(D1,Object.fromEntries(['04','05','07','08','12'].map(x=>['2027-01-'+x,g(D1)])),rot),'2027-02-02T09:00:00'); const n=()=>p.evaluate(()=>stats('2027-01-01','2027-01-31').turniPomLav);
    assert.equal(await n(),4); await p.evaluate(()=>{ UI.setSec='generali'; setTab('impostazioni'); }); await p.fill('#rRif','2027-01-11'); await p.click('#rOn'); assert.equal(await n(),4); await p.click('#rOff'); assert.equal(await n(),4); });
  await prova('giorno passato: si salva quello che mostra la casella Pomeriggio',async()=>{
    const p=await apri(reg(D1,{'2027-01-02':g(D1)},rot),'2027-01-07T09:00:00'); const casella=()=>p.isChecked('#fTurno'), apriG=d=>p.evaluate(d=>openDay(d),d), salva=async()=>{ await p.click('#shSave'); await p.waitForTimeout(80); };
    await apriG('2027-01-05'); await p.click('#chips [data-c=lavoro]'); assert(await casella()); await salva(); assert(await p.evaluate(()=>isPom('2027-01-05')));
    await apriG('2027-01-04'); await p.click('#chips [data-c=lavoro]'); await p.click('#fTurno'); await salva(); assert(!await p.evaluate(()=>isPom('2027-01-04')));
    await apriG('2027-01-05'); await p.click('#chips [data-c=lavoro]'); await p.click('#chips [data-c=malattia]'); assert(!await casella()); await salva(); assert(!await p.evaluate(()=>isPom('2027-01-05'))); });
  await prova('il tasto indietro chiude solo la giornata',async()=>{
    const p=await apri(reg(D1),'2026-12-22T09:00:00'); await p.evaluate(()=>openDay('2026-12-21')); await p.evaluate(()=>history.back()); await p.waitForTimeout(100);
    assert.equal(await p.evaluate(()=>$('#modal').innerHTML+location.host),'app');
    const n=await p.evaluate(()=>history.length); await p.evaluate(()=>openDay('2026-12-21')); await p.click('#shX'); await p.waitForTimeout(100); assert.equal(await p.evaluate(()=>history.state),null); });
  await b.close();
})();
