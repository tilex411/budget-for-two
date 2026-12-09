/* Local-first encrypted LAN replication. Remote Internet P2P is not provided by this transport. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const secretField = $('p2p-secret'), status = $('p2p-status'), peers = $('p2p-peers'), test = $('p2p-test');
  if (!window.BudgetP2P || !secretField) return;
  const groupId = 'budget-for-two-default';
  const QUEUE_KEY = 'bft-p2p-outbox-v1';
  let secret = '', connected = false, applyingRemote = false;
  const setStatus = message => { if (status) status.textContent = message; };
  const readQueue = () => { try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; } };
  const queueSnapshot = snapshot => {
    const queue = readQueue();
    queue.push({id: crypto.randomUUID(), at: Date.now(), snapshot});
    // Keep only the latest 20 complete snapshots; records are also retained in the main local database.
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-20)));
  };
  const sendSnapshot = snapshot => {
    if (!snapshot) return;
    const packet = {type:'sync-snapshot', groupId, sentAt:Date.now(), snapshot};
    if (connected) {
      try { window.BudgetP2P.send(JSON.stringify(packet)); localStorage.removeItem(QUEUE_KEY); }
      catch { queueSnapshot(snapshot); }
    } else queueSnapshot(snapshot);
  };
  const flushQueue = () => {
    if (!connected) return;
    const queue = readQueue();
    const latest = queue[queue.length - 1];
    if (latest) sendSnapshot(latest.snapshot);
  };
  const newSecret = () => { const bytes = new Uint8Array(32); crypto.getRandomValues(bytes); return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); };
  $('p2p-host')?.addEventListener('click', () => {
    secret = newSecret(); secretField.value = secret;
    window.BudgetP2P.startHost(secret, groupId);
    setStatus('Invitation créée. Transmets la clé à l’autre téléphone. Connexion locale Wi-Fi seulement.');
  });
  $('p2p-scan')?.addEventListener('click', () => {
    if (!secret) secret = secretField.value.trim();
    if (secret.length < 32) { setStatus('Entre d’abord la clé d’invitation fournie par l’autre téléphone.'); return; }
    window.BudgetP2P.discover();
  });
  $('p2p-stop')?.addEventListener('click', () => { window.BudgetP2P.stop(); connected = false; if(test)test.disabled = true; });
  test?.addEventListener('click', () => { window.BudgetP2P.send(JSON.stringify({type:'connection-test',sentAt:Date.now()})); setStatus('Test chiffré envoyé.'); });
  window.addEventListener('budget-local-save', e => { if (!applyingRemote) sendSnapshot(e.detail?.state); });
  window.addEventListener('budgetp2p', event => {
    const {type, data = {}} = event.detail || {};
    if (type === 'peer-found') {
      const item=document.createElement('div'); item.className='transaction-row';
      const label=document.createElement('span'); label.textContent=data.name||'Téléphone détecté';
      const button=document.createElement('button'); button.className='secondary'; button.textContent='Connecter';
      button.addEventListener('click',()=>window.BudgetP2P.connect(data.host,Number(data.port),secret,groupId));
      item.append(label,button); peers?.append(item);
    } else if (type === 'peer-connected' || type === 'peer-authenticated') {
      connected=true; if(test)test.disabled=false; setStatus('Téléphone connecté. Synchronisation des données en cours…');
      sendSnapshot(window.BudgetApp?.exportState()); flushQueue();
    } else if (type === 'status') setStatus(data.message||'');
    else if (type === 'error') setStatus('Erreur : '+(data.message||'connexion interrompue'));
    else if (type === 'peer-disconnected') { connected=false; if(test)test.disabled=true; setStatus('Déconnecté. Les modifications restent enregistrées sur cet appareil.'); }
    else if (type === 'data') {
      if (data.type === 'sync-snapshot' && data.groupId === groupId && data.snapshot) {
        applyingRemote=true;
        const ok=window.BudgetApp?.applyRemoteSnapshot(data.snapshot);
        applyingRemote=false;
        if(ok){ setStatus('Données reçues et fusionnées sur cet appareil.'); }
      } else if(data.type==='connection-test') setStatus('Test de connexion reçu.');
    }
  });
})();
