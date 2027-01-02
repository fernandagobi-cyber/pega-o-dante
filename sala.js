/* Salas para jogar em até quatro celulares, sem conta (dois, se o Firebase for usado).
   Com firebase-config.js preenchido, a sala fica no Firebase Realtime Database e, quando a rede deixa, os dois
   celulares passam a conversar direto (mais rápido). Sem ele, usa retransmissores públicos. O jogo não muda:
   este arquivo só entrega a mesma "sala" que o jogo já esperava de window.claude.use('room'). */
(()=>{const AB='abcdefghjkmnpqrstuvwxyz23456789',ok=s=>/^[a-z0-9]{5,12}$/.test(s||''),store=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch(e){return null}};
const fresh=()=>{const r=crypto.getRandomValues(new Uint8Array(6));return[...r].map(b=>AB[b%AB.length]).join('')};
let sala=(location.hash.match(/sala=([a-z0-9]+)/i)||[])[1];sala=sala&&sala.toLowerCase();const invited=ok(sala)&&store('pega-dante-sala')!==sala;
if(!ok(sala)){sala=fresh();store('pega-dante-sala',sala);try{history.replaceState(null,'','#sala='+sala)}catch(e){location.hash='sala='+sala}}
addEventListener('hashchange',()=>location.reload());
const go=c=>{location.hash='sala='+c},clean=t=>{t=String(t||'');const m=t.match(/sala=([a-z0-9]+)/i);return(m?m[1]:t.replace(/[^a-z0-9]/gi,'')).toLowerCase()};
const link=()=>location.href.split('#')[0]+'#sala='+sala,me=(()=>{let v='p'+Math.random().toString(36).slice(2,10);try{v=sessionStorage.getItem('pega-dante-eu')||v;sessionStorage.setItem('pega-dante-eu',v)}catch(e){}return v})();
let mine={},other=null,hs=[],net=null;const self={peer:me,kind:'viewer',sameTab:true,isMe:true,guest:false,presence:{},updatedAt:Date.now()};
const S=window.__sala={sala,link,invited,full:false,net:'abrindo',via:'',slot:'a',me,chefe:'',get open(){return !!(net&&net.up())},
  enter(t){const c=clean(t);if(!ok(c))return false;if(c!==sala)go(c);return true},create(){const c=fresh();store('pega-dante-sala',c);go(c)}};
const list=()=>net&&net.todos?[self,...net.todos()]:other?[self,other]:[self],fire=()=>hs.forEach(h=>{try{h({peers:list(),joined:[],left:[],updated:[]})}catch(e){console.error(e)}});
const got=(id,p)=>{other={peer:id,kind:'viewer',sameTab:false,isMe:false,guest:true,presence:p,updatedAt:Date.now()};fire()},gone=()=>{if(other){other=null;fire()}};

/* ---- Firebase ---- */
const viaFirebase=cfg=>{S.via='firebase';let db,root,slot='',q=0,seen=-1,last=0,sent=0,tm=0,dirty=0,online=false,off=()=>{},claiming=false,skew=0,pc=null,dc=null,dcAt=0,tries=0,tryAt=0,offerTo='';
  const T=()=>firebase.database.ServerValue.TIMESTAMP,RELAY=90,direct=()=>dc&&dc.readyState==='open';
  const take=(id,n,p)=>{if(!other||other.peer!==id)seen=-1;if(!(n>seen)||!p||typeof p!=='object')return;seen=n;last=Date.now();got(id,p)};
  const relay=()=>{tm=0;if(!slot||!online)return;sent=Date.now();dirty=0;root.child(slot).update({i:me,q:++q,t:T(),p:JSON.stringify(mine)}).catch(()=>{if(slot){slot='';drop();setTimeout(claim,800)}})};
  const push=()=>{if(direct()){try{if(dc.bufferedAmount<60000)dc.send(JSON.stringify({i:me,q:++q,p:mine}));dirty=0}catch(e){}if(Date.now()-sent>4000)relay();return}
    if(other){if(!tm)tm=setTimeout(relay,Math.max(0,RELAY-(Date.now()-sent)))}else if(Date.now()-sent>1200)relay()};
  const hang=()=>{offerTo='';if(dc){dc.onclose=dc.onopen=dc.onmessage=null;try{dc.close()}catch(e){}}if(pc)try{pc.close()}catch(e){}pc=dc=null};
  const drop=()=>{off();off=()=>{};hang();gone()};
  /* direct line: one offer, one answer, carried by the room */
  const wire=c=>{dc=c;c.onopen=()=>{dcAt=Date.now();tries=0;push()};c.onclose=()=>{if(dc===c)hang()};c.onmessage=e=>{dcAt=Date.now();try{const m=JSON.parse(e.data);if(other&&m.i===other.peer)take(m.i,m.q,m.p)}catch(x){}}};
  const line=()=>{hang();pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}],...(window.__rtcOpt||{})});return pc};
  const gather=p=>new Promise(r=>{if(p.iceGatheringState==='complete')return r();const t=setTimeout(r,2500);p.addEventListener('icegatheringstatechange',()=>{if(p.iceGatheringState==='complete'){clearTimeout(t);r()}})});
  const signal=async(p,to)=>{await gather(p);if(p===pc&&slot)await root.child('sinal/'+slot).set({i:me,to,s:p.localDescription.sdp})};
  const offer=async()=>{if(slot!=='a'||!other||dc||!window.RTCPeerConnection||tries>3||Date.now()<tryAt)return;tries++;tryAt=Date.now()+9000;const to=other.peer;try{const p=line();offerTo=to;wire(p.createDataChannel('jogo',{ordered:false,maxRetransmits:0}));await p.setLocalDescription(await p.createOffer());await signal(p,to)}catch(e){hang()}};
  const heard=async v=>{if(!v||v.to!==me||typeof v.s!=='string'||!other&&slot==='a')return;try{if(slot==='b'){if(!window.RTCPeerConnection)return;const p=line();p.ondatachannel=e=>{if(p===pc)wire(e.channel)};await p.setRemoteDescription({type:'offer',sdp:v.s});await p.setLocalDescription(await p.createAnswer());await signal(p,v.i)}else if(pc&&offerTo===v.i&&pc.signalingState==='have-local-offer')await pc.setRemoteDescription({type:'answer',sdp:v.s})}catch(e){hang()}};
  const claim=async()=>{if(claiming||slot||!online)return;claiming=true;let won='',bad=false;for(const s of['a','b']){try{const r=await root.child(s).transaction(c=>!c||c.i===me||Date.now()+skew-c.t>15000?{i:me,q:0,t:T(),p:'{}'}:undefined,undefined,false);const v=r.snapshot.val();if(r.committed&&v&&v.i===me){won=s;break}}catch(e){if(/permission/i.test(e&&(e.code+e.message)))bad=e.message!=='disconnect'}}
    claiming=false;if(!won){S.full=!bad;S.net=bad?'regras':'ok';fire();setTimeout(claim,4000);return}
    slot=S.slot=won;S.full=false;S.net='ok';tries=0;tryAt=0;const o=won==='a'?'b':'a',R=root.child(o),I=root.child(won+'/i'),G=root.child('sinal/'+o);root.child(won).onDisconnect().remove();root.child('sinal/'+won).onDisconnect().remove();
    const f1=R.on('value',s=>{const v=s.val();if(!v||typeof v.i!=='string'){if(other&&!direct())gone();return}if(!other&&Date.now()+skew-v.t>12000)return;const was=other&&other.peer;let p=null;try{p=JSON.parse(v.p)}catch(e){}take(v.i,v.q,p);if(other&&was!==other.peer){if(was)hang();tries=0;tryAt=0;push();offer()}});
    const f2=I.on('value',s=>{if(slot===won&&online&&s.val()!==me&&s.val()!==null){slot='';drop();setTimeout(claim,300)}}),f3=G.on('value',s=>heard(s.val()));
    off=()=>{R.off('value',f1);I.off('value',f2);G.off('value',f3)};relay();fire()};
  const js=u=>new Promise((y,n)=>{const e=document.createElement('script');e.src=u;e.onload=y;e.onerror=n;document.head.append(e)});
  (async()=>{try{if(!window.firebase){await js('firebase-app.js');await js('firebase-database.js')}firebase.initializeApp(cfg);db=firebase.database();root=db.ref('salas/'+sala)}catch(e){console.error(e);S.net='caiu';fire();return}
    db.ref('.info/serverTimeOffset').on('value',s=>{skew=s.val()||0});
    db.ref('.info/connected').on('value',s=>{online=s.val()===true;if(online){slot='';off();off=()=>{};claim()}else if(S.net==='ok'&&!direct()){S.net='abrindo';fire()}});
    setTimeout(()=>{if(S.net==='abrindo'){S.net='caiu';fire()}},9000);
    setInterval(()=>{if(direct()&&Date.now()-dcAt>2500)hang();if(other&&Date.now()-last>9000)gone();if(slot){if(Date.now()-sent>2500||(!direct()&&Date.now()-sent>1200))relay();offer()}},1000)})();
  addEventListener('pagehide',()=>{try{if(slot){root.child(slot).remove();root.child('sinal/'+slot).remove()}}catch(e){}});
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  return{up:()=>!!other,push,get direct(){return !!direct()}}};

/* ---- Retransmissor público (sem conta) ----
   Os celulares só precisam de internet: as mensagens passam por servidores MQTT públicos, cifradas com o código da
   sala. Vários servidores ao mesmo tempo, para o caso de um estar fora ou bloqueado. Quando a rede permite, quem comanda a
   partida passa a conversar direto com cada um, mais rápido; se a ligação cair, volta para o retransmissor.
   Cabem quatro: quem chega depois é avisado de que a sala está cheia. Quem recarrega a página volta para o mesmo lugar. */
const viaRelay=()=>{S.via='retransmissor';const MAX=3,URLS=window.__relayUrls||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt'];
  const cl=[],heard=[],G=new Map(),enc=new TextEncoder(),dec=new TextDecoder();let key=null,topic='',q=Date.now(),sent=0,beat=0,tm=0,fullAt=0;
  const ready=()=>mine.k==='dante',playing=()=>!!mine.in,direto=g=>!!(g.dc&&g.dc.readyState==='open'),todosDiretos=()=>G.size>0&&[...G.values()].every(direto);
  const setup=async()=>{const b=await crypto.subtle.importKey('raw',enc.encode('pega-o-dante:'+sala),'PBKDF2',false,['deriveBits']),r=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('parque dos ipes'),iterations:60000},b,384));key=await crypto.subtle.importKey('raw',r.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);topic='pega-o-dante/'+[...r.slice(32)].map(x=>x.toString(16).padStart(2,'0')).join('')};
  const air=async(m,all)=>{if(!key)return;const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify({...m,i:me})))),o=new Uint8Array(12+c.length);o.set(iv);o.set(c,12);
    const on=cl.map((x,n)=>x.connected?n:-1).filter(n=>n>=0),good=on.filter(n=>Date.now()-(heard[n]||0)<5000);for(const n of all||!good.length?on:good.slice(0,1))cl[n].publish(topic,o,{qos:0})};
  const pkt=()=>({q:++q,p:mine,m:[...G.keys()]});
  const relay=()=>{tm=0;sent=Date.now();if(!ready())return;const all=!G.size||sent-beat>2500;if(all)beat=sent;air(pkt(),all)};
  /* a fast line to each one that has it; the relay keeps serving whoever does not */
  const push=()=>{if(!ready())return;const k=pkt(),L=[...G.values()].filter(direto);if(L.length){const t=JSON.stringify({i:me,...k});for(const g of L)try{if(g.dc.bufferedAmount<60000)g.dc.send(t)}catch(e){}}
    if(todosDiretos()){if(Date.now()-sent>3000)relay();return}
    if(!tm)tm=setTimeout(relay,Math.max(0,(G.size?playing()?85:300:900)-(Date.now()-sent)))};
  const hang=g=>{if(g.dc){g.dc.onclose=g.dc.onopen=g.dc.onmessage=null;try{g.dc.close()}catch(e){}}if(g.pc)try{g.pc.close()}catch(e){}g.pc=g.dc=null};
  const drop=g=>{hang(g);G.delete(g.id);fire()};
  const wire=(g,c)=>{g.dc=c;c.onopen=()=>{g.dcAt=Date.now();g.tries=0};c.onclose=()=>{if(g.dc===c)hang(g)};c.onmessage=e=>{try{const d=JSON.parse(e.data);if(d.i===g.id){g.dcAt=Date.now();take(g,d)}}catch(x){}}};
  const take=(g,d)=>{if(!(d.q>g.seen))return;g.seen=d.q;g.last=Date.now();g.m=Array.isArray(d.m)?d.m:[];g.o={peer:g.id,kind:'viewer',sameTab:false,isMe:false,guest:true,presence:d.p,updatedAt:Date.now()};fire()};
  const line=g=>{hang(g);return g.pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}],...(window.__rtcOpt||{})})};
  const gather=p=>new Promise(r=>{if(p.iceGatheringState==='complete')return r();const t=setTimeout(r,2500);p.addEventListener('icegatheringstatechange',()=>{if(p.iceGatheringState==='complete'){clearTimeout(t);r()}})});
  /* only the one who runs the match needs a direct line to the others */
  const offer=async g=>{if(!window.RTCPeerConnection||me>g.id||direto(g)||g.tries>2||Date.now()<g.tryAt||!g.m.includes(me)||S.chefe&&S.chefe!==me&&S.chefe!==g.id)return;g.tries++;g.tryAt=Date.now()+10000;try{const p=line(g);wire(g,p.createDataChannel('jogo',{ordered:false,maxRetransmits:0}));await p.setLocalDescription(await p.createOffer());await gather(p);if(p===g.pc)air({to:g.id,o:p.localDescription.sdp},1)}catch(e){hang(g)}};
  const signal=async d=>{const g=G.get(d.i);if(!g||!window.RTCPeerConnection)return;try{if(d.o){if(g.pc&&g.pc.rem===d.o)return;const p=line(g);p.rem=d.o;p.ondatachannel=e=>{if(p===g.pc)wire(g,e.channel)};await p.setRemoteDescription({type:'offer',sdp:d.o});await p.setLocalDescription(await p.createAnswer());await gather(p);if(p===g.pc)air({to:d.i,a:p.localDescription.sdp},1)}else if(d.a&&g.pc&&!g.pc.ans&&g.pc.signalingState==='have-local-offer'){g.pc.ans=1;await g.pc.setRemoteDescription({type:'answer',sdp:d.a})}}catch(e){hang(g)}};
  const hear=async(n,buf)=>{let d;try{d=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12))))}catch(e){return}
    if(!d||typeof d.i!=='string'||d.i===me)return;if(d.to){if(d.to===me)signal(d);return}if(!d.p||typeof d.p!=='object'||typeof d.q!=='number'||d.p.k!=='dante')return;
    let g=G.get(d.i);if(g){heard[n]=Date.now();take(g,d);return}if(!ready())return;
    /* four are already in and this one is not me: the room is full */
    if(Array.isArray(d.m)&&d.m.length>=MAX&&!d.m.includes(me)){if(!G.size||S.full){fullAt=Date.now();if(!S.full){S.full=true;fire()}return}}
    if(G.size>=MAX)return;g={id:d.i,seen:-1,last:0,m:[],pc:null,dc:null,dcAt:0,tries:0,tryAt:Date.now()+800,o:null};G.set(d.i,g);heard[n]=Date.now();S.full=false;fullAt=0;take(g,d);relay()};
  const js=u=>new Promise((y,n)=>{if(window.mqtt)return y();const e=document.createElement('script');e.src=u;e.onload=y;e.onerror=n;document.head.append(e)});
  const state=()=>{const up=todosDiretos()||cl.some(c=>c.connected),w=up?'ok':S.net==='abrindo'?'abrindo':'caiu';if(w!==S.net){S.net=w;fire()}};
  (async()=>{try{if(!window.crypto||!crypto.subtle){S.net='erro';fire();return}await js('mqtt.js');await setup()}catch(e){console.error(e);S.net='caiu';fire();return}
    URLS.forEach((u,n)=>{const c=mqtt.connect(u,{protocolVersion:5,clean:true,keepalive:20,reconnectPeriod:2500,connectTimeout:8000,clientId:'pd'+Math.random().toString(16).slice(2,14),resubscribe:false,queueQoSZero:false});cl.push(c);c.on('connect',()=>{c.subscribe(topic,{qos:0,nl:true});state();relay()});c.on('close',state);c.on('error',()=>{});c.on('message',(t,b)=>hear(n,new Uint8Array(b)))});
    setTimeout(()=>{if(S.net==='abrindo'){S.net='caiu';fire()}},12000)})();
  setInterval(()=>{for(const g of[...G.values()]){if(direto(g)&&Date.now()-g.dcAt>2500)hang(g);if(Date.now()-g.last>9000)drop(g);else offer(g)}state();push();if(S.full&&(G.size||Date.now()-fullAt>4000)){S.full=false;fire()}},1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)cl.forEach(c=>{if(!c.connected)try{c.reconnect()}catch(e){}})});
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  return{up:()=>G.size>0,push,todos:()=>[...G.values()].map(g=>g.o).filter(Boolean),get direct(){return todosDiretos()},get on(){return cl.map(c=>c.connected)}}};

const room={peers:list,connected:()=>S.open,onPeers(h){hs.push(h);setTimeout(fire);return()=>{hs=hs.filter(x=>x!==h)}},async presence(patch){mine={...mine};for(const k in patch)patch[k]===null?delete mine[k]:mine[k]=patch[k];mine=JSON.parse(JSON.stringify(mine));net&&net.push()}};
window.claude={use:async n=>{if(n!=='room')return null;if(!net){const c=window.FIREBASE_CONFIG;net=c&&c.databaseURL?viaFirebase(c):viaRelay();S.link2=()=>net.direct;S.info=()=>net.on}return room}}})();
