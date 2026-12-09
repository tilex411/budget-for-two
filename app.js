/* Budget for Two — 1.0.0
   Offline-first shared-budget ledger. All monetary values are integer cents. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const STORE = 'budget-for-two-v1';
const DEVICE_KEY = 'budget-for-two-device-id';
const DEVICE_ID = (() => { try { let id=localStorage.getItem(DEVICE_KEY); if(!id){id=crypto.randomUUID();localStorage.setItem(DEVICE_KEY,id);} return id; } catch { return 'device-'+Math.random().toString(36).slice(2); } })();
let syncClock = Date.now();
const LEGACY = ['budget-a-deux-v01','budget-a-deux-v02'];
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const cents = v => Math.round((Number(String(v ?? '0').replace(',', '.')) || 0) * 100);
const money = c => new Intl.NumberFormat('fr-CA',{style:'currency',currency:'CAD'}).format((Number(c)||0)/100);
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const dateLabel = s => s ? new Date(`${s}T12:00:00`).toLocaleDateString('fr-CA',{day:'numeric',month:'short',year:'numeric'}) : '';
const freqLabel = f => ({weekly:'Hebdomadaire',biweekly:'Aux 2 semaines',monthly:'Mensuelle',quarterly:'Trimestrielle',yearly:'Annuelle'})[f] || f;
const categories = ['Logement','Électricité','Épicerie','Restaurants','Transport','Automobile','Internet','Assurances','Animaux','Divertissement','Abonnements','Santé','Voyages','Vêtements','Éducation','Autres'];
const icons = {'Logement':'⌂','Électricité':'ϟ','Épicerie':'▣','Restaurants':'♨','Transport':'↗','Automobile':'▰','Internet':'⌁','Assurances':'▤','Animaux':'♧','Divertissement':'♫','Abonnements':'▤','Santé':'✚','Voyages':'✈','Vêtements':'◇','Éducation':'▧','Autres':'◈'};
let state = loadState();
let editingId = null;
let activePerson = 'alex';

function emptyState(){ return {version:1,people:{alex:'Alexandre',partner:'Marie-Josée'},expenses:[],payments:[],recurring:[],createdAt:Date.now()}; }
function loadState(){
  let raw = null;
  try { raw = localStorage.getItem(STORE); } catch {}
  if(!raw){ for(const key of LEGACY){ try { raw=localStorage.getItem(key); if(raw) break; } catch{} } }
  let parsed;
  try { parsed = raw ? JSON.parse(raw) : emptyState(); } catch { parsed = emptyState(); }
  parsed = {...emptyState(),...parsed};
  parsed.people = {...emptyState().people,...(parsed.people||{})};
  parsed.expenses = Array.isArray(parsed.expenses) ? parsed.expenses : [];
  parsed.payments = Array.isArray(parsed.payments) ? parsed.payments : [];
  parsed.recurring = Array.isArray(parsed.recurring) ? parsed.recurring : [];
  parsed.tombstones = Array.isArray(parsed.tombstones) ? parsed.tombstones : [];
  parsed.expenses = parsed.expenses.map(e=>normalizeExpense(e)).filter(Boolean);
  parsed.payments = parsed.payments.map(p=>normalizePayment(p)).filter(Boolean);
  parsed.recurring = parsed.recurring.map(r=>({...r, id:r.id||uid(), amount:Number(r.amount)||0, payer:r.payer||'alex', split:r.split||'half', date:r.date||today(), active:r.active!==false, generated:r.generated||[]}));
  return parsed;
}
function normalizeExpense(e){
  if(!e || !e.title || !e.date) return null;
  const amount = Number(e.amount)||0;
  let shares = e.shares || {alex:Math.floor(amount/2),partner:amount-Math.floor(amount/2)};
  return {...e,id:e.id||uid(),amount,paidBy:e.paidBy==='partner'?'partner':'alex',
    shares:{alex:Number(shares.alex)||0,partner:Number(shares.partner)||0},
    category:e.category||'Autres',note:e.note||'',created:e.created||Date.now()};
}
function normalizePayment(p){
  if(!p || !Number(p.amount)) return null;
  return {...p,id:p.id||uid(),from:p.from==='partner'?'partner':'alex',amount:Number(p.amount),date:p.date||today(),note:p.note||''};
}
function save(){
  state.version=1;
  try {
    let previous={}; try { previous=JSON.parse(localStorage.getItem(STORE)||'{}'); } catch {}
    state.tombstones=Array.isArray(state.tombstones)?state.tombstones:[];
    const stamp=()=>({_syncVersion:{clock:++syncClock,device:DEVICE_ID}});
    for(const collection of ['expenses','payments','recurring']) {
      const before=new Map((previous[collection]||[]).map(x=>[x.id,x]));
      const after=new Map((state[collection]||[]).map(x=>[x.id,x]));
      for(const [id,item] of after) {
        const old=before.get(id);
        if(!old || JSON.stringify(old)!==JSON.stringify(item)) Object.assign(item,stamp());
      }
      for(const [id] of before) if(!after.has(id)) state.tombstones.push({collection,id,...stamp()});
    }
    state.tombstones=state.tombstones.slice(-5000);
    localStorage.setItem(STORE,JSON.stringify(state));
  } catch(e){toast('Espace de stockage indisponible. Exportez une sauvegarde.');}
  render(); window.dispatchEvent(new CustomEvent('budget-local-save',{detail:{state:JSON.parse(JSON.stringify(state))}}));
}
const names = () => ({alex:state.people.alex,partner:state.people.partner});
function splitShares(total,payer,mode,a,p){
  if(mode==='half'){const x=Math.floor(total/2);return {alex:x,partner:total-x};}
  if(mode==='payer') return payer==='alex'?{alex:total,partner:0}:{alex:0,partner:total};
  if(mode==='other') return payer==='alex'?{alex:0,partner:total}:{alex:total,partner:0};
  return {alex:a,partner:p};
}
function netLedger(){
  let alex=0,partner=0;
  for(const e of state.expenses){
    if(e.paidBy==='alex') alex+=e.amount; else partner+=e.amount;
    alex-=e.shares.alex; partner-=e.shares.partner;
  }
  // Positive balance means the partner owes Alexandre.
  for(const p of state.payments){ if(p.from==='partner') alex-=p.amount; else alex+=p.amount; }
  return {alex,partner,net:alex};
}
function monthExpenses(){
  const month=today().slice(0,7);
  return state.expenses.filter(e=>e.date.startsWith(month));
}
function dueDate(date,frequency){
  const d=new Date(`${date}T12:00:00`);
  if(frequency==='weekly') d.setDate(d.getDate()+7);
  else if(frequency==='biweekly') d.setDate(d.getDate()+14);
  else if(frequency==='monthly') d.setMonth(d.getMonth()+1);
  else if(frequency==='quarterly') d.setMonth(d.getMonth()+3);
  else if(frequency==='yearly') d.setFullYear(d.getFullYear()+1);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function processRecurring(){
  let changed=false;
  for(const r of state.recurring){
    if(r.active===false || !r.date) continue;
    r.generated=Array.isArray(r.generated)?r.generated:[];
    let guard=0;
    while(r.date<=today() && guard++<240){
      const occurrenceKey=r.date;
      if(!r.generated.includes(occurrenceKey)){
        const shares=splitShares(r.amount,r.payer,r.split);
        state.expenses.push({id:uid(),title:r.title,amount:r.amount,date:occurrenceKey,category:r.category||'Autres',paidBy:r.payer,shares,note:'Créée automatiquement — dépense récurrente',created:Date.now(),recurringId:r.id});
        r.generated.push(occurrenceKey); changed=true;
      }
      r.date=dueDate(r.date,r.frequency);
      changed=true;
    }
  }
  if(changed) { try{localStorage.setItem(STORE,JSON.stringify(state));}catch{} }
}
function toast(s){const t=$('#toast');if(!t)return;t.textContent=s;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2500);}
function showView(v){
  $$('.view').forEach(x=>x.classList.toggle('active',x.id===`view-${v}`));
  $$('[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===v));
  const titles={overview:"Vue d'ensemble",expenses:'Dépenses',recurring:'Récurrentes',history:'Historique',stats:'Statistiques',balance:'Soldes & remboursements',settings:'Paramètres'};
  if($('#page-title')) $('#page-title').textContent=titles[v]||'Budget for Two';
  window.scrollTo({top:0,behavior:'instant'});
}
function txHTML(e){
  const paid=names()[e.paidBy]||e.paidBy;
  const split=`${esc(names().alex)} ${money(e.shares.alex)} · ${esc(names().partner)} ${money(e.shares.partner)}`;
  return `<div class="transaction"><div class="cat-icon">${icons[e.category]||'◈'}</div><div class="tx-info"><b>${esc(e.title)}</b><small>${esc(e.category)} · ${dateLabel(e.date)} · payé par ${esc(paid)}</small></div><div class="tx-amount">${money(e.amount)}<small>${split}</small></div><button class="text-btn" data-edit="${esc(e.id)}" aria-label="Modifier">✎</button><button class="text-btn" data-del="${esc(e.id)}" aria-label="Supprimer">×</button></div>`;
}
function paymentHTML(p){
  const sender=names()[p.from],receiver=names()[p.from==='alex'?'partner':'alex'];
  return `<div class="transaction"><div class="cat-icon">⇄</div><div class="tx-info"><b>${esc(sender)} → ${esc(receiver)}</b><small>${dateLabel(p.date)}${p.note?' · '+esc(p.note):''}</small></div><div class="tx-amount">${money(p.amount)}</div><button class="text-btn" data-del-payment="${esc(p.id)}" aria-label="Supprimer le remboursement">×</button></div>`;
}
function render(){
  const ex=[...state.expenses].sort((a,b)=>b.date.localeCompare(a.date)||b.created-a.created);
  const month=monthExpenses(), total=month.reduce((s,e)=>s+e.amount,0);
  const paidA=month.filter(e=>e.paidBy==='alex').reduce((s,e)=>s+e.amount,0);
  const paidP=month.filter(e=>e.paidBy==='partner').reduce((s,e)=>s+e.amount,0);
  const n=netLedger(), balance=n.net;
  const set=(id,val)=>{const el=$('#'+id);if(el)el.textContent=val;};
  set('month-total',money(total));set('month-count',`${month.length} dépense${month.length===1?'':'s'} ce mois-ci`);
  set('month-label',new Date().toLocaleDateString('fr-CA',{month:'long',year:'numeric'}));
  set('alex-paid',money(state.expenses.filter(e=>e.paidBy==='alex').reduce((s,e)=>s+e.amount,0)));
  set('partner-paid',money(state.expenses.filter(e=>e.paidBy==='partner').reduce((s,e)=>s+e.amount,0)));
  const personalBalance=activePerson==='alex'?balance:-balance;
  set('net-balance',(personalBalance>0?'+':personalBalance<0?'−':'')+money(Math.abs(personalBalance)));
  set('net-caption',personalBalance>0?`${state.people[activePerson==='alex'?'partner':'alex']} vous doit ${money(personalBalance)}`:personalBalance<0?`Vous devez ${money(-personalBalance)} à ${state.people[activePerson==='alex'?'partner':'alex']}`:'Vous êtes à jour');
  const netEl=$('#net-balance');if(netEl)netEl.style.color=personalBalance<0?'#FF626D':'#20D957';
  set('balance-net',(balance>0?'+':balance<0?'−':'')+money(Math.abs(balance)));
  set('balance-explanation',balance>0?`${state.people.partner} doit ${money(balance)} à ${state.people.alex}`:balance<0?`${state.people.alex} doit ${money(-balance)} à ${state.people.partner}`:'Vous êtes à jour');
  set('balance-alex',money(state.expenses.filter(e=>e.paidBy==='alex').reduce((s,e)=>s+e.amount,0)));
  set('balance-partner',money(state.expenses.filter(e=>e.paidBy==='partner').reduce((s,e)=>s+e.amount,0)));
  set('recent-list','');
  if($('#recent-list')) $('#recent-list').innerHTML=ex.slice(0,5).map(txHTML).join('')||'<div class="empty-state">Vos dépenses apparaîtront ici.</div>';
  const query=($('#expense-search')?.value||'').toLowerCase(),person=$('#expense-person')?.value||'all';
  const filtered=ex.filter(e=>(person==='all'||e.paidBy===person)&&(e.title+' '+e.category+' '+e.note).toLowerCase().includes(query));
  if($('#expense-list')) $('#expense-list').innerHTML=filtered.map(txHTML).join('')||'<div class="empty-state">Aucune dépense trouvée.</div>';
  if($('#history-list')) $('#history-list').innerHTML=ex.map(txHTML).join('')||'<div class="empty-state">Votre historique est vide.</div>';
  if($('#recurring-list')) $('#recurring-list').innerHTML=state.recurring.map(r=>`<div class="rec-card"><div class="cat-icon">⟳</div><div class="rec-meta"><b>${esc(r.title)}</b><small>${freqLabel(r.frequency)} · Prochaine : ${dateLabel(r.date)} · ${esc(names()[r.payer])} · ${r.active===false?'En pause':'Active'}</small></div><strong>${money(r.amount)}</strong><button data-toggle-rec="${esc(r.id)}" title="Activer / mettre en pause">${r.active===false?'▶':'Ⅱ'}</button><button data-del-rec="${esc(r.id)}" title="Supprimer">×</button></div>`).join('')||'<div class="panel empty-state">Aucune dépense récurrente.</div>';
  if($('#payment-list')) $('#payment-list').innerHTML=[...state.payments].sort((a,b)=>b.date.localeCompare(a.date)).map(paymentHTML).join('')||'<div class="empty-state">Aucun remboursement enregistré.</div>';
  if($('#debt-detail')) $('#debt-detail').innerHTML=ex.map(e=>{const net=e.paidBy==='alex'?e.amount-e.shares.alex:-e.shares.alex;return `<div class="transaction"><div class="tx-info"><b>${esc(e.title)}</b><small>${dateLabel(e.date)} · part Alexandre ${money(e.shares.alex)}</small></div><div class="tx-amount" style="color:${net>=0?'#20D957':'#FF626D'}">${net>=0?'+':'−'}${money(Math.abs(net))}</div></div>`}).join('')||'<div class="empty-state">Aucune dépense à détailler.</div>';
  const statTotal=state.expenses.reduce((s,e)=>s+e.amount,0);
  set('stat-total',money(statTotal));set('stat-count',String(state.expenses.length));
  set('stat-average',money(state.expenses.length?Math.round(statTotal/state.expenses.length):0));
  const cats={};state.expenses.forEach(e=>cats[e.category]=(cats[e.category]||0)+e.amount);
  const max=Math.max(1,...Object.values(cats));
  if($('#category-stats')) $('#category-stats').innerHTML=Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="category-row"><span>${icons[k]||'◈'} ${esc(k)}</span><div class="category-track"><span style="width:${v/max*100}%"></span></div><b>${money(v)}</b></div>`).join('')||'Ajoutez des dépenses pour voir vos statistiques.';
  // The profile chips now clearly reflect the names saved in settings.
  const pills=$$('.profile-pill');if(pills.length>=2){
    pills[0].innerHTML=`<span class="profile-avatar">A</span> ${esc(state.people.alex)} ${activePerson==='alex'?'(moi)':''}`;
    pills[1].innerHTML=`<span class="profile-avatar muted-avatar">M</span> ${esc(state.people.partner)} ${activePerson==='partner'?'(moi)':''}`;
    pills.forEach((p,i)=>p.classList.toggle('selected',(i===0?'alex':'partner')===activePerson));
  }
}
function openExpense(id=null){
  editingId=id;const form=$('#expense-form');form.reset();
  const item=id?state.expenses.find(e=>e.id===id):null;
  $('#modal-title').textContent=item?'Modifier la dépense':'Ajouter une dépense';
  $('#f-date').value=item?.date||today();$('#f-title').value=item?.title||'';
  $('#f-amount').value=item?(item.amount/100).toFixed(2):'';
  $('#f-category').value=item?.category||'Épicerie';$('#f-payer').value=item?.paidBy||activePerson;
  $('#f-note').value=item?.note||'';
  $('#form-error').textContent='';
  let mode='half';
  if(item){const s=item.shares;mode=s.alex===item.amount?(item.paidBy==='alex'?'payer':'other'):s.partner===item.amount?(item.paidBy==='partner'?'payer':'other'):(s.alex===s.partner?'half':'custom');}
  $('#f-split').value=mode;
  $('#f-alex-share').value=item?(item.shares.alex/100).toFixed(2):'0';
  $('#f-partner-share').value=item?(item.shares.partner/100).toFixed(2):'0';
  $('#f-alex-percent').value=50;$('#f-partner-percent').value=50;
  updateSplitFields();$('#modal').classList.add('open');
}
function updateSplitFields(){
  const mode=$('#f-split').value;
  $('#custom-fields').classList.toggle('hidden',mode!=='custom');
  $('#percent-fields')?.classList.toggle('hidden',mode!=='percent');
}
function openRecurring(){ $('#recurring-form').reset();$('#r-date').value=today();$('#recurring-modal').classList.add('open'); }
function openPayment(){ $('#payment-form').reset();$('#p-date').value=today();$('#payment-error').textContent='';$('#payment-modal').classList.add('open'); }
function download(name,content,type){
  const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportBackup(){download(`budget-for-two-sauvegarde-${today()}.json`,JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'application/json');}
function csvExport(){
  const rows=[['Type','Date','Description','Catégorie','Payeur / Expéditeur','Montant CAD','Part Alexandre CAD','Part Marie-Josée CAD','Note'],
    ...state.expenses.map(e=>['Dépense',e.date,e.title,e.category,names()[e.paidBy],(e.amount/100).toFixed(2),(e.shares.alex/100).toFixed(2),(e.shares.partner/100).toFixed(2),e.note]),
    ...state.payments.map(p=>['Remboursement',p.date,p.note||'Remboursement', '',names()[p.from],(p.amount/100).toFixed(2),'','',''])];
  const q=v=>'"'+String(v??'').replaceAll('"','""')+'"';
  download(`budget-for-two-historique-${today()}.csv`,'\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
function restoreBackup(file){
  const reader=new FileReader();
  reader.onload=()=>{try{
    const data=JSON.parse(reader.result);
    if(!data||!Array.isArray(data.expenses)||!Array.isArray(data.recurring)||!Array.isArray(data.payments)) throw new Error('Format invalide');
    if(!confirm('Remplacer les données actuelles par cette sauvegarde?'))return;
    state={...emptyState(),...data,people:{...emptyState().people,...(data.people||{})}};
    state.expenses=state.expenses.map(normalizeExpense).filter(Boolean);
    state.payments=state.payments.map(normalizePayment).filter(Boolean);
    save();toast('Sauvegarde restaurée avec succès');
  }catch(e){toast('Fichier invalide ou incompatible.');}};
  reader.readAsText(file);
}
function addCategoryOptions(){
  const sel=$('#f-category');if(!sel)return;
  sel.innerHTML=categories.map(c=>`<option>${esc(c)}</option>`).join('');
}
function bind(){
  $$('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));
  $$('.profile-pill').forEach((p,i)=>p.addEventListener('click',()=>{activePerson=i===0?'alex':'partner';render();}));
  $('#settings-shortcut')?.addEventListener('click',()=>showView('settings'));
  $$('[data-goto]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.goto)));
  ['add-main','add-expense','mobile-add'].forEach(id=>$('#'+id)?.addEventListener('click',()=>openExpense()));
  $('#add-recurring')?.addEventListener('click',openRecurring);
  $('#add-payment')?.addEventListener('click',openPayment);
  $('#modal-close')?.addEventListener('click',()=>$('#modal').classList.remove('open'));
  $('#cancel-form')?.addEventListener('click',()=>$('#modal').classList.remove('open'));
  $('#recurring-close')?.addEventListener('click',()=>$('#recurring-modal').classList.remove('open'));
  $('#cancel-recurring')?.addEventListener('click',()=>$('#recurring-modal').classList.remove('open'));
  $('#payment-close')?.addEventListener('click',()=>$('#payment-modal').classList.remove('open'));
  $('#payment-cancel')?.addEventListener('click',()=>$('#payment-modal').classList.remove('open'));
  $('#f-split')?.addEventListener('change',updateSplitFields);
  $('#expense-search')?.addEventListener('input',render);$('#expense-person')?.addEventListener('change',render);
  $('#expense-form')?.addEventListener('submit',e=>{
    e.preventDefault();
    const amount=cents($('#f-amount').value),payer=$('#f-payer').value,mode=$('#f-split').value;
    if(amount<=0){$('#form-error').textContent='Entrez un montant supérieur à 0.';return;}
    let shares;
    if(mode==='custom'){
      shares={alex:cents($('#f-alex-share').value),partner:cents($('#f-partner-share').value)};
      if(shares.alex<0||shares.partner<0||shares.alex+shares.partner!==amount){$('#form-error').textContent='Les deux parts doivent totaliser exactement le montant.';return;}
    }else if(mode==='percent'){
      const pa=Number($('#f-alex-percent').value),pp=Number($('#f-partner-percent').value);
      if(pa<0||pp<0||pa>100||pp>100||Math.abs(pa+pp-100)>0.001){$('#form-error').textContent='Les pourcentages doivent totaliser 100 %.';return;}
      shares={alex:Math.round(amount*pa/100),partner:amount-Math.round(amount*pa/100)};
    }else shares=splitShares(amount,payer,mode);
    const item={id:editingId||uid(),title:$('#f-title').value.trim(),amount,date:$('#f-date').value,category:$('#f-category').value,paidBy:payer,shares,note:$('#f-note').value.trim(),created:Date.now()};
    if(!item.title||!item.date)return;
    if(editingId)state.expenses=state.expenses.map(x=>x.id===editingId?item:x);else state.expenses.push(item);
    save();$('#modal').classList.remove('open');toast(editingId?'Dépense modifiée':'Dépense enregistrée');
  });
  $('#recurring-form')?.addEventListener('submit',e=>{
    e.preventDefault();const amount=cents($('#r-amount').value);
    if(amount<=0)return;
    state.recurring.push({id:uid(),title:$('#r-title').value.trim(),amount,frequency:$('#r-frequency').value,date:$('#r-date').value,payer:$('#r-payer').value,split:$('#r-split').value,category:'Autres',active:true,generated:[]});
    processRecurring();save();$('#recurring-modal').classList.remove('open');toast('Récurrence créée');
  });
  $('#payment-form')?.addEventListener('submit',e=>{
    e.preventDefault();const amount=cents($('#p-amount').value);
    if(amount<=0){$('#payment-error').textContent='Entrez un montant supérieur à 0.';return;}
    state.payments.push({id:uid(),from:$('#p-from').value,amount,date:$('#p-date').value,note:$('#p-note').value.trim(),created:Date.now()});
    save();$('#payment-modal').classList.remove('open');toast('Remboursement enregistré');
  });
  $('#save-settings')?.addEventListener('click',()=>{
    const a=$('#setting-alex').value.trim(),p=$('#setting-partner').value.trim();
    if(!a||!p){toast('Les deux noms sont requis.');return;}
    state.people={alex:a,partner:p};save();toast('Noms mis à jour');
  });
  $('#backup-export')?.addEventListener('click',exportBackup);
  $('#export-btn')?.addEventListener('click',exportBackup);
  $('#history-export')?.addEventListener('click',csvExport);
  $('#backup-import')?.addEventListener('change',e=>{if(e.target.files?.[0])restoreBackup(e.target.files[0]);e.target.value='';});
  $('#clear-data')?.addEventListener('click',()=>{if(confirm('Effacer définitivement toutes les dépenses, récurrences et remboursements de cet appareil?')){state=emptyState();save();$('#setting-alex').value=state.people.alex;$('#setting-partner').value=state.people.partner;toast('Données effacées');}});
  document.addEventListener('click',e=>{
    const del=e.target.closest('[data-del]');
    if(del&&confirm('Supprimer cette dépense?')){state.expenses=state.expenses.filter(x=>x.id!==del.dataset.del);save();toast('Dépense supprimée');}
    const edit=e.target.closest('[data-edit]');
    if(edit)openExpense(edit.dataset.edit);
    const dr=e.target.closest('[data-del-rec]');
    if(dr&&confirm('Supprimer cette récurrence?')){state.recurring=state.recurring.filter(x=>x.id!==dr.dataset.delRec);save();toast('Récurrence supprimée');}
    const toggle=e.target.closest('[data-toggle-rec]');
    if(toggle){const r=state.recurring.find(x=>x.id===toggle.dataset.toggleRec);if(r){r.active=r.active===false;save();toast(r.active?'Récurrence réactivée':'Récurrence mise en pause');}}
    const dp=e.target.closest('[data-del-payment]');
    if(dp&&confirm('Supprimer ce remboursement? Le solde sera recalculé.')){state.payments=state.payments.filter(x=>x.id!==dp.dataset.delPayment);save();toast('Remboursement supprimé');}
  });
}
// Merge peer snapshots using Lamport-style versions and replicated tombstones.
window.BudgetApp = {
  exportState: () => JSON.parse(JSON.stringify(state)),
  applyRemoteSnapshot(remote) {
    if (!remote || !Array.isArray(remote.expenses) || !Array.isArray(remote.payments) || !Array.isArray(remote.recurring)) return false;
    const newer=(a,b)=>{ const av=a?._syncVersion||{}, bv=b?._syncVersion||{}; const ac=Number(av.clock||a?.updatedAt||a?.created||0), bc=Number(bv.clock||b?.updatedAt||b?.created||0); if(ac!==bc)return ac>bc; return String(av.device||'').localeCompare(String(bv.device||''))>=0; };
    const tombstones=new Map();
    for(const t of [...(state.tombstones||[]),...(remote.tombstones||[])]) { if(!t?.id||!t?.collection)continue; const k=t.collection+':'+t.id; if(!tombstones.has(k)||newer(t,tombstones.get(k)))tombstones.set(k,t); }
    for(const collection of ['expenses','payments','recurring']) {
      const map=new Map((state[collection]||[]).map(item=>[item.id,item]));
      for(const item of remote[collection]) { if(!item?.id)continue; const old=map.get(item.id); if(!old||newer(item,old))map.set(item.id,item); }
      for(const [id,item] of map) { const tomb=tombstones.get(collection+':'+id); if(tomb&&newer(tomb,item))map.delete(id); }
      state[collection]=[...map.values()];
    }
    state.tombstones=[...tombstones.values()].slice(-5000);
    state.people={...state.people,...(remote.people||{})};
    for(const t of state.tombstones) syncClock=Math.max(syncClock,Number(t._syncVersion?.clock||0));
    for(const c of ['expenses','payments','recurring']) for(const item of state[c]) syncClock=Math.max(syncClock,Number(item._syncVersion?.clock||0));
    try { localStorage.setItem(STORE,JSON.stringify(state)); } catch { toast('Stockage local indisponible.'); return false; }
    render(); window.dispatchEvent(new CustomEvent('budget-remote-applied'));
    return true;
  }
};

function init(){
  addCategoryOptions();
  if($('#setting-alex'))$('#setting-alex').value=state.people.alex;
  if($('#setting-partner'))$('#setting-partner').value=state.people.partner;
  processRecurring();bind();render();
  if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}
document.addEventListener('DOMContentLoaded',init);
})();