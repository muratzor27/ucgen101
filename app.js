/* ÜÇGEN 101 - realtime friends table prototype */
const $=id=>document.getElementById(id);let emptyStockTimer=null,lobbyBotTimer=null,lobbyCountdownTimer=null,lobbyBotDeadline=0,sb=null,roomId=null,playerId=localStorage.getItem('u101pid')||crypto.randomUUID(),room=null,channel=null,selected=new Set(),isHost=false,botTurnTimer=null;
localStorage.setItem('u101pid',playerId);
const COLORS=['red','blue','black','orange'],NAMES={red:'Kırmızı',blue:'Mavi',black:'Siyah',orange:'Sarı'};
function toast(s){$('toast').textContent=s;$('toast').style.display='block';setTimeout(()=>$('toast').style.display='none',2600)}
function show(id){['lobby','waiting','game','roundEnd'].forEach(x=>$(x).classList.toggle('hidden',x!==id))}
const SUPABASE_URL='https://bstloxbejftqkdwtxnrk.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_kZJ6KGpwtp_KkeaFLZHFzg_AX0ICX8e';
function cfg(){return {url:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY}}
function client(){try{if(!window.supabase||!window.supabase.createClient){toast('Supabase kütüphanesi yüklenemedi');return null}return window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},realtime:{params:{eventsPerSecond:10}}})}catch(e){console.error('Supabase başlatma hatası',e);toast('Supabase bağlantısı başlatılamadı: '+e.message);return null}}
function newId(){return Math.random().toString(36).slice(2,8).toUpperCase()}
function tileText(t){return t.joker?'OK':t.n}
function deck(){let a=[];for(let d=0;d<2;d++)for(let c of COLORS)for(let n=1;n<=13;n++)a.push({id:crypto.randomUUID(),c,n});a.push({id:crypto.randomUUID(),joker:true},{id:crypto.randomUUID(),joker:true});return a.sort(()=>Math.random()-.5)}
function sortHand(h){return h.sort((a,b)=>COLORS.indexOf(a.c)-COLORS.indexOf(b.c)||(a.n||0)-(b.n||0))}
function rackLayout(ids){const slots=Array(30).fill(null);ids.forEach((id,i)=>{const row=Math.floor(i/15),col=i%15;const at=row*15+col;if(at<30)slots[at]=id});return slots}
function rackPerTotal(p){
 const slots=Array.isArray(p?.rackSlots)?p.rackSlots:[];
 const map=new Map((p?.hand||[]).map(t=>[t.id,t]));let total=0;
 for(let row=0;row<2;row++){
  let col=0;
  while(col<15){
   while(col<15&&!slots[row*15+col])col++;
   const segment=[];
   while(col<15&&slots[row*15+col]){const t=map.get(slots[row*15+col]);if(t)segment.push(t);col++}
   if(segment.length>=3&&(validRun(segment)||validGroup(segment)))
    total+=seriesValue(segment);
  }
 }
 return total;
}
function rackGroupsLayout(groups,rest){
 const slots=Array(30).fill(null);let pos=0;
 const put=(id)=>{while(pos<30&&slots[pos]!==null)pos++;if(pos<30)slots[pos++]=id};
 for(const group of groups){
  const ids=group.map(t=>t.id);
  const col=pos%15;
  if(col+ids.length>15)pos=Math.min(30,Math.ceil(pos/15)*15);
  for(const id of ids)put(id);
  if(pos<30)pos++; // one empty place between separate runs/groups
 }
 for(const t of rest)put(t.id);
 return slots;
}
function myIndex(){return room?.players.findIndex(p=>p.id===playerId)??-1}function me(){return room?.players[myIndex()]}
async function persist(){
 if(!sb||!room){toast('Veritabanı bağlantısı hazır değil.');return false}
 room.updated_at=new Date().toISOString();
 try{
  const result=await Promise.race([
   sb.from('rooms').upsert({id:roomId,state:room,updated_at:room.updated_at}),
   new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sunucu 12 saniye içinde yanıt vermedi.')),12000))
  ]);
  if(result.error){console.error('Supabase kayıt hatası',result.error);toast('Masa kaydedilemedi: '+result.error.message);return false}
  return true;
 }catch(e){console.error('Masa kaydetme hatası',e);toast('Bağlantı hatası: '+(e?.message||'Bilinmeyen hata'));return false}
}
function subscribe(){if(channel)sb.removeChannel(channel);channel=sb.channel('room-'+roomId).on('postgres_changes',{event:'*',schema:'public',table:'rooms',filter:'id=eq.'+roomId},payload=>{if(payload.new?.state){room=payload.new.state;render()}}).subscribe(status=>{$('connection').textContent=status==='SUBSCRIBED'?'Canlı bağlantı':'Bağlanıyor…'})}
async function ensureSupabase(){
 if(window.supabase?.createClient)return true;
 return await new Promise(resolve=>{
  const script=document.createElement('script');script.src='https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js';
  script.onload=()=>resolve(!!window.supabase?.createClient);
  script.onerror=()=>resolve(false);document.head.appendChild(script);
  setTimeout(()=>resolve(!!window.supabase?.createClient),10000);
 });
}
async function createRoom(){
 const name=$('playerName').value.trim();if(!name)return toast('Önce adını yaz');
 const button=$('createRoom');button.disabled=true;button.textContent='Masa kuruluyor…';$('connection').textContent='Bağlanıyor…';
 try{
  if(!await ensureSupabase())throw new Error('Supabase kütüphanesi yüklenemedi. İnternet bağlantını kontrol et.');
  sb=client();if(!sb)throw new Error('Supabase bağlantısı başlatılamadı.');
  roomId=newId();isHost=true;
  room={id:roomId,host:playerId,mode:'individual',status:'waiting',players:[{id:playerId,name,hand:[],score:0,opened:false,pairs:false,team:0}],scores:[],round:0,created_at:new Date().toISOString()};
  if(!await persist()){room=null;roomId=null;return}
  subscribe();enterRoom();
 }catch(e){console.error(e);toast(e.message||'Masa kurulamadı.');$('connection').textContent='Bağlantı kurulamadı';}
 finally{button.disabled=false;button.textContent='Yeni masa kur'}
}
async function joinRoom(){
 const name=$('playerName').value.trim(),code=$('roomCode').value.trim().toUpperCase();
 if(!name||!code)return toast('Adını ve oda kodunu gir');
 const button=$('joinRoom');button.disabled=true;button.textContent='Katılıyor…';
 try{
  if(!await ensureSupabase())throw new Error('Supabase kütüphanesi yüklenemedi.');
  sb=client();if(!sb)throw new Error('Supabase bağlantısı başlatılamadı.');
  roomId=code;
  const {data,error}=await Promise.race([sb.from('rooms').select('state').eq('id',code).maybeSingle(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Sunucu yanıt vermedi.')),12000))]);
  if(error)throw error;if(!data)throw new Error('Bu oda koduyla masa bulunamadı.');
  room=data.state;if(room.status!=='waiting')throw new Error('Bu oyun başlamış.');
  const existing=room.players.find(p=>p.id===playerId);
  if(!existing){if(room.players.length>=4)throw new Error('Masa dolu.');room.players.push({id:playerId,name,hand:[],score:0,opened:false,pairs:false,team:room.players.length%2})}else existing.name=name;
  isHost=room.host===playerId;if(!await persist())return;subscribe();enterRoom();
 }catch(e){console.error(e);toast('Masaya katılınamadı: '+(e?.message||'Bilinmeyen hata'));}
 finally{button.disabled=false;button.textContent='Katıl'}
}
function enterRoom(){show(room.status==='playing'?'game':'waiting');$('roomBadge').textContent=roomId;$('inviteLink').value=location.origin+location.pathname+'?room='+roomId;render()}
function render(){if(!room)return;if(room.status==='waiting'){show('waiting');$('playersList').innerHTML=room.players.map((p,i)=>`<div class="player-card">${i+1}. ${esc(p.name)} ${p.id===room.host?'👑':''}<small>${p.isBot?'🤖 Bilgisayar oyuncusu':i===0?'Masa sahibi':'Oyuncu'}</small></div>`).join('');$('startGame').disabled=room.host!==playerId;if(room.host===playerId)scheduleLobbyBots();else $('waitHint').textContent='Masa sahibinin başlatması bekleniyor.';$('mode').value=room.mode;return}if(room.status==='playing'){show('game');$('gameRoom').textContent=roomId;renderGame()}}

function clearLobbyBotTimer(){if(lobbyBotTimer)clearTimeout(lobbyBotTimer);if(lobbyCountdownTimer)clearInterval(lobbyCountdownTimer);lobbyBotTimer=null;lobbyCountdownTimer=null;lobbyBotDeadline=0}
function scheduleLobbyBots(){
 if(lobbyBotTimer||!room||room.status!=='waiting'||room.host!==playerId)return;
 lobbyBotDeadline=Date.now()+60000;
 const updateHint=()=>{if(!room||room.status!=='waiting'||room.host!==playerId)return;const left=Math.max(0,Math.ceil((lobbyBotDeadline-Date.now())/1000));$('waitHint').textContent=room.players.length+'/4 koltuk dolu • '+left+' sn içinde boş koltuklar bilgisayar oyuncularıyla doldurulacak. İstersen daha önce başlatabilirsin.'};
 updateHint();lobbyCountdownTimer=setInterval(updateHint,1000);
 lobbyBotTimer=setTimeout(async()=>{clearLobbyBotTimer();if(!room||room.status!=='waiting'||room.host!==playerId)return;while(room.players.length<4){const n=room.players.filter(p=>p.isBot).length+1;room.players.push({id:'bot-'+roomId+'-'+n,name:'Bot '+n,isBot:true,hand:[],score:0,opened:false,pairs:false,team:room.players.length%2})}room.mode=$('mode').value;room.status='playing';room.round=1;deal();const saved=await persist();render();if(saved)toast('1 dakika doldu. Boş koltuklar bilgisayar oyuncularıyla dolduruldu.')},60000);
}
function scheduleBotTurn(){
 if(botTurnTimer||!room||room.status!=='playing'||room.host!==playerId)return;
 const p=room.players?.[room.turn];
 if(!p?.isBot)return;
 botTurnTimer=setTimeout(async()=>{
  botTurnTimer=null;
  if(!room||room.status!=='playing'||room.host!==playerId)return;
  const bot=room.players[room.turn];
  if(!bot?.isBot)return;
  if(room.phase==='draw'){
   const fallback=room.discard.length?room.discard.pop():null;if(fallback)removeDiscardRecord(fallback);const t=room.stock.pop()||fallback;
   if(t)bot.hand.push(t);
   room.phase='discard';
  }
  if(room.phase==='discard'&&bot.hand.length){
   // Basit bilgisayar stratejisi: aynı renk ardışık taşları ve aynı sayı gruplarını koruyup,
   // mümkünse bunların dışında kalan düşük değerli taşı atar.
   const hand=bot.hand;
   const scores=hand.map((t,i)=>{
    if(t.joker)return 1000;
    let support=0;
    for(const x of hand){if(x.id===t.id||x.joker)continue;
     if(x.c===t.c&&Math.abs(x.n-t.n)<=2)support+=3;
     if(x.n===t.n&&x.c!==t.c)support+=2;
    }
    return support*10-t.n;
   });
   let drop=0;
   for(let i=1;i<scores.length;i++)if(scores[i]<scores[drop])drop=i;
   const [discarded]=hand.splice(drop,1);
   recordDiscard(bot,discarded);
   room.lastDiscard={tile:discarded,by:bot.id};
   room.phase='draw';
   room.turn=(room.turn+1)%room.players.length;
  }
  await persist();render();
 },1100);
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function startGame(){if(room.host!==playerId)return;clearLobbyBotTimer();while(room.players.length<4){const n=room.players.filter(p=>p.isBot).length+1;room.players.push({id:'bot-'+roomId+'-'+n,name:'Bot '+n,isBot:true,hand:[],score:0,opened:false,pairs:false,team:room.players.length%2})}room.mode=$('mode').value;room.status='playing';room.round=1;deal();await persist();render()}
function ensureDiscardPiles(){if(!room.discardPiles||typeof room.discardPiles!=='object')room.discardPiles={};room.players.forEach(p=>{if(!Array.isArray(room.discardPiles[p.id]))room.discardPiles[p.id]=[]});}
function recordDiscard(player,t){ensureDiscardPiles();room.discard.push(t);room.discardPiles[player.id].push(t);}
function removeDiscardRecord(t){ensureDiscardPiles();for(const p of room.players){const list=room.discardPiles[p.id];const i=list.findIndex(x=>x.id===t.id);if(i>=0){list.splice(i,1);break;}}}
function deal(){let d=deck();room.indicator=d.pop();room.okey={c:room.indicator.c,n:room.indicator.joker?1:room.indicator.n%13+1};room.stock=d;room.discard=[];room.discardPiles={};room.players.forEach(p=>room.discardPiles[p.id]=[]);room.turn=0;room.phase='draw';room.melds=[];room.lastDiscard=null;room.players.forEach((p,i)=>{p.hand=sortHand(d.splice(0,i===0?22:21));p.rackSlots=rackLayout(p.hand.map(t=>t.id));p.opened=false;p.pairs=false;p.openValue=0;p.pairCount=0;p.penalty=0});room.scores=room.players.map(p=>({id:p.id,name:p.name,total:p.score||0,round:0}));room.roundWinner=null}
function scheduleEmptyStockRound(){
 if(emptyStockTimer||!room||room.status!=='playing'||room.host!==playerId||room.phase!=='draw'||room.stock?.length)return;
 emptyStockTimer=setTimeout(async()=>{
  emptyStockTimer=null;
  if(!room||room.status!=='playing'||room.host!==playerId||room.phase!=='draw'||room.stock?.length)return;
  room.round=(room.round||1)+1;
  deal();
  await persist();
  toast('Deste bitti. Yeni el dağıtıldı.');
  render();
 },650);
}
function renderGame(){document.body.classList.add('game-active');let idx=myIndex(),p=me();if(!p){scheduleBotTurn();return;}scheduleEmptyStockRound();let turn=room.turn===idx;$('turnLine').textContent=turn?(room.phase==='draw'?'Sıra sende: taş çek veya atılanı al.':'Sıra sende: taş at.'):`Sıra: ${room.players[room.turn].name}`;$('opponents').innerHTML=room.players.map((q,i)=>{if(i===idx)return '';const rel=(i-idx+4)%4;const seat=rel===1?'seat-top':rel===2?'seat-right':'seat-left';return `<div class="opponent ${seat} ${i===room.turn?'active':''}"><b>${esc(q.name)}</b><small>${q.hand.length} taş</small></div>`}).join('');$('indicatorTile').innerHTML=tileHTML(room.indicator);$('okeyTile').textContent=room.okey.n;$('discardTile').innerHTML=room.discard.length?tileHTML(room.discard[room.discard.length-1]):'—';ensureDiscardPiles();$('discardSeats').innerHTML=room.players.map((q,i)=>{const rel=(i-idx+4)%4;const seat=rel===0?'discard-bottom-right':rel===1?'discard-top-right':rel===2?'discard-top-left':'discard-bottom-left';const pile=room.discardPiles[q.id]||[];const last=pile[pile.length-1]||null;const globalLast=room.discard[room.discard.length-1];const current=room.players[room.turn];const previous=room.players[(room.turn+room.players.length-1)%room.players.length];const canTake=!!(last&&globalLast?.id===last.id&&room.phase==='draw'&&current?.id===playerId&&room.lastDiscard?.by===q.id&&q.id===previous?.id);const piece=last?'<span class="discard-mini discard-piece '+(last.joker?'joker':last.c)+'" '+(canTake?'data-discard-source="'+esc(q.id)+'" role="button" tabindex="0"':'')+'>'+(last.joker?'J':last.n)+'</span>':'<span class="discard-empty">—</span>';return '<div class="discard-pair '+seat+'" data-discard-player="'+esc(q.id)+'" aria-label="'+esc(q.name)+' atılan taş alanı"><div class="discard-box '+(q.id===playerId?'discard-target':'')+'" '+(q.id===playerId?'data-discard-target="'+esc(q.id)+'"':'')+'>'+piece+'</div></div>'}).join('');$('discardSeats').querySelectorAll('[data-discard-source]').forEach(el=>{el.addEventListener('click',()=>takeDiscardFrom(el.dataset.discardSource));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();takeDiscardFrom(el.dataset.discardSource)}});el.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;const rect=el.getBoundingClientRect();const ghost=el.cloneNode(true);ghost.removeAttribute('data-discard-source');ghost.classList.add('drag-ghost');ghost.style.width=rect.width+'px';ghost.style.height=rect.height+'px';document.body.appendChild(ghost);window.__u101DragState={source:'discard',playerId:el.dataset.discardSource,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false,origin:el,ghost,over:null};el.classList.add('dragging');ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';e.preventDefault()})});$('discardSeats').querySelectorAll('[data-discard-target]').forEach(el=>{el.addEventListener('click',()=>{if(room.turn===myIndex()&&room.phase==='discard'&&selected.size===1)discardSelected()})});$('handCount').textContent=p.hand.length+' taş';$('handTotal').textContent=p.hand.reduce((sum,t)=>sum+(t.joker?0:(Number(t.n)||0)),0);$('meldTotal').textContent=rackPerTotal(p);// Rack slots persist independently from the hand array so empty spaces remain usable.
if(!Array.isArray(p.rackSlots)||p.rackSlots.length!==30){
 const old=Array.isArray(p.rackSlots)?p.rackSlots.filter(Boolean):[];
 const ids=new Set(p.hand.map(t=>t.id));
 const ordered=[...old.filter(id=>ids.has(id)),...p.hand.map(t=>t.id).filter(id=>!old.includes(id))];
 p.rackSlots=rackLayout(ordered);
}
const tileById=new Map(p.hand.map(t=>[t.id,t]));
$('hand').innerHTML=p.rackSlots.map((id,i)=>{
 const t=id?tileById.get(id):null;
 return '<div class="rack-slot" data-slot="'+i+'">'+(t?'<div class="tile '+(t.joker?'joker':t.c)+' '+(selected.has(t.id)?'selected':'')+'" data-id="'+t.id+'">'+tileText(t)+'</div>':'')+'</div>';
}).join('');
// Finger-follow drag with a floating tile preview and real rack-slot hit testing.
const handEl=$('hand');
handEl.querySelectorAll('.tile').forEach(el=>{
 el.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  const rect=el.getBoundingClientRect();
  const ghost=el.cloneNode(true);
  ghost.classList.remove('selected','dragging');
  ghost.classList.add('drag-ghost');
  ghost.style.width=rect.width+'px';
  ghost.style.height=rect.height+'px';
  document.body.appendChild(ghost);
  window.__u101DragState={source:'hand',id:el.dataset.id,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,
   moved:false,origin:el,ghost,over:null,offsetX:e.clientX-rect.left,offsetY:e.clientY-rect.top};
  el.classList.add('dragging');
  try{el.setPointerCapture(e.pointerId)}catch(_){}
  ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';
  e.preventDefault();
 });
});
if(!window.__u101PointerHandlers){
 window.__u101PointerHandlers=true;
 const clearDrag=()=>{
  const d=window.__u101DragState;if(!d)return;
  d.origin?.classList.remove('dragging');
  d.over?.classList.remove('drag-over');
  d.ghost?.remove();
  window.__u101DragState=null;
 };
 document.addEventListener('pointermove',e=>{
  const d=window.__u101DragState;if(!d||d.pointerId!==e.pointerId)return;
  if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)>5)d.moved=true;
  if(d.moved){
   d.ghost.style.left=e.clientX+'px';
   d.ghost.style.top=e.clientY+'px';
   d.ghost.style.transform='translate(-50%,-50%) scale(1.04)';
   const under=document.elementFromPoint(e.clientX,e.clientY);
   const slot=under?.closest('#hand .rack-slot');
   const drop=under?.closest('#discardSeats [data-discard-target]');
   const next=drop||slot||null;
   if(next!==d.over){d.over?.classList.remove('drag-over');d.over=next;d.over?.classList.add('drag-over')}
   e.preventDefault();
  }
 },{passive:false});
 document.addEventListener('pointerup',async e=>{
  const d=window.__u101DragState;if(!d||d.pointerId!==e.pointerId)return;
  const under=document.elementFromPoint(e.clientX,e.clientY);
  if(d.source==='discard'){
   const slotTarget=under?.closest('#hand .rack-slot');
   const canTake=room?.turn===myIndex()&&room?.phase==='draw'&&room.lastDiscard?.by===d.playerId&&room.discard.at(-1)?.id===room.lastDiscard?.tile?.id;
   clearDrag();
   if(canTake&&d.moved&&slotTarget){await takeDiscardFrom(d.playerId)}
   else if(!canTake)toast('Bu taş şu anda alınamaz.');
   renderGame();return;
  }
  const h=me()?.hand;if(!h){clearDrag();return}
  const from=h.findIndex(t=>t.id===d.id);
  if(from<0){clearDrag();return}
  if(!d.moved){
   clearDrag();
   selected.has(d.id)?selected.delete(d.id):selected.add(d.id);
   renderGame();return;
  }
  const discardTarget=under?.closest('#discardSeats [data-discard-target]')||under?.closest('#discardPile');
  const slotTarget=under?.closest('#hand .rack-slot');
  clearDrag();
  if(discardTarget){
   if(discardTarget.dataset.discardTarget&&discardTarget.dataset.discardTarget!==playerId){renderGame();return}
   if(room.turn!==myIndex()||room.phase!=='discard'){toast('Önce taş çekmelisin; sonra taş atabilirsin.');renderGame();return}
   const [t]=h.splice(from,1);me().lastFinishOkey=isWildOkey(t)||!!t.joker;recordDiscard(me(),t);room.lastDiscard={tile:t,by:playerId};
   me().rackSlots=(me().rackSlots||[]).map(id=>id===d.id?null:id);
   selected.delete(d.id);room.phase='draw';
   if(!h.length){finishRound(playerId);return}
   room.turn=(room.turn+1)%room.players.length;await persist();render();return;
  }
  if(slotTarget){
   const to=Number(slotTarget.dataset.slot);
   const slots=me().rackSlots||[];
   const fromSlot=slots.indexOf(d.id);
   if(Number.isInteger(to)&&to>=0&&to<30&&fromSlot>=0&&fromSlot!==to){
    const displaced=slots[to]||null;
    slots[to]=d.id;slots[fromSlot]=displaced;
    me().rackSlots=slots;selected.clear();await persist();
   }
  }
  renderGame();
 },{passive:true});
 document.addEventListener('pointercancel',e=>{
  if(window.__u101DragState?.pointerId===e.pointerId){clearDrag();renderGame()}
 });
}
$('meldArea').innerHTML=room.melds.map(m=>`<div class="meld">${m.tiles.map(tileHTML).join('')}</div>`).join('');$('drawStock').disabled=!turn||room.phase!=='draw'||!room.stock.length;$('takeDiscard').disabled=!turn||room.phase!=='draw'||!room.discard.length;$('discardSelected').disabled=!turn||room.phase!=='discard'||selected.size!==1;$('openSeries').disabled=!turn||room.phase!=='discard';$('openPairs').disabled=!turn||room.phase!=='discard';$('meldSelected').disabled=!turn||room.phase!=='discard'||selected.size===0;renderScores();scheduleBotTurn()}
function tileHTML(t){return `<span class="tile ${t.joker?'joker':t.c}" style="width:35px;height:48px;flex-basis:35px;font-size:17px">${tileText(t)}</span>`}
function selectedTiles(){return me().hand.filter(t=>selected.has(t.id))}function removeSelected(){let ids=[...selected];me().hand=me().hand.filter(t=>!ids.includes(t.id));me().rackSlots=(me().rackSlots||[]).map(id=>ids.includes(id)?null:id);selected.clear()}
async function drawStock(){if(room.turn!==myIndex()||room.phase!=='draw')return;let t=room.stock.pop();if(!t){scheduleEmptyStockRound();return toast('Deste bitti. Yeni el dağıtılıyor.')}me().hand.push(t);if(!Array.isArray(me().rackSlots))me().rackSlots=[];let slot=me().rackSlots.indexOf(null);if(slot<0)slot=me().rackSlots.length;me().rackSlots[slot]=t.id;while(me().rackSlots.length<30)me().rackSlots.push(null);room.phase='discard';await persist();render()}
async function takeDiscard(){if(room.turn!==myIndex()||room.phase!=='draw'||!room.discard.length)return;const t=room.discard.pop();removeDiscardRecord(t);room.lastDiscard=null;me().hand.push(t);if(!Array.isArray(me().rackSlots))me().rackSlots=[];let slot=me().rackSlots.indexOf(null);if(slot<0)slot=me().rackSlots.length;me().rackSlots[slot]=t.id;while(me().rackSlots.length<30)me().rackSlots.push(null);room.phase='discard';await persist();render()}
async function takeDiscardFrom(playerId){const top=room.discard[room.discard.length-1];if(!top||room.lastDiscard?.by!==playerId||room.turn!==myIndex()||room.phase!=='draw'){toast('Şu anda bu bölümden taş alınamaz.');return}await takeDiscard()}
function validRun(ts){
 if(ts.length<3||ts.length>13||ts.some(t=>t.joker))return false;
 const wild=ts.filter(isWildOkey).length,natural=ts.filter(t=>!isWildOkey(t));
 if(!natural.length)return wild>=3;
 if(natural.some(t=>t.c!==natural[0].c))return false;
 const nums=natural.map(t=>Number(t.n)).sort((a,b)=>a-b);
 if(new Set(nums).size!==nums.length)return false;
 for(let start=1;start<=14-ts.length;start++){
  const end=start+ts.length-1;
  if(nums.every(n=>n>=start&&n<=end)&&end-start+1-nums.length<=wild)return true;
 }
 return false;
}
function validGroup(ts){
 if(ts.length<3||ts.length>4||ts.some(t=>t.joker))return false;
 const natural=ts.filter(t=>!isWildOkey(t)),wild=ts.filter(isWildOkey).length;
 if(!natural.length)return wild>=3;
 return new Set(natural.map(t=>Number(t.n))).size===1&&new Set(natural.map(t=>t.c)).size===natural.length&&natural.length+wild<=4;
}
function seriesValue(ts){
 const wild=ts.filter(isWildOkey).length,natural=ts.filter(t=>!isWildOkey(t));
 if(natural.length&&natural.every(t=>t.c===natural[0].c)){
  for(let start=1;start<=14-ts.length;start++){const end=start+ts.length-1;const nums=natural.map(t=>Number(t.n));if(nums.every(n=>n>=start&&n<=end)&&new Set(nums).size===nums.length&&end-start+1-nums.length<=wild)return Array.from({length:ts.length},(_,i)=>start+i).reduce((a,b)=>a+b,0)}
 }
 if(natural.length&&new Set(natural.map(t=>Number(t.n))).size===1)return Number(natural[0].n)*ts.length;
 return ts.reduce((sum,t)=>sum+(Number(t.n)||0),0);
}
function partitionSelectedMelds(tiles){
 if(!Array.isArray(tiles)||tiles.length<3||tiles.length>22)return null;
 const memo=new Map();
 function solve(mask){
  if(mask===0)return [];
  if(memo.has(mask))return memo.get(mask);
  let first=0;while(first<tiles.length&&!(mask&(1<<first)))first++;
  if(first>=tiles.length)return [];
  const firstBit=1<<first,chosen=[];
  let answer=null;
  function search(start,subMask){
   if(answer)return;
   if(chosen.length>=2){
    const meldMask=firstBit|subMask;
    const meld=[tiles[first],...chosen.map(i=>tiles[i])];
    if(validRun(meld)||validGroup(meld)){
     const rest=solve(mask^meldMask);
     if(rest){answer=[meld,...rest];return}
    }
   }
   if(chosen.length>=12)return;
   for(let i=start;i<tiles.length&&!answer;i++){
    const bit=1<<i;
    if(i===first||!(mask&bit))continue;
    chosen.push(i);search(i+1,subMask|bit);chosen.pop();
   }
  }
  search(first+1,0);
  memo.set(mask,answer);
  return answer;
 }
 return solve((1<<tiles.length)-1);
}
async function openSeries(){
 const ts=selectedTiles();
 const melds=partitionSelectedMelds(ts);
 if(!melds)return toast('Seçtiğin taşlar geçerli seri veya gruplara ayrılamıyor.');
 const val=melds.reduce((sum,meld)=>sum+seriesValue(meld),0);
 const max=room.players.reduce((m,p)=>Math.max(m,p.opened&&!p.pairs?(p.openValue||0):0),0);
 const required=Math.max(101,max+1);
 if(val<required)return toast('Açılış için en az '+required+' puan gerekli. Seçilen perler: '+val+' puan.');
 removeSelected();
 me().opened=true;
 me().openValue=val;
 melds.forEach(tiles=>room.melds.push({owner:playerId,kind:'series',tiles}));
 await persist();render();
}
function isWildOkey(t){return !!t&&!t.joker&&!!room?.okey&&t.c===room.okey.c&&Number(t.n)===Number(room.okey.n)}
function buildPairsWithOkey(tiles){
 const natural=tiles.filter(t=>!isWildOkey(t));
 const wild=tiles.filter(isWildOkey);
 const buckets=new Map();
 for(const t of natural){const k=t.c+':'+t.n;if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(t)}
 const pairs=[],singles=[];
 for(const group of buckets.values()){while(group.length>=2)pairs.push([group.shift(),group.shift()]);if(group.length)singles.push(group[0])}
 const jokers=[...wild];
 while(singles.length&&jokers.length)pairs.push([singles.shift(),jokers.shift()]);
 while(jokers.length>=2)pairs.push([jokers.shift(),jokers.shift()]);
 if(singles.length||jokers.length)return null;
 return pairs;
}
async function openPairs(){
 const ts=selectedTiles();
 if(ts.length%2||ts.length<10)return toast('En az 5 çift seçmelisin');
 const pairs=buildPairsWithOkey(ts);
 if(!pairs)return toast('Okeyi joker olarak kullanabilirsin. Kalan taşları aynı sayı ve renkten eşleştir.');
 const count=pairs.length,max=room.players.reduce((m,p)=>Math.max(m,p.pairs?(p.pairCount||0):0),0);
 if(count<Math.max(5,max+1))return toast('Katlamalı çift açılışı: en az '+Math.max(5,max+1)+' çift');
 removeSelected();me().opened=true;me().pairs=true;me().pairCount=count;
 pairs.forEach(pair=>room.melds.push({owner:playerId,kind:'pair',tiles:pair}));
 await persist();render();
}
async function meldSelected(){
 const ts=selectedTiles();if(!ts.length)return;
 if(!me().opened)return toast('Önce açmalısın.');
 const target=room.melds.find(m=>m.kind!=='pair'&&(validRun([...m.tiles,...ts])||validGroup([...m.tiles,...ts])));
 if(!target)return toast('Seçtiğin taşlar bu seriye veya gruba kurala uygun şekilde eklenemiyor.');
 target.tiles.push(...ts);removeSelected();await persist();render();
}
async function discardSelected(){let ts=selectedTiles();if(ts.length!==1)return;let t=ts[0];removeSelected();me().lastFinishOkey=isWildOkey(t)||!!t.joker;recordDiscard(me(),t);room.lastDiscard={tile:t,by:playerId};room.phase='draw';if(me().hand.length===0){finishRound(playerId);return}room.turn=(room.turn+1)%4;await persist();render()}
function penaltyValue(t){return t.joker? jokerValue():t.n}function jokerValue(){return  jokerTilePenalty()}
function jokerTilePenalty(){return  jokerTilePenalty.base||30}jokerTilePenalty.base=30;
function finishRound(winner){room.roundWinner=winner;let wp=room.players.find(p=>p.id===winner);room.players.forEach(p=>{if(p.id===winner)return;let raw=p.hand.reduce((s,t)=>s+penaltyValue(t),0);let amount=!p.opened?202:raw*2;if(!p.opened)amount=202;if(wp.hand.length===0&&p.hand.length===21&&!p.opened)amount=404;if(wp.lastFinishOkey)amount*=2;p.penalty=(p.penalty||0)+amount;p.score=(p.score||0)+amount});room.status='ended';persist();renderEnd()}
function renderEnd(){show('roundEnd');$('roundResults').innerHTML=room.players.map(p=>`<div class="score-row"><b>${esc(p.name)}</b><strong>${p.penalty||0}</strong></div>`).join('')}
function renderScores(){$('scores').innerHTML=room.players.map(p=>`<div class="score-row"><span>${esc(p.name)}</span><b>${p.score||0} ceza</b></div>`).join('')}
function autoArrange(mode){const h=me()?.hand;if(!h)return;const order={red:0,blue:1,black:2,orange:3};const pool=[...h],groups=[];if(mode==='pairs'){for(let i=0;i<pool.length;i++){if(!pool[i]||pool[i].joker)continue;const j=pool.findIndex((t,k)=>k>i&&t&&!t.joker&&t.n===pool[i].n&&t.c===pool[i].c);if(j>=0){groups.push([pool[i],pool[j]]);pool[i]=null;pool[j]=null}}}else{const used=new Set();const candidates=[];for(const c of Object.keys(order)){for(let n=1;n<=13;n++){const run=[];let k=n;while(k<=13){const t=pool.find(x=>x&&!used.has(x.id)&&!x.joker&&x.c===c&&x.n===k);if(!t)break;run.push(t);k++}if(run.length>=3)candidates.push(run);}}for(let n=1;n<=13;n++){const group=pool.filter(t=>t&&!used.has(t.id)&&!t.joker&&t.n===n);if(group.length>=3)candidates.push(group.slice(0,4))}candidates.sort((a,b)=>b.length-a.length);for(const g of candidates){if(g.every(t=>!used.has(t.id))){groups.push(g);g.forEach(t=>used.add(t.id))}}}const taken=new Set(groups.flat().map(t=>t.id));const rest=h.filter(t=>!taken.has(t.id)).sort((a,b)=>order[a.c]-order[b.c]||(a.n||0)-(b.n||0));const arranged=groups.flat().concat(rest);h.splice(0,h.length,...arranged);me().rackSlots=rackGroupsLayout(groups,rest);selected.clear();persist();renderGame();toast(mode==='pairs'?'Çiftler aralarında boşluk bırakılarak dizildi':'Seriler aralarında bir boşluk bırakılarak dizildi')}
$('sortSeries').onclick=()=>autoArrange('series');$('sortPairs').onclick=()=>autoArrange('pairs');$('editHand').onclick=()=>toast('Taşları sürükleyerek yerlerini değiştirebilirsin.');
async function requestLandscape(){try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();await screen.orientation?.lock?.('landscape')}catch(e){}}
$('startGame').addEventListener('click',requestLandscape);
$('createRoom').onclick=createRoom;$('joinRoom').onclick=joinRoom;$('startGame').onclick=startGame;$('copyLink').onclick=()=>{navigator.clipboard.writeText($('inviteLink').value).then(()=>toast('Davet linki kopyalandı'))};$('drawStock').onclick=drawStock;$('takeDiscard').onclick=takeDiscard;$('stock').onclick=drawStock;$('discardPile').onclick=takeDiscard;$('openSeries').onclick=openSeries;$('openPairs').onclick=openPairs;$('meldSelected').onclick=meldSelected;$('discardSelected').onclick=discardSelected;$('scoreToggle').onclick=()=>$('scorePanel').classList.toggle('hidden');$('nextRound').onclick=async()=>{if(room.host!==playerId)return toast('Yeni eli masa sahibi başlatır');room.status='playing';room.round++;deal();await persist();render()};$('mode').onchange=()=>{if(room?.host===playerId)room.mode=$('mode').value};
const params=new URLSearchParams(location.search);if(params.get('room')){$('roomCode').value=params.get('room');$('playerName').focus()}
