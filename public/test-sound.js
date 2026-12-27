// Test page: the Sound tab. Every name in SOUND.NAMES and every walker gets a button by itself.
(function () {
  'use strict';
  const GROUPS = [['Your turn', ['turn', 'soon', 'tap', 'error']], ['The table', ['dice', 'door', 'battle', 'peace']], ['In a fight', ['hit', 'miss', 'down', 'heal']]];
  const LABEL = { turn: 'Your turn', soon: "You're next", tap: 'Tap', error: 'Not allowed', dice: 'Dice', door: 'Door', battle: 'Battle starts', peace: 'Peace again', hit: 'Hit', miss: 'Miss', down: 'Down', heal: 'Heal', step: 'Plain step' };
  const TEXT = { explore: 'Calm and eerie. For walking around.', battle: 'Drums and horns. For a fight.' };
  const mk = (tag, o, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
  const nice = (k) => LABEL[k] || k[0].toUpperCase() + k.slice(1);
  const css = `.snd-row { display: flex; flex-wrap: wrap; gap: 10px; } .snd-btn { min-height: 52px; min-width: 116px; padding: 0 18px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); font-weight: 600; }
.snd-btn:hover { border-color: var(--soft); } .snd-btn:active { background: var(--line); } .snd-btn[aria-pressed=true] { background: var(--gold); border-color: var(--gold); color: #17191f; } .snd-btn[aria-pressed=true]:focus-visible { outline-color: var(--ink); }
.snd-vol { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; font-weight: 600; margin: 4px 0 8px; } .snd-vol input { width: min(320px, 100%); height: 44px; accent-color: var(--gold); margin: 0; }
.snd-song { background: var(--panel); border: 2px solid var(--line); border-radius: 10px; padding: 16px; margin-top: 12px; } .snd-song.on { border-color: var(--gold); } .snd-song h3 { margin: 0; } .snd-song p { margin-bottom: 12px; }
.snd-song progress { display: block; width: 100%; height: 10px; margin-top: 14px; accent-color: var(--gold); } .snd-time { color: var(--soft); font-variant-numeric: tabular-nums; margin-left: 14px; }`;
  function page(el) { // false when this browser or a missing file cannot make sound
    el.append(mk('style', { textContent: css }));
    if (window.SOUND && (window.AudioContext || window.webkitAudioContext)) return true;
    el.append(mk('p', { textContent: window.SOUND ? 'This browser cannot make sound.' : 'audio.js is missing.' })); return false;
  }
  const button = (text, fn) => { const b = mk('button', { type: 'button', className: 'snd-btn', textContent: text }); b.onclick = () => { SOUND.unlock(); fn(b); }; return b; };
  function slider(kind, text) {
    const n = mk('span', {}), i = mk('input', { type: 'range', min: 0, max: 100, value: Math.round(SOUND.volume(kind) * 100) });
    const show = () => { n.textContent = i.value + '%'; }; show();
    i.oninput = () => { SOUND.volume(kind, i.value / 100); show(); }; if (kind === 'sound') i.onchange = () => { SOUND.unlock(); SOUND.play('hit'); };
    return mk('label', { className: 'snd-vol' }, text, i, n);
  }

  TEST.add('sound/effects', (el) => {
    if (!page(el)) return null;
    let timers = []; const later = (fn, ms) => timers.push(setTimeout(fn, ms)), halt = () => { timers.forEach(clearTimeout); timers = []; };
    const group = (name, ...b) => el.append(mk('h3', { textContent: name }), mk('div', { className: 'snd-row' }, ...b));
    const plays = (names) => names.map((k) => button(nice(k), () => SOUND.play(k)));
    el.append(slider('sound', 'Volume'));
    const known = GROUPS.flatMap((g) => g[1]);
    for (const [name, list] of GROUPS) group(name, ...plays(list.filter((k) => SOUND.NAMES.includes(k))));
    group('Weapons and spells', ...plays(SOUND.NAMES.filter((k) => !known.includes(k) && k !== 'step')));
    group('Footsteps, six squares', ...SOUND.KINDS.map((k) => button(nice(k), () => { halt(); for (let i = 0; i < 6; i++) later(() => SOUND.step(k), i * 270); })), button(nice('step'), () => { halt(); SOUND.play('step'); }));
    group('Everything at once', button('Busy fight', () => {
      halt(); const any = (l) => l[Math.floor(Math.random() * l.length)], fight = SOUND.NAMES.filter((k) => !['tap', 'soon', 'turn', 'error', 'peace', 'battle'].includes(k));
      SOUND.play('battle'); for (let i = 0; i < 60; i++) later(() => (i % 3 ? SOUND.play(any(fight)) : SOUND.step(any(SOUND.KINDS))), 300 + i * 50); later(() => SOUND.play('turn'), 2000);
    }), button('Stop', () => { halt(); SOUND.hush(); }));
    el.append(mk('p', { textContent: 'Listen for "Your turn" in the middle of the fight. Nothing should crackle.' }));
    return () => { halt(); SOUND.hush(); };
  });

  TEST.add('sound/music', (el) => {
    if (!page(el)) return null;
    let raf = 0; const time = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    const cards = Object.entries(SOUND.TRACKS).map(([id, name]) => {
      const len = SOUND.piece(id).length, bar = mk('progress', { max: 1, value: 0 }), t = mk('span', { className: 'snd-time', textContent: time(len) }); bar.setAttribute('aria-label', name + ': how far');
      const b = button('Play', () => { const on = (SOUND.now() || {}).track === id; SOUND.music(on ? null : id); draw(); });
      return { id, name, len, bar, t, b, box: mk('div', { className: 'snd-song' }, mk('h3', { textContent: name }), mk('p', { textContent: TEXT[id] || '' }), b, t, bar) };
    });
    function draw() {
      cancelAnimationFrame(raf); raf = 0; const now = SOUND.now();
      for (const c of cards) {
        const on = !!now && now.track === c.id, text = on ? 'Stop' : now ? 'Crossfade to this' : 'Play';
        if (c.b.textContent !== text) c.b.textContent = text; c.b.setAttribute('aria-pressed', on); c.b.setAttribute('aria-label', `${text}: ${c.name}`); c.box.classList.toggle('on', on);
        c.bar.value = on ? now.at / c.len : 0; const s = on ? `${time(now.at)} of ${time(c.len)}` : time(c.len); if (c.t.textContent !== s) c.t.textContent = s;
      }
      if (now) raf = requestAnimationFrame(draw);
    }
    const vol = slider('music', 'Music volume'); vol.querySelector('input').addEventListener('input', () => draw());
    el.append(vol, ...cards.map((c) => c.box), mk('h3', { textContent: 'Over the music' }), mk('div', { className: 'snd-row' }, ...['hit', 'fire', 'dice', 'turn'].map((k) => button(nice(k), () => SOUND.play(k)))),
      mk('p', { textContent: 'Can you still talk over it easily?' }));
    draw();
    return () => { cancelAnimationFrame(raf); SOUND.hush(); };
  });
})();
