// Prove automatiche con dati finti e un finto Google condiviso tra più dispositivi. Uso: node prova.js
const {chromium}=require('playwright'), fs=require('fs'), assert=require('assert');
const FB=`window.firebase={apps:[],initializeApp(){this.apps.push(1)}};
const snap=r=>({exists:!!r,metadata:{},data:()=>({dati:r})}), c={collection:()=>c,doc:()=>c,onSnapshot(f){window.arriva=async()=>f(snap(await rget()));return()=>{}},
  async runTransaction(f){let w;const r=await f({get:async()=>snap(await rget()),set:(_,d)=>{w=d.dati}});if(w)await rset(w);return r}};
firebase.firestore=Object.assign(()=>c,{FieldValue:{serverTimestamp:()=>0}});
firebase.auth=Object.assign(()=>({getRedirectResult:async()=>{},onAuthStateChanged:f=>setTimeout(()=>f({uid:'u',email:'prova',getIdToken:async()=>'gettone'}),50)}),{GoogleAuthProvider:function(){}});`;
const cod=(id,o)=>({id,nome:id,categoria:'Presenza',colore:'#2563A8',lavorativo:true,attivo:true,...o});
const reg=(t,giorni={},extra={},agenda)=>{ const anni={'2026':{giorni:{}}}; for(const [d,r] of Object.entries(giorni)) (anni[d.slice(0,4)] ||= {giorni:{}}).giorni[d]=r;
  return {config:{dataInizio:'2025-09-25',codici:[cod('lavoro'),cod('scambi'),cod('congedo',{lavorativo:false,scalaCongedo:true}),cod('malattia',{lavorativo:false}),cod('riposo',{lavorativo:false}),cod('festivita',{lavorativo:false})],
    parametri:{'2026':{congedoSpettante:20,permessiMensiliOre:4}},migrazioni:['41bis-ordine-in-lavoro','permessi-mensili-4h'],...extra},anni,...(agenda&&{agenda}),meta:{ultimaModifica:t}}; };
const g=(t,o)=>({codice:'lavoro',modificatoIl:t,...o});
const voce=(t,o)=>({tipo:'impegno',titolo:'x',modificatoIl:t,...o});
let remoto=null; const nelCloud=d=>remoto.anni[d.slice(0,4)]?.giorni[d];
(async()=>{
  const b=await chromium.launch();
  const passa=async(p,n=8)=>{ for(let i=0;i<n;i++){ await p.clock.runFor(500); await p.waitForTimeout(40); } };
  const apri=async(dati,ora,rete=true,avvio)=>{
    const p=await (await b.newContext({viewport:{width:360,height:700},isMobile:true,hasTouch:true,timezoneId:'Europe/Rome'})).newPage(); p.rete=rete; p.on('pageerror',e=>{ console.error('ERRORE PAGINA',e.message); process.exitCode=1; });
    await p.exposeFunction('rget',()=>remoto); await p.exposeFunction('rset',d=>{ remoto=d; });
    await p.route('**/*',r=>{ const u=new URL(r.request().url());
      if(u.host.includes('gstatic')&&p.rete) return r.fulfill({contentType:'text/javascript',body:u.pathname.includes('app-compat')?FB:''});
      const f=__dirname+(u.pathname==='/'?'/index.html':u.pathname); return u.host==='app'&&fs.existsSync(f)?r.fulfill({path:f}):u.host.endsWith('supabase.co')&&p.servizio?p.servizio(r):r.abort(); });
    await p.clock.install({time:new Date(ora)});
    await p.addInitScript(l=>{ if(location.host==='app'&&l&&!localStorage.getItem('registroPresenze.v1')) localStorage.setItem('registroPresenze.v1',l); },dati&&JSON.stringify(dati));
    if(avvio) await p.addInitScript(avvio);
    await p.goto('http://app/'); await passa(p); return p; };
  const prova=async(nome,f)=>{ remoto=null; try{ await f(); console.log('ok  ',nome); }catch(e){ console.log('NO  ',nome,'\n    ',e.message.split('\n').slice(0,6).join('\n     ')); process.exitCode=1; } for(const c of b.contexts()) await c.close(); };
  const D1='2026-12-01T10:00:00Z', D2='2026-12-20T10:00:00Z', D3='2026-12-20T10:05:00Z';

  await prova('capodanno: un PC vecchio non cancella i dati nuovi',async()=>{
    remoto=reg('2026-12-31T18:00:00Z',{'2026-12-30':g('2026-12-30T18:00:00Z')}); remoto.anni['2027']={giorni:{}}; remoto.config.parametri['2027']={congedoSpettante:20};
    const p=await apri(reg(D1),'2027-01-02T09:00:00');
    assert(nelCloud('2026-12-30')); assert.equal(remoto.config.parametri['2027'].congedoSpettante,20); assert(await p.evaluate(()=>!!dayRec('2026-12-30'))); });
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
        x.agenda={}; for(const k of ['a1','a2','a3']) if(Math.random()<.7) x.agenda[k]={modificatoIl:R(T),titolo:R(['a','b'])};
        x.meta.cancellati=Math.random()<.4?{'2026-12-02':R(T.slice(1)),a2:R(T.slice(1))}:{}; if(Math.random()<.4) x.meta.ripristinatoIl=R(T); x.meta.configIl=R(T); x.config.dataInizio=R(['2025-09-25','2025-09-26']); return x; };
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
  await prova('agenda: ripetizioni, più giorni, volte saltate',async()=>{
    const p=await apri(reg(D1),'2026-12-22T09:00:00'); const v=(o,da,a)=>p.evaluate(([o,da,a])=>[...volte(o,da,a)].join(' '),[o,da,a]);
    assert.equal(await v({data:'2027-01-31',ripeti:'1m'},'2027-01-01','2027-04-30'),'2027-01-31 2027-02-28 2027-03-31 2027-04-30');
    assert.equal(await v({data:'2024-02-29',ripeti:'1a'},'2027-01-01','2028-12-31'),'2027-02-28 2028-02-29');
    assert.equal(await v({data:'2020-01-06',ripeti:'2s',salta:['2027-01-25']},'2027-01-01','2027-02-10'),'2027-01-11 2027-02-08');
    assert.equal(await v({data:'2026-12-30',ripeti:'1g',fino:'2027-01-02'},'2026-01-01','2027-12-31'),'2026-12-30 2026-12-31 2027-01-01 2027-01-02');
    assert.equal(await v({data:'2027-01-05'},'2027-01-06','2027-12-31'),''); assert.equal(await v({ripeti:'1g'},'2027-01-06','2027-12-31'),'');
    // stesso risultato partendo da lontano o da vicino
    assert.equal(await p.evaluate(()=>{ let n=0; for(const ripeti of Object.keys(RIPETI)) for(let i=0;i<60;i++){ const o={data:addDays('2020-01-01',i*13),ripeti}, da=addDays('2026-01-01',i*7), a=addDays(da,500);
      if([...volte(o,da,a)].join()!==[...volte(o,o.data,a)].filter(d=>d>=da).join()) n++; } return n; }),0);
    assert.deepEqual(await p.evaluate(()=>{ S.agenda={g:{tipo:'impegno',titolo:'gita',data:'2026-12-30',al:'2027-01-02',ripeti:'1s'}}; return Object.entries(agendaTra('2027-01-01','2027-01-07')).map(([d,l])=>d.slice(8)+l[0].dal.slice(8)); }),['0130','0230','0606','0706']); });
  await prova('agenda: in sospeso, spunta e ripensamento',async()=>{
    const p=await apri(reg(D1,{},{},{r:voce(D1,{tipo:'fare',data:'2026-12-01',ripeti:'1s'}),s:voce(D1,{tipo:'scadenza',data:'2027-01-05',ripeti:'1m'}),l:voce(D1,{tipo:'fare'})}),'2026-12-23T09:00:00');
    const st=()=>p.evaluate(()=>['r','s','l'].map(k=>inSospeso(S.agenda[k]))), segna=(k,d)=>p.evaluate(([k,d])=>segna(k,d),[k,d]);
    assert.deepEqual(await st(),['2026-12-22','2027-01-05','']);
    await segna('r','2026-12-22'); await segna('s','2027-01-05'); await segna('l',''); assert.deepEqual(await st(),['2026-12-29','2027-02-05',null]);
    await segna('r','2026-12-22'); await segna('s','2027-01-05'); await segna('l',''); assert.deepEqual(await st(),['2026-12-22','2027-01-05','']); });
  await prova('agenda: si aggiunge, si modifica una volta sola, si elimina',async()=>{
    remoto=reg(D1); const p=await apri(reg(D1),'2027-01-11T09:00:00'), voci=()=>p.evaluate(()=>Object.values(S.agenda).map(({modificatoIl,...v})=>v)), giorni=(da,a)=>p.evaluate(([da,a])=>Object.entries(agendaTra(da,a)).flatMap(([d,l])=>l.map(x=>d.slice(5)+' '+x.v.titolo)).sort(),[da,a]);
    await p.click('[data-tab=elenchi]'); await p.click('#piu'); await p.click('#vSave'); assert(await p.isVisible('#vTit'),'senza titolo non si salva'); await p.fill('#vTit','Pane'); await p.click('#vSave'); await passa(p,2);
    assert.deepEqual(await voci(),[{tipo:'fare',titolo:'Pane'}]); await p.click('.arow .ck'); assert(await p.isVisible('.fatto .ck[aria-checked=true]'));
    await p.click('[data-tab=calendario]'); await p.click('[data-day="2027-01-14"]'); await p.click('#piu'); await p.fill('#vTit','Palestra'); await p.fill('[data-k=ora]','18:00'); await p.fill('[data-k=fine]','19:30'); await p.selectOption('[data-k=ripeti]','1s'); await p.click('#vSave'); await passa(p,2);
    assert.deepEqual((await voci())[1],{tipo:'impegno',titolo:'Palestra',data:'2027-01-14',avvisi:[60],ora:'18:00',fine:'19:30',ripeti:'1s'});
    const apriV=async d=>{ if(await p.evaluate(()=>UI.sel)!==d) await p.click(`[data-day="${d}"]`); await p.click('#dpanel [data-voce]'); };
    await apriV('2027-01-21'); await p.fill('[data-k=data]','2027-01-22'); await p.click('#vSave'); await p.click('[data-q=solo]'); await passa(p,2);
    assert.deepEqual(await giorni('2027-01-12','2027-02-05'),['01-14 Palestra','01-22 Palestra','01-28 Palestra','02-04 Palestra']);
    await apriV('2027-01-28'); await p.fill('#vTit','Piscina'); await p.click('#vSave'); await p.click('[data-q=poi]'); await passa(p,2);
    assert.deepEqual(await giorni('2027-01-12','2027-02-12'),['01-14 Palestra','01-22 Palestra','01-28 Piscina','02-04 Piscina','02-11 Piscina']);
    await p.evaluate(()=>{ UI.month=2; renderCal(); }); await apriV('2027-02-04'); await p.fill('[data-k=data]','2027-02-05'); await p.click('#vSave'); await p.click('[data-q=tutti]'); await passa(p,2);
    assert.deepEqual(await giorni('2027-01-23','2027-02-12'),['01-29 Piscina','02-05 Piscina','02-12 Piscina']);
    await apriV('2027-02-05'); await p.click('#vDel'); await p.click('[data-q=solo]'); await passa(p,2); await apriV('2027-02-19'); await p.click('#vDel'); await p.click('[data-q=poi]'); await passa(p,8);
    assert.deepEqual(await giorni('2027-01-23','2027-12-31'),['01-29 Piscina','02-12 Piscina']); assert.equal(Object.keys(remoto.agenda).length,4); });
  await prova('agenda: due dispositivi si uniscono, le voci eliminate non tornano',async()=>{
    remoto=reg(D2,{},{},{a:voce(D2),b:voce(D2)}); const vecchio=reg(D2,{},{},{b:voce(D2),c:voce(D2)}), p=await apri(vecchio,'2026-12-22T09:00:00'); assert.deepEqual(Object.keys(remoto.agenda).sort(),['a','b','c']);
    await p.evaluate(()=>eliminaVoce('b')); await passa(p); assert.deepEqual(Object.keys(remoto.agenda).sort(),['a','c']); await apri(vecchio,'2026-12-22T10:00:00'); assert.deepEqual(Object.keys(remoto.agenda).sort(),['a','c']);
    delete remoto.agenda; await p.evaluate(()=>arriva()); await passa(p); assert.deepEqual(Object.keys(remoto.agenda).sort(),['a','c'],'una versione vecchia dell\'app non la cancella'); });
  await prova('compleanni: sezione a parte, i vecchi impegni con la torta si convertono, si modificano per tutti gli anni',async()=>{
    remoto=null; const p=await apri(reg(D1,{},{},{c:voce(D1,{titolo:'🎂 Pino',data:'2020-01-14',ripeti:'1a',avvisi:[0]}),i:voce(D1,{titolo:'Dentista',data:'2027-01-05'}),s:voce(D1,{tipo:'scadenza',titolo:'Assicurazione Tiguan e altro titolo molto lungo',data:'2027-01-18',importo:370})}),'2026-12-28T09:00:00');
    assert.deepEqual(await p.evaluate(()=>[S.agenda.c.tipo,S.agenda.c.titolo,Avvisi.elenco()[0].titolo]),['compleanno','Pino','🎂 Pino']);
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.sez')].filter(x=>x.nextElementSibling.querySelector('.at')).map(x=>[x.firstChild.textContent.trim(),x.nextElementSibling.querySelector('.at b').textContent])),[['Prossimi impegni','Dentista'],['Prossime scadenze','Assicurazione Tiguan e altro titolo molto lungo'],['Compleanni','🎂 Pino']]);
    assert(await p.evaluate(()=>[...document.querySelectorAll('.at b')].every(e=>e.scrollWidth<=e.clientWidth)),'i titoli si leggono tutti');
    await p.click('.compleanno .at'); await p.fill('[data-k=data]','2027-01-15'); await p.click('#vSave'); await passa(p,2); assert.equal(await p.evaluate(()=>S.agenda.c.data),'2020-01-15');
    await p.click('#piu'); await p.click('[data-t=compleanno]'); await p.fill('#vTit','Gina'); await p.fill('[data-k=data]','2027-01-02'); await p.click('#vSave'); await passa(p,2);
    assert.deepEqual(await p.evaluate(()=>{ const {modificatoIl,...v}=Object.values(S.agenda).at(-1); return v; }),{tipo:'compleanno',titolo:'Gina',data:'2027-01-02',avvisi:[0],ripeti:'1a'});
    await p.click('.compleanno .at'); await p.click('#vDel'); await p.click('[data-q=tutti]'); await passa(p,2); assert.equal(await p.evaluate(()=>Object.keys(S.agenda).length),3); });
  await prova('settimana in Oggi: si cambia giorno restando in Oggi; a mezzanotte torna a oggi',async()=>{
    remoto=null; const p=await apri(reg(D1,{},{},{i:voce(D1,{titolo:'Dentista',data:'2027-01-01'}),s:voce(D1,{tipo:'scadenza',titolo:'Bollo',data:'2027-01-01'}),f:voce(D1,{tipo:'fare',titolo:'Pane',data:'2027-01-02'})}),'2026-12-31T09:00:00');
    const sett=()=>p.evaluate(()=>[...document.querySelectorAll('.sett button')].map(b=>b.querySelector('b').textContent+(b.className?'!':'')+(b.hasAttribute('aria-current')?'*':'')+(b.ariaPressed==='true'?'+':'')).join(' ')), titoli=()=>p.evaluate(()=>[UI.tab,document.querySelector('h1').firstChild.textContent,...[...document.querySelectorAll('.at b')].map(b=>b.textContent)]);
    assert.equal(await sett(),'28 29 30 31*+ 1! 2 3!'); await p.click('.sett button:nth-child(5)'); assert.equal(await sett(),'28 29 30 31* 1!+ 2 3!'); assert.deepEqual(await titoli(),['oggi','Venerdì 1','Dentista','Bollo']);
    await p.click('.sett button:nth-child(6)'); assert.deepEqual(await titoli(),['oggi','Sabato 2','Pane']); await p.click('#piu'); await p.fill('#vTit','Cena'); await p.click('#vSave'); await passa(p,2); assert.deepEqual(await titoli(),['oggi','Sabato 2','Cena','Pane']);
    await p.click('[data-tab=oggi]'); assert.equal((await titoli())[1],'Giovedì 31'); await p.click('.sett button:nth-child(1)'); await p.clock.setFixedTime(new Date('2027-01-03T09:00:00')); await p.evaluate(()=>render());
    assert.equal(await sett(),'28 29 30 31 1! 2 3!*+'); assert.equal(await p.textContent('#nday'),'3'); });
  await prova('una cosa da fare non fatta passa al giorno dopo, fino alla spunta',async()=>{
    remoto=null; const p=await apri(reg(D1,{},{},{f:voce(D1,{tipo:'fare',titolo:'Pane',data:'2026-12-22',ora:'18:00',avvisi:[0]}),s:voce(D1,{tipo:'scadenza',titolo:'Bollo',data:'2026-12-22',avvisi:[0]})}),'2026-12-22T09:00:00');
    const dove=()=>p.evaluate(()=>Object.entries(agendaTra('2026-12-01','2026-12-31')).flatMap(([d,l])=>l.map(x=>d.slice(8)+' '+x.v.titolo)).sort()), vai=async d=>{ await p.clock.setFixedTime(new Date(d+'T09:00:00')); await p.evaluate(()=>render()); };
    assert.equal(await p.evaluate(()=>Avvisi.elenco().length),2);
    await vai('2026-12-23'); assert.deepEqual(await dove(),['22 Bollo','23 Pane']); assert.equal(await p.textContent('.fare .aq'),'da ieri'); assert.equal(await p.evaluate(()=>S.agenda.f.data),'2026-12-22'); assert.equal(await p.evaluate(()=>Avvisi.elenco().length),0);
    await vai('2026-12-24'); await p.click('.fare .ck'); await vai('2026-12-26'); assert.deepEqual(await dove(),['22 Bollo','24 Pane']); assert(!await p.isVisible('.fare'));
    await p.evaluate(()=>segna('f','2026-12-24')); assert.deepEqual(await dove(),['22 Bollo','26 Pane']); await p.click('.fare .at'); assert.equal(await p.inputValue('[data-k=data]'),'2026-12-26'); await p.fill('[data-k=data]','2026-12-28'); await p.click('#vSave'); await passa(p,2); assert.deepEqual(await dove(),['22 Bollo','28 Pane']); });
  await prova('note: appunti senza giorno nella loro pagina; le impostazioni si aprono da ogni pagina',async()=>{
    remoto=null; const p=await apri(reg(D1,{},{},{v:voce(D1,{tipo:'nota',titolo:'Vecchia',data:'2026-12-22'})}),'2026-12-22T09:00:00'), note=()=>p.evaluate(()=>[...document.querySelectorAll('.nota .at')].map(x=>x.textContent));
    assert.equal(await p.evaluate(()=>'data' in S.agenda.v),false); assert.equal(await p.isVisible('text=Vecchia'),false);
    await p.click('[data-tab=note]'); assert.deepEqual(await note(),['Vecchia']); await p.click('.scrivi'); await p.click('#vSave'); assert(await p.isVisible('#vTesto'),'vuota non si salva'); await p.fill('#vTesto','Codice cancello\n\n1234 <b>'); await p.click('#vSave'); await passa(p,2);
    assert.deepEqual(await p.evaluate(()=>{ const {modificatoIl,...v}=Object.values(S.agenda).at(-1); return v; }),{tipo:'nota',titolo:'Codice cancello',nota:'\n1234 <b>'}); assert.deepEqual(await note(),['Codice cancello\n1234 <b>','Vecchia']);
    await p.click('.nota .at'); assert.equal(await p.inputValue('#vTesto'),'Codice cancello\n\n1234 <b>'); await p.click('#vSave'); await passa(p,2); await p.click('#piu'); await p.fill('#vTesto','Altra'); await p.click('#vSave'); await passa(p,2); assert.equal((await note())[0],'Altra');
    await p.click('.nota .at'); await p.click('#vDel'); await p.click('[data-q=tutti]'); await passa(p,2); assert.equal((await note()).length,2);
    assert.deepEqual(await p.evaluate(()=>[Avvisi.elenco().length,Object.keys(agendaTra('2026-01-01','2027-12-31')).length]),[0,0]);
    assert.deepEqual(await p.evaluate(()=>{ const r=$('#piu').getBoundingClientRect(); return [(r.left+r.right)/2,[...document.querySelectorAll('#tabs button')].map(b=>b.dataset.tab||'+')]; }),[180,['oggi','calendario','+','elenchi','note']],'il + è al centro, con due voci per lato');
    for(const t of ['oggi','calendario','elenchi','note']){ await p.click(`[data-tab=${t}]`); await p.click('[href="#impostazioni"]'); await p.waitForFunction(()=>UI.tab==='impostazioni'); await p.goBack(); await p.waitForFunction(t=>UI.tab===t,t);
      if(t!=='calendario'){ assert.equal(await p.locator('[href="#report"]').count(),0); continue; }
      await p.click('#mPrev'); await p.click('[href="#report"]');
      await p.waitForFunction(()=>UI.tab==='report'); assert(await p.isVisible('[href="#impostazioni"]')); if(t==='calendario') assert.deepEqual(await p.evaluate(()=>[UI.rep.anno,UI.rep.mese]),[2026,11]); await p.goBack(); await p.waitForFunction(t=>UI.tab===t,t); } });
  await prova('note: categorie aggiunte dalla pagina o scrivendo, si rinominano, eliminate lasciano le note',async()=>{
    remoto=null; const p=await apri(reg(D1,{},{},{v:voce(D1,{tipo:'nota',titolo:'Vecchia'})}),'2026-12-22T09:00:00'), pagina=()=>p.evaluate(()=>[...document.querySelectorAll('.sez,.nota .at b')].map(x=>x.matches('.sez')?'# '+x.firstChild.textContent.trim():x.textContent)), salva=async()=>{ await p.click('#vSave'); await passa(p,2); }, scegli=t=>p.click(t?`.lat button:text-is("${t}")`:".lat .pag");
    await p.click('[data-tab=note]'); assert.deepEqual(await pagina(),['Vecchia']); await p.click('[data-ncat]'); await p.fill('#vTit','Casa'); await salva(); assert.deepEqual(await pagina(),['# Casa']);
    await p.click('.scrivi'); assert.equal(await p.getAttribute('[data-c]','aria-pressed'),'true'); await p.fill('#vTesto','Vernice'); await salva(); assert.deepEqual(await pagina(),['# Casa','Vernice']);
    await scegli(''); assert.deepEqual(await pagina(),['Vecchia']); await p.click('.scrivi'); await p.fill('#vTesto','Olio'); await p.fill('#vCat','Auto'); await salva(); assert.deepEqual(await pagina(),['Vecchia']);
    await p.click('.nota .at:has-text("Vecchia")'); await p.fill('#vCat','auto'); await salva(); assert.deepEqual(await pagina(),[]);
    await p.click('[data-ncat]'); await p.fill('#vTit','casa'); await p.click('#vSave'); assert(await p.isVisible('.dpage'),'niente doppioni'); await p.click('#shX'); await passa(p,1);
    await scegli('Auto'); assert.deepEqual(await pagina(),['# Auto','Vecchia','Olio'],'stesso nome, stessa categoria'); await p.click('.sez [data-voce]'); await p.fill('#vTit','Macchina'); await salva(); assert.deepEqual(await pagina(),['# Macchina','Vecchia','Olio']);
    await p.click('.sez [data-voce]'); await p.click('#vDel'); await p.click('[data-q=tutti]'); await passa(p,2); assert.deepEqual(await pagina(),['Vecchia','Olio']); assert(await p.evaluate(()=>Object.values(S.agenda).every(voceValida)));
    await p.evaluate(()=>{ for(let i=0;i<12;i++) S.agenda['z'+i]={tipo:'categoria',titolo:'Categoria lunga '+i}; render(); }); assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0); await p.click('.lat [data-ncat]'); assert(await p.isVisible('#vTit'),'anche con tante categorie si arriva al +'); });
  await prova('allegati: si caricano, si aprono anche senza rete, non lasciano file in giro',async()=>{
    remoto=reg(D1); const M='https://x.supabase.co/', file={}, p=await apri(reg(D1),'2026-12-22T09:00:00',true,()=>{ const m=new Map(), d={put:async(k,r)=>{m.set(k,await r.blob())},match:async k=>m.has(k)?new Response(m.get(k)):undefined,delete:async k=>m.delete(k)}; Object.defineProperty(window,'caches',{value:{open:async()=>d}}); window.dep=m; });
    let rete=true, lento=0; p.servizio=async r=>{ const q=r.request(), h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}; if(!rete) return r.abort(); if(q.method()==='OPTIONS') return r.fulfill({status:200,headers:h});
      const id=new URL(q.url()).pathname.slice(1); if(q.method()==='PUT'){ if(lento) await new Promise(f=>setTimeout(f,lento)); file[id]=q.headers()['content-type']; return r.fulfill({json:{},headers:h}); } if(q.method()==='GET') return r.fulfill({body:'ciao',headers:h});
      const c=q.postDataJSON(); if(c.butta) c.butta.forEach(x=>delete file[x]); return r.fulfill({json:{url:M+(c.carica||c.apri)},headers:h}); };
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64'), pdf={name:'Bolletta <luce>.pdf',mimeType:'application/pdf',buffer:Buffer.from('ciao')}, foto={name:'f.png',mimeType:'image/png',buffer:png};
    const attendi=n=>p.waitForFunction(n=>document.querySelectorAll('.alle [data-a]').length===n&&!document.querySelector('.car'),n), quanti=()=>Object.keys(file).length, nota=()=>p.evaluate(()=>Object.values(S.agenda).find(v=>v.tipo==='nota')), sel='.vall input[multiple]';
    await p.click('[data-tab=note]'); await p.click('.scrivi'); await p.setInputFiles(sel,[pdf,foto]); await attendi(2); await p.click('#vSave'); await passa(p,2);
    const n=await nota(); assert.equal(n.titolo,pdf.name); assert.deepEqual(n.allegati.map(a=>a.tipo),['application/pdf','image/png']); assert.equal(n.allegati[0].peso,4); assert.deepEqual(Object.keys(file),n.allegati.map(a=>a.id)); assert.equal((await p.textContent('.nota .aq')).trim(),'2');
    await p.click('.nota .at'); await p.setInputFiles(sel,foto); await attendi(3); assert.equal(quanti(),3); await p.click('#shX'); await passa(p,2); assert.equal(quanti(),2,'annullando il file nuovo si elimina');
    await p.click('.nota .at'); await p.click('.via'); await p.click('#shX'); await passa(p,2); assert.equal(quanti(),2,'annullando quello tolto resta'); assert.equal((await nota()).allegati.length,2);
    lento=400; await p.click('.nota .at'); await p.setInputFiles(sel,foto); await p.click('#vSave'); assert(await p.isVisible('.dpage'),'aspetta la fine'); await p.click('#shX'); await p.waitForTimeout(700); await passa(p,2); assert.equal(quanti(),2,'chiusa durante il caricamento'); lento=0;
    rete=false; await p.click('.nota .at'); await p.click('.alle:nth-child(2) [data-a]'); await p.waitForSelector('dialog.foto img'); await p.waitForFunction(()=>document.querySelector('dialog.foto img').naturalWidth===1); await p.click('dialog.foto'); await p.waitForFunction(()=>!document.querySelector('dialog'));
    await p.setInputFiles(sel,foto); await p.waitForFunction(()=>!document.querySelector('.car')); assert.equal(await p.locator('.alle').count(),2,'senza rete non si allega'); await p.click('#shX'); await passa(p,2); rete=true;
    await p.click('.nota .at'); await p.click('.via'); await p.click('#vSave'); await passa(p,2); assert.equal(quanti(),1); await p.click('.nota .at'); await p.click('#vDel'); await p.click('[data-q=tutti]'); await passa(p,2); assert.equal(quanti(),0); assert.equal(await p.evaluate(()=>dep.size),0); });
  await prova('ciò che è fatto resta nel giorno in cui è stato spuntato, anche in una serie',async()=>{
    remoto=null; const F={tipo:'fare'}, p=await apri(reg(D1,{},{},{l:voce(D1,{...F,titolo:'Libera',data:undefined}),b:voce(D1,{tipo:'scadenza',titolo:'Bollo',data:'2027-01-10'}),r:voce(D1,{...F,titolo:'Spazzatura',data:'2026-12-08',ripeti:'1s'}),
      v:voce(D1,{...F,titolo:'Vecchia',data:'2026-12-01',ripeti:'1s',fatto:'2026-12-08',fattoIl:'2026-12-09'})}),'2026-12-23T09:00:00');
    const dove=()=>p.evaluate(()=>Object.entries(agendaTra('2026-12-01','2027-01-10')).flatMap(([d,l])=>l.map(x=>d.slice(5)+' '+x.v.titolo+(fatta(x.v,x.dal)?' ✓':''))).sort().filter(x=>/Libera|Bollo|Spazz|Vecchia ✓/.test(x)));
    const serie=['12-08 Spazzatura','12-15 Spazzatura','12-22 Spazzatura','12-29 Spazzatura','01-05 Spazzatura'], V=['12-01 Vecchia ✓','12-09 Vecchia ✓'], uguale=async l=>assert.deepEqual(await dove(),[...l,...V].sort());
    await uguale(['01-10 Bollo',...serie]); for(const [k,d] of [['l',''],['b','2027-01-10'],['r','2026-12-22']]) await p.evaluate(([k,d])=>segna(k,d),[k,d]);
    const fatte=['12-23 Libera ✓','12-23 Bollo ✓','12-23 Spazzatura ✓',...serie.filter(x=>x[3]!=='2'||x[4]!=='2')]; await uguale(fatte); assert.equal(await p.evaluate(()=>inSospeso(S.agenda.r)),'2026-12-29'); assert.equal(await p.locator('.fatto .ck[aria-checked=true]').count(),3);
    await p.clock.setFixedTime(new Date('2026-12-26T09:00:00')); await p.evaluate(()=>render()); await uguale(fatte); await p.click('.sett button:nth-child(3)'); assert.equal(await p.locator('.fatto').count(),3);
    await p.click('.at:has-text("Spazzatura")'); await p.fill('#vTit','Spazzatura bis'); await p.click('#vSave'); await p.click('[data-q=solo]'); await passa(p,2); assert((await dove()).includes('12-23 Spazzatura bis ✓')); assert.equal((await dove()).filter(x=>x.includes('Spazz')&&x.includes('✓')).length,1);
    await p.click('.at:has-text("Bollo")'); await p.fill('[data-k=importo]','50'); await p.click('#vSave'); await passa(p,2); assert((await dove()).includes('12-23 Bollo ✓')); assert.equal(await p.evaluate(()=>S.agenda.b.data),'2027-01-10');
    await p.evaluate(()=>{ segna('r','2026-12-15'); openVoce('r','2026-12-15'); }); await p.fill('#vTit','Umido'); await p.click('#vSave'); await p.click('[data-q=tutti]'); await passa(p,2); assert((await dove()).length&&await p.evaluate(()=>S.agenda.r.fatte['2026-12-15']==='2026-12-26'));
    await p.evaluate(()=>{ segna('b','2027-01-10'); segna('r','2026-12-15'); }); assert((await dove()).includes('01-10 Bollo')); });
  await prova('un backup senza agenda la lascia; il file di voci si aggiunge una volta sola',async()=>{
    const p=await apri(reg(D1,{},{},{a:voce(D1)}),'2026-12-22T09:00:00'); await p.evaluate(d=>Store.replaceAll(d),reg(D1)); assert.deepEqual(await p.evaluate(()=>Object.keys(S.agenda)),['a']);
    await p.evaluate(()=>{ UI.setSec='backup'; setTab('impostazioni'); }); const file={name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({formato:'agenda',voci:{z:{tipo:'impegno',titolo:'y',data:'2027-01-01'},ko:{tipo:'boh',titolo:'y'}}}))};
    for(const t of ['Aggiunte 1','già nell']){ await p.setInputFiles('#bImp',file); await p.waitForFunction(t=>$('#bConfirm').textContent.includes(t),t); } assert.deepEqual(await p.evaluate(()=>Object.keys(S.agenda).sort()),['a','z']);
    await p.evaluate(()=>Store.replaceAll({config:S.config,anni:{},agenda:{},meta:{}})); assert.deepEqual(await p.evaluate(()=>S.agenda),{}); });
  await prova('avvisi: ore e testi giusti, anche al cambio dell\'ora',async()=>{
    const p=await apri(reg(D1,{},{},{a:voce(D1,{titolo:'Dentista',data:'2027-03-28',ora:'10:30',avvisi:[60,1440]}),b:voce(D1,{tipo:'scadenza',titolo:'Bollo',data:'2027-01-02',avvisi:[0,4320,10080]}),
      c:voce(D1,{tipo:'fare',titolo:'Fatto',data:'2026-12-30',fatto:'2026-12-30',avvisi:[0]}),d:voce(D1,{titolo:'Compleanno',data:'2020-12-23',ripeti:'1a',avvisi:[0]})}),'2026-12-28T12:00:00');
    assert.deepEqual(await p.evaluate(()=>Avvisi.elenco().map(x=>[x.quando,x.titolo,x.corpo].join('|'))),['2026-12-30T08:00:00.000Z|Bollo|Scade tra 3 giorni','2027-01-02T08:00:00.000Z|Bollo|Scade oggi','2027-03-27T09:30:00.000Z|Dentista|Domani alle 10:30','2027-03-28T07:30:00.000Z|Dentista|Oggi alle 10:30','2027-12-23T08:00:00.000Z|Compleanno|Oggi']); });
  const FINTO=()=>{ window.iscritto=null; const sub={endpoint:'https://push/1',keys:{},unsubscribe:async()=>{ iscritto=null; }};
    Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>{},ready:Promise.resolve({pushManager:{getSubscription:async()=>iscritto,subscribe:async o=>{ window.opzioni=o; return iscritto=sub; }}})}});
    window.PushManager=function(){}; window.Notification={permission:'default',requestPermission:async()=>window.permesso||'granted'}; };
  await prova('avvisi: si attivano con un tocco, si aggiornano da soli, si spengono',async()=>{
    remoto=reg(D1); const p=await apri(reg(D1),'2026-12-22T09:00:00',true,FINTO), viste=[]; let stato=200;
    p.servizio=async r=>{ const q=r.request(); if(q.method()==='POST') viste.push({chi:q.headers().authorization,...q.postDataJSON()}); await r.fulfill({status:stato,json:{chiave:'BK'},headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}}); };
    await p.evaluate(()=>{ permesso='denied'; }); await p.click('#avOn'); await passa(p,2); assert.equal(viste.length,0); assert(!await p.evaluate(()=>S.config.avvisi));
    await p.evaluate(()=>{ permesso='granted'; }); await p.click('#avOn'); await passa(p,6); assert.deepEqual(await p.evaluate(()=>opzioni),{userVisibleOnly:true,applicationServerKey:'BK'});
    assert.equal(viste.length,1); assert.equal(viste[0].chi,'Bearer gettone'); assert.equal(viste[0].dispositivo.endpoint,'https://push/1'); assert.deepEqual(viste[0].avvisi.map(a=>a.titolo),['Avviso di prova']); assert(!await p.isVisible('#avOn')); assert((await p.textContent('.avbar')).includes('avviso di prova')); assert.equal(remoto.config.avvisi,true);
    await p.evaluate(()=>salvaVoce('n',{tipo:'impegno',titolo:'Cena',luogo:'segreto',nota:'segreta',data:'2026-12-24',ora:'20:00',avvisi:[60]})); await passa(p); assert.deepEqual(viste.at(-1).avvisi.map(a=>a.titolo),['Avviso di prova','Cena']); assert(!JSON.stringify(viste).includes('segret'),'luogo e nota non escono');
    const n=viste.length; await p.evaluate(()=>Cloud.push()); await passa(p); assert.equal(viste.length,n,'elenco uguale: non si rimanda');
    await p.clock.runFor(15e4); assert(await p.evaluate(()=>(render(),!$('.avbar'))),'finita la prova, la riga sparisce'); stato=403; await p.evaluate(()=>eliminaVoce('n')); await passa(p); assert((await p.textContent('.avbar')).includes('altro account')); stato=200; await p.evaluate(()=>Cloud.push()); await passa(p,2); assert(!await p.isVisible('.avbar'));
    await p.evaluate(()=>setTab('impostazioni')); await p.click('#avOff'); await passa(p); assert.deepEqual([viste.at(-1).togli,viste.at(-1).avvisi],['https://push/1',[]]); assert.equal(await p.evaluate(()=>iscritto),null); await p.evaluate(()=>setTab('oggi')); assert(!await p.isVisible('.avbar'),'spenti apposta: niente richiesta'); });
  for(const permesso of ['granted','default']) await prova('avvisi: se il telefono perde l\'iscrizione si riattivano da soli ('+permesso+')',async()=>{
    const d=reg(D1,{},{avvisi:true},{n:voce(D1,{titolo:'Cena',data:'2026-12-24',avvisi:[0]})}); remoto=d; const viste=[];
    const p=await apri(d,'2026-12-22T09:00:00',true,`(${FINTO})(); Notification.permission='${permesso}'; Notification.requestPermission=async()=>{ window.chiesto=1; return Notification.permission='granted'; };`);
    p.servizio=async r=>{ const q=r.request(); if(q.method()==='POST') viste.push(q.postDataJSON()); await r.fulfill({json:{chiave:'BK'},headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}}); };
    await p.evaluate(()=>Avvisi.riprendi()); await passa(p,3); assert.equal(viste.at(-1).dispositivo.endpoint,'https://push/1'); assert.equal(viste.at(-1).avvisi.length,1); assert(!await p.isVisible('.avbar')); assert.equal(await p.evaluate(()=>!!window.chiesto),permesso==='default');
    await p.evaluate(()=>{ iscritto=null; return Avvisi.riprendi(); }); await passa(p,2); assert(viste.at(-1).dispositivo); assert(await p.evaluate(()=>!!iscritto)); });
  await prova('il mese sta tutto nello schermo in ogni vista',async()=>{
    const p=await apri(reg(D1,Object.fromEntries([3,4,5,6,7,8,10].map(d=>['2027-05-'+String(d).padStart(2,'0'),g(D1,{dettaglio:'st8 motore'})])),{},Object.fromEntries([1,2,3,4].map(i=>['v'+i,voce(D1,{titolo:'Riunione condominio',data:'2027-05-01',ripeti:i+(i<3?'s':'g')})]))),'2027-05-12T09:00:00');
    await p.click('[data-tab=calendario]'); for(const v of ['tutto','lavoro','personale']){ await p.click(`[data-vista=${v}]`); assert.deepEqual(await p.evaluate(()=>[Math.max(0,document.documentElement.scrollHeight-innerHeight),[...document.querySelectorAll('.day')].filter(d=>d.scrollHeight>d.clientHeight+1).length]),[0,0],v); } });
  await b.close();
})();
