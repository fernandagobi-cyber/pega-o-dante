/* Salas para jogar em dois celulares, sem conta.
   Com firebase-config.js preenchido, a sala fica no Firebase Realtime Database e, quando a rede deixa, os dois
   celulares passam a conversar direto (mais rápido). Sem ele, usa o servidor gratuito do PeerJS. O jogo não muda:
   este arquivo só entrega a mesma "sala" que o jogo já esperava de window.claude.use('room'). */
(()=>{const AB='abcdefghjkmnpqrstuvwxyz23456789',ok=s=>/^[a-z0-9]{5,12}$/.test(s||''),store=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch(e){return null}};
const fresh=()=>{const r=crypto.getRandomValues(new Uint8Array(6));return[...r].map(b=>AB[b%AB.length]).join('')};
let sala=(location.hash.match(/sala=([a-z0-9]+)/i)||[])[1];sala=sala&&sala.toLowerCase();const invited=ok(sala)&&store('pega-dante-sala')!==sala;
if(!ok(sala)){sala=fresh();store('pega-dante-sala',sala);try{history.replaceState(null,'','#sala='+sala)}catch(e){location.hash='sala='+sala}}
addEventListener('hashchange',()=>location.reload());
const go=c=>{location.hash='sala='+c},clean=t=>{t=String(t||'');const m=t.match(/sala=([a-z0-9]+)/i);return(m?m[1]:t.replace(/[^a-z0-9]/gi,'')).toLowerCase()};
const link=()=>location.href.split('#')[0]+'#sala='+sala,me='p'+Math.random().toString(36).slice(2,10);
let mine={},other=null,hs=[],net=null;const self={peer:me,kind:'viewer',sameTab:true,isMe:true,guest:false,presence:{},updatedAt:Date.now()};
const S=window.__sala={sala,link,invited,full:false,net:'abrindo',via:'',slot:'a',get open(){return !!(net&&net.up())},
  enter(t){const c=clean(t);if(!ok(c))return false;if(c!==sala)go(c);return true},create(){const c=fresh();store('pega-dante-sala',c);go(c)}};
const list=()=>other?[self,other]:[self],fire=()=>hs.forEach(h=>{try{h({peers:list(),joined:[],left:[],updated:[]})}catch(e){console.error(e)}});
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

/* ---- PeerJS ---- */
const viaPeer=()=>{S.via='peerjs';const base='pega-dante-'+sala+'-';let conn=null,peer=null,slot='a',t0=0,miss=0,calling=null;
  const set=s=>{slot=S.slot=s},lost=c=>{if(c&&c!==conn)return;conn=null;gone()},push=()=>{if(conn&&conn.open)try{conn.send({i:me,p:mine})}catch(e){}};
  const hook=c=>{c.on('open',()=>{if(conn&&conn!==c&&conn.open&&Date.now()-t0<6000){try{c.send({full:1})}catch(e){}setTimeout(()=>c.close(),600);return}if(conn&&conn!==c){const q=conn;conn=null;try{q.close()}catch(e){}}conn=c;t0=Date.now();S.full=false;push();fire()});
    c.on('data',d=>{if(d&&d.full===1){S.full=true;fire();return}if(c!==conn||!d||typeof d.i!=='string'||typeof d.p!=='object'||!d.p)return;t0=Date.now();got(d.i,d.p)});c.on('close',()=>lost(c));c.on('error',()=>lost(c))};
  const call=()=>{if(slot!=='b'||!peer||peer.disconnected||peer.destroyed||(conn&&conn.open))return;if(calling&&!calling.open&&Date.now()-calling.t<7000)return;if(calling)try{calling.close()}catch(e){}calling=peer.connect(base+'a',{reliable:false,serialization:'json'});if(calling){calling.t=Date.now();hook(calling)}};
  const boot=()=>{let p;try{p=new Peer(base+slot,window.__peerOpt||{debug:0})}catch(e){S.net='erro';fire();return}peer=p;let end=false;const again=ms=>{if(end)return;end=true;setTimeout(()=>{try{p.destroy()}catch(e){}if(peer===p)boot()},ms)};
    p.on('open',()=>{S.net='ok';S.full=false;fire();call()});p.on('connection',c=>{slot==='a'?hook(c):c.close()});
    p.on('error',e=>{if(e.type==='unavailable-id'){if(slot==='a'){set('b');again(200)}else{S.full=true;set('a');fire();again(4000)}}else if(e.type==='peer-unavailable'){calling=null;if(++miss>4){miss=0;set('a');again(300)}}else if(e.type==='browser-incompatible'){S.net='erro';fire()}else{S.net='caiu';fire();if(!p.open||p.destroyed)again(3000)}});
    p.on('disconnected',()=>{if(!p.destroyed&&!end)setTimeout(()=>{try{!p.destroyed&&p.disconnected&&p.reconnect()}catch(e){again(1000)}},1500)})};
  const js=()=>new Promise((y,n)=>{if(window.Peer)return y();const e=document.createElement('script');e.src='peerjs.js';e.onload=y;e.onerror=n;document.head.append(e)});js().then(boot,()=>{S.net='caiu';fire()});
  setInterval(()=>{if(conn&&conn.open&&other)miss=0;if(conn&&Date.now()-t0>9000){const c=conn;lost(c);try{c.close()}catch(e){}}call();push()},1500);
  addEventListener('pagehide',()=>{try{peer&&peer.destroy()}catch(e){}});
  return{up:()=>!!(conn&&conn.open),push}};

const room={peers:list,connected:()=>S.open,onPeers(h){hs.push(h);setTimeout(fire);return()=>{hs=hs.filter(x=>x!==h)}},async presence(patch){mine={...mine};for(const k in patch)patch[k]===null?delete mine[k]:mine[k]=patch[k];mine=JSON.parse(JSON.stringify(mine));net&&net.push()}};
window.claude={use:async n=>{if(n!=='room')return null;if(!net){const c=window.FIREBASE_CONFIG;net=c&&c.databaseURL?viaFirebase(c):viaPeer();S.link2=()=>net.direct}return room}}})();
