// Shared by the dashboard and the clean portrait output. Only the active
// renderer runs the game, so two tabs cannot advance two independent rounds.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const output=location.pathname==='/play';
  const stage=$('stage');
  const games=window.TL_CATALOGUE;
  const game=slug=>games.find(g=>g.slug===slug);
  const title=slug=>game(slug)?.title.split(/ [·—] /)[0] || '';
  let socket,revision,initial,room,scene,busy=false,seq=0,refresh,receive;
  const send=(type,data)=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({type,data,version:revision}));
  };
  const studio=window.gameStudio={
    send,remote:false,
    init(first,incoming,select) {
      initial=first?.slug;
      receive=incoming;
      refresh=select;
      setup();
      connect();
    },
    sample(e) {
      if(!room?.ready || room.channel || socket?.readyState!==1) {
        $('simMsg').textContent='Use practice mode with an active game to test events.';
        return false;
      }
      send('sample',e);
      $('simMsg').textContent='Queued a practice '+e.type+'.';
      return true;
    },
    activity(e){
      if(!e)return;
      const text=e.type==='comment'?e.text:e.type==='gift'?(e.giftName||'Gift')+' · '+e.coins+' coins':e.type==='like'?e.count+' likes':e.type;
      const box=$('onAirFeed'), li=document.createElement('li');
      const who=document.createElement('b');
      who.textContent=e.viewer;
      li.append(who,document.createTextNode('  '+text));
      box.prepend(li);
      while(box.children.length>6)box.lastElementChild.remove();
    }
  };
  function alertUser(text){
    $('feedback').hidden=!text;
    $('feedback').textContent=text;
  }
  function connect(){
    socket=new WebSocket('ws://'+location.host+(output?'/broadcast':'/control'));
    socket.onopen=()=>{
      alertUser('');
      if(!output)send('init',initial);
    };
    socket.onmessage=event=>{
      const packet=JSON.parse(event.data),{type,data}=packet;
      if(type==='busy'){busy=true;alertUser(data);return}
      if(type==='error'){alertUser(data);return}
      if(type==='scene'){
        if(!output && scene && scene.channelId!==data.channelId){
          $('btnClearLog').click();
          $('stateInfo').textContent='';
          $('line').value='';
        }
        revision=packet.version;
        studio.remote=data.remote;
        scene=data;
        const query=new URLSearchParams({panel:'1',clean:'1',studioRoom:data.room});
        scene.url=data.remote?'about:blank':'/games/'+data.slug+'/?'+query;
        if(output){stage.src=scene.url;return}
        $('monitor').hidden=!data.remote;
        $('stageScale').hidden=data.remote;
        $('monitorArt').src='/gallery/covers/'+game(data.slug).num+'.webp';
        $('monitorTitle').textContent=title(data.slug);
        $('onAirFeed').replaceChildren();
        const guide=window.showGuide?.(game(data.slug).num);
        $('roundHelp').textContent=guide?.cue || 'Send a comment or try the game controls.';
        $('line').placeholder=guide?.example || 'Comment';
        $('line').value='';
        $('sharkSettings').hidden=game(data.slug).num!==111;
        $('simText').value=window.showGuide?.(game(data.slug).num)?.example || 'Hi!';
        alertUser('');
        refresh(scene);
      }
      if(revision!==packet.version)return;
      if(type==='state'){
        room=data;
        if(!output)render();
        if(!studio.remote)showPoll();
      }
      if(type==='reply' && !output)receive(data);
      if(type==='cmd' && output)stage.contentWindow.postMessage(data,location.origin);
      if(type==='events' && !studio.remote) {
        const api=stage.contentWindow?.__tiklive;
        if(!api?.gameId || api.gameId!==scene.slug)return;
        for(const e of data) {
          if(e.type==='gift' && scene.slug.startsWith('111-'))e.raid=room.shark && e.coins>=room.threshold;
          api.inject(e);
        }
      }
    };
    socket.onclose=()=>{
      if(busy)return;
      alertUser('Studio disconnected. Retrying…');
      setTimeout(connect,1600);
    };
  }
  function showPoll(){
    const doc=stage.contentDocument;
    if(!doc?.getElementById('stage'))return;
    let card=doc.getElementById('studioVote');
    if(!room?.vote){card?.remove();return}
    const {options,counts,end}=room.vote;
    if(!card){
      card=doc.createElement('div');
      card.id='studioVote';
      card.style.cssText='position:absolute;z-index:998;top:275px;left:68px;right:90px;background:#0c1027f5;color:white;border:3px solid #51ffe7;box-shadow:0 14px 44px #02051799;border-radius:28px;padding:22px 32px;font:900 36px system-ui;pointer-events:none';
      doc.getElementById('stage').appendChild(card);
    }
    const label='PICK THE NEXT GAME   ·   '+Math.max(0,Math.ceil((end-Date.now())/1000))+'s';
    const caption=[label,...options.map((s,i)=>'!'+(i+1)+'    '+title(s)+'   ·   '+counts[i])];
    if(card.dataset.label===caption.join())return;
    card.dataset.label=caption.join();
    card.replaceChildren();
    caption.forEach((text,i)=>{
      const line=doc.createElement('div');
      line.style.cssText=`color:${i?'#fff':'#52f3dd'};font-size:${i?36:30}px;margin:7px 0`;
      line.textContent=text;
      card.appendChild(line);
    });
  }
  setInterval(()=>{if(!studio.remote && room?.vote)showPoll();if(!output && room?.vote)voteText()},400);
  if(output){
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin || event.source!==stage.contentWindow || event.data?.tlPanel!==1)return;
      const d=event.data;
      if(d.event==='ready') {
        if(d.payload.gameId!==scene?.slug)return;
        if(scene.config){
          stage.contentWindow.TikLive.config.set(scene.config.values);
          stage.contentWindow.TikLive.featuresUI?.showSafe?.(scene.config.safe);
        }
        send('ready',d);
        showPoll();
      }else if(d.id || d.event==='gameEvent')send('reply',d);
    });
    connect();
    return;
  }

  function setup() {
    document.body.classList.add('studio');
    $('topbar').insertAdjacentHTML('afterend',`
      <form id="channelBar">
        <span id="roomStatus">Connecting to studio…</span>
        <input id="channel" maxlength="160" required placeholder="@username or LIVE link" aria-label="Public TikTok channel" autocomplete="off">
        <button class="btn btn-accent" id="connect">Connect</button>
        <button class="btn" type="button" id="disconnect" hidden>Disconnect</button>
        <button class="btn" type="button" id="hold">Hold events</button>
        <span id="routing" class="muted"></span>
      </form><p id="feedback" role="status" hidden></p>`);
    $('stageWrap').insertAdjacentHTML('beforeend',`<div id="monitor" hidden>
      <img id="monitorArt" alt=""><span>OUTPUT ACTIVE</span>
      <h2 id="monitorTitle"></h2>
      <p>The game is running in your broadcast window.</p>
      <ol id="onAirFeed"></ol>
      <p>Close the output to return play to this panel.</p>
    </div>`);
    $('manageCol').insertAdjacentHTML('afterbegin',`<section id="director">
      <div class="studio-title">Session <span id="mode">Practice</span></div>
      <div id="numbers"></div>
      <div id="leader"></div>
      <div class="tip"><strong>How to play</strong><p id="roundHelp"></p>
        <div id="voiceSlot"></div>
        <div id="sharkSettings" hidden><label><input type="checkbox" id="shark"> Shark King</label>
        <input type="number" id="threshold" min="1" max="1000000" aria-label="Shark King minimum coins"> coins</div>
      </div>
      <form id="try" class="practice">
        <div class="studio-title">Test the chat</div>
        <div class="row"><input id="guest" placeholder="Viewer" aria-label="Practice viewer" maxlength="24">
        <input id="line" maxlength="180" placeholder="Comment" aria-label="Practice comment" required>
        <button class="btn btn-accent">Send</button></div>
        <div class="row"><button type="button" id="likes" class="btn">♡ 100 likes</button><button type="button" id="gift" class="btn">Gift</button><button type="button" id="sample" class="btn">Demo</button></div>
      </form>
      <div id="voting"><div class="studio-title">Let chat choose</div>
        <div class="ballot"><span>!1</span><select id="firstPick" aria-label="First game"></select></div>
        <div class="ballot"><span>!2</span><select id="secondPick" aria-label="Second game"></select></div>
        <button id="startVote" class="btn">Start 30s vote</button>
        <p id="voteText">The winner plays next. A tie keeps this game.</p>
      </div>
      <p id="guide">For OBS, copy the output URL once and use a 1080 × 1920 browser source. Open the output before connecting. Switching games starts a new round.</p>
    </section>`);
    for (const id of ['firstPick','secondPick'])for(const g of games)$(id).add(new Option(g.slug.slice(0,3)+'  '+title(g.slug),g.slug));
    $('firstPick').value='111-aquarium';$('secondPick').value='121-pebbleton';
    const speech=$('f-tts').closest('label');
    speech.title='Uses the browser voice for game tips and callouts. Game-specific voices may also speak.';
    $('voiceSlot').append(speech);
    $('channelBar').onsubmit=e=>{e.preventDefault();send('connect',$('channel').value)};
    $('disconnect').onclick=()=>send('disconnect');
    $('hold').onclick=()=>send('hold',!room?.hold);
    $('shark').onchange=$('threshold').onchange=()=>send('shark',{enabled:$('shark').checked,threshold:Number($('threshold').value)});
    $('startVote').onclick=()=>{
      if(room?.vote)return send('cancelVote');
      if($('firstPick').value===$('secondPick').value){$('voteText').textContent='Pick two different games.';return}
      send('vote',[$('firstPick').value,$('secondPick').value]);
    };
    const viewer=()=>({name:$('guest').value.trim() || ['Kai','Mia','Luna','Sam','Amir'][seq++%5]});
    $('try').onsubmit=e=>{e.preventDefault();studio.sample({type:'comment',text:$('line').value,viewer:viewer()});$('line').select()};
    $('likes').onclick=()=>studio.sample({type:'like',count:100,viewer:viewer()});
    $('gift').onclick=()=>studio.sample({type:'gift',coins:199,giftName:'Practice',viewer:viewer()});
    $('sample').onclick=async()=>{
      const token=revision;
      $('sample').disabled=true;
      try{
        const events=await fetch('/tests/sequences/'+scene.slug+'.json').then(r=>r.json());
        for(const item of events.slice(0,12)){
          if(token!==revision || room?.channel)break;
          studio.sample(item.event||item);
          await new Promise(resolve=>setTimeout(resolve,600));
        }
      }finally{$('sample').disabled=false}
    };
    $('btnObsOpen').textContent='Open output';
    $('btnObsCopy').textContent='Copy OBS URL';
    $('btnObsSimCopy').hidden=true;
    $('linkSim').closest('label').hidden=true;
    $('linkSafe').closest('label').hidden=true;
    $('linkHost').closest('label').hidden=true;
    $('f-sim').closest('label').hidden=true;
    $('f-sim').disabled=true;
    $('layout').querySelector('button[data-tab="manage"]').textContent='Studio';
    $('tabs').querySelector('[data-tab=manage]').click();
  }
  function voteText() {
    const poll=room.vote;
    if(!poll)return;
    $('voteText').textContent=`!1   ${poll.counts[0]}   ·   !2   ${poll.counts[1]}   ·   ${Math.max(0,Math.ceil((poll.end-Date.now())/1000))}s left`;
  }
  function render() {
    const live=!!room.channel;
    document.body.classList.toggle('connected',live);
    $('connect').textContent=live?'Switch channel':'Connect';
    $('disconnect').hidden=!live;
    $('hold').textContent=room.hold?'Release '+room.queued:'Hold events';
    $('hold').classList.toggle('on',room.hold);
    $('roomStatus').textContent=live?'@'+room.channel+' · '+room.status:'Practice';
    $('roomStatus').dataset.state=room.status;
    $('mode').textContent=room.output?'Output active':'Panel preview';
    $('routing').textContent=room.lost?'Queue full · '+room.lost+' events skipped':room.queued?room.queued+' waiting':room.ready?'Game ready':'Loading game…';
    if(room.error)alertUser(room.error);else if(room.status==='Live')alertUser('');
    const fields=[['Players',room.people],['Likes',room.stats.likes],['Chat',room.stats.comments],['Gifts',room.stats.gifts]];
    $('numbers').innerHTML=fields.map(([k,v])=>`<div>${k}<b>${v.toLocaleString()}</b></div>`).join('');
    $('leader').textContent=room.leader?'★  '+room.leader+'   ·   '+room.points.toLocaleString()+' points':'Points carry across games on this channel.';
    $('leader').title='10 likes = 1 point. Chat = 2 points every 2 seconds. Gifts, shares and follows = 3 points.';
    $('shark').checked=room.shark;
    if(document.activeElement!==$('threshold'))$('threshold').value=room.threshold;
    document.querySelectorAll('.sim').forEach(b=>b.disabled=live);
    $('firstPick').disabled=$('secondPick').disabled=!!room.vote;
    $('startVote').textContent=room.vote?'Cancel vote':'Start 30s vote';
    if(room.vote) {
      [$('firstPick').value,$('secondPick').value]=room.vote.options;
      voteText();
    }else $('voteText').textContent=room.notice||'The winner plays next. A tie keeps this game.';
    $('btnFull').disabled=room.output;
    $('btnObsOpen').disabled=room.output;
  }
})();
