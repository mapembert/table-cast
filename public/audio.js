// Table Cast: every sound and both pieces of music, made live with Web Audio. No sound files. Global `SOUND`.
//
//   SOUND.unlock()                      from a tap. Before it nothing sounds and no sound engine exists; music asked for earlier starts here.
//   SOUND.play(name, { gain })          one of SOUND.NAMES. An unknown name does nothing. gain 1 is normal.
//   SOUND.step(kind)                    ONE footstep of a class or monster: call it once per square.
//   SOUND.music('explore'|'battle'|null)  crossfades. Asking again for what already plays changes nothing, so call it after every state.
//   SOUND.volume('music'|'sound', 0..1) remembered on this device. Without a number it only returns the volume.
// Extras: SOUND.now() -> { track, at, length } in seconds or null, SOUND.hush() stops everything at once,
//   SOUND.engine(ac) builds the same sounds on any audio context (to measure them), SOUND.TRACKS.
//
// When nothing sounds the engine is put to sleep: no timer, no CPU. A hidden page pauses its music.
(function (root) {
  'use strict';
  const FX = (root.S && root.S.FX) || ['slash', 'stab', 'smash', 'arrow', 'fire', 'frost', 'magic', 'holy', 'heal', 'guard'];
  const NAMES = [...new Set(['step', 'door', 'dice', 'hit', 'miss', 'down', 'heal', 'battle', 'peace', 'turn', 'soon', 'tap', 'error', ...FX])];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12); // MIDI note number to pitch
  const rnd = (a, b) => a + Math.random() * (b - a), near = (x, by = 0.06) => x * rnd(1 - by, 1 + by);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---- the sounds. k.tone(pitch, {...}) and k.hiss({...}): at = start, d = length, v = loudness, to = pitch at the end, a = attack ----
  const thud = (k, f, v, at = 0, d = 0.16) => k.tone(near(f), { at, d, v, to: f * 0.45 });
  const chime = (k, m, at, d, v) => { const f = hz(m); k.tone(f, { at, d, v }); k.tone(f * 2, { at, d: d * 0.6, v: v * 0.3 }); k.tone(f * 3.01, { at, d: d * 0.3, v: v * 0.14 }); };
  const metal = (k, f, at, d, v) => [1, 1.51, 2.27, 3.13, 4.4].forEach((x, i) => k.tone(near(f * x, 0.015), { at, d: d / (1 + i * 0.45), v: v / (1 + i * 0.6), a: 0.002 }));
  const wood = (k, f, at, v) => { k.tone(near(f), { at, d: 0.05, v, a: 0.001, to: f * 0.8 }); k.hiss({ at, d: 0.025, v: v * 0.8, f: f * 2.6, q: 1.5, a: 0.001 }); };

  const PLAY = {
    step: (k) => STEP.plain(k),
    door: (k) => { // latch, creak, and the door coming to rest
      wood(k, 620, 0, 0.35); wood(k, 480, 0.07, 0.3);
      const f = rnd(38, 52); for (const [bp, v] of [[near(720), 0.5], [near(1500), 0.28]]) k.tone(f, { at: 0.13, d: 0.75, v, type: 'sawtooth', mid: f * rnd(1.5, 2.1), to: f * 0.8, a: 0.12, bp, q: 7, hold: 0.55 });
      thud(k, 120, 0.7, 0.86, 0.2); k.hiss({ at: 0.86, d: 0.12, v: 0.3, f: 420 });
    },
    dice: (k) => { let at = 0, gap = rnd(0.045, 0.06), v = 0.7; for (let i = 0; i < 9; i++) { wood(k, rnd(900, 1500), at, v * rnd(0.7, 1)); at += gap * rnd(0.75, 1.25); gap *= 1.16; v *= 0.87; } },
    hit: (k) => { thud(k, 190, 0.8, 0, 0.18); k.hiss({ d: 0.13, v: 0.7, f: near(1300, 0.15), to: 380, q: 0.8, a: 0.002 }); k.hiss({ at: 0.03, d: 0.08, v: 0.25, f: near(2600, 0.15) }); },
    miss: (k) => k.hiss({ d: rnd(0.3, 0.38), v: 0.7, f: near(1500, 0.15), to: 480, q: 2.2, a: 0.09 }),
    down: (k) => { k.tone(near(330), { d: 0.5, v: 0.32, type: 'triangle', to: 105, a: 0.02 }); thud(k, 120, 0.9, 0.42, 0.34); k.hiss({ at: 0.42, d: 0.2, v: 0.9, f: 1000, to: 260, q: 0.7 }); thud(k, 95, 0.45, 0.62, 0.25); k.hiss({ at: 0.63, d: 0.12, v: 0.18, f: 900 }); },
    battle: (k) => { // a horn call over war drums
      for (const [at, v] of [[0, 0.8], [0.2, 0.5], [0.4, 0.8], [1.0, 1]]) { thud(k, 115, v, at, 0.35); k.hiss({ at, d: 0.09, v: v * 0.35, f: 500, q: 0.6 }); }
      for (const [m, at, d] of [[50, 0.05, 0.4], [57, 0.4, 0.62], [62, 1.0, 1.0], [57, 1.0, 1.0]]) for (const cents of [-5, 6]) k.tone(hz(m + cents / 100), { at, d, v: 0.2, type: 'sawtooth', a: 0.06, lp: 1500, hold: 0.7 });
    },
    peace: (k) => { [62, 66, 69, 74].forEach((m, i) => chime(k, m, i * 0.13, 1.3, 0.3)); [50, 57].forEach((m) => k.tone(hz(m), { at: 0.1, d: 1.5, v: 0.16, type: 'triangle', a: 0.25, hold: 0.3 })); },
    turn: (k) => { for (const at of [0, 0.52]) [[79, 0], [84, 0.12], [88, 0.24]].forEach(([m, t], i) => { chime(k, m, at + t, i === 2 ? 0.7 : 0.24, 0.42); k.tone(hz(m - 12), { at: at + t, d: 0.18, v: 0.2, type: 'triangle' }); }); },
    soon: (k) => { chime(k, 76, 0, 0.4, 0.3); chime(k, 81, 0.18, 0.75, 0.3); },
    tap: (k) => { k.tone(near(1050, 0.03), { d: 0.045, v: 0.5, a: 0.002, to: 800 }); k.hiss({ d: 0.015, v: 0.12, f: 3000, a: 0.001 }); },
    error: (k) => { for (const [at, f] of [[0, 415], [0.15, 330]]) { k.tone(f, { at, d: 0.14, v: 0.4, type: 'triangle', hold: 0.4 }); k.tone(f * 2, { at, d: 0.12, v: 0.25 }); } },
    slash: (k) => { k.hiss({ d: 0.2, v: 0.8, f: near(1100, 0.12), to: 4200, q: 1.6, a: 0.05 }); metal(k, near(1450), 0.11, 0.36, 0.11); k.hiss({ at: 0.13, d: 0.07, v: 0.4, f: 1700, q: 0.8 }); },
    stab: (k) => { k.hiss({ d: 0.09, v: 0.6, f: near(2400), to: 4800, q: 2, a: 0.03 }); thud(k, 260, 0.6, 0.08, 0.1); k.hiss({ at: 0.08, d: 0.06, v: 0.6, f: near(1500), to: 700, a: 0.002 }); metal(k, near(2300), 0.08, 0.14, 0.06); },
    smash: (k) => { k.hiss({ d: 0.14, v: 0.25, f: 350, to: 900, q: 1.2, a: 0.08 }); thud(k, 130, 1, 0.13, 0.42); k.hiss({ at: 0.13, d: 0.26, v: 1.4, f: near(1300, 0.12), to: 260, q: 0.6, a: 0.002 }); for (let i = 0; i < 4; i++) wood(k, rnd(380, 800), rnd(0.24, 0.5), rnd(0.08, 0.2)); },
    arrow: (k) => { k.tone(near(230), { d: 0.16, v: 0.5, type: 'triangle', to: 150, a: 0.002 }); k.tone(near(690), { d: 0.07, v: 0.2, a: 0.001 }); k.hiss({ at: 0.04, d: 0.22, v: 0.45, f: near(3400), to: 1700, q: 3.5, a: 0.05 }); wood(k, 430, 0.27, 0.7); thud(k, 190, 0.4, 0.27, 0.09); },
    fire: (k) => { k.hiss({ d: 0.75, v: 0.8, f: near(380), to: 1100, q: 0.7, a: 0.12 }); k.hiss({ at: 0.12, d: 0.6, v: 0.45, f: 150, q: 0.8, a: 0.1 }); for (let i = 0; i < 9; i++) k.hiss({ at: rnd(0.1, 0.75), d: rnd(0.012, 0.03), v: rnd(0.2, 0.55), f: rnd(1400, 3600), q: 2, a: 0.001 }); },
    frost: (k) => { k.hiss({ d: 0.55, v: 0.28, f: near(3800), to: 2000, q: 2.5, a: 0.06 }); for (let i = 0; i < 8; i++) k.tone(hz([86, 88, 91, 93, 98][i % 5]) * rnd(0.985, 1.015), { at: i * 0.05 + rnd(0, 0.02), d: rnd(0.18, 0.45), v: 0.16, a: 0.002 }); for (let i = 0; i < 4; i++) wood(k, rnd(1500, 2200), rnd(0.35, 0.6), 0.14); },
    magic: (k) => { [0, 0.1, 0.2].forEach((at, i) => k.tone(near(520, 0.03) * (1 + i * 0.25), { at, d: 0.32, v: 0.28, type: 'triangle', to: near(1250, 0.05) * (1 + i * 0.2), vib: 24, a: 0.02 })); [79, 83, 86].forEach((m, i) => chime(k, m, 0.28 + i * 0.05, 0.45, 0.12)); },
    holy: (k) => { for (const m of [62, 69, 74, 78]) for (const c of [-0.06, 0.06]) k.tone(hz(m + c), { d: 1.1, v: 0.11, type: 'triangle', a: 0.12, hold: 0.3 }); [86, 90, 93, 98].forEach((m, i) => chime(k, m, 0.1 + i * 0.07, 0.7, 0.1)); k.hiss({ d: 0.6, v: 0.07, f: 5200, q: 1, a: 0.15 }); },
    heal: (k) => { [67, 71, 74, 79].forEach((m, i) => chime(k, m, i * 0.09, 0.75, 0.26)); k.tone(hz(55), { d: 0.9, v: 0.2, type: 'triangle', a: 0.15, hold: 0.2 }); },
    guard: (k) => { metal(k, near(410), 0, 0.6, 0.35); thud(k, 170, 0.6, 0, 0.13); k.hiss({ d: 0.05, v: 0.4, f: 1900, a: 0.001 }); },
  };
  let foot = 0; // left, right, left: the two feet differ a little
  const walk = (f) => near(f * ((foot ^= 1) ? 1.07 : 0.95), 0.08);
  const STEP = {
    plain: (k) => { thud(k, walk(150), 0.6, 0, 0.08); k.hiss({ d: 0.05, v: 0.35, f: near(900, 0.15), q: 0.8, a: 0.003 }); },
    fighter: (k) => { thud(k, walk(135), 0.6, 0, 0.1); k.hiss({ d: 0.05, v: 0.35, f: near(1100, 0.1), a: 0.002 }); metal(k, near(1750, 0.1), 0.02, 0.09, 0.12); metal(k, near(2300, 0.1), 0.02 + rnd(0.04, 0.06), 0.07, 0.07); }, // plates
    rogue: (k) => { k.hiss({ d: 0.07, v: 0.5, f: walk(620), to: 380, q: 0.9, a: 0.015 }); thud(k, 170, 0.25, 0, 0.05); }, // soft boots
    wizard: (k) => { thud(k, walk(180), 0.3, 0, 0.06); k.hiss({ d: 0.2, v: 0.3, f: near(1900, 0.12), to: 1100, q: 0.7, a: 0.07 }); }, // slippers and a robe
    cleric: (k) => { thud(k, walk(150), 0.55, 0, 0.09); for (let i = 0; i < 4; i++) k.tone(rnd(3000, 4600), { at: 0.02 + i * 0.018 + rnd(0, 0.01), d: 0.05, v: 0.07, a: 0.001 }); k.hiss({ d: 0.05, v: 0.3, f: near(850, 0.1), a: 0.003 }); }, // chain links
    goblin: (k) => { for (const at of [0, rnd(0.075, 0.095)]) { k.hiss({ at, d: 0.03, v: 0.5, f: walk(1500), q: 1.5, a: 0.002 }); thud(k, 290, 0.3, at, 0.04); } }, // quick bare feet
    skeleton: (k) => { wood(k, walk(980), 0, 0.5); wood(k, rnd(1300, 1700), rnd(0.035, 0.055), 0.3); wood(k, rnd(700, 850), rnd(0.08, 0.1), 0.22); }, // bones
    ogre: (k) => { thud(k, walk(98), 1, 0, 0.3); k.hiss({ d: 0.16, v: 1, f: near(520, 0.1), to: 180, q: 0.6, a: 0.004 }); k.hiss({ at: 0.05, d: 0.14, v: 0.12, f: 1300, q: 0.7 }); }, // the floor shakes
  };
  // Measured, so that all are equally loud (-18 LUFS over 200 ms at full volume), except on purpose: turn -14 and battle -16 stand out,
  // doors -21 and footsteps -26 (soft shoes -28, ogre -22) stay behind, taps are -27.
  const TRIM = { step: 0.518, door: 0.399, dice: 0.75, hit: 0.646, miss: 1.623, down: 0.369, heal: 0.376, battle: 0.306, peace: 0.313, turn: 0.562, soon: 0.507, tap: 0.668, error: 0.426, slash: 0.976, stab: 1.06, smash: 0.248, arrow: 1.244, fire: 0.989, frost: 0.659, magic: 0.749, holy: 0.403, guard: 0.525 },
    STEPTRIM = { fighter: 0.427, rogue: 1.035, wizard: 0.549, cleric: 0.496, goblin: 0.716, skeleton: 0.501, ogre: 0.26, plain: 0.518 };
  const URGENT = { turn: 1, soon: 1, error: 1 }; // never dropped for another sound
  const VOICES = 14;

  // ---- the music. Each piece is a list of notes: [beat, instrument, note, length in beats, loudness] ----
  function explore() {
    const N = [], add = (...n) => N.push(n);
    // two bars for each chord: [bass, the rest]
    const chords = [[38, 57, 62, 65, 69], [34, 58, 62, 65, 69], [43, 58, 62, 64, 67], [33, 57, 61, 64, 69],
      [41, 57, 60, 62, 69], [39, 58, 63, 67, 70], [34, 58, 61, 65, 70], [33, 57, 61, 64, 67],
      [38, 57, 62, 65, 69], [38, 58, 61, 64, 67], [43, 58, 62, 67, 70], [33, 57, 62, 64, 69]];
    chords.forEach(([b, ...c], i) => { add(i * 8, 'drone', b, 8, 1); c.forEach((m) => add(i * 8, 'pad', m, 8, 1)); });
    // bells, then a breathy flute, then bells again, higher and lonelier
    for (const [b, m] of [[2, 81], [3, 77], [5, 76], [6, 74], [10, 77], [12, 74], [13.5, 70], [18, 79], [19, 76], [21, 74], [26, 76], [27, 73], [29, 76], [30, 69]]) add(b, 'bell', m, 4, 1);
    for (const [b, m, d] of [[0, 69, 2], [2, 72, 1], [3, 74, 1], [4, 77, 3], [8, 79, 2], [10, 75, 2], [12, 70, 3], [16, 77, 1.5], [17.5, 73, 2], [20, 70, 2], [22, 65, 2], [24, 67, 2], [26, 64, 2], [28, 61, 1.5], [30, 64, 2]]) add(32 + b, 'flute', m, d, 1);
    for (const [b, m] of [[1, 86], [4.5, 81], [9, 85], [12, 79], [13, 76], [17, 82], [19, 79], [21, 74], [25, 76], [27, 74], [29, 73]]) add(64 + b, 'bell', m, 5, 0.8);
    chords.slice(4).forEach(([, ...c], i) => (i < 4 ? [0, 2, 1, 3, 2, 1] : [3, 1, 2, 0, 1]).forEach((n, j) => add(32 + i * 8 + 1 + j * (i < 4 ? 1 : 1.5), 'harp', c[n] - (i < 4 ? 0 : 12), 2, 0.8)));
    for (const b of [0, 1, 16, 17, 40, 56, 57, 64, 65, 72, 73, 80, 81, 88, 89]) add(b, 'heart', 0, 1, b % 2 ? 0.6 : 1);
    for (const b of [6, 27, 45, 61, 76, 90]) add(b, 'wind', 0, 9, 1);
    for (const b of [15, 15.5, 38, 53.5, 71, 71.75, 86.5]) add(b, 'drip', 0, 1, 1);
    return { bpm: 66, beats: 96, N };
  }
  function battle() {
    const N = [], add = (...n) => N.push(n);
    const D = 38, F = 41, G = 43, A = 45, Bb = 46, C = 48, Eb = 39, major = { [F]: 1, [A]: 1, [Bb]: 1, [C]: 1, [Eb]: 1 };
    const parts = [ // [a chord for each bar, melody [beat, note, length], its instrument, drums, how the strings run]
      [[D, D, D, C, D, D, Bb, A], [], 'horn', 0, 0],
      [[D, D, Bb, C, D, D, G, A], [[0, 62, 1.5], [1.5, 65, 1.5], [3, 64, 1], [4, 62, 3], [7, 60, 1], [8, 65, 1.5], [9.5, 70, 1.5], [11, 69, 1], [12, 67, 2], [14, 64, 2], [16, 69, 1.5], [17.5, 74, 1.5], [19, 72, 1], [20, 69, 3], [23, 67, 1], [24, 70, 1.5], [25.5, 67, 1.5], [27, 65, 1], [28, 64, 2], [30, 61, 2]], 'horn', 1, 0],
      [[D, F, Bb, C, D, Bb, G, A], [[0, 69, 1.5], [1.5, 74, 2.5], [4, 72, 1.5], [5.5, 69, 2.5], [8, 70, 1.5], [9.5, 74, 1.5], [11, 77, 1], [12, 76, 2], [14, 72, 2], [16, 74, 3], [19, 69, 1], [20, 70, 1.5], [21.5, 65, 2.5], [24, 67, 1], [25, 70, 1], [26, 74, 2], [28, 73, 3], [31, 69, 1]], 'horn', 1, 1],
      [[Bb, C, D, F, G, D, Eb, A], [[0, 74, 4], [4, 76, 3], [7, 72, 1], [8, 77, 4], [12, 72, 2], [14, 69, 2], [16, 70, 3], [19, 74, 1], [20, 69, 4], [24, 75, 3], [27, 70, 1], [28, 73, 4]], 'horn', 2, 2],
      [[D, D, Eb, Eb, D, D, G, A], [[2, 62, 0.5], [3, 65, 0.5], [6, 64, 0.5], [7, 62, 0.5], [10, 63, 0.5], [11, 67, 0.5], [14, 70, 1], [18, 65, 0.5], [19, 69, 0.5], [22, 74, 1], [26, 70, 0.5], [27, 67, 0.5], [28, 64, 1], [30, 61, 1]], 'harp', 3, 3],
      [[G, C, F, Bb, G, Eb, A, A], [[0, 70, 2], [2, 74, 2], [4, 72, 1.5], [5.5, 76, 2.5], [8, 77, 2], [10, 81, 2], [12, 77, 2], [14, 74, 2], [16, 79, 3], [19, 74, 1], [20, 75, 2], [22, 79, 2], [24, 76, 1.5], [25.5, 73, 1.5], [27, 76, 1], [28, 81, 3.5]], 'horn', 2, 1]];
    const RUN = [[0, 0, 7, 0, 12, 0, 7, 0], [0, 7, 12, 7, 0, 7, 12, 't'], [0, 12, 7, 0, 12, 7, 't', 7], [0, null, null, 0, null, null, 7, null]]; // eighth notes above the root; t = the third
    const BIG = [[0, 1.5, 2], [0, 1.5, 2, 3.5], [0, 0.75, 1.5, 2.5, 3], [0, 1.5, 3]], RIM = [[], [1, 3], [1, 3, 3.75], [2.5]];
    parts.forEach(([ch, tune, voice, dr, run], p) => {
      for (const [b, m, d] of tune) { add(p * 32 + b, voice, m, d, voice === 'harp' ? 1.6 : 1); if (dr === 2 && d >= 2) add(p * 32 + b, 'horn', m - 12, d, 0.6); }
      ch.forEach((r, i) => {
        const at = p * 32 + i * 4, up = r < 41 ? 12 : 0, third = major[r] ? 16 : 15;
        RUN[run].forEach((n, j) => { if (n !== null) add(at + j / 2, 'string', r + up + (n === 't' ? third : n), 0.5, [1, 0.6, 0.65, 0.95, 0.6, 0.65, 0.95, 0.65][j]); });
        [0, 1.5, 3].forEach((b) => add(at + b, 'bass', r > 43 ? r - 12 : r, b === 3 ? 1 : 1.5, 1));
        if (dr !== 3 && dr !== 0) [0, 7, third].forEach((n) => add(at, 'chord', r + 12 + n, 4, 1));
        if (i === 7) [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].forEach((b, j) => add(at + b, j % 3 ? 'tom' : 'drum', 0, 1, 0.5 + j * 0.04)); // a fill into the next part
        else { BIG[dr].forEach((b, j) => add(at + b, 'drum', 0, 1, j ? 0.75 : 1)); RIM[dr].forEach((b) => add(at + b, 'tom', 0, 1, 0.8)); }
        if (dr) for (let b = 0.5; b < 4; b += dr === 2 ? 0.5 : 1) add(at + b, 'shake', 0, 1, b % 1 ? 1 : 0.5);
      });
    });
    return { bpm: 138, beats: 192, N };
  }
  const PIECE = {}; // written out the first time it is needed: the notes sorted by beat
  const TRACKS = { explore: 'Exploring', battle: 'Battle' }, WRITE = { explore, battle }, MIX = { explore: 0.21, battle: 0.21 };
  const piece = (k) => PIECE[k] || (PIECE[k] = (({ bpm, beats, N }) => ({ beat: 60 / bpm, beats, length: beats * 60 / bpm, notes: N.sort((a, b) => a[0] - b[0]) }))(WRITE[k]()));
  // k: the same tools as above. s = the length of a note in seconds
  const BAND = {
    pad: (k, at, m, s, v) => { for (const c of [-0.07, 0.07]) k.tone(hz(m + c), { at, d: s + 1.4, v: v * 0.055, type: 'sawtooth', a: s * 0.35, hold: 0.7, lp: 620 }); },
    drone: (k, at, m, s, v) => { k.tone(hz(m), { at, d: s + 1, v: v * 0.13, type: 'triangle', a: 1.2, hold: 0.8, lp: 400 }); k.tone(hz(m + 12.04), { at, d: s + 1, v: v * 0.09, a: 1.6, hold: 0.8 }); },
    bell: (k, at, m, s, v) => { const f = hz(m); k.tone(f, { at, d: s, v: v * 0.17, echo: 1 }); k.tone(f * 2.76, { at, d: s * 0.35, v: v * 0.022, echo: 1 }); },
    flute: (k, at, m, s, v) => { k.tone(hz(m), { at, d: s + 0.35, v: v * 0.14, type: 'triangle', a: 0.16, hold: 0.6, vib: 5, echo: 1, lp: 1500 }); k.hiss({ at, d: s, v: v * 0.03, f: hz(m) * 2, q: 6, a: 0.1 }); },
    harp: (k, at, m, s, v) => k.tone(hz(m), { at, d: s * 0.9 + 0.3, v: v * 0.09, type: 'triangle', a: 0.004, echo: 1, lp: 1800 }),
    heart: (k, at, m, s, v) => k.tone(82, { at, d: 0.4, v: v * 0.22, to: 46, a: 0.012 }),
    wind: (k, at, m, s, v) => k.hiss({ at, d: s, v: v * 0.09, f: rnd(330, 420), mid: rnd(620, 800), to: 300, q: 3.5, a: s * 0.45 }),
    drip: (k, at, m, s, v) => { const f = rnd(1100, 1500); k.tone(f, { at, d: 0.09, v: v * 0.05, to: f * 1.5, a: 0.003, echo: 1 }); },
    string: (k, at, m, s, v) => k.tone(hz(m), { at, d: s * 0.95, v: v * 0.2, type: 'sawtooth', a: 0.008, lp: 1300, lpTo: 400 }),
    bass: (k, at, m, s, v) => k.tone(hz(m), { at, d: s * 0.95, v: v * 0.3, type: 'triangle', a: 0.008, hold: 0.4 }),
    chord: (k, at, m, s, v) => k.tone(hz(m), { at, d: s + 0.15, v: v * 0.05, type: 'sawtooth', a: 0.15, hold: 0.7, lp: 750 }),
    horn: (k, at, m, s, v) => { for (const c of [-0.05, 0.05]) k.tone(hz(m + c), { at, d: s * 0.95 + 0.1, v: v * 0.12, type: 'sawtooth', a: 0.05, hold: 0.6, lp: 1150, echo: 0.4 }); },
    drum: (k, at, m, s, v) => { k.tone(near(125, 0.03), { at, d: 0.26, v: v * 0.55, to: 48 }); k.hiss({ at, d: 0.05, v: v * 0.12, f: 700, a: 0.002 }); },
    tom: (k, at, m, s, v) => { k.tone(near(215, 0.04), { at, d: 0.16, v: v * 0.26, to: 110 }); k.hiss({ at, d: 0.07, v: v * 0.13, f: 1300, a: 0.002 }); },
    shake: (k, at, m, s, v) => k.hiss({ at, d: 0.045, v: v * 0.05, f: 6500, a: 0.008 }),
  };

  // ---- the engine: the same for live sound and for measuring ----
  const FADE = 0.55, OUT = FADE * 7; // the crossfade: slope, and when the old piece is thrown away
  function engine(ac, { sound = 1, music = 1, onIdle = () => {} } = {}) {
    const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // Limiter: a fast compressor (quiet sound comes out 1.9 times as loud), then a soft ceiling that nothing can pass.
    const ceil = ac.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const x = (i - 1024) / 512, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
    ceil.curve = curve; ceil.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -8; comp.knee.value = 0; comp.ratio.value = 20; comp.attack.value = 0.002; comp.release.value = 0.15;
    comp.connect(gain(0.5 * 1.1, ceil));
    const bus = { sound: gain(sound, comp), music: gain(music, comp) };
    const noise = ac.createBuffer(1, Math.ceil(ac.sampleRate * 2), ac.sampleRate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    // Tools that write into one gain node. `end` is when the last of it is over, `all` every source with its end.
    function tools(out, t0, echo) {
      const k = { end: 0, all: [] };
      function shape(src, node, { at = 0, d = 0.2, v = 0.3, a = 0.005, hold = 0, echo: wet = 0 }) {
        const t = t0 + at, g = ac.createGain(), p = g.gain, up = Math.min(a, d * 0.6), h = up + (d - up) * hold;
        p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + up); if (hold) p.linearRampToValueAtTime(v * 0.8, t + h);
        p.exponentialRampToValueAtTime(v * 0.002, t + d); p.linearRampToValueAtTime(0, t + d + 0.012); // ends on exactly nothing: no click
        node.connect(g); g.connect(out); if (wet && echo) g.connect(wet === 1 ? echo : gain(wet, echo));
        src.start(t, ...(src.buffer ? [Math.random() * 1.9] : [])); src.stop(t + d + 0.02);
        k.all.push(src); if (t + d + 0.02 > k.end) { k.end = t + d + 0.02; k.last = src; }
      }
      const slide = (p, t, d, from, mid, to) => { p.setValueAtTime(from, t); if (mid) p.exponentialRampToValueAtTime(mid, t + d * 0.45); if (to) p.exponentialRampToValueAtTime(to, t + d); };
      const filter = (type, f, q, src) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; src.connect(b); return b; };
      k.tone = (f, o) => {
        const s = ac.createOscillator(), t = t0 + (o.at || 0); s.type = o.type || 'sine'; slide(s.frequency, t, o.d, f, o.mid, o.to); let n = s;
        if (o.vib) { const l = ac.createOscillator(); l.frequency.value = o.vib; l.connect(gain(f * (o.vib > 10 ? 0.06 : 0.006), s.frequency)); l.start(t); l.stop(t + o.d + 0.02); k.all.push(l); }
        if (o.lp) { n = filter('lowpass', o.lp, 0.7, n); if (o.lpTo) slide(n.frequency, t, o.d, o.lp, 0, o.lpTo); }
        if (o.bp) n = filter('bandpass', o.bp, o.q || 1, n);
        shape(s, n, o);
      };
      k.hiss = (o) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const n = filter('bandpass', o.f, o.q || 1, s); slide(n.frequency, t0 + (o.at || 0), o.d, o.f, o.mid, o.to); shape(s, n, o); };
      return k;
    }

    // -- effects --
    let voices = []; const lastAt = {};
    function cut(v) { v.g.gain.setTargetAtTime(0, ac.currentTime, 0.012); for (const s of v.all) try { s.stop(ac.currentTime + 0.09); } catch { /* already over */ } voices = voices.filter((x) => x !== v); }
    function fire(id, fn, level, at = ac.currentTime + 0.005) {
      if (lastAt[id] !== undefined && at >= lastAt[id] && at - lastAt[id] < 0.03) return 0; // the same sound twice at once is only louder
      if (voices.length >= VOICES) { const v = voices.find((x) => !URGENT[x.id]); if (!v) return 0; cut(v); }
      lastAt[id] = at; const g = gain(level, bus.sound), k = tools(g, at); fn(k);
      const v = { id, g, all: k.all }; voices.push(v);
      k.last.onended = () => { g.disconnect(); voices = voices.filter((x) => x !== v); if (!busy()) onIdle(); };
      return k.end;
    }
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const loud = (o) => { const n = o && Number.isFinite(o.gain) ? o.gain : 1; return clamp(n, 0, 2); };

    // -- music --
    let on = [], place = {}; // the pieces that sound now (the old one while it fades), and where exploring left off
    function start(track) {
      const P = piece(track), out = gain(0, bus.music), dry = gain(MIX[track], out), t = ac.currentTime + 0.06;
      const echo = ac.createDelay(1), back = gain(0.36), soft = ac.createBiquadFilter(); soft.frequency.value = 1700; echo.delayTime.value = P.beat * (track === 'explore' ? 0.75 : 0.5) % 1;
      echo.connect(soft); soft.connect(back); back.connect(echo); soft.connect(gain(0.42, dry));
      const from = place[track] || 0, i = Math.max(0, P.notes.findIndex((n) => n[0] >= from));
      const x = { track, P, out, dry, echo, i, t0: t - from * P.beat, loop: 0, end: Infinity }; x.k = null; on.push(x); return x;
    }
    const level = (x, v) => x.out.gain.setTargetAtTime(v, ac.currentTime, FADE);
    function playMusic(track) {
      let cur = on.find((x) => x.end === Infinity) || null; if ((cur && cur.track) === (track || null) || (!cur && !track)) return;
      if (cur) { cur.end = ac.currentTime + OUT; level(cur, 0); if (cur.track === 'explore') place.explore = Math.floor(where(cur) / cur.P.beat / 32) * 32; }
      if (!track) return;
      const again = on.find((x) => x.track === track); // still fading out: turn it up again
      if (again) again.end = Infinity; level(again || start(track), 1);
    }
    const where = (x) => Math.max(0, ac.currentTime - x.t0) % x.P.length;
    // Writes out all notes up to a moment. Late by a hiccup: skips what is past and stays in time.
    function fill(until) {
      for (const x of on) for (;;) {
        const n = x.P.notes[x.i], t = x.t0 + (x.loop * x.P.beats + n[0]) * x.P.beat; if (t >= Math.min(until, x.end)) break;
        if (t >= ac.currentTime) BAND[n[1]](tools(x.dry, t, x.echo), 0, n[2], n[3] * x.P.beat, n[4] * rnd(0.92, 1.05));
        if (++x.i >= x.P.notes.length) { x.i = 0; x.loop++; }
      }
      on = on.filter((x) => { if (ac.currentTime < x.end) return true; x.out.disconnect(); x.echo.disconnect(); return false; });
      if (!busy()) onIdle();
    }
    const busy = () => voices.length > 0 || on.length > 0;
    return {
      play: (name, o, at) => (own(PLAY, name) ? fire(name, PLAY[name], (TRIM[name] || 1) * loud(o), at) : 0),
      step: (kind, o, at) => { const k = own(STEP, kind) ? kind : 'plain'; return fire('step ' + k, STEP[k], (STEPTRIM[k] || 1) * loud(o), at); },
      music: playMusic, fill, busy,
      music_on: () => on.length > 0, voices: () => voices.length,
      now: () => { const x = on.find((y) => y.end === Infinity); return x ? { track: x.track, at: where(x), length: x.P.length } : null; },
      volume: (kind, v) => bus[kind].gain.setTargetAtTime(v, ac.currentTime, 0.03),
      hush: () => { for (const v of [...voices]) cut(v); for (const x of on) { x.out.gain.setTargetAtTime(0, ac.currentTime, 0.02); x.end = ac.currentTime + 0.2; } },
    };
  }

  // ---- live: one engine, woken by a tap ----
  const VOL = { sound: 0.8, music: 0.8 };
  for (const k in VOL) try { const v = localStorage.getItem('tc-vol-' + k); if (v !== null && Number.isFinite(+v)) VOL[k] = clamp(+v, 0, 1); } catch { /* private mode */ }
  const amp = (k) => VOL[k] * VOL[k]; // closer to how ears work than a straight line
  let ac = null, eng = null, want = null, timer = 0, sleeper = 0, asleep = false, paused = false, stale = false, deadAt = 0, heard = false;
  let seenAt = 0, seenT = -1;
  const ms = () => performance.now(), look = () => { seenAt = ms(); seenT = ac.currentTime; };
  const quiet = (p) => { if (p && p.catch) p.catch(() => {}); return p; };

  function build() {
    const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return false;
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* older iPhone */ } // a turn is heard with the silent switch on
    try { ac = new AC(); eng = engine(ac, { sound: amp('sound'), music: amp('music'), onIdle: doze }); } catch { ac = eng = null; return false; }
    asleep = false; deadAt = 0; look(); return true;
  }
  function resume() { asleep = false; clearTimeout(sleeper); try { const me = ac, p = quiet(ac.resume()); if (p && p.then) p.then(() => { if (me === ac) look(); }, () => {}); return p; } catch { return null; } }
  function suspend() { try { quiet(ac.suspend()); } catch { /* fine */ } }
  // Nothing sounds any more: stop the clock a moment later.
  function doze() { clearTimeout(sleeper); if (!timer) sleeper = setTimeout(() => { if (ac && !eng.busy() && !timer) { asleep = true; suspend(); } }, 1200); }
  // Runs fn when there is sound. If waking takes too long (a call is going on) it is dropped: no burst of old sounds later.
  function when(fn) {
    if (!ac || paused) return;
    const go = () => { fn(); if (!eng.busy()) doze(); };
    if (ac.state === 'running' && !asleep) return go();
    const at = ms(), me = ac, p = resume(); if (p && p.then) p.then(() => { if (me !== ac) return; if (ms() - at < 1500) go(); else if (!eng.busy()) doze(); }, () => {}); else go();
  }
  function tick() { eng.fill(ac.currentTime + 0.9); if (!eng.music_on()) { clearInterval(timer); timer = 0; if (!eng.busy()) doze(); } }
  function tune() { // makes the music what it should be
    if (!ac || paused) return; const t = VOL.music > 0 ? want : null; if (!t && !eng.music_on()) return;
    if (ac.state !== 'running' || asleep) resume();
    eng.music(t); if (!timer) timer = setInterval(tick, 200); tick();
  }
  // After a call or another app an iPhone may refuse to resume, or say "running" while its clock stands still. Every tap checks
  // that the clock moved since the last look; if not, that engine is dead and a new one starts. Safari only allows that in a tap.
  function tapped() {
    if (!ac) return;
    if (asleep && !stale) return; // sleeping on purpose
    stale = false;
    if (ac.state !== 'running') { if (!deadAt) deadAt = ms(); if (ms() - deadAt > 2500) return again(); resume(); if (!eng.busy()) doze(); return; }
    deadAt = 0; if (ms() - seenAt < 600) return; if (ac.currentTime !== seenT) return look();
    again();
  }
  function again() { const old = ac; clearInterval(timer); timer = 0; clearTimeout(sleeper); try { quiet(old.close()); } catch { /* already gone */ } ac = eng = null; if (build()) { resume(); tune(); doze(); } }
  function hidden() {
    if (!ac) return;
    if (document.hidden) { stale = true; if (timer) { paused = true; clearInterval(timer); timer = 0; suspend(); } } // only music pauses: a turn may still call from another tab
    else if (paused) { paused = false; resume(); look(); timer = setInterval(tick, 200); tune(); }
  }
  function unlock() {
    if (ac) { tapped(); return true; }
    if (!build()) return false;
    if (!heard) { heard = true; for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, tapped, true); document.addEventListener('visibilitychange', hidden); addEventListener('pageshow', hidden); }
    resume(); try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(); } catch { /* only older iPhones need it */ }
    tune(); doze(); return true;
  }
  root.SOUND = {
    NAMES, TRACKS, KINDS: Object.keys(STEP).filter((k) => k !== 'plain'), engine, unlock,
    play(name, o) { if (VOL.sound > 0) when(() => eng.play(name, o)); },
    step(kind, o) { if (VOL.sound > 0) when(() => eng.step(kind, o)); },
    music(track) { want = Object.prototype.hasOwnProperty.call(TRACKS, track) ? track : null; tune(); },
    volume(kind, v) {
      if (!(kind in VOL)) return 0; if (v === undefined || !Number.isFinite(+v)) return VOL[kind];
      VOL[kind] = clamp(+v, 0, 1); try { localStorage.setItem('tc-vol-' + kind, VOL[kind]); } catch { /* just not remembered */ }
      if (eng) eng.volume(kind, amp(kind)); if (kind === 'music') tune(); return VOL[kind];
    },
    now: () => (eng ? eng.now() : null),
    hush() { want = null; if (eng) eng.hush(); },
    state: () => ({ ctx: ac ? ac.state : 'none', timer: !!timer, asleep, paused, voices: eng ? eng.voices() : 0 }),
    piece,
  };
})(typeof window === 'object' ? window : globalThis);
