(() => {
  'use strict';

  // =========================================================================
  // 1. CANVAS & VIRTUAL COORDINATE SYSTEM (1280 x 720 single-screen)
  // =========================================================================
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const VW = 1280;
  const VH = 720;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    scale = Math.min(w / VW, h / VH);
    offsetX = (w - VW * scale) / 2;
    offsetY = (h - VH * scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function screenToVirtual(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale
    };
  }

  // =========================================================================
  // 2. WEB AUDIO SYNTHESIZER (Marimba + Monochord Strings + Timpani)
  // =========================================================================
  const SCALE = [
    { name: 'C4', freq: 261.63, color: '#ff595e' },
    { name: 'D4', freq: 293.66, color: '#ff924c' },
    { name: 'E4', freq: 329.63, color: '#ffca3a' },
    { name: 'G4', freq: 392.00, color: '#8ac926' },
    { name: 'A4', freq: 440.00, color: '#38d399' },
    { name: 'C5', freq: 523.25, color: '#4cc9f0' },
    { name: 'D5', freq: 587.33, color: '#4361ee' },
    { name: 'E5', freq: 659.25, color: '#9b5de5' },
    { name: 'G5', freq: 783.99, color: '#f15bb5' }
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.65;
      this.master.connect(this.ctx.destination);
    }

    setMuted(m) {
      this.muted = m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(m ? 0 : 0.65, this.ctx.currentTime, 0.02);
      }
    }

    playMarimba(freq, intensity = 1) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const vol = Math.min(1, 0.38 * intensity);

      // Fundamental warm wooden tone
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);

      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(vol, now + 0.006);
      gain1.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);

      osc1.connect(gain1);
      gain1.connect(this.master);
      osc1.start(now);
      osc1.stop(now + 0.75);

      // Classic marimba 4th harmonic overtone (2 octaves up)
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 4, now);

      gain2.gain.setValueAtTime(0.001, now);
      gain2.gain.linearRampToValueAtTime(vol * 0.28, now + 0.003);
      gain2.gain.exponentialRampToValueAtTime(0.0005, now + 0.16);

      osc2.connect(gain2);
      gain2.connect(this.master);
      osc2.start(now);
      osc2.stop(now + 0.18);
    }

    playMarimbaArpeggio(baseFreq, intensity = 0.95) {
      if (this.muted) return;
      [1, 1.25, 1.5].forEach((mult, idx) => {
        setTimeout(() => {
          this.playMarimba(baseFreq * mult, intensity);
        }, idx * 80);
      });
    }

    startBackgroundMusic() {
      if (this.bgmTimer || this.muted) return;
      this.init();
      const pattern = [0, 2, 3, 5, 4, 2, 1, 3];
      let step = 0;
      this.bgmTimer = setInterval(() => {
        if (this.muted || gameState !== 'playing') return;
        const note = SCALE[pattern[step % pattern.length]];
        this.playMarimba(note.freq * 0.5, 0.22);
        step++;
      }, 480);
    }

    stopBackgroundMusic() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    playString(freq, intensity = 0.8) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 6, now);
      filter.frequency.exponentialRampToValueAtTime(freq * 1.4, now + 1.1);

      const vol = Math.min(0.4, 0.16 * intensity);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.3);
    }

    playTimpani() {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(130.81, now); // C3
      osc.frequency.exponentialRampToValueAtTime(98.0, now + 0.25);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.35, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.58);
    }
  }

  const sound = new SoundEngine();

  // =========================================================================
  // 3. GAME STATE & ENTITIES
  // =========================================================================
  const hudEl = document.getElementById('hud');
  const titleOverlay = document.getElementById('title-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const startMainView = document.getElementById('start-main-view');
  const instructionsView = document.getElementById('instructions-view');
  const levelCards = document.querySelectorAll('.level-card');
  const scoreEl = document.getElementById('score-value');
  const comboEl = document.getElementById('combo-value');
  const harmonyFillEl = document.getElementById('harmony-fill');
  const waveLabelEl = document.getElementById('wave-label');
  const btnModeToggle = document.getElementById('btn-mode-toggle');
  const btnMute = document.getElementById('btn-mute');

  let gameState = 'title'; // 'title' | 'playing' | 'gameover'
  let gameMode = 'performance'; // 'performance' | 'jam'
  let selectedLevel = '1'; // '1' | '2' | '3' | 'jam'
  let score = 0;
  let combo = 1;
  let maxCombo = 1;
  let notesPlayed = 0;
  let notesCaught = 0;
  let harmony = 100;
  let movement = 1;
  let time = 0;
  let spawnTimer = 0;
  let spotlightHue = 40;
  let spotlightPulse = 0;
  let screenShake = 0;

  // Input state
  const keys = {
    left: false,
    right: false,
    jump: false,
    arrowLeft: false,
    arrowRight: false,
    bridge0Left: false,
    bridge0Right: false,
    bridge1Left: false,
    bridge1Right: false
  };
  let jumpBuffer = 0;
  let activeBridgeIdx = 0;
  let activeBridgeSubIdx = 0;

  const NODE_RADIUS = 14;
  const BRIDGE_HALF_W = 12;
  const RAIL_ENDPOINT_PAD = 24;
  let draggedNode = null;

  // Two coloured charged nodes on the monochord with unique charge identities
  const monochordNodes = [
    {
      id: 'pos',
      charge: '+Q',
      label: 'ALPHA (+Q)',
      color: '#ff595e',
      glowColor: 'rgba(255, 89, 94, 0.55)',
      stringIdx: 0,
      t: 0.32,
      pulse: 0,
      hitCooldown: 0
    },
    {
      id: 'neg',
      charge: '−Q',
      label: 'BETA (−Q)',
      color: '#38bdf8',
      glowColor: 'rgba(56, 189, 248, 0.55)',
      stringIdx: 1,
      t: 0.68,
      pulse: 0,
      hitCooldown: 0
    }
  ];

  // Background Monochord Strings (15 vertical resonant harp strings across the amphitheater)
  const strings = Array.from({ length: 15 }, (_, i) => {
    const x = 122 + i * 74;
    return {
      index: i,
      x,
      topY: 88,
      bottomY: 612,
      note: SCALE[i % SCALE.length],
      amp: 0,
      phase: i * 0.55,
      glow: 0,
      cooldown: 0
    };
  });

  // Three prominent horizontal vibrating monochord strings, each with 2 independent movable bridges (6 bridges total)
  const createHorizontalString = (id, x1, x2, y, note, bAT, bBT, keysLabel, midColor, rightColor) => ({
    id,
    x1,
    x2,
    y,
    note,
    phase: id * 1.4,
    cooldown: 0,
    slideCooldown: 0,
    keysLabel,
    bridges: [
      { id: 0, label: 'A', t: bAT, vel: 0, glow: 0, blocked: false, blockedTimer: 0, numKey: id * 2 + 1 },
      { id: 1, label: 'B', t: bBT, vel: 0, glow: 0, blocked: false, blockedTimer: 0, numKey: id * 2 + 2 }
    ],
    sections: [
      { id: 0, label: 'L', startT: 0, endT: bAT, amp: 4, glow: 0.25, pulseT: bAT * 0.4, pulseDir: 1, color: note.color },
      { id: 1, label: 'M', startT: bAT, endT: bBT, amp: 3, glow: 0.2, pulseT: (bAT + bBT) * 0.5, pulseDir: -1, color: midColor },
      { id: 2, label: 'R', startT: bBT, endT: 1, amp: 2.5, glow: 0.18, pulseT: bBT + (1 - bBT) * 0.5, pulseDir: 1, color: rightColor }
    ]
  });

  const horizontalStrings = [
    createHorizontalString(0, 120, 1160, 205, SCALE[5], 0.36, 0.72, 'Q/E', '#ffb703', '#fb8500'), // C5
    createHorizontalString(1, 165, 1115, 275, SCALE[2], 0.34, 0.70, 'Z/C', '#ff8fab', '#f15bb5'), // E4
    createHorizontalString(2, 220, 1060, 142, SCALE[8], 0.38, 0.74, '5/6', '#72efdd', '#4cc9f0')  // G5
  ];

  // Progressive String Arrangements unlocked as the player advances
  const STRING_ARRANGEMENTS = [
    { name: 'Classical Triad', ys: [205, 275, 142], notes: [SCALE[5], SCALE[2], SCALE[8]] },
    { name: 'Pentatonic Cascade', ys: [185, 255, 315], notes: [SCALE[6], SCALE[3], SCALE[1]] },
    { name: 'Harmonic Inversion', ys: [295, 215, 148], notes: [SCALE[7], SCALE[4], SCALE[0]] }
  ];

  function applyStringArrangement(stageIdx) {
    const arr = STRING_ARRANGEMENTS[stageIdx % STRING_ARRANGEMENTS.length];
    horizontalStrings.forEach((hStr, idx) => {
      hStr.y = arr.ys[idx];
      hStr.note = arr.notes[idx];
      hStr.sections[0].color = arr.notes[idx].color;
    });
  }

  // Mathematical Ratio Calculation & Verification System (3 Intro Challenges + Advanced Divisions)
  const TARGET_RATIOS = [
    { a: 2, b: 1, name: '2:1', interval: 'Octave Split', introTitle: 'INTRO CHALLENGE 1 OF 3', stringIdx: 0 },
    { a: 1, b: 3, name: '1:3', interval: 'Double Octave', introTitle: 'INTRO CHALLENGE 2 OF 3', stringIdx: 1 },
    { a: 3, b: 2, name: '3:2', interval: 'Perfect Fifth', introTitle: 'INTRO CHALLENGE 3 OF 3', stringIdx: 0 },
    { a: 2, b: 3, name: '2:3', interval: 'Perfect Fourth', stringIdx: 1, tolerance: 0.013 },
    { a: 2, b: 4, name: '2:4', interval: 'Octave (2:4 = 1:2)', stringIdx: 0, tolerance: 0.013 },
    { a: 1, b: 4, name: '1:4', interval: 'Double Octave + M3', stringIdx: 2, tolerance: 0.012 },
    { a: 3, b: 4, name: '3:4', interval: 'Augmented Fourth', stringIdx: 1, tolerance: 0.012 },
    { parts: [1, 2, 1], name: '1:2:1', interval: '3-Section Symmetric', stringIdx: 0, tolerance: 0.015 },
    { parts: [2, 3, 1], name: '2:3:1', interval: '3-Section Harmonic', stringIdx: 2, tolerance: 0.015 },
    { parts: [1, 3, 2], name: '1:3:2', interval: 'GRAND FINALE • Exact 3-Part', introTitle: 'FINAL DIFFICULT CHALLENGE', stringIdx: 1, tolerance: 0.010 }
  ];

  const ratioChallenge = {
    stringIdx: 0,
    targetIdx: 0,
    completedCount: 0,
    introAccuracies: [],
    allAccuracies: [],
    introCompletedShown: false,
    matched: false,
    celebrateTimer: 0,
    introBannerTimer: 0,
    tolerance: 0.015
  };

  // Wooden Marimba Platforms arranged in a playable amphitheater arc
  const PLATFORM_LAYOUT = [
    { x: 105, y: 555, w: 145, h: 24, noteIdx: 0 }, // C4
    { x: 265, y: 475, w: 140, h: 24, noteIdx: 1 }, // D4
    { x: 430, y: 545, w: 145, h: 24, noteIdx: 2 }, // E4
    { x: 575, y: 425, w: 140, h: 24, noteIdx: 3 }, // G4
    { x: 340, y: 345, w: 140, h: 24, noteIdx: 4 }, // A4
    { x: 760, y: 350, w: 140, h: 24, noteIdx: 5 }, // C5
    { x: 725, y: 545, w: 145, h: 24, noteIdx: 6 }, // D5
    { x: 905, y: 470, w: 140, h: 24, noteIdx: 7 }, // E5
    { x: 1045, y: 555, w: 145, h: 24, noteIdx: 8 } // G5
  ];

  const platforms = PLATFORM_LAYOUT.map((p, idx) => ({
    id: idx,
    x: p.x,
    baseY: p.y,
    y: p.y,
    w: p.w,
    h: p.h,
    velY: 0,
    glow: 0,
    note: SCALE[p.noteIdx],
    resonatorLen: 95 - p.noteIdx * 6
  }));

  // Central Timpani Floor Drumhead (prevents falling out of bounds)
  const timpani = {
    x: VW / 2,
    y: 662,
    rx: 560,
    ry: 28,
    dip: 0,
    glow: 0
  };

  // Player (Mallet Spirit)
  const player = {
    x: VW / 2,
    y: 260,
    vx: 0,
    vy: 0,
    r: 18,
    squashX: 1,
    squashY: 1,
    hue: 42,
    trail: [],
    lastPlatformId: -1
  };

  // Collectibles / Target Notes
  const targetNotes = [];
  // Visual Particles, Sound Rings, Floating Texts
  const particles = [];
  const rings = [];
  const floatingTexts = [];
  const ambientMotes = Array.from({ length: 42 }, () => ({
    x: Math.random() * VW,
    y: Math.random() * VH,
    r: 1.2 + Math.random() * 2.2,
    speedY: -8 - Math.random() * 14,
    drift: Math.random() * Math.PI * 2,
    alpha: 0.2 + Math.random() * 0.45
  }));

  const twinkleStars = Array.from({ length: 34 }, () => ({
    x: Math.random() * VW,
    y: 10 + Math.random() * 150,
    r: 0.8 + Math.random() * 1.5,
    phase: Math.random() * Math.PI * 2
  }));

  const musicalDecorations = ['𝄞', '♪', '♫', '♬', '𝄢', '♪', '♫', '𝄞'].map((glyph, i) => ({
    glyph,
    x: 75 + i * 160,
    baseY: 120 + (i % 3) * 140,
    color: SCALE[i % SCALE.length].color,
    phase: i * 0.9,
    size: i % 4 === 0 ? 28 : 21
  }));

  // Moving Acoustic Dampeners with staggered off-beat activation/deactivation intervals
  const acousticDampeners = [
    {
      x: 260,
      y: 205,
      baseY: 205,
      vx: 115,
      r: 20,
      phase: 0,
      stunTimer: 0,
      interfering: false,
      isActive: true,
      activeDuration: 2.2,
      inactiveDuration: 1.5,
      cycleTimer: 1.4
    },
    {
      x: 960,
      y: 275,
      baseY: 240,
      vx: -105,
      r: 20,
      phase: 2.1,
      stunTimer: 0,
      interfering: false,
      isActive: false,
      activeDuration: 1.8,
      inactiveDuration: 2.1,
      cycleTimer: 1.1
    }
  ];

  // =========================================================================
  // 4. FX & INTERACTION HELPERS
  // =========================================================================
  function spawnRing(x, y, color, maxR = 95) {
    rings.push({ x, y, r: 10, maxR, color, alpha: 0.9 });
  }

  function spawnBurst(x, y, color, count = 14) {
    const symbols = ['♪', '♫', '✦', '•'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 70 + Math.random() * 190;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 10 + Math.random() * 8,
        color,
        life: 1,
        decay: 1.1 + Math.random() * 0.8,
        symbol: i % 3 === 0 ? symbols[i % symbols.length] : null
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#ffe082') {
    floatingTexts.push({ x, y, vy: -52, text, color, life: 1 });
  }

  function strikePlatform(plat, intensity = 1) {
    plat.velY = 140 * intensity;
    plat.glow = 1;
    sound.playMarimba(plat.note.freq, intensity);
    notesPlayed++;
    spotlightHue = (plat.note.freq % 360);
    spotlightPulse = 0.85;

    spawnRing(plat.x + plat.w / 2, plat.baseY, plat.note.color, 110);
    spawnBurst(plat.x + plat.w / 2, plat.baseY, plat.note.color, 12);

    // Also sympathetically vibrate the matching monochord string!
    const matchingString = strings[PLATFORM_LAYOUT[plat.id].noteIdx];
    if (matchingString) {
      matchingString.amp = Math.max(matchingString.amp, 10 * intensity);
      matchingString.glow = Math.max(matchingString.glow, 0.75);
    }

    // Sympathetically vibrate the matching section of a horizontal monochord string
    const hStr = horizontalStrings[plat.id % horizontalStrings.length];
    if (hStr) {
      const sec = hStr.sections[plat.id % 2];
      sec.amp = Math.max(sec.amp, 10 * intensity);
      sec.glow = Math.max(sec.glow, 0.7);
    }
  }

  function pluckString(str, intensity = 1) {
    if (str.cooldown > 0) return;
    str.amp = 18 * intensity;
    str.glow = 1;
    str.cooldown = 0.14;
    sound.playString(str.note.freq, intensity);
    notesPlayed++;
    const midY = Math.max(str.topY + 40, Math.min(str.bottomY - 40, player.y));
    spawnRing(str.x, midY, str.note.color, 65);
    spawnBurst(str.x, midY, str.note.color, 7);
  }

  function syncStringSections(hStr) {
    const b0 = hStr.bridges[0];
    const b1 = hStr.bridges[1];
    b0.t = Math.max(0.12, Math.min(b1.t - 0.12, b0.t));
    b1.t = Math.min(0.88, Math.max(b0.t + 0.12, b1.t));

    hStr.sections[0].startT = 0;
    hStr.sections[0].endT = b0.t;
    hStr.sections[1].startT = b0.t;
    hStr.sections[1].endT = b1.t;
    hStr.sections[2].startT = b1.t;
    hStr.sections[2].endT = 1;

    for (const sec of hStr.sections) {
      sec.pulseT = Math.max(sec.startT, Math.min(sec.endT, sec.pulseT));
    }
  }

  function getSectionAtT(hStr, t) {
    if (t <= hStr.bridges[0].t) return hStr.sections[0];
    if (t <= hStr.bridges[1].t) return hStr.sections[1];
    return hStr.sections[2];
  }

  function getSectionFreq(hStr, section) {
    const lenRatio = Math.max(0.12, section.endT - section.startT);
    return hStr.note.freq * (0.5 / lenRatio);
  }

  function getHorizontalStringFreq(hStr, bridgeIdx = 0) {
    return getSectionFreq(hStr, hStr.sections[bridgeIdx]);
  }

  function calculateStringRatio(hStr) {
    const leftLen = hStr.bridges[0].t;
    const rightLen = 1 - leftLen;
    const decimalRatio = leftLen / Math.max(0.001, rightLen);

    // Find closest small-integer ratio a:b (1..6) for mathematical display
    let bestA = 1;
    let bestB = 1;
    let minDiff = Infinity;
    for (let a = 1; a <= 6; a++) {
      for (let b = 1; b <= 6; b++) {
        const diff = Math.abs(leftLen - a / (a + b));
        if (diff < minDiff) {
          minDiff = diff;
          bestA = a;
          bestB = b;
        }
      }
    }
    const gcd = (x, y) => (y === 0 ? x : gcd(y, x % y));
    const g = gcd(bestA, bestB);

    return {
      leftLen,
      rightLen,
      decimalRatio,
      approxA: bestA / g,
      approxB: bestB / g
    };
  }

  function checkRequiredRatio(hStr, target, tolerance = target.tolerance || ratioChallenge.tolerance) {
    if (target.parts) {
      // 3-section mathematical verification using both movable bridges
      const sum = target.parts.reduce((acc, v) => acc + v, 0);
      const targetB0 = target.parts[0] / sum;
      const targetB1 = (target.parts[0] + target.parts[1]) / sum;
      const err0 = Math.abs(hStr.bridges[0].t - targetB0);
      const err1 = Math.abs(hStr.bridges[1].t - targetB1);
      const maxErr = Math.max(err0, err1);
      const isExact = err0 <= tolerance && err1 <= tolerance;
      const accuracy = Math.max(0, Math.min(100, Math.round((1 - (err0 + err1) / 0.8) * 100)));
      return {
        isThreePart: true,
        targetT: targetB0,
        targetB1,
        error: maxErr,
        isExact,
        accuracy,
        direction:
          err0 > tolerance
            ? `B1 ${hStr.bridges[0].t < targetB0 ? '→' : '←'}`
            : `B2 ${hStr.bridges[1].t < targetB1 ? '→' : '←'}`
      };
    }

    const leftLen = hStr.sections[0].endT - hStr.sections[0].startT;
    const targetT = target.a / (target.a + target.b);
    const error = Math.abs(leftLen - targetT);
    const isExact = error <= tolerance;
    const accuracy = Math.max(0, Math.min(100, Math.round((1 - error / 0.5) * 100)));
    return {
      isThreePart: false,
      targetT,
      error,
      isExact,
      accuracy,
      direction: leftLen < targetT ? 'right' : 'left'
    };
  }

  function canNodeOccupyRail(node, targetRailIdx) {
    return !monochordNodes.some(
      (other) => other !== node && other.stringIdx === targetRailIdx && other.charge === node.charge
    );
  }

  function assignNodeToRail(node, targetRailIdx) {
    if (node.stringIdx === targetRailIdx) return true;
    if (!canNodeOccupyRail(node, targetRailIdx)) {
      node.pulse = 1;
      const curRail = horizontalStrings[node.stringIdx];
      const nx = curRail.x1 + node.t * (curRail.x2 - curRail.x1);
      spawnFloatingText(nx, curRail.y - 28, 'SAME CHARGE BLOCKED!', '#ff6b6b');
      spawnRing(nx, curRail.y, '#ff6b6b', 45);
      return false;
    }
    node.stringIdx = targetRailIdx;
    node.pulse = 1;
    return true;
  }

  function resolveMonochordCollisions() {
    // 1. Node <-> Rail Endpoint collisions
    for (const node of monochordNodes) {
      const rail = horizontalStrings[node.stringIdx];
      if (!rail) continue;
      const railLen = rail.x2 - rail.x1;
      const minT = RAIL_ENDPOINT_PAD / railLen;
      const maxT = 1 - minT;
      if (node.t < minT) {
        node.t = minT;
        node.pulse = Math.max(node.pulse, 0.7);
      } else if (node.t > maxT) {
        node.t = maxT;
        node.pulse = Math.max(node.pulse, 0.7);
      }
    }

    // 2. Node <-> Bridge collisions on each rail (checks all movable bridges)
    for (const node of monochordNodes) {
      const rail = horizontalStrings[node.stringIdx];
      if (!rail) continue;
      const railLen = rail.x2 - rail.x1;
      for (const br of rail.bridges) {
        const nx = rail.x1 + node.t * railLen;
        const bx = rail.x1 + br.t * railLen;
        const minDist = NODE_RADIUS + BRIDGE_HALF_W + 2;
        const diff = nx - bx;

        if (Math.abs(diff) < minDist) {
          const dir = diff >= 0 ? 1 : -1;
          const pushedNodeX = bx + dir * minDist;
          const minX = rail.x1 + RAIL_ENDPOINT_PAD;
          const maxX = rail.x2 - RAIL_ENDPOINT_PAD;

          if (pushedNodeX >= minX && pushedNodeX <= maxX) {
            node.t = (pushedNodeX - rail.x1) / railLen;
          } else {
            const clampedNodeX = Math.max(minX, Math.min(maxX, pushedNodeX));
            node.t = (clampedNodeX - rail.x1) / railLen;
            const clampedBridgeX = clampedNodeX - dir * minDist;
            br.t = Math.max(0.12, Math.min(0.88, (clampedBridgeX - rail.x1) / railLen));
            syncStringSections(rail);
          }

          node.pulse = 1;
          br.glow = 1;
          if (node.hitCooldown <= 0) {
            node.hitCooldown = 0.22;
            spawnRing(bx, rail.y, node.color, 48);
            sound.playString(getHorizontalStringFreq(rail, br.id), 0.4);
          }
        }
      }
    }

    // 3. Node <-> Node collisions (when opposite-charge nodes share a rail)
    for (let i = 0; i < monochordNodes.length; i++) {
      for (let j = i + 1; j < monochordNodes.length; j++) {
        const a = monochordNodes[i];
        const b = monochordNodes[j];
        if (a.stringIdx !== b.stringIdx) continue;
        const rail = horizontalStrings[a.stringIdx];
        const railLen = rail.x2 - rail.x1;
        const ax = rail.x1 + a.t * railLen;
        const bx = rail.x1 + b.t * railLen;
        const minDist = NODE_RADIUS * 2 + 6;
        const diff = bx - ax;

        if (Math.abs(diff) < minDist) {
          const dir = diff >= 0 ? 1 : -1;
          const overlap = (minDist - Math.abs(diff)) / 2;
          const minT = RAIL_ENDPOINT_PAD / railLen;
          const maxT = 1 - minT;
          a.t = Math.max(minT, Math.min(maxT, a.t - (dir * overlap) / railLen));
          b.t = Math.max(minT, Math.min(maxT, b.t + (dir * overlap) / railLen));
          a.pulse = 1;
          b.pulse = 1;
          if (a.hitCooldown <= 0) {
            a.hitCooldown = 0.25;
            spawnRing((ax + bx) / 2, rail.y, '#ffd166', 55);
          }
        }
      }
    }
  }

  function pluckHorizontalString(hStr, hitX = (hStr.x1 + hStr.x2) / 2, intensity = 1) {
    if (hStr.cooldown > 0) return;
    const clampedX = Math.max(hStr.x1, Math.min(hStr.x2, hitX));
    const hitT = (clampedX - hStr.x1) / (hStr.x2 - hStr.x1);
    const sec = getSectionAtT(hStr, hitT);

    sec.amp = 22 * intensity;
    sec.glow = 1;
    sec.pulseT = hitT;
    hStr.bridgeGlow = 1;
    hStr.cooldown = 0.14;

    sound.playString(getSectionFreq(hStr, sec), intensity);
    notesPlayed++;
    spawnRing(clampedX, hStr.y, sec.color, 75);
    spawnBurst(clampedX, hStr.y, sec.color, 9);
  }

  function spawnTargetNote() {
    if (targetNotes.length >= 4) return;
    const plat = platforms[Math.floor(Math.random() * platforms.length)];
    const x = plat.x + plat.w / 2 + (Math.random() - 0.5) * 40;
    const y = plat.baseY - 75 - Math.random() * 55;
    targetNotes.push({
      x,
      y,
      r: 18,
      note: plat.note,
      life: 1,
      maxLife: Math.max(4.5, 8.0 - movement * 0.35),
      bobPhase: Math.random() * Math.PI * 2
    });
  }

  function resetGame(mode = gameMode, startMovement = 1) {
    gameMode = mode;
    score = 0;
    combo = 1;
    maxCombo = 1;
    notesPlayed = 0;
    notesCaught = 0;
    harmony = 100;
    movement = startMovement;
    spawnTimer = 0.6;
    targetNotes.length = 0;
    particles.length = 0;
    rings.length = 0;
    floatingTexts.length = 0;

    player.x = VW / 2;
    player.y = 220;
    player.vx = 0;
    player.vy = 0;
    player.trail.length = 0;

    ratioChallenge.targetIdx = 0;
    ratioChallenge.stringIdx = TARGET_RATIOS[0].stringIdx;
    ratioChallenge.completedCount = 0;
    ratioChallenge.introAccuracies = [];
    ratioChallenge.allAccuracies = [];
    ratioChallenge.introCompletedShown = false;
    ratioChallenge.matched = false;
    ratioChallenge.celebrateTimer = 0;
    ratioChallenge.introBannerTimer = 2.6;
    activeBridgeIdx = ratioChallenge.stringIdx;

    btnModeToggle.textContent = gameMode === 'performance' ? 'Free Jam' : 'Performance';
    updateHUD();
  }

  function startGame(mode, startMovement = 1) {
    sound.init();
    resetGame(mode, startMovement);
    gameState = 'playing';
    titleOverlay.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    document.getElementById('intro-complete-overlay').classList.add('hidden');
    document.getElementById('victory-overlay').classList.add('hidden');
    hudEl.classList.remove('hidden');
    sound.startBackgroundMusic();
    if (gameMode === 'performance') {
      spawnTargetNote();
    }
  }

  function showStartScreen() {
    gameState = 'title';
    hudEl.classList.add('hidden');
    gameoverOverlay.classList.add('hidden');
    document.getElementById('intro-complete-overlay').classList.add('hidden');
    document.getElementById('victory-overlay').classList.add('hidden');
    instructionsView.classList.add('hidden');
    startMainView.classList.remove('hidden');
    titleOverlay.classList.remove('hidden');
  }

  function triggerVictory() {
    gameState = 'victory';
    sound.stopBackgroundMusic();
    const list = ratioChallenge.allAccuracies;
    const avgAcc = list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : 100;
    document.getElementById('victory-score').textContent = score.toLocaleString();
    document.getElementById('victory-accuracy').textContent = `${avgAcc}%`;
    document.getElementById('victory-overlay').classList.remove('hidden');
  }

  function triggerGameOver() {
    gameState = 'gameover';
    sound.stopBackgroundMusic();
    document.getElementById('final-score').textContent = score.toLocaleString();
    document.getElementById('final-combo').textContent = 'x' + maxCombo;
    document.getElementById('final-notes').textContent = notesPlayed;
    gameoverOverlay.classList.remove('hidden');
  }

  function updateHUD() {
    scoreEl.textContent = score.toLocaleString();
    comboEl.textContent = 'x' + combo;
    harmonyFillEl.style.width = Math.max(0, Math.min(100, harmony)) + '%';
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    waveLabelEl.textContent =
      gameMode === 'jam'
        ? 'FREE JAM'
        : `MOVEMENT ${roman[Math.min(roman.length - 1, movement - 1)]}`;
  }

  // =========================================================================
  // 5. INPUT HANDLERS (Keyboard + Mouse/Touch)
  // =========================================================================
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyA') keys.left = true;
    if (e.code === 'KeyD') keys.right = true;
    if (e.code === 'ArrowLeft') {
      keys.arrowLeft = true;
      if (gameState === 'playing') e.preventDefault();
    }
    if (e.code === 'ArrowRight') {
      keys.arrowRight = true;
      if (gameState === 'playing') e.preventDefault();
    }
    if (e.code === 'ArrowUp' && gameState === 'playing') {
      const flatIdx = (activeBridgeIdx * 2 + activeBridgeSubIdx + 5) % 6;
      activeBridgeIdx = Math.floor(flatIdx / 2);
      activeBridgeSubIdx = flatIdx % 2;
      horizontalStrings[activeBridgeIdx].bridges[activeBridgeSubIdx].glow = 1;
      e.preventDefault();
    }
    if (e.code === 'ArrowDown' && gameState === 'playing') {
      const flatIdx = (activeBridgeIdx * 2 + activeBridgeSubIdx + 1) % 6;
      activeBridgeIdx = Math.floor(flatIdx / 2);
      activeBridgeSubIdx = flatIdx % 2;
      horizontalStrings[activeBridgeIdx].bridges[activeBridgeSubIdx].glow = 1;
      e.preventDefault();
    }
    if (e.code === 'Tab' && gameState === 'playing') {
      activeBridgeSubIdx = activeBridgeSubIdx === 0 ? 1 : 0;
      horizontalStrings[activeBridgeIdx].bridges[activeBridgeSubIdx].glow = 1;
      e.preventDefault();
    }
    if (/^Digit[1-6]$/.test(e.code) && gameState === 'playing') {
      const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
      activeBridgeIdx = Math.floor(idx / 2);
      activeBridgeSubIdx = idx % 2;
      horizontalStrings[activeBridgeIdx].bridges[activeBridgeSubIdx].glow = 1;
    }
    if (e.code === 'KeyQ') keys.bridge0Left = true;
    if (e.code === 'KeyE') keys.bridge0Right = true;
    if (e.code === 'KeyZ' || e.code === 'KeyJ') keys.bridge1Left = true;
    if (e.code === 'KeyC' || e.code === 'KeyL') keys.bridge1Right = true;
    if (e.code === 'Space') {
      if (gameState === 'playing' && !e.repeat) {
        const activeStr = horizontalStrings[activeBridgeIdx];
        const activeBr = activeStr.bridges[activeBridgeSubIdx];
        const bx = activeStr.x1 + activeBr.t * (activeStr.x2 - activeStr.x1);
        pluckHorizontalString(activeStr, bx - 30, 1.05);
      }
      if (!keys.jump) jumpBuffer = 0.16;
      keys.jump = true;
      if (gameState === 'playing') e.preventDefault();
    }
    if (e.code === 'KeyW') {
      if (!keys.jump) jumpBuffer = 0.16;
      keys.jump = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA') keys.left = false;
    if (e.code === 'KeyD') keys.right = false;
    if (e.code === 'ArrowLeft') keys.arrowLeft = false;
    if (e.code === 'ArrowRight') keys.arrowRight = false;
    if (e.code === 'KeyQ') keys.bridge0Left = false;
    if (e.code === 'KeyE') keys.bridge0Right = false;
    if (e.code === 'KeyZ' || e.code === 'KeyJ') keys.bridge1Left = false;
    if (e.code === 'KeyC' || e.code === 'KeyL') keys.bridge1Right = false;
    if (e.code === 'KeyW' || e.code === 'Space') keys.jump = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (gameState !== 'playing') return;
    sound.init();
    const pos = screenToVirtual(e.clientX, e.clientY);

    // Check if user clicked a wooden marimba platform
    for (const plat of platforms) {
      if (
        pos.x >= plat.x - 10 &&
        pos.x <= plat.x + plat.w + 10 &&
        pos.y >= plat.baseY - 22 &&
        pos.y <= plat.baseY + plat.h + 25
      ) {
        strikePlatform(plat, 1.0);
        return;
      }
    }

    // Check if user clicked/dragged a coloured monochord node
    for (const node of monochordNodes) {
      const hStr = horizontalStrings[node.stringIdx];
      if (!hStr) continue;
      const nx = hStr.x1 + node.t * (hStr.x2 - hStr.x1);
      if (Math.hypot(pos.x - nx, pos.y - hStr.y) <= 22) {
        draggedNode = node;
        node.pulse = 1;
        pluckHorizontalString(hStr, nx, 1.15);
        spawnFloatingText(nx, hStr.y - 26, `${node.label}`, node.color);
        return;
      }
    }

    // Check if user clicked any movable bridge to select it independently
    for (const hStr of horizontalStrings) {
      for (const br of hStr.bridges) {
        const bx = hStr.x1 + br.t * (hStr.x2 - hStr.x1);
        if (Math.hypot(pos.x - bx, pos.y - hStr.y) <= 20) {
          activeBridgeIdx = hStr.id;
          activeBridgeSubIdx = br.id;
          br.glow = 1;
          sound.playMarimba(getHorizontalStringFreq(hStr, br.id), 0.55);
          return;
        }
      }
    }

    // Check if user plucked a horizontal monochord string
    for (const hStr of horizontalStrings) {
      if (pos.x >= hStr.x1 - 14 && pos.x <= hStr.x2 + 14 && Math.abs(pos.y - hStr.y) < 22) {
        pluckHorizontalString(hStr, pos.x, 1.05);
        return;
      }
    }

    // Check if user plucked a vertical monochord string
    let closestStr = null;
    let minDist = 26;
    for (const str of strings) {
      const d = Math.abs(pos.x - str.x);
      if (d < minDist && pos.y >= str.topY && pos.y <= str.bottomY) {
        minDist = d;
        closestStr = str;
      }
    }
    if (closestStr) {
      pluckString(closestStr, 1.0);
      return;
    }

    // Otherwise give the mallet spirit a gentle musical nudge toward click
    const dx = pos.x - player.x;
    player.vx += Math.max(-280, Math.min(280, dx * 0.9));
    if (pos.y < player.y) {
      player.vy = -480;
      player.squashX = 0.82;
      player.squashY = 1.22;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!draggedNode || gameState !== 'playing') return;
    const pos = screenToVirtual(e.clientX, e.clientY);

    // Check if dragged vertically to switch between rails (enforcing same-charge exclusion)
    for (const rail of horizontalStrings) {
      if (Math.abs(pos.y - rail.y) < 26 && rail.id !== draggedNode.stringIdx) {
        if (assignNodeToRail(draggedNode, rail.id)) {
          sound.playMarimba(rail.note.freq, 0.7);
        }
        break;
      }
    }

    const curRail = horizontalStrings[draggedNode.stringIdx];
    if (curRail) {
      draggedNode.t = (pos.x - curRail.x1) / (curRail.x2 - curRail.x1);
      resolveMonochordCollisions();
      if (draggedNode.hitCooldown <= 0) {
        const noteIdx = Math.max(0, Math.min(SCALE.length - 1, Math.floor(draggedNode.t * SCALE.length)));
        sound.playMarimba(SCALE[noteIdx].freq, 0.42);
        draggedNode.hitCooldown = 0.12;
      }
    }
  });

  window.addEventListener('pointerup', () => {
    if (draggedNode && gameState === 'playing') {
      const noteIdx = Math.max(0, Math.min(SCALE.length - 1, Math.floor(draggedNode.t * SCALE.length)));
      sound.playMarimba(SCALE[noteIdx].freq, 0.65);
    }
    draggedNode = null;
  });

  levelCards.forEach((card, idx) => {
    card.addEventListener('click', () => {
      levelCards.forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
      selectedLevel = card.dataset.level;
      sound.init();
      sound.playMarimba(SCALE[idx * 2 % SCALE.length].freq, 0.55);
    });
  });

  document.getElementById('btn-start-game').addEventListener('click', () => {
    if (selectedLevel === 'jam') {
      startGame('jam', 1);
    } else {
      startGame('performance', parseInt(selectedLevel, 10) || 1);
    }
  });

  document.getElementById('btn-instructions').addEventListener('click', () => {
    startMainView.classList.add('hidden');
    instructionsView.classList.remove('hidden');
  });

  document.getElementById('btn-back-start').addEventListener('click', () => {
    instructionsView.classList.add('hidden');
    startMainView.classList.remove('hidden');
  });

  document.getElementById('btn-retry').addEventListener('click', () => {
    const startMov = selectedLevel === 'jam' ? 1 : parseInt(selectedLevel, 10) || 1;
    startGame('performance', startMov);
  });
  document.getElementById('btn-to-jam').addEventListener('click', () => startGame('jam', 1));
  document.getElementById('btn-restart').addEventListener('click', () => {
    const startMov = selectedLevel === 'jam' ? 1 : parseInt(selectedLevel, 10) || 1;
    startGame(gameMode, gameMode === 'performance' ? startMov : 1);
  });
  document.getElementById('btn-menu').addEventListener('click', showStartScreen);
  document.getElementById('btn-gameover-menu').addEventListener('click', showStartScreen);
  document.getElementById('btn-victory-menu').addEventListener('click', showStartScreen);
  document.getElementById('btn-victory-restart').addEventListener('click', () => {
    const startMov = selectedLevel === 'jam' ? 1 : parseInt(selectedLevel, 10) || 1;
    startGame(gameMode, gameMode === 'performance' ? startMov : 1);
  });
  document.getElementById('btn-intro-continue').addEventListener('click', () => {
    document.getElementById('intro-complete-overlay').classList.add('hidden');
    ratioChallenge.targetIdx = (ratioChallenge.targetIdx + 1) % TARGET_RATIOS.length;
    const nextTarget = TARGET_RATIOS[ratioChallenge.targetIdx];
    ratioChallenge.stringIdx = nextTarget.stringIdx;
    activeBridgeIdx = nextTarget.stringIdx;
    ratioChallenge.introBannerTimer = 2.4;
    gameState = 'playing';
    sound.playMarimba(SCALE[5].freq, 0.8);
  });

  btnModeToggle.addEventListener('click', () => {
    startGame(gameMode === 'performance' ? 'jam' : 'performance');
  });

  btnMute.addEventListener('click', () => {
    sound.setMuted(!sound.muted);
    btnMute.textContent = sound.muted ? '🔇' : '🔊';
  });

  // =========================================================================
  // 6. UPDATE LOOP
  // =========================================================================
  function update(dt) {
    time += dt;
    spotlightPulse = Math.max(0, spotlightPulse - dt * 1.4);
    screenShake = Math.max(0, screenShake - dt * 25);

    // Ambient dust motes
    for (const m of ambientMotes) {
      m.y += m.speedY * dt;
      m.x += Math.sin(time * 1.4 + m.drift) * 10 * dt;
      if (m.y < -10) {
        m.y = VH + 10;
        m.x = Math.random() * VW;
      }
    }

    // Spring physics for wooden marimba platforms
    for (const plat of platforms) {
      const springForce = (plat.baseY - plat.y) * 180;
      plat.velY = (plat.velY + springForce * dt) * Math.exp(-10 * dt);
      plat.y += plat.velY * dt;
      plat.glow = Math.max(0, plat.glow - dt * 2.2);
    }

    // Monochord string vibration decay
    for (const str of strings) {
      str.amp *= Math.exp(-3.4 * dt);
      str.glow = Math.max(0, str.glow - dt * 1.8);
      str.cooldown = Math.max(0, str.cooldown - dt);
    }

    // Horizontal monochord strings: smooth velocity-damped independent movement for all bridges
    const bridgeAccel = 3.4;
    const maxBridgeSpeed = 0.56;
    for (const hStr of horizontalStrings) {
      let movedAny = false;
      for (const br of hStr.bridges) {
        let inputDir = 0;
        if (gameState === 'playing') {
          if (hStr.id === activeBridgeIdx && br.id === activeBridgeSubIdx) {
            if (keys.arrowLeft) inputDir -= 1;
            if (keys.arrowRight) inputDir += 1;
          }
          if (hStr.id === 0 && br.id === 0) {
            if (keys.bridge0Left) inputDir -= 1;
            if (keys.bridge0Right) inputDir += 1;
          } else if (hStr.id === 1 && br.id === 0) {
            if (keys.bridge1Left) inputDir -= 1;
            if (keys.bridge1Right) inputDir += 1;
          }
        }

        if (inputDir !== 0 && br.blocked) {
          br.vel = 0;
          br.blockedTimer = 0.35;
        } else if (inputDir !== 0) {
          br.vel += Math.sign(inputDir) * bridgeAccel * dt;
          br.vel = Math.max(-maxBridgeSpeed, Math.min(maxBridgeSpeed, br.vel));
        } else {
          br.vel *= Math.exp(-15 * dt);
          if (Math.abs(br.vel) < 0.001) br.vel = 0;
        }

        if (br.vel !== 0) {
          br.t += br.vel * dt;
          br.glow = 1;
          movedAny = true;
        }
        br.glow = Math.max(0, br.glow - dt * 2.2);
        br.blockedTimer = Math.max(0, (br.blockedTimer || 0) - dt);
        br.blocked = false;
      }

      if (movedAny) {
        syncStringSections(hStr);
        for (const sec of hStr.sections) {
          sec.amp = Math.max(sec.amp, 8);
          sec.glow = Math.max(sec.glow, 0.7);
        }
        if (hStr.slideCooldown <= 0) {
          sound.playMarimba(getHorizontalStringFreq(hStr, activeBridgeSubIdx), 0.42);
          hStr.slideCooldown = 0.13;
        }
      }

      hStr.cooldown = Math.max(0, hStr.cooldown - dt);
      hStr.slideCooldown = Math.max(0, hStr.slideCooldown - dt);

      for (const sec of hStr.sections) {
        sec.amp = Math.max(1.4, sec.amp * Math.exp(-2.8 * dt));
        sec.glow = Math.max(0.18, sec.glow - dt * 1.4);

        const secLen = Math.max(0.05, sec.endT - sec.startT);
        const pulseSpeed = (0.45 + sec.amp * 0.04) * (0.5 / secLen);
        sec.pulseT += sec.pulseDir * pulseSpeed * secLen * dt;
        if (sec.pulseT >= sec.endT) {
          sec.pulseT = sec.endT;
          sec.pulseDir = -1;
        } else if (sec.pulseT <= sec.startT) {
          sec.pulseT = sec.startT;
          sec.pulseDir = 1;
        }
      }
    }

    // Mathematical ratio verification check for active target
    if (gameState === 'playing') {
      if (ratioChallenge.introBannerTimer > 0) {
        ratioChallenge.introBannerTimer = Math.max(0, ratioChallenge.introBannerTimer - dt);
      }
      const activeStr = horizontalStrings[ratioChallenge.stringIdx];
      const target = TARGET_RATIOS[ratioChallenge.targetIdx];
      const check = checkRequiredRatio(activeStr, target);

      if (check.isExact && !ratioChallenge.matched) {
        ratioChallenge.matched = true;
        ratioChallenge.celebrateTimer = 1.4;
        ratioChallenge.completedCount++;
        ratioChallenge.allAccuracies.push(check.accuracy);
        if (ratioChallenge.completedCount <= 3) {
          ratioChallenge.introAccuracies.push(check.accuracy);
        }
        const bx = activeStr.x1 + activeStr.bridges[0].t * (activeStr.x2 - activeStr.x1);
        sound.playMarimbaArpeggio(getHorizontalStringFreq(activeStr, 0), 1.0);
        spawnRing(bx, activeStr.y, '#38d399', 110);
        spawnBurst(bx, activeStr.y, '#38d399', 16);
        const bonus = gameMode === 'performance' ? 250 * combo : 250;
        if (gameMode === 'performance') {
          score += bonus;
          harmony = Math.min(100, harmony + 15);
          updateHUD();
        }
        const label =
          ratioChallenge.completedCount === 3
            ? `3 INTRO CHALLENGES COMPLETE! +${bonus}`
            : `EXACT ${target.name} MATCH! +${bonus}`;
        spawnFloatingText(bx, activeStr.y - 36, label, '#38d399');
      } else if (ratioChallenge.matched) {
        ratioChallenge.celebrateTimer -= dt;
        if (ratioChallenge.celebrateTimer <= 0) {
          ratioChallenge.matched = false;
          if (ratioChallenge.completedCount === 3 && !ratioChallenge.introCompletedShown) {
            ratioChallenge.introCompletedShown = true;
            const accList = ratioChallenge.introAccuracies;
            const avgAcc = accList.length
              ? Math.round(accList.reduce((a, b) => a + b, 0) / accList.length)
              : 100;
            document.getElementById('intro-final-score').textContent = score.toLocaleString();
            document.getElementById('intro-final-accuracy').textContent = `${avgAcc}%`;
            document.getElementById('intro-complete-overlay').classList.remove('hidden');
            gameState = 'intro_complete';
            return;
          }
          if (ratioChallenge.targetIdx === TARGET_RATIOS.length - 1) {
            triggerVictory();
            return;
          }
          ratioChallenge.targetIdx = (ratioChallenge.targetIdx + 1) % TARGET_RATIOS.length;
          const nextTarget = TARGET_RATIOS[ratioChallenge.targetIdx];
          ratioChallenge.stringIdx = nextTarget.stringIdx;
          activeBridgeIdx = nextTarget.stringIdx;
          ratioChallenge.introBannerTimer = 2.4;
          if (ratioChallenge.completedCount % 3 === 0) {
            applyStringArrangement(Math.floor(ratioChallenge.completedCount / 3));
          }
        }
      }
    }

    timpani.dip *= Math.exp(-9 * dt);
    timpani.glow = Math.max(0, timpani.glow - dt * 2.4);

    // Coloured charged monochord nodes update & collision resolution
    for (const node of monochordNodes) {
      node.pulse = Math.max(0, node.pulse - dt * 2.0);
      node.hitCooldown = Math.max(0, node.hitCooldown - dt);
    }
    resolveMonochordCollisions();

    // Moving Acoustic Dampeners: off-beat timing activation/deactivation + interference
    for (const hStr of horizontalStrings) hStr.dampened = false;
    for (const d of acousticDampeners) {
      d.stunTimer = Math.max(0, d.stunTimer - dt);

      // Off-beat cycle toggle between active and inactive intervals
      d.cycleTimer -= dt;
      if (d.cycleTimer <= 0) {
        d.isActive = !d.isActive;
        d.cycleTimer = d.isActive ? d.activeDuration : d.inactiveDuration;
        if (gameState === 'playing') {
          spawnRing(d.x, d.y, d.isActive ? '#f43f5e' : '#64748b', 46);
        }
      }

      // Gradually increase moving dampener speed with player progression
      const speedMult = 1 + Math.min(1.2, (movement - 1) * 0.14 + ratioChallenge.completedCount * 0.08);
      d.x += d.vx * speedMult * (d.stunTimer > 0 ? 0.35 : 1) * dt;
      d.y = d.baseY + Math.sin(time * 1.4 + d.phase) * 72;

      if (d.x < 140) {
        d.x = 140;
        d.vx = Math.abs(d.vx);
      } else if (d.x > VW - 140) {
        d.x = VW - 140;
        d.vx = -Math.abs(d.vx);
      }

      d.interfering = false;
        if (d.isActive && d.stunTimer <= 0 && gameState === 'playing') {
          for (const hStr of horizontalStrings) {
            if (Math.abs(d.y - hStr.y) < d.r + 16 && d.x >= hStr.x1 && d.x <= hStr.x2) {
              d.interfering = true;
              // Muffle string vibration
              for (const sec of hStr.sections) {
                sec.amp = Math.max(0.5, sec.amp * Math.exp(-12 * dt));
                sec.glow = Math.max(0.05, sec.glow - dt * 3);
              }
              // Collision detection between moving acoustic dampener and movable bridges
              for (const br of hStr.bridges) {
                const bx = hStr.x1 + br.t * (hStr.x2 - hStr.x1);
                if (Math.abs(d.x - bx) < d.r + BRIDGE_HALF_W + 8) {
                  hStr.dampened = true;
                  br.blocked = true;
                  br.blockedTimer = 0.35;
                  br.vel = 0;
                  if (d.stunTimer <= 0 && Math.random() < 0.08) {
                    spawnRing(bx, hStr.y, '#f43f5e', 44);
                  }
                }
              }
            }
          }

          // Player Mallet Spirit can strike a dampener to stun & knock it away
          if (Math.hypot(player.x - d.x, player.y - d.y) < player.r + d.r + 4) {
            d.stunTimer = 2.6;
            d.vx = -d.vx;
            player.vy = -440;
            sound.playMarimba(SCALE[6].freq, 0.9);
            spawnRing(d.x, d.y, '#a78bfa', 70);
            spawnBurst(d.x, d.y, '#a78bfa', 10);
            if (gameMode === 'performance') {
              score += 50;
              updateHUD();
            }
            spawnFloatingText(d.x, d.y - 20, 'DAMPENER CLEARED!', '#c4b5fd');
          }
        }
      }

      // Visual effects update
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.r += (rg.maxR - rg.r) * 7 * dt + 40 * dt;
        rg.alpha -= dt * 1.6;
        if (rg.alpha <= 0) rings.splice(i, 1);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt * 1.15;
        if (ft.life <= 0) floatingTexts.splice(i, 1);
      }

      if (gameState !== 'playing') return;

      // Player horizontal movement
      const moveAccel = 2200;
      const maxSpeed = 460;
      if (keys.left) player.vx -= moveAccel * dt;
      if (keys.right) player.vx += moveAccel * dt;
      if (!keys.left && !keys.right) {
        player.vx *= Math.exp(-8.5 * dt);
      }
      player.vx = Math.max(-maxSpeed, Math.min(maxSpeed, player.vx));

      // Gravity
      const gravity = 1280;
      player.vy += gravity * dt;

      const prevX = player.x;
      const prevY = player.y;
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      // Stage wall bounds
      if (player.x < 42) {
        player.x = 42;
        player.vx = Math.abs(player.vx) * 0.65;
      } else if (player.x > VW - 42) {
        player.x = VW - 42;
        player.vx = -Math.abs(player.vx) * 0.65;
      }

      if (jumpBuffer > 0) jumpBuffer -= dt;

      // Pluck vertical monochord strings when player sweeps horizontally across them
      for (const str of strings) {
        if (
          ((prevX < str.x && player.x >= str.x) || (prevX > str.x && player.x <= str.x)) &&
          player.y >= str.topY &&
          player.y <= str.bottomY
        ) {
          pluckString(str, 0.75);
        }
      }

      // Pluck horizontal monochord strings when player passes vertically across them
      for (const hStr of horizontalStrings) {
        if (
          ((prevY < hStr.y && player.y >= hStr.y) || (prevY > hStr.y && player.y <= hStr.y)) &&
          player.x >= hStr.x1 &&
          player.x <= hStr.x2
        ) {
          pluckHorizontalString(hStr, player.x, 0.8);
        }
      }

      // Wooden Marimba Platform collisions (one-way from above)
      if (player.vy > 0) {
        for (const plat of platforms) {
          const withinX = player.x + player.r * 0.65 >= plat.x && player.x - player.r * 0.65 <= plat.x + plat.w;
          const crossedTop = prevY + player.r <= plat.y + 14 && player.y + player.r >= plat.y;
          if (withinX && crossedTop) {
            player.y = plat.y - player.r;
            const boosted = jumpBuffer > 0 || keys.jump;
            player.vy = boosted ? -720 : -535;
            jumpBuffer = 0;
            player.squashX = 1.32;
            player.squashY = 0.72;
            player.hue = (player.hue + 35) % 360;

            strikePlatform(plat, boosted ? 1.15 : 0.85);
            if (gameMode === 'performance' && boosted) {
              score += 15 * combo;
            }
            break;
          }
        }
      }

      // Central Timpani Safety Bounce
      if (player.vy > 0 && player.y + player.r >= timpani.y - 6) {
        player.y = timpani.y - 6 - player.r;
        const boosted = jumpBuffer > 0 || keys.jump;
        player.vy = boosted ? -760 : -580;
        jumpBuffer = 0;
        player.squashX = 1.38;
        player.squashY = 0.68;
        timpani.dip = 16;
        timpani.glow = 1;
        sound.playTimpani();
        spawnRing(player.x, timpani.y, '#ffb703', 95);
      }

      // Squash & stretch recovery
      player.squashX += (1 - player.squashX) * 12 * dt;
      player.squashY += (1 - player.squashY) * 12 * dt;

      // Player ribbon trail
      player.trail.push({ x: player.x, y: player.y, r: player.r });
      if (player.trail.length > 14) player.trail.shift();

      // Performance Mode: Target Notes spawning & collection
      if (gameMode === 'performance') {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTargetNote();
          spawnTimer = Math.max(1.2, 2.5 - movement * 0.14);
        }

        for (let i = targetNotes.length - 1; i >= 0; i--) {
          const tn = targetNotes[i];
          tn.life -= dt / tn.maxLife;
          const bobY = tn.y + Math.sin(time * 3.5 + tn.bobPhase) * 6;

          const dist = Math.hypot(player.x - tn.x, player.y - bobY);
          if (dist <= player.r + tn.r + 8) {
            // Caught!
            const pts = 100 * combo;
            score += pts;
            combo = Math.min(16, combo + 1);
            maxCombo = Math.max(maxCombo, combo);
            notesCaught++;
            harmony = Math.min(100, harmony + 11);
            if (notesCaught % 8 === 0) {
              movement++;
              spawnFloatingText(VW / 2, 160, `MOVEMENT ${movement}!`, '#72efdd');
            }

            sound.playMarimba(tn.note.freq, 1.15);
            spawnRing(tn.x, bobY, tn.note.color, 120);
            spawnBurst(tn.x, bobY, tn.note.color, 16);
            spawnFloatingText(tn.x, bobY - 12, `+${pts}`, tn.note.color);
            screenShake = 4;
            targetNotes.splice(i, 1);
            updateHUD();
            continue;
          }

          if (tn.life <= 0) {
            // Missed note
            combo = 1;
            harmony = Math.max(0, harmony - 14);
            spawnFloatingText(tn.x, bobY, 'MISS', '#ff6b6b');
            targetNotes.splice(i, 1);
            updateHUD();
            if (harmony <= 0) {
              triggerGameOver();
              return;
            }
          }
        }

        // Gentle ambient harmony drain so you keep moving
        harmony = Math.max(0, harmony - dt * (1.2 + movement * 0.2));
        updateHUD();
        if (harmony <= 0) {
          triggerGameOver();
        }
      }
    }

    // =========================================================================
    // 7. RENDERING (Percussion Amphitheater + Strings + Wooden Platforms)
    // =========================================================================
    function drawAmphitheaterBackground() {
      // Deep twilight dome gradient
      const sky = ctx.createLinearGradient(0, 0, 0, VH);
      sky.addColorStop(0, '#120824');
      sky.addColorStop(0.5, '#251342');
      sky.addColorStop(1, '#1a0f26');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, VW, VH);

      // Sweeping amphitheater spotlight beams
      ctx.save();
      const beamAlpha = 0.07 + spotlightPulse * 0.09;
      const beamOrigins = [240, 640, 1040];
      beamOrigins.forEach((bx, idx) => {
        const sway = Math.sin(time * 0.6 + idx * 1.9) * 110;
        const grad = ctx.createLinearGradient(bx, 0, bx + sway, VH);
        const hue = (spotlightHue + idx * 65 + time * 12) % 360;
        grad.addColorStop(0, `hsla(${hue}, 90%, 68%, ${beamAlpha * 1.6})`);
        grad.addColorStop(1, `hsla(${hue}, 90%, 50%, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(bx - 22, 0);
        ctx.lineTo(bx + 22, 0);
        ctx.lineTo(bx + sway + 210, VH);
        ctx.lineTo(bx + sway - 210, VH);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();

      // Twinkling twilight stars in the upper amphitheater dome
      for (const s of twinkleStars) {
        const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.4 + s.phase));
        ctx.fillStyle = `rgba(255, 240, 200, ${tw})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiered Amphitheater Seating Arcs
      const cx = VW / 2;
      const cy = 780;
      const tiers = [
        { r: 670, stroke: 'rgba(130, 88, 165, 0.24)', w: 26 },
        { r: 600, stroke: 'rgba(155, 102, 145, 0.26)', w: 28 },
        { r: 530, stroke: 'rgba(182, 118, 128, 0.24)', w: 30 },
        { r: 460, stroke: 'rgba(205, 138, 112, 0.20)', w: 26 }
      ];
      tiers.forEach((t) => {
        ctx.beginPath();
        ctx.arc(cx, cy, t.r, Math.PI * 1.12, Math.PI * 1.88);
        ctx.strokeStyle = t.stroke;
        ctx.lineWidth = t.w;
        ctx.stroke();
      });

      // Colonnade Arches, Decorative Wing Chimes & Warm Lanterns
      const archCount = 9;
      for (let i = 0; i < archCount; i++) {
        const ax = 120 + i * 130;
        const ay = 112 + Math.abs(i - 4) * 14;

        // Stone pillar
        ctx.fillStyle = 'rgba(46, 28, 68, 0.72)';
        ctx.fillRect(ax - 12, ay, 24, 520);

        // Connecting curved archway between adjacent pillars
        if (i < archCount - 1) {
          const nextX = ax + 130;
          const nextY = 112 + Math.abs(i + 1 - 4) * 14;
          const midX = (ax + nextX) / 2;
          const midY = Math.min(ay, nextY) - 24;
          ctx.strokeStyle = 'rgba(195, 145, 120, 0.24)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(ax, ay + 10);
          ctx.quadraticCurveTo(midX, midY, nextX, nextY + 10);
          ctx.stroke();
        }

        // Glowing lantern sconce
        const flicker = 0.8 + Math.sin(time * 4 + i * 1.7) * 0.2;
        const lanternGrad = ctx.createRadialGradient(ax, ay + 12, 2, ax, ay + 12, 28);
        lanternGrad.addColorStop(0, `rgba(255, 224, 130, ${0.9 * flicker})`);
        lanternGrad.addColorStop(0.5, `rgba(255, 145, 77, ${0.35 * flicker})`);
        lanternGrad.addColorStop(1, 'rgba(255, 145, 77, 0)');
        ctx.fillStyle = lanternGrad;
        ctx.beginPath();
        ctx.arc(ax, ay + 12, 28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.arc(ax, ay + 12, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Decorative Hanging Brass Wing Chimes on Left & Right Amphitheater Edges
      [52, VW - 52].forEach((wx, side) => {
        for (let c = 0; c < 4; c++) {
          const cxPos = wx + (side === 0 ? c * 11 : -c * 11);
          const chimeLen = 70 + c * 22;
          const sway = Math.sin(time * 1.8 + c * 0.8 + side) * 2.5;
          ctx.strokeStyle = 'rgba(255, 215, 130, 0.42)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(cxPos, 170);
          ctx.lineTo(cxPos + sway, 170 + chimeLen);
          ctx.stroke();
        }
      });

      // Animated Stage Equalizer / Acoustic Resonance Bars along the lower rim
      const barCount = 28;
      for (let b = 0; b < barCount; b++) {
        const bx = 130 + b * 37;
        const waveH = 8 + (10 + spotlightPulse * 24) * (0.5 + 0.5 * Math.sin(time * 4.5 + b * 0.45));
        const hue = (spotlightHue + b * 12) % 360;
        ctx.fillStyle = `hsla(${hue}, 85%, 65%, 0.24)`;
        ctx.beginPath();
        ctx.roundRect(bx, VH - 28 - waveH, 8, waveH, 4);
        ctx.fill();
      }

      // Animated Musical Decorations (drifting glowing clefs & notes)
      for (const dec of musicalDecorations) {
        const dy = dec.baseY + Math.sin(time * 1.5 + dec.phase) * 14;
        const rot = Math.sin(time * 1.1 + dec.phase) * 0.14;
        ctx.save();
        ctx.translate(dec.x, dy);
        ctx.rotate(rot);
        ctx.shadowColor = dec.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = dec.color;
        ctx.globalAlpha = 0.36 + 0.18 * Math.sin(time * 2.2 + dec.phase);
        ctx.font = `700 ${dec.size}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dec.glyph, 0, 0);
        ctx.restore();
      }

      // Upper & Lower Monochord Frame Beams
      const beamGrad = ctx.createLinearGradient(0, 74, 0, 96);
      beamGrad.addColorStop(0, '#5e3219');
      beamGrad.addColorStop(0.5, '#8c4c27');
      beamGrad.addColorStop(1, '#3d1e0d');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.roundRect(110, 76, VW - 220, 18, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 206, 130, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Ambient floating dust motes
      for (const m of ambientMotes) {
        ctx.fillStyle = `rgba(255, 232, 185, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawMonochordStrings() {
      for (const str of strings) {
        const segs = 28;
        const len = str.bottomY - str.topY;

        // Tuning peg at top beam
        ctx.fillStyle = '#e9b85b';
        ctx.beginPath();
        ctx.arc(str.x, str.topY, 5, 0, Math.PI * 2);
        ctx.fill();

        // String standing wave path
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const y = str.topY + t * len;
          const env = Math.sin(t * Math.PI);
          const wave = Math.sin(time * 48 + str.phase + t * Math.PI * 2) * str.amp * env;
          const px = str.x + wave;
          if (i === 0) ctx.moveTo(px, y);
          else ctx.lineTo(px, y);
        }

        if (str.glow > 0.02) {
          ctx.shadowColor = str.note.color;
          ctx.shadowBlur = 18 * str.glow;
          ctx.strokeStyle = str.note.color;
          ctx.lineWidth = 2.5 + str.glow * 2;
        } else {
          ctx.strokeStyle = 'rgba(255, 224, 170, 0.32)';
          ctx.lineWidth = 1.6;
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawHorizontalMonochordStrings() {
      for (const hStr of horizontalStrings) {
        const len = hStr.x2 - hStr.x1;
        const segsPerSection = 32;

        // Draw each divided string section independently based on the movable bridge
        for (const sec of hStr.sections) {
          const secLenT = sec.endT - sec.startT;
          const freqScale = 0.5 / Math.max(0.15, secLenT);
          const waveSpeed = 52 * Math.min(2.2, Math.max(0.7, freqScale));

          const calcSecWaveY = (localT, mult = 1) => {
            const env = Math.sin(localT * Math.PI);
            const h1 = Math.sin(time * waveSpeed + hStr.phase + sec.id * 1.2) * Math.sin(localT * Math.PI);
            const h2 = 0.4 * Math.sin(time * waveSpeed * 1.5 + hStr.phase) * Math.sin(localT * Math.PI * 2);
            const h3 = 0.18 * Math.sin(time * waveSpeed * 2.0 + hStr.phase) * Math.sin(localT * Math.PI * 3);
            return hStr.y + (h1 + h2 + h3) * sec.amp * env * mult;
          };

          // Ghosted overtone vibration trails for this section
          if (sec.amp > 3) {
            [-0.75, 0.75].forEach((mult) => {
              ctx.save();
              ctx.beginPath();
              for (let i = 0; i <= segsPerSection; i++) {
                const localT = i / segsPerSection;
                const t = sec.startT + localT * secLenT;
                const px = hStr.x1 + t * len;
                const py = calcSecWaveY(localT, mult);
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.strokeStyle = sec.color;
              ctx.globalAlpha = Math.min(0.32, sec.amp * 0.015);
              ctx.lineWidth = 1.5;
              ctx.stroke();
              ctx.restore();
            });
          }

          // Main vibrating curve for this section
          ctx.save();
          ctx.beginPath();
          for (let i = 0; i <= segsPerSection; i++) {
            const localT = i / segsPerSection;
            const t = sec.startT + localT * secLenT;
            const px = hStr.x1 + t * len;
            const py = calcSecWaveY(localT, 1);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.shadowColor = sec.color;
          ctx.shadowBlur = 10 + 18 * sec.glow;
          ctx.strokeStyle = sec.glow > 0.2 ? sec.color : 'rgba(255, 224, 170, 0.65)';
          ctx.lineWidth = 2.4 + sec.glow * 1.8;
          ctx.stroke();
          ctx.restore();

          // Traveling harmonic vibration bead bounded within this section
          const localPulseT = Math.max(0, Math.min(1, (sec.pulseT - sec.startT) / secLenT));
          const pulseX = hStr.x1 + sec.pulseT * len;
          const pulseY = calcSecWaveY(localPulseT, 1);
          ctx.save();
          const beadGrad = ctx.createRadialGradient(pulseX, pulseY, 1, pulseX, pulseY, 11);
          beadGrad.addColorStop(0, '#ffffff');
          beadGrad.addColorStop(0.45, sec.color);
          beadGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = beadGrad;
          ctx.beginPath();
          ctx.arc(pulseX, pulseY, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Section length & frequency readout centered in each divided section
          const midX = hStr.x1 + (sec.startT + secLenT * 0.5) * len;
          const secPct = Math.round(secLenT * 100);
          const secHz = Math.round(getSectionFreq(hStr, sec));
          ctx.save();
          ctx.fillStyle = 'rgba(255, 240, 210, 0.72)';
          ctx.font = '700 9.5px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${sec.label}: ${secPct}% • ${secHz} Hz`, midX, hStr.y - 12);
          ctx.restore();
        }

        // Visible Left & Right Endpoints (Rosewood bridge + brass collar + tuning peg)
        [hStr.x1, hStr.x2].forEach((ex, sideIdx) => {
          ctx.save();
          // Wooden bridge anchor block
          ctx.fillStyle = '#6f341a';
          ctx.strokeStyle = '#e9b85b';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.roundRect(ex - 9, hStr.y - 13, 18, 26, 5);
          ctx.fill();
          ctx.stroke();

          // Glowing brass tuning peg endpoint
          ctx.shadowColor = hStr.note.color;
          ctx.shadowBlur = 10 * hStr.glow;
          ctx.fillStyle = '#ffd166';
          ctx.beginPath();
          ctx.arc(ex, hStr.y, 6, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#2a1205';
          ctx.beginPath();
          ctx.arc(ex, hStr.y, 2.2, 0, Math.PI * 2);
          ctx.fill();

          // Endpoint pitch label on left anchor
          if (sideIdx === 0) {
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255, 232, 185, 0.85)';
            ctx.font = '700 11px "Segoe UI", sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(hStr.note.name, ex - 15, hStr.y);
          }
          ctx.restore();
        });

        // Multiple Movable Bridges between the two endpoints
        for (const br of hStr.bridges) {
          const bx = hStr.x1 + br.t * len;
          const by = hStr.y;
          const isSelected = hStr.id === activeBridgeIdx && br.id === activeBridgeSubIdx;
          const isBlocked = br.blocked || br.blockedTimer > 0;
          ctx.save();
          ctx.shadowColor = isBlocked ? '#f43f5e' : isSelected ? '#ffd166' : hStr.note.color;
          ctx.shadowBlur = (isBlocked ? 20 : isSelected ? 14 : 8) + 14 * br.glow;

          // Carved rosewood & brass pyramidal bridge
          ctx.fillStyle = isBlocked ? '#7f1d1d' : isSelected ? '#a84b26' : '#8c3d20';
          ctx.strokeStyle = isBlocked ? '#fb7185' : isSelected ? '#ffffff' : br.glow > 0.1 ? hStr.note.color : '#ffd166';
          ctx.lineWidth = isBlocked || isSelected ? 2.4 : 1.8;
          ctx.beginPath();
          ctx.moveTo(bx, by - 14);
          ctx.lineTo(bx + 12, by + 13);
          ctx.lineTo(bx - 12, by + 13);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Bridge string saddle node
          ctx.fillStyle = '#ffe599';
          ctx.beginPath();
          ctx.arc(bx, by, 4, 0, Math.PI * 2);
          ctx.fill();

          // Live pitch & key control badge on each bridge
          ctx.shadowBlur = 0;
          ctx.fillStyle = isBlocked ? '#fda4af' : isSelected ? '#ffd166' : 'rgba(255, 235, 190, 0.92)';
          ctx.font = '700 10px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            isBlocked ? '✕ BLOCKED' : `#${br.numKey} • ${Math.round(getHorizontalStringFreq(hStr, br.id))} Hz`,
            bx,
            by - 21
          );
          ctx.fillStyle = isSelected ? '#ffe599' : 'rgba(215, 195, 240, 0.72)';
          ctx.font = '600 9.5px "Segoe UI", sans-serif';
          ctx.fillText(isSelected ? '← / → • Space' : `Key ${br.numKey}`, bx, by + 24);
          ctx.restore();
        }
      }
    }

    function drawMonochordNodes() {
      for (const node of monochordNodes) {
        const hStr = horizontalStrings[node.stringIdx];
        if (!hStr) continue;
        const nx = Math.round(hStr.x1 + node.t * (hStr.x2 - hStr.x1));
        const ny = hStr.y;
        const pct = Math.round(node.t * 100);
        const radius = 14 + node.pulse * 4;

        ctx.save();
        // Outer coloured charge aura
        const aura = ctx.createRadialGradient(nx, ny, 4, nx, ny, radius + 16);
        aura.addColorStop(0, node.glowColor);
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(nx, ny, radius + 16, 0, Math.PI * 2);
        ctx.fill();

        // Rotating dashed electric field ring
        ctx.save();
        ctx.translate(nx, ny);
        ctx.rotate(time * (node.id === 'pos' ? 1.4 : -1.4));
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = node.color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Solid coloured node orb
        ctx.shadowColor = node.color;
        ctx.shadowBlur = 14 + node.pulse * 12;
        ctx.fillStyle = node.color;
        ctx.beginPath();
        ctx.arc(nx, ny, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#fff7e6';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Charge identity symbol inside the node (+Q / -Q)
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0f081a';
        ctx.font = '900 12px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.charge, nx, ny + 0.5);

        // Clear position & charge identity badge below the node
        const badgeW = 136;
        const badgeH = 20;
        const badgeY = ny + radius + 10;
        ctx.fillStyle = 'rgba(16, 9, 28, 0.88)';
        ctx.strokeStyle = node.color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(nx - badgeW / 2, badgeY, badgeW, badgeH, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff6e8';
        ctx.font = '700 10.5px "Segoe UI", sans-serif';
        ctx.fillText(`${node.charge} • x:${nx} (${pct}%)`, nx, badgeY + badgeH / 2 + 0.5);
        ctx.restore();
      }
    }

    function drawWoodenPlatforms() {
      for (const plat of platforms) {
        const cx = plat.x + plat.w / 2;

        // Metallic brass resonator tubes underneath the wooden bar
        const tubeW = 18;
        const tubeOffsets = [-plat.w * 0.24, plat.w * 0.24];
        tubeOffsets.forEach((ox) => {
          const tx = cx + ox - tubeW / 2;
          const ty = plat.y + plat.h - 2;
          const tGrad = ctx.createLinearGradient(tx, ty, tx + tubeW, ty);
          tGrad.addColorStop(0, '#5a4322');
          tGrad.addColorStop(0.45, '#e8c476');
          tGrad.addColorStop(1, '#4a3518');
          ctx.fillStyle = tGrad;
          ctx.beginPath();
          ctx.roundRect(tx, ty, tubeW, plat.resonatorLen, [0, 0, 9, 9]);
          ctx.fill();
        });

        // Persistent ambient harmonic glow + amplified strike glow
        const ambientGlow = 0.24 + 0.12 * Math.sin(time * 2.8 + plat.id * 0.8);
        const totalGlow = Math.max(ambientGlow, plat.glow);
        ctx.save();
        ctx.shadowColor = plat.note.color;
        ctx.shadowBlur = 14 + 22 * totalGlow;
        ctx.fillStyle = plat.note.color;
        ctx.globalAlpha = 0.14 + 0.32 * totalGlow;
        ctx.beginPath();
        ctx.roundRect(plat.x - 4, plat.y - 4, plat.w + 8, plat.h + 8, 10);
        ctx.fill();
        ctx.restore();

        // Rosewood / Padauk Wooden Marimba Bar
        const woodGrad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
        woodGrad.addColorStop(0, '#b55d35');
        woodGrad.addColorStop(0.35, '#8c3d20');
        woodGrad.addColorStop(1, '#4f1e0f');

        ctx.fillStyle = woodGrad;
        ctx.beginPath();
        ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 7);
        ctx.fill();

        // Wood grain lines
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 195, 145, 0.16)';
        ctx.lineWidth = 1.2;
        for (let g = 1; g <= 3; g++) {
          const gy = plat.y + g * (plat.h / 4);
          ctx.beginPath();
          ctx.moveTo(plat.x + 8, gy);
          ctx.bezierCurveTo(
            plat.x + plat.w * 0.33,
            gy - 2,
            plat.x + plat.w * 0.66,
            gy + 2,
            plat.x + plat.w - 8,
            gy
          );
          ctx.stroke();
        }
        ctx.restore();

        // Colored accent strip & bevel border
        ctx.strokeStyle = plat.glow > 0.1 ? plat.note.color : 'rgba(255, 210, 150, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(plat.x, plat.y, plat.w, plat.h, 7);
        ctx.stroke();

        // Brass mounting pins
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(plat.x + 14, plat.y + plat.h / 2, 3, 0, Math.PI * 2);
        ctx.arc(plat.x + plat.w - 14, plat.y + plat.h / 2, 3, 0, Math.PI * 2);
        ctx.fill();

        // Note label
        ctx.fillStyle = 'rgba(255, 240, 215, 0.9)';
        ctx.font = '700 12px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(plat.note.name, cx, plat.y + plat.h / 2 + 0.5);
      }
    }

    function drawTimpaniFloor() {
      const y = timpani.y + timpani.dip;
      // Copper kettle body
      const bodyGrad = ctx.createLinearGradient(0, y, 0, VH);
      bodyGrad.addColorStop(0, '#9c5221');
      bodyGrad.addColorStop(1, '#2b1306');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(timpani.x, y + 18, timpani.rx, 46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Drumhead membrane
      const headGrad = ctx.createRadialGradient(timpani.x, y, 30, timpani.x, y, timpani.rx);
      headGrad.addColorStop(0, '#f5e1c0');
      headGrad.addColorStop(0.75, '#d6b07c');
      headGrad.addColorStop(1, '#9e7442');
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.ellipse(timpani.x, y, timpani.rx, timpani.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = timpani.glow > 0.05 ? '#ffd166' : '#e0a958';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    function drawTargetNotes() {
      for (const tn of targetNotes) {
        const bobY = tn.y + Math.sin(time * 3.5 + tn.bobPhase) * 6;

        // Countdown ring
        ctx.save();
        ctx.beginPath();
        ctx.arc(tn.x, bobY, tn.r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * tn.life);
        ctx.strokeStyle = tn.note.color;
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Glowing orb
        const grad = ctx.createRadialGradient(tn.x - 4, bobY - 4, 2, tn.x, bobY, tn.r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, tn.note.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(tn.x, bobY, tn.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#140b24';
        ctx.font = '800 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', tn.x, bobY + 1);
        ctx.restore();
      }
    }

    function drawPlayer() {
      // Ribbon trail
      for (let i = 0; i < player.trail.length; i++) {
        const t = player.trail[i];
        const ratio = (i + 1) / player.trail.length;
        ctx.fillStyle = `hsla(${(player.hue + i * 8) % 360}, 95%, 68%, ${ratio * 0.35})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r * ratio * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mallet Spirit
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.scale(player.squashX, player.squashY);

      // Outer glow
      ctx.shadowColor = `hsl(${player.hue}, 95%, 65%)`;
      ctx.shadowBlur = 22;

      const orbGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, player.r);
      orbGrad.addColorStop(0, '#ffffff');
      orbGrad.addColorStop(0.55, `hsl(${player.hue}, 95%, 65%)`);
      orbGrad.addColorStop(1, `hsl(${(player.hue + 40) % 360}, 85%, 45%)`);

      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(0, 0, player.r, 0, Math.PI * 2);
      ctx.fill();

      // Expressive eyes
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#1a0c2e';
      const lookX = Math.max(-3, Math.min(3, player.vx * 0.01));
      ctx.beginPath();
      ctx.arc(-5 + lookX, -2, 2.5, 0, Math.PI * 2);
      ctx.arc(5 + lookX, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawFX() {
      for (const rg of rings) {
        ctx.save();
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = Math.max(0, rg.alpha);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        if (p.symbol) {
          ctx.font = `700 ${Math.round(p.size + 4)}px "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.symbol, p.x, p.y);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const ft of floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life);
        ctx.fillStyle = ft.color;
        ctx.font = '800 18px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    function drawRatioCalculatorPanel() {
      const hStr = horizontalStrings[ratioChallenge.stringIdx];
      const target = TARGET_RATIOS[ratioChallenge.targetIdx];
      const calc = calculateStringRatio(hStr);
      const check = checkRequiredRatio(hStr, target);

      const pw = 490;
      const ph = 54;
      const px = VW / 2 - pw / 2;
      const py = 58;

      ctx.save();
      ctx.fillStyle = 'rgba(16, 9, 30, 0.84)';
      ctx.strokeStyle = check.isExact ? '#38d399' : 'rgba(255, 206, 122, 0.45)';
      ctx.lineWidth = check.isExact ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 14);
      ctx.fill();
      ctx.stroke();

      const stringNames = ['MIDDLE STRING (#1/#2)', 'LOWER STRING (#3/#4)', 'TOP STRING (#5/#6)'];
      const stringName = stringNames[ratioChallenge.stringIdx] || 'STRING';
      const introPrefix = target.introTitle ? `${target.introTitle} • ` : '';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      // Row 1: Target & String Info
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 12px "Segoe UI", sans-serif';
      ctx.fillText(`${introPrefix}TARGET: ${target.name} (${target.interval})`, px + 14, py + 18);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#cbbcd9';
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.fillText(stringName, px + pw - 14, py + 18);

      // Row 2: Live Mathematical Calculation & Verification Status
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8f1e5';
      ctx.font = '700 11.5px "Segoe UI", sans-serif';
      const curStr = target.parts
        ? `L:M:R = ${Math.round(hStr.sections[0].endT * 100)}% : ${Math.round((hStr.sections[1].endT - hStr.sections[1].startT) * 100)}% : ${Math.round((1 - hStr.sections[2].startT) * 100)}%`
        : `L:R = ${calc.decimalRatio.toFixed(2)}:1 (≈ ${calc.approxA}:${calc.approxB}) • ${Math.round(calc.leftLen * 100)}% / ${Math.round(calc.rightLen * 100)}%`;
      ctx.fillText(curStr, px + 14, py + 38);

      ctx.textAlign = 'right';
      if (check.isExact) {
        ctx.fillStyle = '#38d399';
        ctx.font = '800 12px "Segoe UI", sans-serif';
        ctx.fillText('✓ EXACT MATCH!', px + pw - 14, py + 38);
      } else {
        const hint = check.isThreePart ? check.direction : check.direction === 'right' ? 'Slide →' : '← Slide';
        ctx.fillStyle = '#ffcf5c';
        ctx.font = '700 11.5px "Segoe UI", sans-serif';
        ctx.fillText(`${check.accuracy}% • ${hint}`, px + pw - 14, py + 38);
      }
      ctx.restore();

      // Pre-challenge Target Ratio Intro Banner
      if (ratioChallenge.introBannerTimer > 0) {
        const alpha = Math.min(1, ratioChallenge.introBannerTimer * 1.4);
        const bw = 440;
        const bh = 74;
        const bx = VW / 2 - bw / 2;
        const by = 122;
        let splitDesc = '';
        if (target.parts) {
          const sum = target.parts.reduce((acc, v) => acc + v, 0);
          splitDesc = target.parts.map((p) => `${Math.round((p / sum) * 100)}%`).join(' : ');
        } else {
          const leftPct = Math.round((target.a / (target.a + target.b)) * 100);
          splitDesc = `${leftPct}% : ${100 - leftPct}%`;
        }

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(22, 12, 42, 0.92)';
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 16);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd166';
        ctx.font = '800 12px "Segoe UI", sans-serif';
        ctx.fillText(
          target.introTitle || `CHALLENGE #${ratioChallenge.completedCount + 1}`,
          VW / 2,
          by + 20
        );

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 20px "Segoe UI", sans-serif';
        ctx.fillText(`TARGET RATIO  ${target.name}  (${target.interval})`, VW / 2, by + 43);

        ctx.fillStyle = '#cbbcd9';
        ctx.font = '600 11.5px "Segoe UI", sans-serif';
        ctx.fillText(
          `Divide ${stringNames[ratioChallenge.stringIdx]} into ${splitDesc} using ← / →`,
          VW / 2,
          by + 61
        );
        ctx.restore();
      }
    }

    function drawAcousticDampeners() {
      for (const d of acousticDampeners) {
        ctx.save();
        const isInactive = !d.isActive || d.stunTimer > 0;
        ctx.globalAlpha = d.stunTimer > 0 ? 0.38 : d.isActive ? 0.94 : 0.38;

          // Off-beat activation/deactivation countdown arc
          const maxDur = d.isActive ? d.activeDuration : d.inactiveDuration;
          const pct = Math.max(0, Math.min(1, d.cycleTimer / maxDur));
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
          ctx.strokeStyle = d.isActive ? '#fb7185' : '#64748b';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Interference shockwave ring when active & muffling a string or bridge
          if (d.interfering && !isInactive) {
            const pulseR = d.r + 10 + Math.sin(time * 16) * 4;
            ctx.strokeStyle = '#f43f5e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(d.x, d.y, pulseR, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Felt-muffler acoustic pod body
          ctx.shadowColor = d.interfering && !isInactive ? '#f43f5e' : d.isActive ? '#8b5cf6' : '#475569';
          ctx.shadowBlur = d.interfering ? 18 : d.isActive ? 10 : 4;
          const grad = ctx.createRadialGradient(d.x - 4, d.y - 4, 2, d.x, d.y, d.r);
          grad.addColorStop(0, d.isActive ? '#4c3a6e' : '#334155');
          grad.addColorStop(0.7, '#221538');
          grad.addColorStop(1, '#120a20');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = d.interfering ? '#fb7185' : d.isActive ? '#a78bfa' : '#64748b';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Mute / rest icon
          ctx.shadowBlur = 0;
          ctx.fillStyle = d.interfering ? '#fda4af' : d.isActive ? '#ddd6fe' : '#94a3b8';
          ctx.font = '700 13px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(d.stunTimer > 0 ? '✕' : d.isActive ? '🔇' : 'REST', d.x, d.y + 0.5);

            if (d.interfering && !isInactive) {
              ctx.fillStyle = '#fda4af';
              ctx.font = '800 9.5px "Segoe UI", sans-serif';
              ctx.fillText('DAMPENING', d.x, d.y - d.r - 10);
            }
            ctx.restore();
          }
        }

        function render() {
          ctx.save();
          ctx.fillStyle = '#0d0816';
          ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

          const sx = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
          const sy = screenShake > 0 ? (Math.random() - 0.5) * screenShake : 0;
          ctx.translate(offsetX + sx, offsetY + sy);
          ctx.scale(scale, scale);

          // Clip to virtual 1280x720 amphitheater stage
          ctx.beginPath();
          ctx.rect(0, 0, VW, VH);
          ctx.clip();

          drawAmphitheaterBackground();
          drawMonochordStrings();
          drawHorizontalMonochordStrings();
          drawMonochordNodes();
          drawTimpaniFloor();
          drawWoodenPlatforms();
          if (gameState === 'playing') {
            drawTargetNotes();
            drawAcousticDampeners();
            drawPlayer();
            drawRatioCalculatorPanel();
          }
          drawFX();

          ctx.restore();
        }

        // =========================================================================
        // 8. MAIN RAF LOOP
        // =========================================================================
        let lastTime = performance.now();
        function loop(now) {
          const dt = Math.min(0.05, (now - lastTime) / 1000);
          lastTime = now;
          update(dt);
          render();
          requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
      }) ();
