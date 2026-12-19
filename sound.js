'use strict';
const skiSound = (() => {
  const get = id => document.getElementById(id);
  const clipKey = 'skigame:shouts:v1', muteKey = 'skigame:mute';
  const limit = 6, maxBytes = 400000, maxSeconds = 6;
  let muted = false, saved = [], clips = [], context, music, voice, musicGain, nextAt, lastClip = -1;
  let loading, playing = false, run = 0;
  const volume = .32;
  try { muted = localStorage.getItem(muteKey) === '1'; const data = JSON.parse(localStorage.getItem(clipKey) || '[]'); if (Array.isArray(data)) saved = data.filter(s => typeof s === 'string').slice(0,limit); } catch {}
  const toggle = get('soundToggle'), files = get('shoutFiles'), clear = get('clearShouts');
  function status(note = '') {
    toggle.textContent = muted ? 'Ton aus' : 'Ton an';
    toggle.setAttribute('aria-pressed', String(!muted));
    clear.disabled = !saved.length || files.disabled;
    get('soundStatus').textContent = `${saved.length} von ${limit} Ausrufen gespeichert. ${note}`;
  }
  function engine() {
    if (!context) { const Audio = window.AudioContext || window.webkitAudioContext; context = new Audio(); musicGain = context.createGain(); musicGain.gain.value = volume; musicGain.connect(context.destination); }
    return context;
  }
  function decodeSaved() {
    return Promise.all(saved.map(async s => {try {return await context.decodeAudioData(Uint8Array.from(atob(s), a => a.charCodeAt(0)).buffer);} catch {return null;}})).then(all => all.filter(Boolean));
  }
  function stopSources() {
    if (music) { music.stop(); music = null; }
    if (voice) { voice.onended = null; voice.stop(); voice = null; }
    if (musicGain) { musicGain.gain.cancelScheduledValues(context.currentTime); musicGain.gain.value = volume; }
  }
  async function begin() {
    if (!playing || muted || document.hidden) return;
    const id = run;
    try {
      const audio = engine();
      await audio.resume();
      if (!loading) loading = fetch(new URL('audio/huetten-brass.mp3?v=4', document.baseURI)).then(r => {if (!r.ok) throw Error('Musikdatei fehlt'); return r.arrayBuffer();}).then(b => audio.decodeAudioData(b)).catch(error => {loading = null; throw error;});
      const [track, decoded] = await Promise.all([loading,decodeSaved()]);
      if (id !== run || muted || document.hidden || !playing || music) return;
      clips = decoded;
      music = audio.createBufferSource(); music.buffer = track; music.loop = true; music.connect(musicGain); music.start();
    } catch { if (id === run) status('Ton konnte nicht gestartet werden.'); }
  }
  function start() { playing = true; ++run; nextAt = 3 + Math.floor(Math.random()*3); begin(); }
  function stop() { playing = false; ++run; stopSources(); }
  function gate(points) {
    if (!music || voice || !clips.length || points < nextAt) return;
    const choices = clips.map((_,i)=>i).filter(i=>clips.length===1 || i!==lastClip);
    lastClip = choices[Math.floor(Math.random()*choices.length)];
    nextAt = points + 4 + Math.floor(Math.random()*4);
    const now = context.currentTime;
    musicGain.gain.setTargetAtTime(.09, now, .045);
    voice = context.createBufferSource(); voice.buffer = clips[lastClip]; voice.connect(context.destination);
    voice.onended = () => {voice = null; musicGain.gain.setTargetAtTime(volume,context.currentTime,.12);};
    voice.start();
  }
  toggle.onclick = () => { muted = !muted; try {localStorage.setItem(muteKey,muted?'1':'0');} catch {} ++run; if(muted) stopSources(); else begin(); status(); };
  clear.onclick = () => { try {localStorage.removeItem(clipKey); saved=[]; clips=[]; status();} catch {status('Löschen fehlgeschlagen.');} };
  files.onchange = async () => {
    const added = Array.from(files.files); files.value = ''; if (!added.length) return;
    files.disabled = true; status('Prüfe Audiodateien …');
    const next = [...saved]; let rejected=0;
    for (const file of added) {
      if (file.size>maxBytes || next.length>=limit) { rejected++; continue; }
      try {
        const bytes=await file.arrayBuffer();
        const audio=await engine().decodeAudioData(bytes.slice(0));
        if (!(audio.duration>0 && audio.duration<=maxSeconds)) { rejected++; continue; }
        const view=new Uint8Array(bytes); let binary='';
        for (let i=0;i<view.length;i+=8192) binary+=String.fromCharCode(...view.subarray(i,i+8192));
        next.push(btoa(binary));
      } catch { rejected++; }
    }
    let note = rejected ? 'Nicht alle Dateien passen: höchstens 6 Sekunden und 400 KB pro Clip. MP3 oder M4A empfohlen.' : '';
    try {localStorage.setItem(clipKey,JSON.stringify(next)); saved=next;} catch {note='Nicht gespeichert: Browserspeicher voll oder gesperrt.';}
    files.disabled=false; status(note);
  };
  document.addEventListener('visibilitychange', () => { if(document.hidden){++run;stopSources();}else if(playing)begin(); });
  addEventListener('pagehide',stop);
  status();
  return {start, stop, gate};
})();
