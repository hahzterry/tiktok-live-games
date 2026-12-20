// One audio element per output. The server sends speech only to the active game.
function createSpeaker() {
  const player=new Audio();
  player.preservesPitch=true;
  let generation=0,busy=false,limit;
  function stop(){
    generation++;
    clearTimeout(limit);
    busy=false;
    player.onended=player.onerror=null;
    player.pause();
    player.removeAttribute('src');
    player.load();
  }
  function play(clip,finish) {
    stop();
    busy=true;
    const id=generation;
    const done=(failed,blocked=false)=>{
      if(generation!==id)return;
      stop();
      finish(failed,blocked);
    };
    player.onended=()=>done(false);
    player.preservesPitch=!!clip.kind||!clip.pitch;
    // A fixed five-second cutoff split perfectly valid long utterances.
    // Reset the watchdog while playback advances, even on a slow decoder.
    if(clip.kind){
      let position=-1;
      const watch=()=>{
        if(generation!==id)return;
        if(player.currentTime===position)return done(true);
        position=player.currentTime;limit=setTimeout(watch,4500);
      };
      watch();
    }
    player.onerror=()=>done(true);
    const type=clip.audio.startsWith('UklG')?'wav':'mpeg';
    player.src='data:audio/'+type+';base64,'+clip.audio;
    player.defaultPlaybackRate=player.playbackRate=clip.speed;
    player.play().catch(error=>done(true,error.name==='NotAllowedError'));
  }
  // Check the exact media element that will play the host. This is a local
  // 50 ms silent mono WAV, so the check never spends API credit or goes on air.
  async function check() {
    if(busy)return;
    stop();
    const id=generation;
    const header='RIFFD\x03\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x80\x3e\0\0\x02\0\x10\0data\x20\x03\0\0';
    player.src='data:audio/wav;base64,'+btoa(header+'\0'.repeat(800));
    let blocked=false;
    try { await player.play(); }
    catch(error){blocked=error.name==='NotAllowedError'}
    if(id!==generation)return;
    stop();
    return blocked;
  }
  return {play,stop,check,
    progress:()=>busy&&Number.isFinite(player.duration)&&player.duration?player.currentTime/player.duration:0,
    remaining:()=>busy&&Number.isFinite(player.duration)?(player.duration-player.currentTime)*1000/player.playbackRate:Infinity};
}
