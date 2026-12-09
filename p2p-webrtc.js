/* WebRTC direct sync. No signaling service: SDP offer/answer are exchanged manually. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const secretEl=$('rtc-secret'), out=$('rtc-out'), input=$('rtc-in'), status=$('rtc-status');
  if (!secretEl || !window.RTCPeerConnection) { if(status) status.textContent='WebRTC non disponible dans cette version du navigateur Android.'; return; }
  const QUEUE='bft-webrtc-outbox-v1', GROUP='budget-for-two-default';
  let pc=null, channel=null, key=null, applying=false, sending=false;
  const say=t=>{ if(status) status.textContent=t; };
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const randomSecret=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
  async function derive(){
    const raw=secretEl.value.trim(); if(raw.length<32) throw new Error('La clé secrète doit contenir au moins 32 caractères.');
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(raw),'PBKDF2',false,['deriveKey']);
    key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:new TextEncoder().encode('BudgetForTwo-WebRTC-v1'),iterations:250000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function encrypt(obj){const iv=crypto.getRandomValues(new Uint8Array(12));const data=new TextEncoder().encode(JSON.stringify(obj));const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(GROUP)},key,data);return JSON.stringify({iv:b64(iv),body:b64(cipher)});}
  async function decrypt(packet){const p=JSON.parse(packet);const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:un64(p.iv),additionalData:new TextEncoder().encode(GROUP)},key,un64(p.body));return JSON.parse(new TextDecoder().decode(plain));}
  async function send(obj){if(!channel||channel.readyState!=='open')return false;try{channel.send(await encrypt(obj));return true;}catch(e){say('Erreur de chiffrement : '+e.message);return false;}}
  function queue(snapshot){let q=[];try{q=JSON.parse(localStorage.getItem(QUEUE)||'[]')}catch{}q.push({id:crypto.randomUUID(),at:Date.now(),snapshot});localStorage.setItem(QUEUE,JSON.stringify(q.slice(-100)));}
  async function transmit(snapshot){if(!snapshot)return;if(!await send({type:'snapshot',group:GROUP,snapshot}))queue(snapshot);}
  async function flush(){let q=[];try{q=JSON.parse(localStorage.getItem(QUEUE)||'[]')}catch{}if(!q.length)return;const latest=q[q.length-1];if(await send({type:'snapshot',group:GROUP,snapshot:latest.snapshot}))localStorage.removeItem(QUEUE);}
  async function handlePacket(raw){try{const msg=await decrypt(raw);if(msg.group!==GROUP||msg.type!=='snapshot'||!msg.snapshot)return;applying=true;const ok=window.BudgetApp?.applyRemoteSnapshot(msg.snapshot);applying=false;if(ok)say('Données reçues et fusionnées. Synchronisation directe active.');}catch(e){applying=false;say('Message refusé : clé invalide ou données corrompues.');}}
  function attach(ch){channel=ch;ch.onopen=async()=>{say('Téléphone connecté. Synchronisation directe chiffrée active.');await transmit(window.BudgetApp?.exportState());await flush();};ch.onmessage=e=>handlePacket(e.data);ch.onclose=()=>say('Connexion interrompue. Les données restent sauvegardées localement.');ch.onerror=()=>say('Erreur sur le canal direct.');}
  function makePC(){if(pc)pc.close();pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}]});pc.onconnectionstatechange=()=>{if(['failed','disconnected','closed'].includes(pc.connectionState))say('Connexion '+pc.connectionState+'. Aucun relais payant n’est configuré.');};pc.ondatachannel=e=>attach(e.channel);return pc;}
  async function gather(){if(pc.iceGatheringState==='complete')return;await new Promise(resolve=>{const timer=setTimeout(resolve,18000);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);resolve();}});});}
  const pack=()=>JSON.stringify({type:pc.localDescription.type,sdp:pc.localDescription.sdp});
  $('rtc-generate')?.addEventListener('click',()=>{secretEl.value=randomSecret();say('Clé créée. Copiez exactement la même clé sur l’autre téléphone et gardez-la privée.');});
  $('rtc-offer')?.addEventListener('click',async()=>{try{await derive();makePC();attach(pc.createDataChannel('budget-for-two',{ordered:true}));const offer=await pc.createOffer();await pc.setLocalDescription(offer);say('Préparation de l’offre Internet…');await gather();out.value=pack();say('Offre prête. Copiez-la vers l’autre téléphone.');}catch(e){say('Impossible de créer l’offre : '+e.message);}});
  $('rtc-answer')?.addEventListener('click',async()=>{try{await derive();const offer=JSON.parse(input.value);if(offer.type!=='offer'||!offer.sdp)throw new Error('Le code reçu n’est pas une offre valide.');makePC();await pc.setRemoteDescription(offer);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);say('Préparation de la réponse…');await gather();out.value=pack();say('Réponse prête. Renvoyez ce code au téléphone qui a créé l’offre.');}catch(e){say('Impossible de traiter l’offre : '+e.message);}});
  $('rtc-accept')?.addEventListener('click',async()=>{try{await derive();const answer=JSON.parse(input.value);if(answer.type!=='answer'||!answer.sdp)throw new Error('Le code reçu n’est pas une réponse valide.');if(!pc)throw new Error('Créez d’abord une offre sur ce téléphone.');await pc.setRemoteDescription(answer);say('Réponse acceptée. Établissement de la connexion directe…');}catch(e){say('Impossible d’accepter la réponse : '+e.message);}});
  $('rtc-copy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(out.value);say('Code copié.');}catch{out.focus();out.select();say('Sélectionnez et copiez le code manuellement.');}});
  $('rtc-stop')?.addEventListener('click',()=>{if(pc)pc.close();pc=null;channel=null;say('Connexion arrêtée. Les données locales sont conservées.');});
  window.addEventListener('budget-local-save',e=>{if(!applying)transmit(e.detail?.state);});
  window.addEventListener('budget-remote-applied',()=>{ /* prevent echo; incoming state already exists on both peers */ });
})();
