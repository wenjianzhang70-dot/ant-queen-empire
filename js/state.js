// 《蚁后帝国》V12 虫王育将 · 万象掘进 · 四系分支：自主多将孕育 · 18+高随机挖土奇遇 · 四系20节点分支树
import { EDITION_CFG, isDemoEdition } from './edition.js';
export const GRID_COLS = 20;
export const GRID_ROWS = 11;
export const CHUNK_SIZE = 16;
export const QUEEN_R = 5;
export const QUEEN_C = 9;
export const TILE_SZ = 32;
const SAVE_KEY = 'ant_queen_empire_v9_save';
const META_KEY = 'ant_queen_empire_meta_v9';
const AUDIO_KEY = 'ant_queen_empire_audio_v5';

// 确定性二维哈希与平滑地质噪声（保证无限平面世界可复现、生态圈边界自然蜿蜒）
export function hash2D(seed, x, y) {
  let h = (seed | 0) ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(seed, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = hash2D(seed, xi, yi);
  const n10 = hash2D(seed, xi + 1, yi);
  const n01 = hash2D(seed, xi, yi + 1);
  const n11 = hash2D(seed, xi + 1, yi + 1);
  return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
}

export function chunkCoord(v) { return Math.floor(v / CHUNK_SIZE); }
export function localCoord(v) { return ((v % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE; }

// 6 阶环形递增地下生态区域（向东南西北任意方向无限外扩，越远越难、越富饶、场景越宏大！）
export const ZONE_TIERS = [
  {
    tier: 0, id: 'topsoil', name: '皇家表土圈', short: '1环·表土', icon: '🌱',
    maxDist: 9.8, color: '#c79b6b', soilTint: null, fogTint: '#14101f',
    digSec: 6.0, fungusCost: 4, minWorkers: 1, clay: 3, amberCh: 0.0, amberBonus: 0, guardScale: 1.0
  },
  {
    tier: 1, id: 'redclay', name: '盘根红泥圈', short: '2环·红泥', icon: '🪵',
    maxDist: 17.5, color: '#e88b5a', soilTint: 'rgba(176, 68, 34, 0.25)', fogTint: '#1b111c',
    digSec: 10.5, fungusCost: 6, minWorkers: 4, clay: 5, amberCh: 0.24, amberBonus: 0, guardScale: 1.25
  },
  {
    tier: 2, id: 'limestone', name: '灰岩墓穴圈', short: '3环·灰岩', icon: '🪦',
    maxDist: 28.5, color: '#8cb2d6', soilTint: 'rgba(72, 108, 148, 0.28)', fogTint: '#111624',
    digSec: 16.5, fungusCost: 9, minWorkers: 6, clay: 7, amberCh: 0.45, amberBonus: 0, guardScale: 1.65
  },
  {
    tier: 3, id: 'basalt', name: '玄武晶洞圈', short: '4环·玄武', icon: '💎',
    maxDist: 42.5, color: '#b78cff', soilTint: 'rgba(104, 54, 176, 0.30)', fogTint: '#160f26',
    digSec: 25.0, fungusCost: 12, minWorkers: 8, clay: 10, amberCh: 0.68, amberBonus: 0, guardScale: 2.15
  },
  {
    tier: 4, id: 'glowruin', name: '荧光古都圈', short: '5环·古都', icon: '🏛️',
    maxDist: 58.5, color: '#58e8c8', soilTint: 'rgba(26, 136, 130, 0.28)', fogTint: '#0d1b22',
    digSec: 35.0, fungusCost: 16, minWorkers: 10, clay: 13, amberCh: 0.88, amberBonus: 1, guardScale: 2.75
  },
  {
    tier: 5, id: 'abyss', name: '无尽深渊遗朝', short: '深渊遗朝', icon: '🔥',
    maxDist: Infinity, color: '#ff8a4c', soilTint: 'rgba(182, 56, 20, 0.32)', fogTint: '#1f0f16',
    digSec: 44.0, fungusCost: 20, minWorkers: 11, clay: 16, amberCh: 1.0, amberBonus: 1, guardScale: 3.3
  }
];

export function getZoneInfo(r, c, seed = 1337) {
  const rawDist = Math.hypot(c - 9.5, r - 5);
  const n = smoothNoise2D(seed ^ 0x51a7, r * 0.13, c * 0.13);
  const effDist = rawDist + (n - 0.5) * 4.2;
  for (let i = 0; i < 5; i++) {
    if (effDist < ZONE_TIERS[i].maxDist) {
      return { ...ZONE_TIERS[i], rawDist, effDist, abyssRank: 0 };
    }
  }
  const base = ZONE_TIERS[5];
  const abyssRank = 1 + Math.floor((effDist - 58.5) / 18);
  return {
    ...base,
    name: `无尽深渊遗朝 · 第${abyssRank}阶`,
    short: `深渊${abyssRank}阶`,
    rawDist, effDist, abyssRank,
    digSec: +(base.digSec + abyssRank * 10).toFixed(1),
    fungusCost: base.fungusCost + abyssRank * 4,
    minWorkers: base.minWorkers + Math.min(8, abyssRank * 2),
    clay: base.clay + abyssRank * 3,
    amberBonus: 1 + Math.floor(abyssRank / 2),
    guardScale: +(base.guardScale + abyssRank * 0.85).toFixed(2)
  };
}

// 6 类大型多格地下场景奇观（墓穴 / 失落蚁朝 / 幽光菌林 / 琥珀晶洞 / 异族地下暗哨 / 远古虫神祭坛）
export const POI_TYPES = {
  mushroom_grove: {
    kind: 'mushroom_grove', name: '幽光地下菌林', icon: '🍄', color: '#6be0c8',
    w: 3, h: 3, minTier: 1, floorCol: '#1b3530', borderCol: '#48b89e',
    desc: '隐蔽在地底溶洞中的发光巨菇生态区，湿润空气与天然水脉滋养出丰沛菌丝！',
    choices: [
      { label: '🌿 大丰收采摘巨菇', sub: '零风险立刻获得巨量菌粮 + 琥珀蜜露，保留天然水脉建分基地！' },
      { label: '🧬 萃取荧光孢子精华', sub: '获得进化点 + 菌粮 + 蚁后饱食与激素全面滋养！' }
    ]
  },
  beetle_tomb: {
    kind: 'beetle_tomb', name: '远古甲虫墓穴', icon: '🪦', color: '#9ab8d6',
    w: 4, h: 4, minTier: 1, floorCol: '#242b38', borderCol: '#7e9ec0',
    desc: '由巨大青石砌成的古代甲虫陵寝，石棺中封存着历代重甲巨虫的骨髓与陪葬琥珀！',
    choices: [
      { label: '⛏️ 撬开石棺夺取陪葬重宝', sub: '高回报：获独角仙髓 + 琥珀 + 粘土（高环必出遗物三选一），但会惊醒守墓甲虫！' },
      { label: '🙏 恭敬祭拜并拓印石碑', sub: '零风险：稳拿进化点 + 琥珀蜜露 + 全军生命微增！' }
    ]
  },
  lost_dynasty: {
    kind: 'lost_dynasty', name: '失落蚁朝遗迹', icon: '🏛️', color: '#ffd257',
    w: 5, h: 4, minTier: 1, floorCol: '#2e2520', borderCol: '#d9a45b',
    desc: '被漫长地质年代掩埋的前代蚁族古王朝大殿！断柱间仍残留着王室铭文与皇家密藏。',
    choices: [
      { label: '📜 破译前朝王室秘典', sub: '获得丰厚进化点并直接触发【远古遗物三选一】！' },
      { label: '👑 发掘古朝皇陵密藏', sub: '缴获大量琥珀 + 精锐紫卵（深层额外得皇家金卵！），可能惊动古朝守卫！' }
    ]
  },
  amber_cavern: {
    kind: 'amber_cavern', name: '琥珀晶洞密室', icon: '💎', color: '#ffca57',
    w: 4, h: 4, minTier: 2, floorCol: '#312316', borderCol: '#f2b640',
    desc: '整座地下岩窟挂满千年凝固的璀璨琥珀母晶，但阴暗缝隙里隐约传出毒蛛窸窣声。',
    choices: [
      { label: '💎 强行凿取核心母晶', sub: '暴富：琥珀 +3~6、粘土与蜜露大丰收，但会引来晶洞毒蛛反扑！' },
      { label: '🍯 温和引流外围树胶', sub: '安全采集：无战斗稳获琥珀 +2、菌粮 +16！' }
    ]
  },
  rival_outpost: {
    kind: 'rival_outpost', name: '异族地下暗哨', icon: '⚔️', color: '#ff7878',
    w: 4, h: 4, minTier: 1, floorCol: '#2d1a22', borderCol: '#d44b5a',
    desc: '另一支地下异族蚁朝构筑的秘密掘进哨堡，内藏满载军粮、毒囊与高阶卵的补给库！',
    choices: [
      { label: '🔥 正面强袭洗劫补给库', sub: '触发该环难度的异族守军交锋，同时掠夺紫卵 + 火蚁酸囊 + 进化点 + 菌粮！' },
      { label: '🕵️ 潜行窃取军情后撤离', sub: '零伤亡顺走蓝卵×2、粘土，并延缓下次敌军袭巢 +75 秒！' }
    ]
  },
  insect_altar: {
    kind: 'insect_altar', name: '远古虫神祭坛', icon: '🔮', color: '#dab8ff',
    w: 5, h: 5, minTier: 2, floorCol: '#231736', borderCol: '#b680ff',
    desc: '深埋岩层之下的上古符文巨坛，空气中涌动着足以催化蚁群基因跃迁的古老微光！',
    choices: [
      { label: '✨ 献祭 16 菌粮祈求神赐', sub: '消耗 16 菌粮：触发【远古遗物三选一】并获皇家王浆×1！' },
      { label: '⚔️ 唤醒祭坛守卫接受试炼', sub: '召唤高阶石像/重甲守卫，立获皇家金卵×1 + 进化点 +2 + 琥珀 +3！' }
    ]
  }
};

const BGM_PATTERNS = {
  nest: {
    stepMs: 280,
    mel:  [293.7, 0, 349.2, 440, 0, 392, 349.2, 329.6, 293.7, 0, 440, 523.3, 0, 440, 392, 349.2],
    bass: [146.8, 0, 0, 0, 174.6, 0, 0, 0, 130.8, 0, 0, 0, 164.8, 0, 0, 0]
  },
  map: {
    stepMs: 240,
    mel:  [329.6, 392, 493.9, 587.3, 493.9, 392, 440, 0, 349.2, 440, 523.3, 659.3, 523.3, 440, 392, 0],
    bass: [164.8, 0, 196, 0, 146.8, 0, 196, 0, 174.6, 0, 220, 0, 196, 0, 164.8, 0]
  },
  battle: {
    stepMs: 185,
    mel:  [329.6, 329.6, 392, 440, 493.9, 0, 440, 392, 329.6, 293.7, 329.6, 392, 440, 0, 493.9, 587.3],
    bass: [164.8, 0, 164.8, 0, 196, 0, 196, 0, 146.8, 0, 146.8, 0, 164.8, 0, 196, 0]
  },
  boss: {
    stepMs: 155,
    mel:  [293.7, 311.1, 293.7, 440, 415.3, 392, 349.2, 329.6, 293.7, 440, 523.3, 587.3, 554.4, 523.3, 440, 392],
    bass: [110, 110, 0, 146.8, 138.6, 0, 130.8, 123.5, 110, 110, 0, 164.8, 155.6, 0, 146.8, 130.8]
  }
};

class RetroSFX {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.warmFilter = null;
    this._noiseBuf = null;
    this._lastHoverAt = 0;
    this.muted = false;
    this.bgmEnabled = true;
    this.volume = 0.55;
    this.bgmMode = 'nest';
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._unlocked = false;
    this._loadAudioPrefs();
  }
  _loadAudioPrefs() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(AUDIO_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.muted === 'boolean') this.muted = d.muted;
      if (typeof d.bgmEnabled === 'boolean') this.bgmEnabled = d.bgmEnabled;
      if (typeof d.volume === 'number' && !Number.isNaN(d.volume)) this.volume = Math.max(0, Math.min(1, d.volume));
    } catch {}
  }
  _saveAudioPrefs() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(AUDIO_KEY, JSON.stringify({ muted: this.muted, bgmEnabled: this.bgmEnabled, volume: this.volume }));
    } catch {}
  }
  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      // 温暖低通滤波 + 轻量压缩器：高密度团战打击永不破音、音色更润泽！
      this.warmFilter = this.ctx.createBiquadFilter();
      this.warmFilter.type = 'lowpass';
      this.warmFilter.frequency.value = 5200;
      this.warmFilter.Q.value = 0.6;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;
      this.masterGain.connect(this.warmFilter);
      this.warmFilter.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      // 预烘 0.55s 可复用白噪缓冲（零运行时分配，专供裂土/重击/酸液滋响/破茧质感）
      const sr = this.ctx.sampleRate || 44100;
      const len = Math.floor(sr * 0.55);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.85 * b0 + w * 0.15;
        b1 = 0.55 * b1 + w * 0.45;
        data[i] = (w * 0.55 + b1 * 0.3 + b0 * 0.15);
      }
      this._noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  ensure() {
    if (this.muted || this.volume <= 0.001) return null;
    return this._ensureCtx();
  }
  unlock() {
    this._unlocked = true;
    this._ensureCtx();
    if (this.bgmEnabled && !this._bgmTimer) this._startBgmLoop();
  }
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
    this._saveAudioPrefs();
  }
  toggleMute() {
    this.muted = !this.muted;
    this._saveAudioPrefs();
    return this.muted;
  }
  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled && this._unlocked) this._startBgmLoop();
    else this._stopBgmLoop();
    this._saveAudioPrefs();
    return this.bgmEnabled;
  }
  setBgmMode(modeName) {
    const next = BGM_PATTERNS[modeName] ? modeName : 'nest';
    if (this.bgmMode === next) return;
    this.bgmMode = next;
    this._bgmStep = 0;
    if (this.bgmEnabled && this._unlocked) this._startBgmLoop();
  }
  _stopBgmLoop() {
    if (this._bgmTimer) { clearInterval(this._bgmTimer); this._bgmTimer = null; }
  }
  _startBgmLoop() {
    this._stopBgmLoop();
    if (typeof window === 'undefined' || !this.bgmEnabled) return;
    const pat = BGM_PATTERNS[this.bgmMode] || BGM_PATTERNS.nest;
    this._bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || this.volume <= 0.001) return;
      const c = this._ensureCtx();
      if (!c || c.state !== 'running') return;
      const idx = this._bgmStep % pat.mel.length;
      this._bgmStep++;
      const mf = pat.mel[idx], bf = pat.bass[idx];
      if (mf > 0) this._rawNote(c, mf, pat.stepMs / 1000 * 0.78, this.bgmMode === 'boss' ? 'sawtooth' : 'triangle', 0.028);
      if (bf > 0) this._rawNote(c, bf, pat.stepMs / 1000 * 0.92, 'sine', 0.036);
    }, pat.stepMs);
  }
  _rawNote(c, freq, dur, type, vol) {
    try {
      const t0 = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(this.masterGain || c.destination);
      o.start(t0); o.stop(t0 + dur + 0.01);
    } catch {}
  }
  _schedTone(freq, dur = 0.08, type = 'triangle', vol = 0.07, slide = 0, delaySec = 0, jitter = 0.04) {
    const c = this.ensure();
    if (!c) return;
    try {
      const t0 = c.currentTime + Math.max(0, delaySec);
      const jf = jitter ? freq * (1 + (Math.random() - 0.5) * 2 * jitter) : freq;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(30, jf), t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(32, jf + slide), t0 + dur);
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.006, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(this.masterGain || c.destination);
      o.start(t0); o.stop(t0 + dur + 0.012);
    } catch {}
  }
  _schedNoise(dur = 0.07, filterFreq = 1200, q = 1.2, vol = 0.06, delaySec = 0, filterType = 'bandpass') {
    const c = this.ensure();
    if (!c || !this._noiseBuf) return;
    try {
      const t0 = c.currentTime + Math.max(0, delaySec);
      const src = c.createBufferSource();
      src.buffer = this._noiseBuf;
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterFreq * (0.9 + Math.random() * 0.2), t0);
      flt.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      src.connect(flt); flt.connect(g); g.connect(this.masterGain || c.destination);
      const off = Math.random() * Math.max(0.02, this._noiseBuf.duration - dur - 0.02);
      src.start(t0, off, dur + 0.01);
    } catch {}
  }
  tone(freq, dur = 0.08, type = 'square', vol = 0.07, slide = 0) {
    this._schedTone(freq, dur, type, vol, slide, 0, 0.03);
  }
  hover() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastHoverAt < 50) return;
    this._lastHoverAt = now;
    this._schedTone(760, 0.024, 'sine', 0.016, 120, 0, 0.05);
  }
  panelOpen() {
    this._schedTone(340, 0.065, 'sine', 0.035, 190, 0, 0.02);
    this._schedNoise(0.05, 1800, 1.4, 0.014, 0, 'bandpass');
  }
  panelClose() {
    this._schedTone(460, 0.055, 'sine', 0.028, -160, 0, 0.02);
  }
  coin(step = 0) {
    const scale = [659, 740, 880, 988, 1175, 1319];
    const f = scale[Math.min(scale.length - 1, Math.max(0, step | 0))];
    this._schedTone(f, 0.075, 'sine', 0.052, 160, 0, 0.015);
    this._schedTone(f * 1.5, 0.06, 'triangle', 0.028, 90, 0.022, 0.01);
  }
  skillReady() {
    this._schedTone(784, 0.07, 'sine', 0.042, 0, 0, 0);
    this._schedTone(1175, 0.11, 'triangle', 0.048, 40, 0.055, 0);
  }
  dig() {
    this._schedNoise(0.065, 820, 1.6, 0.085, 0, 'bandpass');
    this._schedTone(158, 0.065, 'triangle', 0.085, -72, 0, 0.07);
  }
  digDone() {
    this._schedNoise(0.09, 1150, 1.1, 0.09, 0, 'bandpass');
    this._schedTone(190, 0.08, 'triangle', 0.085, -80, 0, 0.05);
    this._schedTone(587, 0.09, 'sine', 0.055, 190, 0.035, 0.02);
  }
  click() {
    this._schedTone(560, 0.032, 'triangle', 0.042, 115, 0, 0.04);
  }
  block() {
    this._schedTone(132, 0.085, 'triangle', 0.075, -52, 0, 0.03);
    this._schedNoise(0.045, 360, 2.0, 0.045, 0, 'lowpass');
  }
  pop() {
    this._schedTone(420, 0.085, 'sine', 0.075, 290, 0, 0.04);
  }
  build() {
    this._schedNoise(0.055, 650, 1.4, 0.07, 0, 'bandpass');
    this._schedTone(148, 0.09, 'triangle', 0.095, -68, 0, 0.03);
    this._schedTone(523, 0.11, 'sine', 0.07, 130, 0.055, 0.02);
  }
  buildDone() {
    this._schedTone(392, 0.10, 'triangle', 0.07, 0, 0, 0);
    this._schedTone(523, 0.11, 'triangle', 0.072, 0, 0.06, 0);
    this._schedTone(659, 0.16, 'sine', 0.08, 60, 0.12, 0);
  }
  feed() {
    this._schedTone(350, 0.07, 'sine', 0.072, 195, 0, 0.04);
    this._schedTone(540, 0.095, 'sine', 0.075, 225, 0.065, 0.03);
  }
  hatch() {
    this._schedNoise(0.06, 2400, 1.6, 0.055, 0, 'highpass');
    [440, 554, 659, 880].forEach((f, i) => this._schedTone(f, 0.115, 'triangle', 0.068, 40, i * 0.05, 0.01));
  }
  levelup() {
    [330, 440, 554, 659, 880].forEach((f, i) => this._schedTone(f, 0.16, 'triangle', 0.072, 35, i * 0.065, 0));
  }
  dash() {
    this._schedNoise(0.11, 1400, 0.9, 0.075, 0, 'bandpass');
    this._schedTone(210, 0.09, 'triangle', 0.085, 160, 0, 0.04);
  }
  hit(streak = 0) {
    const pitchBoost = 1 + Math.min(8, Math.max(0, streak)) * 0.045;
    this._schedNoise(0.045, 950 * pitchBoost, 1.3, 0.075, 0, 'bandpass');
    this._schedTone(145 * pitchBoost, 0.062, 'sawtooth', 0.058, -75, 0, 0.07);
  }
  crit() {
    this._schedNoise(0.075, 1750, 1.1, 0.095, 0, 'bandpass');
    this._schedTone(220, 0.11, 'sawtooth', 0.09, 170, 0, 0.04);
    this._schedTone(880, 0.12, 'triangle', 0.06, 240, 0.025, 0.02);
  }
  combo(n = 2) {
    const notes = [523, 587, 659, 784, 880, 1046];
    const f = notes[Math.min(notes.length - 1, Math.max(0, n - 2))];
    this._schedTone(f, 0.11, 'triangle', 0.068, 90, 0, 0.01);
    this._schedTone(f * 1.25, 0.13, 'sine', 0.055, 60, 0.045, 0);
  }
  acid() {
    this._schedNoise(0.14, 2800, 1.8, 0.065, 0, 'bandpass');
    this._schedTone(540, 0.11, 'triangle', 0.052, -250, 0, 0.05);
  }
  alarm() {
    this._schedTone(370, 0.14, 'sawtooth', 0.078, -110, 0, 0);
    this._schedTone(370, 0.16, 'sawtooth', 0.078, -110, 0.17, 0);
  }
  horn() {
    this._schedTone(220, 0.24, 'sawtooth', 0.068, 70, 0, 0);
    this._schedTone(330, 0.30, 'triangle', 0.08, 45, 0.12, 0);
  }
}

export const sfx = new RetroSFX();

// 6 类战场随机生态词条（每局据点随机挂载，左右战术配兵与战利品）
export const BATTLE_MODIFIERS = {
  gale: {
    id: 'gale', icon: '🌪️', name: '狂风乱流', color: '#7ad0ff',
    desc: '敌我移速 +18%，远程喷酸射程 -16%（利好镰刀刺客贴身斩首）'
  },
  scorch: {
    id: 'scorch', icon: '🔥', name: '炽热焦土', color: '#ff7878',
    desc: '全军攻击 +20%，每 5.5 秒战场上随机落下烈焰红圈（走位躲避！）'
  },
  miasma: {
    id: 'miasma', icon: '🍄', name: '毒雾弥漫', color: '#9eff85',
    desc: '远程酸液伤害 +25%，腐蚀酸坑持续时间 +50%（喷酸蚁主场）'
  },
  moss: {
    id: 'moss', icon: '🛡️', name: '潮湿苔原', color: '#6be0c8',
    desc: '全军受击减伤 +12%，吸血与金雾治疗效果 +30%（盾蚁持久战）'
  },
  bloodmoon: {
    id: 'bloodmoon', icon: '⚡', name: '血月狂潮', color: '#dab8ff',
    desc: '敌我暴击率统一 +18%，斩杀敌将触发的破胆易伤额外 +15%！'
  },
  convoy: {
    id: 'convoy', icon: '🎁', name: '敌军辎重队', color: '#ffd257',
    desc: '敌阵额外增派 2 名重甲护镖精锐，凯旋必掉【随机稀有器官×1 + 琥珀+1】！'
  }
};
export const BATTLE_MODIFIER_KEYS = Object.keys(BATTLE_MODIFIERS);

// 4 类地下袭巢敌军编队（每次突袭随机抽签，逼迫玩家灵活布防）
export const RAID_PRESETS = [
  { id: 'fire_rush',     name: '红火蚁突击队',   icon: '🔥', color: '#ff7878', desc: '高速赤焰兵从洞口正面猛冲！' },
  { id: 'acid_sapper',   name: '剧毒喷酸渗透组', icon: '🧪', color: '#9eff85', desc: '混编远程喷酸工兵，会远距吐酸耗血！' },
  { id: 'beetle_ram',    name: '重甲步甲破门队', icon: '🪲', color: '#ffd257', desc: '高血重甲精锐领衔，强行硬啃防线！' },
  { id: 'spider_tunnel', name: '暗道盲蛛猎杀群', icon: '🕷️', color: '#dab8ff', desc: '从外围已挖暗道侧面钻出奇袭产房！' }
];

// 8 类庭院生态随机事件（二选一策略博弈 + 高随机惊喜）
export const RANDOM_EVENTS = [
  {
    id: 'rainstorm', icon: '🌧️', title: '庭院突降雷暴雨',
    desc: '瓢泼暴雨倾泻而下，洞口渗入大量富含养分的雨水，同时也让泥土变得湿滑泥泞！',
    choices: [
      { label: '💧 引雨水灌真菌圃', sub: '28秒内真菌产粮 +60%，但挖土速度减慢 25%' },
      { label: '🧱 加固巢口防洪堤', sub: '耗 6 粘土，延迟袭巢 +45 秒且蚁后回血 +50' }
    ]
  },
  {
    id: 'caravan_ambush', icon: '🐜', title: '沙盘商队遭遇伏击',
    desc: '从外围据点运送蜜露返巢的工蚁商队在草丛中遭到赤焰游骑兵拦截！',
    needCleared: true,
    choices: [
      { label: '⚔️ 派禁卫疾驰护镖', sub: '兵力≥8 无损缴获【蜜露+2 琥珀+1 进化点+1】；否则损1蓝兵护回' },
      { label: '🍄 弃车保蚁平安撤回', sub: '零战损，仅损失 8 菌粮' }
    ]
  },
  {
    id: 'aphid_bloom', icon: '🍯', title: '蚜虫群蜜露大丰收',
    desc: '三叶草嫩芽一夜疯长，庭院蚜虫群分泌出漫溢的黄金蜜露！',
    choices: [
      { label: '🍯 倾巢抢收黄金蜜露', sub: '立刻获得【蜜露 +2、菌粮 +14】' },
      { label: '🧬 采样研究蚜虫共生腺', sub: '立刻获得【🧬进化点 +1、粘土 +6】' }
    ]
  },
  {
    id: 'amber_spring', icon: '✨', title: '地底琥珀热泉涌动',
    desc: '地壳微震令深层树根渗出滚烫的远古琥珀树脂，热气弥漫整个产房！',
    choices: [
      { label: '💎 趁热开采琥珀晶', sub: '耗 8 菌粮，立刻获得【琥珀 +2、粘土 +8】' },
      { label: '👑 引导地热温养蚁后', sub: '蚁后瞬间满血满饱食，三项激素各 +12' }
    ]
  },
  {
    id: 'black_market', icon: '🧳', title: '流浪甲虫黑市商',
    desc: '一只背满神秘虫囊的独行步行虫钻进侧廊，愿用庭院奇珍与你的帝国以物易物！',
    choices: [
      { label: '🎲 10 菌粮盲抽稀有器官×2', sub: '消耗 10 菌粮，随机获得 2 份高阶虫体器官（含概率王浆！）' },
      { label: '🥚 8 粘土换 1 枚皇家紫卵', sub: '消耗 8 粘土得【紫卵×1】，且 50% 概率附赠【琥珀+1】！' }
    ]
  },
  {
    id: 'gene_flux', icon: '🧬', title: '地底辐射基因异象',
    desc: '产房深处散发奇异荧光孢子，正剧烈催化兵蚁体内的远古虫族基因链！',
    choices: [
      { label: '⚡ 吸收异象赌基因跃迁', sub: '65% 全军永久 +10% 攻血；35% 狂暴反噬（暴击+8% 但蚁后微损 40 HP）' },
      { label: '🔬 稳妥封装荧光样本', sub: '零风险直接获得【🧬进化点 +1、蓝卵 +1】' }
    ]
  },
  {
    id: 'refugee_swarm', icon: '🌋', title: '流亡蚁群破土求庇',
    desc: '一支遭红火蚁剿灭的弱小黑蚁部落携卵逃至巢口，身后隐约传来追兵脚步声！',
    choices: [
      { label: '🥚 倾囊收编全部难民卵', sub: '立刻获【白卵+2、蓝卵+1、紫卵+1】，但立刻引来 3 只追兵袭巢！' },
      { label: '🧱 仅收过路税拒之门外', sub: '和平无战事，收取【菌粮 +12、粘土 +8】' }
    ]
  },
  {
    id: 'enemy_spy', icon: '☠️', title: '赤焰密探潜入暗道',
    desc: '巡逻工蚁在储粮室边发现了沾满红火蚁信息素的潜伏斥候！',
    choices: [
      { label: '🕵️ 耗 6 菌粮围捕审讯', sub: '揭开 1 处地下盲盒情报 + 延缓袭巢 35 秒 + 【🧬进化点 +1】！' },
      { label: '💨 驱逐了事节省军粮', sub: '免消耗，但密探逃跑时随机顺走少量菌粮或粘土' }
    ]
  }
];

export const BUILDINGS = {
  fungus:       { name: '真菌培植圃',   costClay: 10, costAmber: 0, buildTime: 7.0,  maxHp: 95,  sprite: 'bldg_fungus',      desc: '每周期产 2.8 菌粮（贴水脉+100%，紧邻酸池污染-50%）' },
  shield_pool:  { name: '重甲温床',     costClay: 12, costAmber: 0, buildTime: 9.0,  maxHp: 120, sprite: 'bldg_shield_pool', desc: '孵【巨颚盾蚁】前排肉盾，天生减伤15%，上限+4（同类集群+12%）' },
  acid_pool:    { name: '酸液菌池',     costClay: 12, costAmber: 1, buildTime: 10.0, maxHp: 110, sprite: 'bldg_acid_pool',   desc: '孵【喷酸蚁】后排远程，射程+14紫品留酸坑（会排腐瘴并污染邻格菌圃）' },
  wind_nest:    { name: '疾风巢室',     costClay: 14, costAmber: 1, buildTime: 11.0, maxHp: 110, sprite: 'bldg_wind_nest',   desc: '孵【镰刀刺客】侧翼斩首，暴击+12%专切后排+25%（集群提速）' },
  workshop:     { name: '御膳炼蜜坊',   costClay: 12, costAmber: 0, buildTime: 10.0, maxHp: 110, sprite: 'bldg_workshop',    desc: '一物三用：熬皇家王浆 / 萃三色信息素药水' },
  molt_pool:    { name: '斗兽蜕皮池',   costClay: 14, costAmber: 1, buildTime: 12.0, maxHp: 125, sprite: 'bldg_molt_pool',   desc: '👑 育将殿核心！用皇家金卵结王茧孕育随机将军、器官定向培养、洗练词条、蜕皮三形态与血脉融合' },
  barricade:    { name: '尖刺粘土闸门', costClay: 8,  costAmber: 0, buildTime: 6.0,  maxHp: 260, sprite: 'prop_rock_a',      customDraw: true, desc: '🛡️ 窄廊防线！嘲讽阻挡入侵敌兵，反弹 12 尖刺伤并减速 35%（友军通行）' },
  acid_turret:  { name: '腐酸哨戒炮塔', costClay: 12, costAmber: 1, buildTime: 9.5,  maxHp: 140, sprite: 'item_acid_sac',    customDraw: true, desc: '🎯 洞穴自动防御塔！每 1.1s 射出 22 伤高亮酸弹集火 115px 内入侵敌兵' },
  sanitizer:    { name: '净气菌毯室',   costClay: 10, costAmber: 0, buildTime: 8.0,  maxHp: 110, sprite: 'item_fungus',      customDraw: true, desc: '🌬️ 强力净化巢内腐瘴 -3.2/周期，并扩充菌粮仓容 +14、减缓腐坏！' },
  outpost_lamp: { name: '荧光中继灯柱', costClay: 10, costAmber: 0, buildTime: 7.0,  maxHp: 115, sprite: 'item_honeydew',    customDraw: true, desc: '🔦 无限地底拓荒利器！照亮周边 6 格迷雾，范围内工蚁挖土提速 +22%！' }
};

// 冰汽时代式「帝国法典」（三大领域永久抉择，首次颁布免费，改法需付进化点+菌粮动荡代价）
export const IMPERIAL_LAWS = [
  {
    slot: 'ration', title: '一、帝国配给法典',
    options: [
      { id: 'strict_ration', icon: '🥫', name: '严苛配给令', color: '#7ad0ff',
        pro: '全军口粮维护 -25%、菌粮潮湿腐坏 -40%',
        con: '代价：全军最大生命 -8%' },
      { id: 'royal_feast', icon: '🍖', name: '皇家丰膳令', color: '#ffd257',
        pro: '全军生命 +12%、攻击 +10%、伤兵康复提速 +40%',
        con: '代价：全军口粮维护费 +30%' }
    ]
  },
  {
    slot: 'labor', title: '二、巢穴劳工法典',
    options: [
      { id: 'overtime_dig', icon: '⛏️', name: '昼夜苦役令', color: '#ff9e66',
        pro: '工蚁挖土提速 +35%、并行挖土格数 +1',
        con: '代价：腐瘴积累 +35%、蚁后饱食消耗 +15%' },
      { id: 'eco_harmony', icon: '🌿', name: '生态轮休令', color: '#9eff85',
        pro: '全巢腐瘴自然净化 -1.5/周期、真菌产粮 +12%',
        con: '代价：工蚁挖土速度 -10%' }
    ]
  },
  {
    slot: 'doctrine', title: '三、军团基因法典',
    options: [
      { id: 'gene_overclock', icon: '⚡', name: '基因过载令', color: '#dab8ff',
        pro: '温床孵兵耗时 -30%、全军暴击率 +10%',
        con: '代价：战后 HP<70% 即负伤、紫兵维护 +15%' },
      { id: 'iron_discipline', icon: '🛡️', name: '铁律精兵令', color: '#6be0c8',
        pro: '全军受击减伤 +8%、阵亡兵蚁 35% 概率抢救生还转负伤！',
        con: '代价：温床孵兵菌粮成本 +2' }
    ]
  }
];

// 3 大蚁后血统派系（截然不同的核心经营与战斗流派！）
export const FACTIONS = {
  royal: {
    id: 'royal', icon: '👑', name: '皇家黑蚁', color: '#ffd257',
    tag: '均衡霸主',
    desc: '全能均衡发展，解锁全部设施，所有建筑耐久上限 +15%，最适合稳扎稳打。'
  },
  nomad: {
    id: 'nomad', icon: '🔥', name: '游牧行军蚁', color: '#ff7878',
    tag: '以战养战',
    desc: '严禁建造【真菌培植圃】！开局多 2 名精锐兵，行军口粮 -50%，掠夺与地表采集菌粮 +90%，全军攻击 +14%！'
  },
  venom: {
    id: 'venom', icon: '☣️', name: '毒沼腐酸蚁', color: '#9eff85',
    tag: '以毒养兵',
    desc: '完全免疫腐瘴减产与瘟疫掉血！每 10% 腐瘴令全军攻击 +3%（至多 +30%）；酸液菌池减 3 粘土且不污染邻格！'
  }
};

export const DIFFICULTIES = {
  normal:   { id: 'normal',   icon: '🌿', name: '标准生存', color: '#9eff85', enemyMul: 1.0,  raidSpd: 1.0,  metaMul: 1.0, ironman: false, desc: '均衡生存压力，适合熟悉派系与法典流派' },
  hardcore: { id: 'hardcore', icon: '🔥', name: '硬核灾变', color: '#ffd257', enemyMul: 1.22, raidSpd: 1.22, metaMul: 1.4, ironman: false, desc: '敌军 +22%、袭巢加快 22%，跨周目基因收益 ×1.4！' },
  ironman:  { id: 'ironman',  icon: '💀', name: '铁人一命', color: '#ff7878', enemyMul: 1.35, raidSpd: 1.32, metaMul: 2.0, ironman: true,  desc: '敌军 +35%、蚁后陨落不可紧急回溯直接结档，基因收益 ×2.0！' }
};

export function getEraMeta(era = 1) {
  const e = Math.max(1, Math.floor(era));
  const list = [
    { era: 1, icon: '🌿', name: '纪元 I · 庭院草坪',   color: '#9eff85', miasmaMul: 1.0,  droughtExtra: 0,  raidMul: 1.0,  lootMul: 1.0,  desc: '初代庭院生态，稳步崛起！' },
    { era: 2, icon: '☣️', name: '纪元 II · 潮湿毒沼',  color: '#6be0c8', miasmaMul: 1.45, droughtExtra: 0,  raidMul: 1.15, lootMul: 1.3,  desc: '沼泽毒雾弥漫（腐瘴积累 +45%），敌军强度大幅跃升，战利品 +30%！' },
    { era: 3, icon: '☀️', name: '纪元 III · 炙热沙地', color: '#ffd257', miasmaMul: 1.2,  droughtExtra: 12, raidMul: 1.25, lootMul: 1.6,  desc: '旱季暴烈延长、行军更耗粮，水脉与地热遗物至关重要，战利品 +60%！' },
    { era: 4, icon: '🔥', name: '纪元 IV · 人类废墟',  color: '#ff7878', miasmaMul: 1.5,  droughtExtra: 8,  raidMul: 1.35, lootMul: 2.0,  desc: '废墟强敌环伺、敌袭极为频繁，遍地远古遗物与高阶战利品（×2.0）！' }
  ];
  const base = list[Math.min(e - 1, list.length - 1)];
  return {
    ...base,
    era: e,
    name: e <= 4 ? base.name : `🔥 纪元 ${e} · 无尽深渊废墟`,
    enemyScale: +(1 + (e - 1) * 0.35).toFixed(2),
    lootMul: +(base.lootMul + Math.max(0, e - 4) * 0.35).toFixed(2)
  };
}

// 12 件肉鸽「远古遗物」（每局三选一构筑强化学反应流派！）
export const RELICS = [
  { id: 'hot_acid',       icon: '🔥', name: '灼热蚁酸囊', color: '#9eff85', desc: '腐蚀酸坑伤害 +45%、范围 +30%' },
  { id: 'vamp_fang',      icon: '🩸', name: '吸血虫牙',   color: '#ff7878', desc: '全体兵蚁近战普攻附带 +12% 生命偷取' },
  { id: 'gold_shell',     icon: '🛡️', name: '黄金甲壳',   color: '#ffd257', desc: '盾蚁减伤额外 +12%，受近战攻击反弹 8 点伤害' },
  { id: 'geo_core',       icon: '❄️', name: '地热菌心',   color: '#7ad0ff', desc: '全巢完全免疫寒潮减产与旱季行军加价！' },
  { id: 'thunder_eye',    icon: '⚡', name: '雷霆复眼',   color: '#dab8ff', desc: '刺客暴击率 +18%，暴击时向周围敌军迸发 18 伤链电！' },
  { id: 'merchant_seal',  icon: '💰', name: '巨商商队令', color: '#ffd257', desc: '沙盘据点进贡与地表风险采集收益全部 +40%！' },
  { id: 'auto_hive',      icon: '🔧', name: '自动工蚁核', color: '#6be0c8', desc: '全巢建筑高速自修、温床虫茧自动极速破茧、每周期自动降腐瘴 -1.8！' },
  { id: 'royal_crest',    icon: '👑', name: '蚁王血徽',   color: '#ffd257', desc: '本命将军全部技能冷却 -20%、生命上限 +80！' },
  { id: 'fertile_egg',    icon: '🥚', name: '丰产育卵腺', color: '#ff9ec6', desc: '投喂蚁后稀有食物时必额外多产 1 枚蓝卵（王浆额外 +1 紫卵）！' },
  { id: 'spike_fort',     icon: '🧱', name: '骨刺堡垒学', color: '#ff9e66', desc: '全部洞穴建筑耐久 +40%，尖刺闸门反伤额外 +10！' },
  { id: 'battle_medic',   icon: '💊', name: '战地急救包', color: '#9eff85', desc: '伤兵康复速度翻倍，且仅在 HP < 30% 时才转负伤！' },
  { id: 'titan_mandible', icon: '⚔️', name: '泰坦巨颚',   color: '#ff7878', desc: '全军攻击力永久 +16%，命中击退力度翻倍！' }
];

// 6 项跨周目「永久皇室遗传基因」（保存在 META_KEY 中，重开/婚飞迁徙永不丢失！）
export const META_GENES = [
  { id: 'granary',     icon: '🍄', name: '祖传粮仓', maxLv: 5, baseCost: 2, stepCost: 2, desc: '每级开局菌粮 +6、菌粮仓容上限 +12' },
  { id: 'blueprint',   icon: '🧱', name: '古巢蓝图', maxLv: 5, baseCost: 2, stepCost: 2, desc: '每级开局粘土 +4、建造与升阶粘土消耗 -6%' },
  { id: 'bloodline',   icon: '🧬', name: '远古血脉', maxLv: 5, baseCost: 3, stepCost: 2, desc: '每级全军永久生命与攻击 +5%' },
  { id: 'trade',       icon: '🍯', name: '商队秘道', maxLv: 5, baseCost: 2, stepCost: 2, desc: '每级沙盘进贡与地表采集收益 +10%' },
  { id: 'warlord',     icon: '👑', name: '战神基因', maxLv: 5, baseCost: 3, stepCost: 2, desc: '每级本命将军初始生命 +25、攻击 +3' },
  { id: 'relic_sense', icon: '🏺', name: '遗物嗅觉', maxLv: 2, baseCost: 5, stepCost: 5, desc: '每级开局直接随机携带 1 件远古遗物！' }
];

// 8 项永久帝国成就（达成即永久发放跨周目遗传基因点！）
export const ACHIEVEMENTS = [
  { id: 'first_spring',    icon: '💧', name: '引水救国',   reward: 2, desc: '挖通第一眼地下水脉' },
  { id: 'first_general',   icon: '👑', name: '亲育王将',   reward: 2, desc: '在斗兽蜕皮池亲手结茧孵出第一位蚂蚁将军' },
  { id: 'first_fort',      icon: '🛡️', name: '铁血防线',   reward: 2, desc: '建成首座主动防卫设施（闸门或腐酸炮塔）' },
  { id: 'lv3_bldg',        icon: '🏗️', name: '宏伟地宫',   reward: 3, desc: '将任意一座设施升阶至满级 Lv.3' },
  { id: 'first_law',       icon: '📜', name: '帝国立法',   reward: 2, desc: '颁布全部 3 项帝国法典' },
  { id: 'veteran_capt',    icon: '🎖️', name: '百战卫队长', reward: 3, desc: '培养出 1 名参战 ≥5 场的皇家卫队长' },
  { id: 'relic_collector', icon: '🏺', name: '遗物大师',   reward: 3, desc: '单局集齐 3 件远古遗物' },
  { id: 'clear_emperor',   icon: '👑', name: '庭院霸主',   reward: 5, desc: '攻克 11 号终局·红火蚁皇庭' },
  { id: 'era_ascend',      icon: '🕊️', name: '婚飞迁徙',   reward: 6, desc: '完成婚飞迁徙踏入纪元 II 及以上生态区！' }
];

// 地表限时风险采集点模板（在庭院大沙盘动态刷新，派兵护镖抢资源 vs 遭遇红火蚁伏击！）
export const SURFACE_SPOTS = [
  { id: 'dying_beetle', icon: '🪲', name: '垂死巨型独角仙', color: '#ffd257',
    desc: '庭院草丛倒下一只巨型独角仙！趁红火蚁嗅到气味前派兵抢肉与骨髓！',
    baseLoot: { beetle_core: 1, fungus: 10, clay: 5 } },
  { id: 'wild_hive', icon: '🍯', name: '滴落野生蜂巢蜜', color: '#9eff85',
    desc: '树枝跌落一整块滚烫蜂巢，金黄蜜露正渗入地表！贪心全搬会惊动赤焰游骑！',
    baseLoot: { honeydew: 2, fungus: 10, amber: 1 } },
  { id: 'molt_husk', icon: '🦗', name: '脱壳巨虫残骸', color: '#dab8ff',
    desc: '强敌蜕下的新鲜甲壳与毒腺，蕴含海量进化基因与稀有酸囊！',
    baseLoot: { acid_sac: 1, evo: 1, clay: 4 } }
];

// 四色蚁卵完整说明书（让玩家一眼看懂白/蓝/紫/金卵各自来源、用途与孵化成本）
export const EGG_META = {
  white: {
    key: 'white', sprite: 'egg_white', name: '工用白卵', shortTag: '白·工', color: '#f5efe1',
    hatchCost: 4,
    from: '喂蚁后【菌丝糕】或蚁后饱食自然产出',
    use: '在【真菌圃】或任意孵化器 → 孵【内政工蚁】（提升挖土并行数 & 挖硬岩）',
    targetKind: 'fungus'
  },
  blue: {
    key: 'blue', sprite: 'egg_blue', name: '兵用蓝卵', shortTag: '蓝·兵', color: '#7ad0ff',
    hatchCost: 6,
    from: '喂蚁后【琥珀蜜露】产出（攻打牧场/挖肥虫获得）',
    use: '在【重甲温床 / 酸液菌池 / 疾风巢室】→ 孵常规兵蚁（15% 概率返祖紫变！）',
    targetKind: 'hatchery'
  },
  purple: {
    key: 'purple', sprite: 'egg_purple', name: '精锐紫卵', shortTag: '紫·精', color: '#dab8ff',
    hatchCost: 10,
    from: '喂蚁后【独角仙髓 / 火蚁酸囊】或挖【失落蜜窖】',
    use: '在三大孵化器 → 孵带【硬化/毒腺/嗜血/极速/狂暴】词条精英（12% 觉醒天选！）',
    targetKind: 'hatchery'
  },
  gold: {
    key: 'gold', sprite: 'egg_gold', name: '皇家金卵', shortTag: '金·将', color: '#ffd257',
    hatchCost: 0,
    from: '喂蚁后【秘制皇家王浆】（炼蜜坊用蜜露+骨髓熬制，或斩杀虫王掉落）',
    use: '在【斗兽蜕皮池】投入结黄金王茧 → 亲手孵出带稀有度与本命词条的蚂蚁将军（可多将培养/融合！）',
    targetKind: 'molt_pool'
  }
};

export const SEASON_META = {
  warm:    { id: 'warm',    icon: '🌿', name: '暖季平缓期', color: '#9eff85', desc: '生态平稳，趁此时机扩建贴水脉真菌圃与囤积越冬菌粮！' },
  cold:    { id: 'cold',    icon: '❄️', name: '庭院寒潮',   color: '#7ad0ff', desc: '全巢真菌产粮 -40% · 工蚁挖土 -25% · 蚁后饱食加速消耗 +45%！' },
  drought: { id: 'drought', icon: '☀️', name: '酷暑旱季',   color: '#ffd257', desc: '未贴水脉的旱地真菌产粮 -50% · 远征行军口粮消耗 +50%！（贴水脉不受影响）' }
};

// 三大兵蚁孵化器的详细机制、定位、色系与视觉差异
export const HATCHERY_META = {
  shield_pool: {
    role: 'shield', unitName: '巨颚盾蚁', sprite: 'ant_shield_f0', tag: '盾',
    color: '#ffd257', cocoonColor: '#ffd257', cocoonGlow: 'rgba(255, 210, 87, 0.45)',
    roleBadge: '前排重装肉盾',
    hormoneHint: '吃【铁甲素】大幅抬升生命上限',
    passiveName: '重甲格挡',
    passiveDesc: '受击天生减伤 15%，稳扛敌阵冲锋，掩护后排喷酸蚁输出',
    synergyHint: '旁建同类【重甲温床】激活集群（属性+12% / 2.4s速孵）',
    damageReduce: 0.15, bonusRange: 0, bonusCrit: 0, backlineBonus: 0
  },
  acid_pool: {
    role: 'acid', unitName: '抛射喷酸蚁', sprite: 'ant_acid_f0', tag: '酸',
    color: '#9eff85', cocoonColor: '#9eff85', cocoonGlow: 'rgba(68, 201, 94, 0.48)',
    roleBadge: '后排远程腐蚀',
    hormoneHint: '吃【腐蚀素】大幅抬升酸液伤害',
    passiveName: '高压毒腺',
    passiveDesc: '射程 +14 远距安全倾泻，紫品落点留腐蚀酸坑持续灼烧',
    synergyHint: '⚠️ 毒气会污染相邻【真菌圃 -50%】请分区建；同类相邻集群+12%',
    damageReduce: 0, bonusRange: 14, bonusCrit: 0, backlineBonus: 0
  },
  wind_nest: {
    role: 'assassin', unitName: '镰刀刺客蚁', sprite: 'ant_assassin_f0', tag: '刺',
    color: '#ff7878', cocoonColor: '#ff7878', cocoonGlow: 'rgba(255, 100, 120, 0.48)',
    roleBadge: '高速侧翼斩首',
    hormoneHint: '吃【狂神经】大幅抬升移速爆发',
    passiveName: '疾风突袭',
    passiveDesc: '天生暴击率 +12%，自动绕后专切敌方远程喷酸蚁（伤害 +25%）',
    synergyHint: '旁建同类【疾风巢室】激活集群（属性+12% / 2.4s极速破茧）',
    damageReduce: 0, bonusRange: 0, bonusCrit: 0.12, backlineBonus: 0.25
  }
};

export const PURPLE_TRAITS = [
  { id: 'iron_shell', name: '硬化巨甲', hpMul: 1.35, atkMul: 1.0,  spdMul: 1.0,  lifesteal: 0,    crit: 0.08, color: '#ffd257' },
  { id: 'twin_gland', name: '双联毒腺', hpMul: 1.0,  atkMul: 1.32, spdMul: 1.0,  lifesteal: 0,    crit: 0.12, color: '#9eff85' },
  { id: 'vamp_jaw',   name: '嗜血大颚', hpMul: 1.12, atkMul: 1.15, spdMul: 1.0,  lifesteal: 0.22, crit: 0.1,  color: '#ff7878' },
  { id: 'swift_wing', name: '极速猎手', hpMul: 1.0,  atkMul: 1.12, spdMul: 1.30, lifesteal: 0,    crit: 0.18, color: '#7ad0ff' },
  { id: 'berserk',    name: '狂暴基因', hpMul: 1.08, atkMul: 1.24, spdMul: 1.12, lifesteal: 0,    crit: 0.30, color: '#dab8ff' }
];

// 蚂蚁将军自主孕育体系：4 档稀有度 × 10 种实效本命词条 × 3 大战斗蜕变形态
export const GENERAL_RARITIES = {
  rare:      { id: 'rare',      name: '精锐良将', icon: '⭐', color: '#7ad0ff', growth: 1.00, baseMul: 1.00, traitCount: 1 },
  epic:      { id: 'epic',      name: '史诗统帅', icon: '🔥', color: '#dab8ff', growth: 1.22, baseMul: 1.12, traitCount: 2 },
  legendary: { id: 'legendary', name: '传奇虫王', icon: '👑', color: '#ffd257', growth: 1.45, baseMul: 1.26, traitCount: 2 },
  mythic:    { id: 'mythic',    name: '太古神将', icon: '🌌', color: '#ff78b4', growth: 1.72, baseMul: 1.42, traitCount: 3 }
};

export const GENERAL_TRAITS = {
  titan_jaw:        { id: 'titan_jaw',        icon: '⚔️', name: '泰坦巨颚', color: '#ff8a5c', desc: '主将攻击 +22%，命中附带强力击退' },
  adamant_carapace: { id: 'adamant_carapace', icon: '🛡️', name: '金刚虫壳', color: '#ffd257', desc: '主将生命 +26%，受击减伤 +14%' },
  blood_frenzy:     { id: 'blood_frenzy',     icon: '🩸', name: '嗜血狂战', color: '#ff6b7a', desc: '主将普攻与技能附带 +18% 生命吸血' },
  lightning_reflex: { id: 'lightning_reflex', icon: '⚡', name: '雷霆复眼', color: '#7ad0ff', desc: '主将移速 +18%、暴击率 +22%' },
  acid_sovereign:   { id: 'acid_sovereign',   icon: '🧪', name: '腐酸君王', color: '#9eff85', desc: '技能冷却 -18%，酸坑伤害 +45%' },
  war_banner:       { id: 'war_banner',       icon: '🚩', name: '铁血统帅', color: '#ffd257', desc: '统帅光环：出征全军攻 +14%、血 +12%' },
  executioner:      { id: 'executioner',      icon: '💀', name: '斩首煞星', color: '#dab8ff', desc: '对敌将与虫王伤 +28%，斩杀回血 30%' },
  phoenix_shell:    { id: 'phoenix_shell',    icon: '🔥', name: '涅槃虫甲', color: '#ff9e66', desc: '战斗每秒自愈 2.5% HP，负伤极速自愈' },
  earth_shaker:     { id: 'earth_shaker',     icon: '⛏️', name: '掘地督军', color: '#58e8c8', desc: '坐镇母巢：全巢挖土 +22%、奇遇爆率 +18%' },
  alchemist_aura:   { id: 'alchemist_aura',   icon: '🍯', name: '丰饶王息', color: '#9eff85', desc: '坐镇母巢：全巢产粮 +18%、孵化 +18%' }
};
export const GENERAL_TRAIT_KEYS = Object.keys(GENERAL_TRAITS);

export const GENERAL_FORMS = {
  royal:      { id: 'royal',      icon: '👑', name: '皇家巨颚', color: '#ffd257', desc: '均衡霸主：盾甲冲撞 / 断头巨颚 / 高压王酸炮' },
  mantis:     { id: 'mantis',     icon: '🦗', name: '翠镰刀螂', color: '#9eff85', desc: '高速闪避：疾风瞬步(无敌帧) / 双镰横扫 / 剧毒三连刺' },
  venom_lord: { id: 'venom_lord', icon: '☠️', name: '腐酸毒王', color: '#c58cff', desc: '远程毒爆：毒雾突进 / 腐蚀新星 / 酸雨天降(大片酸坑!)' }
};

const GEN_PREFIXES = ['玄甲','赤焰','星辉','裂空','冥毒','霜刃','雷霆','金颚','破军','幽冥','苍穹','噬魂','铁血','荒古'];
const GEN_SUFFIXES = ['霸王','统帅','战神','猎手','君王','督军','狂刃','卫帅','先驱','暴君','魔将','圣使'];

// 四系 × 四层（第3层流派互斥二选一）= 20 节点分支演化技能树（支持随时洗点重修！）
export const TECH_BRANCHES = [
  { key: 'eco',  title: '🌿 生态内政', color: '#9eff85' },
  { key: 'dig',  title: '⛏️ 地底掘进', color: '#58e8c8' },
  { key: 'army', title: '🛡️ 军团基因', color: '#7ad0ff' },
  { key: 'hero', title: '👑 育将血统', color: '#ffd257' }
];

export const TECH_TREE = [
  // 1. 生态内政系 (eco)
  { id: 'eco_fungus',    branch: 'eco',  tier: 1, req: null,                                   costEvo: 1, costAmber: 0, name: '高产菌丝', icon: '🍄', desc: '所有真菌圃产粮永久 +30%' },
  { id: 'eco_store',     branch: 'eco',  tier: 2, req: 'eco_fungus',                           costEvo: 1, costAmber: 1, name: '深窖保鲜', icon: '🏺', desc: '菌粮/粘土仓容 +35%，潮湿腐坏 -50%' },
  { id: 'eco_upkeep',    branch: 'eco',  tier: 3, req: 'eco_store',  exclusiveWith: 'eco_overdrive', costEvo: 2, costAmber: 1, name: '节粮储蜜', icon: '🍯', desc: '【省粮流】全军维护 -28%，蚁后饱食消耗 -25%' },
  { id: 'eco_overdrive', branch: 'eco',  tier: 3, req: 'eco_store',  exclusiveWith: 'eco_upkeep',    costEvo: 2, costAmber: 1, name: '盛产狂潮', icon: '🌸', desc: '【爆产流】全巢产粮 +25%，自动孕卵提速 +40%' },
  { id: 'eco_twin',      branch: 'eco',  tier: 4, reqAny: ['eco_upkeep', 'eco_overdrive'],     costEvo: 2, costAmber: 2, name: '皇家双生', icon: '👑', desc: '投喂稀有器官 45% 多产 1 紫卵（王浆 35% 多产金卵!）' },

  // 2. 地底掘进系 (dig) — 专为无限平面世界与高随机奇遇打造！
  { id: 'dig_mandible',  branch: 'dig',  tier: 1, req: null,                                   costEvo: 1, costAmber: 0, name: '强颚破岩', icon: '⛏️', desc: '全岩层挖土耗时 -28%，破层工蚁门槛 -2' },
  { id: 'dig_sense',     branch: 'dig',  tier: 2, req: 'dig_mandible',                         costEvo: 1, costAmber: 1, name: '地质声呐', icon: '📡', desc: '地质探脉免费且冷却减半，挖土视野 +1.5 格' },
  { id: 'dig_treasure',  branch: 'dig',  tier: 3, req: 'dig_sense',  exclusiveWith: 'dig_quake',     costEvo: 2, costAmber: 1, name: '寻宝大师', icon: '🎲', desc: '【赌狗流】挖土随机奇遇爆率 +24%，稀有收获翻倍' },
  { id: 'dig_quake',     branch: 'dig',  tier: 3, req: 'dig_sense',  exclusiveWith: 'dig_treasure',  costEvo: 2, costAmber: 1, name: '连锁震掘', icon: '💥', desc: '【狂挖流】挖土再 -22%，22% 概率震塌相邻暗土' },
  { id: 'dig_abyss',     branch: 'dig',  tier: 4, reqAny: ['dig_treasure', 'dig_quake'],       costEvo: 2, costAmber: 2, name: '深渊钻颚', icon: '🔦', desc: '破层门槛再 -3，中继灯柱范围翻倍且深层矿产 +50%' },

  // 3. 军团基因系 (army)
  { id: 'army_shell',    branch: 'army', tier: 1, req: null,                                   costEvo: 1, costAmber: 0, name: '铁甲角质', icon: '🛡️', desc: '全军新旧兵蚁生命值永久 +18%' },
  { id: 'army_acid',     branch: 'army', tier: 2, req: 'army_shell',                           costEvo: 1, costAmber: 1, name: '浓酸腐蚀', icon: '🧪', desc: '全军攻击 +18%，酸液腐蚀坑范围与威力提升' },
  { id: 'army_swift',    branch: 'army', tier: 3, req: 'army_acid',  exclusiveWith: 'army_fortress', costEvo: 2, costAmber: 1, name: '疾风猎杀', icon: '⚡', desc: '【快攻流】全军移速 +18%、暴击率 +12%' },
  { id: 'army_fortress', branch: 'army', tier: 3, req: 'army_acid',  exclusiveWith: 'army_swift',    costEvo: 2, costAmber: 1, name: '钢铁壁垒', icon: '🧱', desc: '【铁桶流】全军减伤 +12%，洞穴建筑耐久与炮塔 +35%' },
  { id: 'army_cap',      branch: 'army', tier: 4, reqAny: ['army_swift', 'army_fortress'],     costEvo: 2, costAmber: 2, name: '御前扩编', icon: '🚩', desc: '禁卫编制上限 +8，出征全军获得开场铁壁护盾' },

  // 4. 育将血统系 (hero) — 深度联动蚂蚁将军自主孕育与培养！
  { id: 'hero_womb',     branch: 'hero', tier: 1, req: null,                                   costEvo: 1, costAmber: 0, name: '王茧温育', icon: '🥚', desc: '孕育将军结茧耗时 -30%，主将基础生命 +65 / 攻 +7' },
  { id: 'hero_blood',    branch: 'hero', tier: 2, req: 'hero_womb',                            costEvo: 1, costAmber: 1, name: '天选王血', icon: '🌟', desc: '孕育出史诗/传奇/太古神将概率翻倍，实战经验 +45%' },
  { id: 'hero_solo',     branch: 'hero', tier: 3, req: 'hero_blood', exclusiveWith: 'hero_marshal',  costEvo: 2, costAmber: 1, name: '孤胆无双', icon: '🔥', desc: '【无双流】主将技能冷却 -24%，普攻与技能吸血 +18%' },
  { id: 'hero_marshal',  branch: 'hero', tier: 3, req: 'hero_blood', exclusiveWith: 'hero_solo',     costEvo: 2, costAmber: 1, name: '铁血统帅', icon: '📯', desc: '【统帅流】主将带队全军攻血 +16%、移速 +15%' },
  { id: 'hero_terror',   branch: 'hero', tier: 4, reqAny: ['hero_solo', 'hero_marshal'],       costEvo: 2, costAmber: 2, name: '虫王威压', icon: '👑', desc: '斩杀敌将触发强力破胆(-40%甲+狂暴)，将军殿扩至 4 席' }
];

// 5 步沉浸式交互新手指引（贴合从零亲手孕育首将的仪式感！）
export const TUTORIAL_STEPS = [
  { id: 0, title: '① 挖通浅层水脉与奇遇', hint: '点左侧真菌圃上方【发蓝光的暗土】挖通水脉！往外挖土会随机触发救兵、崩塌、王浆与古墓等 16+ 种奇遇！', target: { type: 'cell', r: 3, c: 6 }, reward: '菌粮+10' },
  { id: 1, title: '② 投喂蚁后孕育高阶卵', hint: '点中央大蚁后（或【👑 喂蚁后】）喂器官产卵；以后建【炼蜜坊】熬皇家王浆喂她，就能产出【👑皇家金卵】！', target: { type: 'btn', id: 'dockQueen' }, reward: '粘土+8' },
  { id: 2, title: '③ 建炼蜜坊 / 蜕皮池或孵兵', hint: '点洞内空地造设施（建【御膳炼蜜坊】熬王浆 +【斗兽蜕皮池】亲手结茧孕育你的第一位蚂蚁将军！）。', target: { type: 'cell', r: 5, c: 6 }, reward: '进化点+1' },
  { id: 3, title: '④ 点亮四系分支技能树', hint: '点底部【🧬 技能树】，体验全新四系 20 节点流派分支（生态/掘进/军团/育将，支持洗点重修）！', target: { type: 'btn', id: 'dockTech' }, reward: '蜜露+1' },
  { id: 4, title: '⑤ 孵出首将·征战大沙盘', hint: '用皇家金卵在【⚔️ 蜕皮池】孵出你的专属蚂蚁将军，再点【🗺️ 庭院大沙盘】率军出征！', target: { type: 'btn', id: 'dockMolt' }, reward: '皇家王浆+1' }
];

export const WORLD_NODES = [
  {
    id: 0, name: '皇家母巢入口', biome: 'home', kind: 'home', x: 224, y: 300,
    links: [1, 2, 3], desc: '你的地下帝国核心。向外探索草坪、牧场与红火蚁禁区！', tribute: null
  },
  {
    id: 1, name: '三叶草蚜虫牧场', biome: 'meadow', kind: 'pasture', x: 96, y: 256,
    links: [0, 4, 5],
    desc: '黑蚁精锐重兵把守的蚜虫栖息地。务必先挖水脉、造新池孵紫兵再出征！占领后进贡【菌粮+3 & 蜜露】！',
    bossName: '巡逻黑蚁队长', isBossOnly: false, enemyGenHp: 295, enemyGenAtk: 25, enemyGenSpd: 74,
    meleeCount: 8, rangedCount: 3, enemyScale: 1.08,
    loot: { honeydew: 2, fungus: 12, clay: 6, evo: 1 },
    tribute: { fungus: 3, honeyChance: 0.30, label: '+3菌粮 / 定期蜜露' }
  },
  {
    id: 2, name: '草坪黑蚁前哨', biome: 'meadow', kind: 'outpost', x: 224, y: 226,
    links: [0, 5, 6],
    desc: '黑道蚁部落的前线哨所。攻克后打开通往石滩的大门，缴获独角仙骨髓与琥珀！',
    bossName: '黑道蚁百夫长', isBossOnly: false, enemyGenHp: 350, enemyGenAtk: 28, enemyGenSpd: 78,
    meleeCount: 10, rangedCount: 4, enemyScale: 1.18,
    loot: { honeydew: 2, beetle_core: 2, amber: 1, fungus: 12, evo: 1 },
    tribute: { fungus: 2, label: '+2菌粮/周期' }
  },
  {
    id: 3, name: '腐叶菌木堆', biome: 'woods', kind: 'mine', x: 356, y: 256,
    links: [0, 6, 7],
    desc: '长满肥美菌菇与重甲步甲的枯树根。占领后定期运回粘土与菌粮！',
    bossName: '巨颚步甲守卫', isBossOnly: false, enemyGenHp: 335, enemyGenAtk: 27, enemyGenSpd: 72,
    meleeCount: 9, rangedCount: 4, enemyScale: 1.16,
    loot: { beetle_core: 2, clay: 10, amber: 1, fungus: 12, evo: 1 },
    tribute: { fungus: 2, clayChance: 0.45, label: '+2菌粮 / 定期粘土' }
  },
  {
    id: 4, name: '玫瑰枝蜜露高地', biome: 'meadow', kind: 'pasture', x: 64, y: 178,
    links: [1, 8],
    desc: '顶级蚜虫牧场！高产黄金蜜露，但有火蚁游骑精锐抢掠。',
    bossName: '火蚁游骑校尉', isBossOnly: false, enemyGenHp: 375, enemyGenAtk: 30, enemyGenSpd: 82,
    meleeCount: 12, rangedCount: 5, enemyScale: 1.24,
    loot: { honeydew: 4, acid_sac: 2, amber: 1, evo: 1 },
    tribute: { fungus: 4, honeyChance: 0.65, label: '+4菌粮 / 高产蜜露' }
  },
  {
    id: 5, name: '潮湿石滩哨卡', biome: 'stone', kind: 'outpost', x: 166, y: 168,
    links: [1, 2, 8, 9],
    desc: '石块林立的咽喉要道，红火蚁远征军在此架设了高压喷酸防线！',
    bossName: '赤焰红火先锋', isBossOnly: false, enemyGenHp: 425, enemyGenAtk: 33, enemyGenSpd: 84,
    meleeCount: 14, rangedCount: 6, enemyScale: 1.28,
    loot: { acid_sac: 2, beetle_core: 1, amber: 2, evo: 1 },
    tribute: { fungus: 2, label: '+2菌粮/周期' }
  },
  {
    id: 6, name: '琥珀树胶矿缝', biome: 'stone', kind: 'mine', x: 290, y: 168,
    links: [2, 3, 9, 10],
    desc: '渗出古老琥珀晶的树根矿脉，重甲守军固若金汤。',
    bossName: '重甲铁壳统领', isBossOnly: false, enemyGenHp: 455, enemyGenAtk: 32, enemyGenSpd: 78,
    meleeCount: 15, rangedCount: 5, enemyScale: 1.32,
    loot: { amber: 3, beetle_core: 2, clay: 16, evo: 1 },
    tribute: { fungus: 1, amberChance: 0.35, label: '定期进贡琥珀晶' }
  },
  {
    id: 7, name: '狭缝刀螂虫王窟', biome: 'woods', kind: 'boss', x: 394, y: 178,
    links: [3, 10],
    desc: '【窄窟单骑死斗】大军无法入洞！操控将军躲避红圈斩杀巨型刀螂虫王，必掉刀螂核心与皇家王浆！',
    bossName: '巨型翠镰刀螂王', isBossOnly: true, enemyGenHp: 640, enemyGenAtk: 42, enemyGenSpd: 80,
    meleeCount: 0, rangedCount: 0, enemyScale: 1.0,
    loot: { mantis_blade: 2, royal_jelly: 1, amber: 2, evo: 2 },
    tribute: { fungus: 3, label: '虫王威慑：+3菌粮' }
  },
  {
    id: 8, name: '幽暗蛛王深穴', biome: 'woods', kind: 'boss', x: 112, y: 112,
    links: [4, 5, 11],
    desc: '【窄窟单骑死斗】地底巨毒蛛王巢穴！击杀夺取海量酸囊与皇家王浆！',
    bossName: '深渊剧毒蛛王', isBossOnly: true, enemyGenHp: 720, enemyGenAtk: 46, enemyGenSpd: 86,
    meleeCount: 0, rangedCount: 0, enemyScale: 1.0, bossTex: 'enemy_spider',
    loot: { acid_sac: 3, royal_jelly: 1, amber: 2, evo: 2 },
    tribute: { fungus: 3, label: '毒腺威慑：+3菌粮' }
  },
  {
    id: 9, name: '赤焰红火主营', biome: 'crimson', kind: 'outpost', x: 224, y: 120,
    links: [5, 6, 11],
    desc: '红火蚁军团精锐主力！26 敌军压阵，建议带满编紫品禁卫与三色药水决战。',
    bossName: '赤焰红火大将', isBossOnly: false, enemyGenHp: 560, enemyGenAtk: 40, enemyGenSpd: 88,
    meleeCount: 18, rangedCount: 8, enemyScale: 1.44,
    loot: { acid_sac: 3, beetle_core: 2, royal_jelly: 1, evo: 2 },
    tribute: { fungus: 4, honeyChance: 0.45, label: '战利品补给线' }
  },
  {
    id: 10, name: '远古甲虫墓园', biome: 'stone', kind: 'mine', x: 342, y: 112,
    links: [6, 7, 11],
    desc: '满地巨虫骸骨的富饶战场，一举补充海量独角仙骨髓与琥珀晶！',
    bossName: '骸骨巨颚暴君', isBossOnly: false, enemyGenHp: 540, enemyGenAtk: 41, enemyGenSpd: 82,
    meleeCount: 17, rangedCount: 6, enemyScale: 1.40,
    loot: { beetle_core: 4, amber: 3, honeydew: 2, evo: 2 },
    tribute: { fungus: 3, amberChance: 0.4, label: '定期进贡琥珀晶' }
  },
  {
    id: 11, name: '终局·红火蚁皇庭', biome: 'crimson', kind: 'boss', x: 224, y: 66,
    links: [8, 9, 10],
    desc: '【庭院终局决战】踏平红火蚁帝国皇庭，统一整片微观生态世界！',
    bossName: '红火蚁帝皇卫帅', isBossOnly: false, enemyGenHp: 840, enemyGenAtk: 50, enemyGenSpd: 92,
    meleeCount: 22, rangedCount: 10, enemyScale: 1.58,
    loot: { royal_jelly: 2, mantis_blade: 2, amber: 5, honeydew: 5, evo: 3 },
    tribute: { fungus: 8, honeyChance: 0.85, label: '庭院霸主朝贡' }
  }
];

let _uid = 1;

export class ColonyState {
  constructor() {
    this.terrainVersion = 1;
    this._saveDirty = false;
    this._saveTimer = null;
    this.meta = this.loadMeta();
    this.resetFresh();
    if (typeof window !== 'undefined' && !window.__antSaveFlushBound) {
      window.__antSaveFlushBound = true;
      const flush = () => this.flushSave();
      window.addEventListener('beforeunload', flush);
      window.addEventListener('pagehide', flush);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
      }
    }
  }

  markTerrainDirty(r = null, c = null) {
    this.terrainVersion = (this.terrainVersion || 0) + 1;
    if (r === null || c === null || !this.chunks) return;
    const cx = chunkCoord(c), cy = chunkCoord(r);
    const ch = this.chunks.get(`${cx},${cy}`);
    if (ch) ch.version = (ch.version || 0) + 1;
    // 若改动落在分块边缘，同步标脏相邻分块以刷新洞壁阴影
    const lr = localCoord(r), lc = localCoord(c);
    if (lr === 0) { const n = this.chunks.get(`${cx},${cy - 1}`); if (n) n.version++; }
    if (lr === CHUNK_SIZE - 1) { const n = this.chunks.get(`${cx},${cy + 1}`); if (n) n.version++; }
    if (lc === 0) { const n = this.chunks.get(`${cx - 1},${cy}`); if (n) n.version++; }
    if (lc === CHUNK_SIZE - 1) { const n = this.chunks.get(`${cx + 1},${cy}`); if (n) n.version++; }
  }

  _updateExploredBounds(r, c) {
    if (!this.exploredBounds) {
      this.exploredBounds = { minR: r, maxR: r, minC: c, maxC: c };
      return;
    }
    if (r < this.exploredBounds.minR) this.exploredBounds.minR = r;
    if (r > this.exploredBounds.maxR) this.exploredBounds.maxR = r;
    if (c < this.exploredBounds.minC) this.exploredBounds.minC = c;
    if (c > this.exploredBounds.maxC) this.exploredBounds.maxC = c;
  }

  _pickPoiKind(cx, cy, tier) {
    const h = hash2D(this.worldSeed ^ 0x91e1, cx * 3 + 17, cy * 5 - 11);
    const pool = ['mushroom_grove', 'beetle_tomb', 'lost_dynasty', 'rival_outpost'];
    if (tier >= 2) pool.push('amber_cavern', 'insect_altar', 'beetle_tomb', 'lost_dynasty');
    if (tier >= 3) pool.push('insect_altar', 'amber_cavern', 'lost_dynasty');
    return pool[Math.floor(h * pool.length) % pool.length];
  }

  _generateChunk(cx, cy) {
    const key = `${cx},${cy}`;
    const cells = new Array(CHUNK_SIZE * CHUNK_SIZE);
    const seed = this.worldSeed || 1337;
    const baseR = cy * CHUNK_SIZE;
    const baseC = cx * CHUNK_SIZE;

    for (let lr = 0; lr < CHUNK_SIZE; lr++) {
      const r = baseR + lr;
      for (let lc = 0; lc < CHUNK_SIZE; lc++) {
        const c = baseC + lc;
        const zone = getZoneInfo(r, c, seed);
        const hVar = hash2D(seed ^ 0x1337, c, r);
        const hHid = hash2D(seed ^ 0x7f4a, c, r);
        let hidden = null;
        // 外圈越高，稀有矿脉与远古化石、盲蛛巢概率越丰富（越扩大越险越富！）
        if (zone.rawDist > 4.0) {
          const veinBoost = Math.min(0.08, zone.tier * 0.015);
          if (hHid < 0.018) hidden = 'spring';
          else if (hHid < 0.044 + veinBoost) hidden = 'amber_vein';
          else if (hHid < 0.068 + veinBoost) hidden = 'grub';
          else if (hHid < 0.090 + veinBoost * 1.35) hidden = 'spider_lair';
          else if (hHid < 0.102 + veinBoost * 0.8) hidden = 'ancient_relic';
          else if (hHid < 0.116 + veinBoost * 0.75) hidden = 'royal_cache';
        }
        cells[lr * CHUNK_SIZE + lc] = {
          r, c,
          type: 'soil',
          zoneTier: zone.tier,
          abyssRank: zone.abyssRank || 0,
          hard: zone.tier >= 1,
          variant: Math.floor(hVar * 4) & 3,
          hidden,
          revealed: false,
          modified: false,
          poiId: null,
          poiRole: null,
          poiKind: null,
          poiHint: null,
          digging: false, digActive: false, digProgress: 0, digDuration: zone.digSec, digCostPaid: 0
        };
      }
    }

    // 在非母巢核心块 (0,0) 内按确定性种子嵌入大型多格地下场景（墓穴/失落遗朝/幽光菌林/琥珀晶洞/异族暗哨/虫神祭坛）
    let poi = null;
    if (!(cx === 0 && cy === 0)) {
      const nearRing = Math.abs(cx) <= 1 && Math.abs(cy) <= 1;
      const rollPoi = hash2D(seed ^ 0x4b1d, cx, cy);
      if (rollPoi < (nearRing ? 0.90 : 0.74)) {
        const probeR = baseR + 8, probeC = baseC + 8;
        const zCenter = getZoneInfo(probeR, probeC, seed);
        const kind = this._pickPoiKind(cx, cy, zCenter.tier);
        const tpl = POI_TYPES[kind];
        const maxOffR = CHUNK_SIZE - tpl.h - 2;
        const maxOffC = CHUNK_SIZE - tpl.w - 2;
        const lr0 = 2 + Math.floor(hash2D(seed ^ 0x2c91, cx, cy) * Math.max(1, maxOffR - 1));
        const lc0 = 2 + Math.floor(hash2D(seed ^ 0x6a03, cy, cx) * Math.max(1, maxOffC - 1));
        const r0 = baseR + lr0, c0 = baseC + lc0;
        const centerR = r0 + Math.floor(tpl.h / 2);
        const centerC = c0 + Math.floor(tpl.w / 2);
        const zPoi = getZoneInfo(centerR, centerC, seed);
        const poiId = `${cx}_${cy}`;
        const savedMeta = this.discoveredPois && this.discoveredPois[poiId];
        poi = {
          id: poiId, cx, cy, kind,
          r0, c0, w: tpl.w, h: tpl.h, centerR, centerC,
          tier: zPoi.tier, abyssRank: zPoi.abyssRank || 0,
          guardScale: zPoi.guardScale,
          zoneName: zPoi.short,
          name: tpl.name, icon: tpl.icon, color: tpl.color,
          discovered: !!(savedMeta && savedMeta.discovered),
          claimed: !!(savedMeta && savedMeta.claimed)
        };
        for (let dr = -1; dr <= tpl.h; dr++) {
          for (let dc = -1; dc <= tpl.w; dc++) {
            const tr = lr0 + dr, tc = lc0 + dc;
            if (tr < 0 || tr >= CHUNK_SIZE || tc < 0 || tc >= CHUNK_SIZE) continue;
            const cell = cells[tr * CHUNK_SIZE + tc];
            const inside = dr >= 0 && dr < tpl.h && dc >= 0 && dc < tpl.w;
            if (inside) {
              cell.poiId = poiId;
              cell.poiKind = kind;
              cell.hidden = null;
              if (r0 + dr === centerR && c0 + dc === centerC) cell.poiRole = 'site';
              else if (kind === 'mushroom_grove' && dr === 0 && dc === 0) cell.poiRole = 'spring';
              else if ((dr === 0 || dr === tpl.h - 1) && (dc === 0 || dc === tpl.w - 1)) cell.poiRole = 'pillar';
              else cell.poiRole = 'floor';
            } else if (!cell.poiHint) {
              cell.poiHint = kind;
            }
          }
        }
        this.pois.set(poiId, poi);
      }
    }

    const chunk = { cx, cy, key, cells, poi, version: 1, hasModified: false, hasCarved: false };
    this.chunks.set(key, chunk);
    return chunk;
  }

  getChunk(cx, cy, create = true) {
    const key = `${cx},${cy}`;
    let ch = this.chunks.get(key);
    if (!ch && create) ch = this._generateChunk(cx, cy);
    return ch || null;
  }

  getCell(r, c, create = true) {
    const cx = chunkCoord(c), cy = chunkCoord(r);
    const ch = this.getChunk(cx, cy, create);
    if (!ch) return null;
    return ch.cells[localCoord(r) * CHUNK_SIZE + localCoord(c)];
  }

  peekCell(r, c) {
    return this.getCell(r, c, false);
  }

  _touchCell(cell, carved = false) {
    if (!cell) return;
    cell.modified = true;
    const ch = this.chunks.get(`${chunkCoord(cell.c)},${chunkCoord(cell.r)}`);
    if (ch) {
      ch.hasModified = true;
      if (carved || cell.type !== 'soil') ch.hasCarved = true;
    }
    if (cell.revealed || cell.type !== 'soil') this._updateExploredBounds(cell.r, cell.c);
  }

  forEachLoadedCell(fn, onlyModifiedChunks = true) {
    for (const ch of this.chunks.values()) {
      if (onlyModifiedChunks && !ch.hasModified && !ch.hasCarved) continue;
      const arr = ch.cells;
      for (let i = 0; i < arr.length; i++) {
        const cell = arr[i];
        if (fn(cell, cell.r, cell.c) === false) return;
      }
    }
  }

  revealAround(r, c, radius = 3.2) {
    const rad = Math.ceil(radius);
    const r2 = radius * radius;
    const touchedChunks = new Set();
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (dr * dr + dc * dc > r2) continue;
        const rr = r + dr, cc = c + dc;
        const cell = this.getCell(rr, cc, true);
        if (!cell.revealed) {
          cell.revealed = true;
          this._touchCell(cell, cell.type !== 'soil');
          touchedChunks.add(`${chunkCoord(cc)},${chunkCoord(rr)}`);
        }
      }
    }
    if (touchedChunks.size) {
      this.terrainVersion = (this.terrainVersion || 0) + 1;
      for (const ck of touchedChunks) {
        const ch = this.chunks.get(ck);
        if (ch) ch.version++;
      }
    }
  }

  getPoi(poiId) {
    if (!poiId) return null;
    let p = this.pois.get(poiId);
    if (!p && poiId.includes('_')) {
      const [cx, cy] = poiId.split('_').map(Number);
      if (Number.isFinite(cx) && Number.isFinite(cy)) {
        this.getChunk(cx, cy, true);
        p = this.pois.get(poiId);
      }
    }
    return p || null;
  }

  discoverPoi(poiId) {
    const poi = this.getPoi(poiId);
    if (!poi || poi.discovered) return null;
    poi.discovered = true;
    if (!this.discoveredPois) this.discoveredPois = {};
    this.discoveredPois[poiId] = { discovered: true, claimed: !!poi.claimed, kind: poi.kind, centerR: poi.centerR, centerC: poi.centerC, name: poi.name, icon: poi.icon, color: poi.color, tier: poi.tier };
    for (let r = poi.r0; r < poi.r0 + poi.h; r++) {
      for (let c = poi.c0; c < poi.c0 + poi.w; c++) {
        const cell = this.getCell(r, c, true);
        cell.digging = false; cell.digActive = false; cell.digProgress = 0; cell.digCostPaid = 0;
        cell.revealed = true;
        cell.hard = false;
        if (cell.poiRole === 'site') cell.type = 'poi_site';
        else if (cell.poiRole === 'spring') cell.type = 'spring';
        else cell.type = 'poi_floor';
        this._touchCell(cell, true);
        this.markTerrainDirty(r, c);
      }
    }
    this.revealAround(poi.centerR, poi.centerC, Math.max(poi.w, poi.h) + 2.4);
    if (this.poiPing && this.poiPing.id === poiId) this.poiPing = null;
    if (this.stats) this.stats.poisFound = (this.stats.poisFound || 0) + 1;
    this.evoPoints += 1;
    sfx.levelup();
    this.saveToStorage();
    return poi;
  }

  resolvePoiChoice(poiId, choiceIdx) {
    const poi = this.getPoi(poiId);
    if (!poi || !poi.discovered) return { ok: false, msg: '该地下场景尚未被发现' };
    if (poi.claimed) return { ok: false, msg: `【${poi.name}】的奇观秘宝已被探索完毕！` };
    const tierMul = 1 + Math.max(0, poi.tier - 1) * 0.45 + (poi.abyssRank || 0) * 0.55;
    let msg = '';
    let triggerRelic = false;
    let spawnGuards = null;

    if (poi.kind === 'mushroom_grove') {
      if (choiceIdx === 0) {
        const fGain = Math.round(24 * tierMul);
        const hGain = 1 + (poi.tier >= 3 ? 1 : 0);
        this.fungus = Math.min(this.maxFungusCap(), this.fungus + fGain);
        this.organs.honeydew += hGain;
        msg = `🍄 采摘【${poi.name}】巨菇大丰收：菌粮 +${fGain}、蜜露 +${hGain}！（洞内水脉永久保留供建菌圃）`;
      } else {
        const fGain = Math.round(12 * tierMul);
        this.fungus = Math.min(this.maxFungusCap(), this.fungus + fGain);
        this.evoPoints += 1;
        this.satiety = Math.min(100, this.satiety + 25);
        this.hArmor = Math.min(100, this.hArmor + 8);
        this.hAcid = Math.min(100, this.hAcid + 8);
        this.hFury = Math.min(100, this.hFury + 8);
        msg = `🧬 萃取荧光孢子精华：🧬进化点 +1、菌粮 +${fGain}、蚁后全激素 +8！`;
      }
    } else if (poi.kind === 'beetle_tomb') {
      if (choiceIdx === 0) {
        const bGain = 2 + (poi.tier >= 3 ? 1 : 0);
        const aGain = 2 + Math.floor(poi.tier * 0.7);
        const cGain = Math.round(12 * tierMul);
        this.organs.beetle_core += bGain;
        this.amber += aGain;
        this.clay = Math.min(this.maxClayCap(), this.clay + cGain);
        if (poi.tier >= 2) triggerRelic = true;
        spawnGuards = { kind: 'beetle_ram', count: Math.min(6, 2 + poi.tier), scale: poi.guardScale };
        msg = `🪦 撬开甲虫石棺！缴获独角仙髓 +${bGain}、琥珀 +${aGain}、粘土 +${cGain}${triggerRelic ? ' + 远古遗物三选一' : ''}，但 ${spawnGuards.count} 只守墓巨甲正杀出！`;
      } else {
        this.evoPoints += 1;
        this.organs.honeydew += 1;
        for (const s of this.roster) { s.maxHp += 6; s.hp = Math.min(s.maxHp, s.hp + 6); }
        msg = `🙏 恭敬拓印古墓铭文：🧬进化点 +1、蜜露 +1，全体现役禁卫生命上限 +6！`;
      }
    } else if (poi.kind === 'lost_dynasty') {
      if (choiceIdx === 0) {
        const eGain = 1 + (poi.tier >= 2 ? 1 : 0);
        this.evoPoints += eGain;
        triggerRelic = true;
        msg = `🏛️ 破译前代蚁朝秘典！获得 🧬进化点 +${eGain}，并唤醒【远古遗物三选一】！`;
      } else {
        const aGain = 2 + poi.tier;
        this.amber += aGain;
        this.eggs.purple += 1;
        let goldTxt = '';
        if (poi.tier >= 3) { this.eggs.gold += 1; goldTxt = '、👑皇家金卵 +1'; }
        spawnGuards = { kind: 'fire_rush', count: Math.min(6, 2 + poi.tier), scale: poi.guardScale };
        msg = `👑 发掘古朝皇陵密藏！收获琥珀 +${aGain}、紫卵 +1${goldTxt}，惊动 ${spawnGuards.count} 只古朝游魂禁卫！`;
      }
    } else if (poi.kind === 'amber_cavern') {
      if (choiceIdx === 0) {
        const aGain = 3 + poi.tier;
        const cGain = Math.round(10 * tierMul);
        this.amber += aGain;
        this.clay = Math.min(this.maxClayCap(), this.clay + cGain);
        this.organs.honeydew += 1;
        spawnGuards = { kind: 'spider', count: Math.min(6, 3 + Math.floor(poi.tier / 2)), scale: poi.guardScale };
        msg = `💎 凿碎琥珀母晶暴富！获得琥珀 +${aGain}、粘土 +${cGain}、蜜露 +1，${spawnGuards.count} 只晶洞毒蛛扑来！`;
      } else {
        this.amber += 2;
        this.fungus = Math.min(this.maxFungusCap(), this.fungus + 16);
        msg = `🍯 安全引流外围树胶：无战损获得琥珀 +2、菌粮 +16！`;
      }
    } else if (poi.kind === 'rival_outpost') {
      if (choiceIdx === 0) {
        const fGain = Math.round(18 * tierMul);
        this.eggs.purple += 1;
        this.organs.acid_sac += 2;
        this.evoPoints += 1;
        this.fungus = Math.min(this.maxFungusCap(), this.fungus + fGain);
        spawnGuards = { kind: 'acid_sapper', count: Math.min(7, 3 + poi.tier), scale: poi.guardScale };
        msg = `⚔️ 突袭洗劫异族暗哨！缴获紫卵 +1、酸囊 +2、进化点 +1、菌粮 +${fGain}，${spawnGuards.count} 名异族守兵反扑！`;
      } else {
        this.eggs.blue += 2;
        this.clay = Math.min(this.maxClayCap(), this.clay + 10);
        this.raidTimer += 75;
        msg = `🕵️ 潜行窃取异族军情：蓝卵 +2、粘土 +10，并扰乱敌军令下次袭巢延缓 +75 秒！`;
      }
    } else if (poi.kind === 'insect_altar') {
      if (choiceIdx === 0) {
        if (this.fungus < 16) return { ok: false, msg: '菌粮不足！向虫神祭坛献祭需要 16 菌粮' };
        this.fungus -= 16;
        this.organs.royal_jelly += 1;
        triggerRelic = true;
        msg = `🔮 虫神回应了献祭！赐予【👑皇家王浆 ×1】并开启【远古遗物三选一】！`;
      } else {
        this.eggs.gold += 1;
        this.evoPoints += 2;
        this.amber += 3;
        spawnGuards = { kind: 'beetle_ram', count: Math.min(7, 3 + poi.tier), scale: poi.guardScale * 1.1 };
        msg = `⚔️ 接受虫神试炼！祭碑赐予【👑皇家金卵 +1、进化点 +2、琥珀 +3】，同时 ${spawnGuards.count} 只石像重甲降临！`;
      }
    }

    poi.claimed = true;
    if (this.discoveredPois && this.discoveredPois[poiId]) this.discoveredPois[poiId].claimed = true;
    const siteCell = this.getCell(poi.centerR, poi.centerC, true);
    if (siteCell) {
      siteCell.poiClaimed = true;
      this._touchCell(siteCell, true);
      this.markTerrainDirty(poi.centerR, poi.centerC);
    }
    if (spawnGuards) sfx.alarm();
    else sfx.levelup();
    this.saveToStorage();
    return { ok: true, msg, triggerRelic, spawnGuards, poi };
  }

  scanNearestPoi(fromR = QUEEN_R, fromC = QUEEN_C, free = false) {
    const isFree = free || this.hasTech('dig_sense');
    if (!free && this.scanCd > 0) {
      return { ok: false, msg: `地质探脉冷却中（还剩 ${Math.ceil(this.scanCd)}s）` };
    }
    if (!isFree && this.fungus < 4) {
      return { ok: false, msg: '地质探脉需消耗 4 菌粮派斥候敲岩听音（点【地质声呐】可免费探测）' };
    }
    const baseCx = chunkCoord(fromC), baseCy = chunkCoord(fromR);
    let best = null, bestD = Infinity;
    for (let rad = 1; rad <= 3 && !best; rad++) {
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad && rad > 1) continue;
          const ch = this.getChunk(baseCx + dx, baseCy + dy, true);
          if (ch && ch.poi && !ch.poi.discovered) {
            const d = Math.hypot(ch.poi.centerC - fromC, ch.poi.centerR - fromR);
            if (d < bestD) { bestD = d; best = ch.poi; }
          }
        }
      }
    }
    if (!best) return { ok: false, msg: '周边已全部探明，请继续向更远未探索岩层移动镜头后再探测！' };
    if (!free) {
      if (!isFree) this.fungus -= 4;
      this.scanCd = this.hasTech('dig_sense') ? 7.0 : 14.0;
    }
    const dr = best.centerR - fromR, dc = best.centerC - fromC;
    const ns = dr < -2 ? '北' : (dr > 2 ? '南' : '');
    const ew = dc < -2 ? '西' : (dc > 2 ? '东' : '');
    const dirTxt = (ew + ns) || '附近';
    this.poiPing = {
      id: best.id, r: best.centerR, c: best.centerC,
      icon: best.icon, name: best.name, color: best.color,
      tier: best.tier, ttl: 28.0
    };
    sfx.skillReady();
    this.saveToStorage();
    return {
      ok: true, poi: best, dirTxt, dist: Math.round(bestD),
      msg: `📡 地质探脉锁定！向【${dirTxt}】方约 ${Math.round(bestD)} 格处藏有【${best.icon}${best.name}】(${best.zoneName})，已在小地图与画布标出雷达信标！`
    };
  }

  hasNearbyLamp(r, c, radius = 5.5) {
    const r2 = radius * radius;
    let found = false;
    this.forEachLoadedCell((cell, rr, cc) => {
      if (cell.type === 'outpost_lamp' && ((rr - r) * (rr - r) + (cc - c) * (cc - c) <= r2)) {
        found = true;
        return false;
      }
    }, true);
    return found;
  }

  loadMeta() {
    const def = {
      genePoints: 0,
      genes: { granary: 0, blueprint: 0, bloodline: 0, trade: 0, warlord: 0, relic_sense: 0 },
      achievements: [],
      highestEra: 1,
      totalWins: 0
    };
    if (typeof localStorage === 'undefined') return def;
    try {
      const raw = localStorage.getItem(META_KEY);
      if (!raw) return def;
      const d = JSON.parse(raw);
      return {
        ...def, ...d,
        genes: { ...def.genes, ...(d.genes || {}) },
        achievements: Array.isArray(d.achievements) ? d.achievements : []
      };
    } catch { return def; }
  }

  saveMeta() {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(META_KEY, JSON.stringify(this.meta)); } catch {}
  }

  metaLv(id) { return (this.meta && this.meta.genes && this.meta.genes[id]) || 0; }

  buyMetaGene(id) {
    const g = META_GENES.find(x => x.id === id);
    if (!g) return { ok: false, msg: '未知遗传基因' };
    const lv = this.metaLv(id);
    if (lv >= g.maxLv) return { ok: false, msg: `【${g.name}】已升至满级 Lv.${g.maxLv}` };
    const cost = g.baseCost + lv * g.stepCost;
    if (this.meta.genePoints < cost) return { ok: false, msg: `永久基因点不足（需 ${cost}，当前 ${this.meta.genePoints}）` };
    this.meta.genePoints -= cost;
    this.meta.genes[id] = lv + 1;
    this.saveMeta();
    sfx.levelup();
    return { ok: true, msg: `🧬 永久遗传基因【${g.name}】升至 Lv.${lv + 1}！（跨周目永久生效）` };
  }

  unlockAchievement(id) {
    if (!this.meta || this.meta.achievements.includes(id)) return null;
    const ach = ACHIEVEMENTS.find(a => a.id === id);
    if (!ach) return null;
    this.meta.achievements.push(id);
    this.meta.genePoints += ach.reward;
    this.saveMeta();
    return ach;
  }

  resetFresh(opts = {}) {
    this.markTerrainDirty();
    this.faction = FACTIONS[opts.faction] ? opts.faction : 'royal';
    this.difficulty = DIFFICULTIES[opts.difficulty] ? opts.difficulty : 'normal';
    this.era = Math.max(1, Math.floor(opts.era || 1));
    if (this.meta && this.era > this.meta.highestEra) {
      this.meta.highestEra = this.era;
      this.saveMeta();
    }

    // 跨周目永久遗传基因加成！
    const gGranary = this.metaLv('granary');
    const gBlueprint = this.metaLv('blueprint');
    const gRelicSense = this.metaLv('relic_sense');

    this.fungus = 20 + gGranary * 6 + (this.faction === 'nomad' ? 10 : 0);
    this.clay = 12 + gBlueprint * 4;
    this.amber = 1 + (this.era > 1 ? 1 : 0);
    this.evoPoints = 1;

    this.organs = { honeydew: 1, beetle_core: 1, acid_sac: 0, mantis_blade: 0, royal_jelly: 0 };
    this.potions = { focus: 1, shield: 0, fury: 0 };

    this.queenHp = 420;
    this.queenMaxHp = 420;
    this.satiety = 78;
    this.hArmor = 5;
    this.hAcid = 5;
    this.hFury = 5;
    this.ecoTimer = 0;

    this.season = 'warm';
    this.seasonTimer = 150.0;
    this.nextHarshSeason = Math.random() < 0.5 ? 'cold' : 'drought';
    this.miasma = this.faction === 'venom' ? 18 : 6;

    this.laws = { ration: null, labor: null, doctrine: null };
    this.relics = [];
    this.pendingRelicChoices = null;
    this.relicMilestones = [];
    this.surfaceSpots = [];
    this.spotSpawnTimer = 38.0;
    this.activeExpeditions = [];
    this.stats = { playSec: 0, battlesWon: 0, enemySlain: 0, buildingsUpgraded: 0, expeditionsDone: 0, poisFound: 0, tilesDug: 0 };

    // 遗物嗅觉永久基因：开局直接随机携带 1~2 件远古遗物！
    for (let i = 0; i < gRelicSense; i++) {
      const avail = RELICS.filter(r => !this.relics.includes(r.id));
      if (avail.length) this.relics.push(avail[Math.floor(Math.random() * avail.length)].id);
    }

    this.raidWave = 1;
    this.raidMaxTimer = 150.0;
    this.raidTimer = 138.0 + Math.floor(Math.random() * 20);
    this.nextRaidPreset = this.rollRaidPreset();
    this.starving = false;
    this.rainBuff = 0;
    this.forageCd = 0;
    this.scanCd = 0;
    this.poiPing = null;
    this.eventTimer = 85.0 + Math.floor(Math.random() * 22);
    this.pendingEvent = null;

    this.counterAttackTimer = 155.0 + Math.floor(Math.random() * 32);
    this.underAttackNode = null;
    this.nodeModifiers = {};
    this._rollAllNodeModifiers();

    this.eggs = { white: 1, blue: 1, purple: 1, gold: 0 };
    this.eggQueue = [];
    this.workersCount = 4;
    this.roster = [];
    this.cocoons = [];
    // V12 纯零起步自主孕育将军：开局不送成品将军，靠挖土/熬王浆→产金卵→蜕皮池亲手结茧孵出专属随机神将！
    this.generals = [];
    this.activeGeneralId = null;

    this.unlockedTechs = new Set();
    this.clearedNodes = new Set([0]);
    this.tutorialStep = opts.skipTutorial ? 5 : 0;
    this.campaignVictoryShown = false;

    this.worldSeed = opts.worldSeed || ((Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) >>> 0) || 1337;
    this.chunks = new Map();
    this.pois = new Map();
    this.discoveredPois = {};
    this.exploredBounds = { minR: 0, maxR: 10, minC: 0, maxC: 19 };
    this._initGrid();
    this._initStarterArmy();
  }

  rollRaidPreset() {
    return RAID_PRESETS[Math.floor(Math.random() * RAID_PRESETS.length)].id;
  }

  getNextRaidMeta() {
    return RAID_PRESETS.find(p => p.id === this.nextRaidPreset) || RAID_PRESETS[0];
  }

  _rollAllNodeModifiers() {
    this.nodeModifiers = {};
    for (const n of WORLD_NODES) {
      if (n.kind === 'home') continue;
      this.nodeModifiers[n.id] = BATTLE_MODIFIER_KEYS[Math.floor(Math.random() * BATTLE_MODIFIER_KEYS.length)];
    }
  }

  getNodeModifier(nodeId) {
    const id = this.nodeModifiers && this.nodeModifiers[nodeId];
    return BATTLE_MODIFIERS[id] || BATTLE_MODIFIERS[BATTLE_MODIFIER_KEYS[0]];
  }

  rerollNodeModifier(nodeId) {
    if (!this.nodeModifiers) this.nodeModifiers = {};
    this.nodeModifiers[nodeId] = BATTLE_MODIFIER_KEYS[Math.floor(Math.random() * BATTLE_MODIFIER_KEYS.length)];
  }

  serializeState() {
    const cellDeltas = [];
    this.forEachLoadedCell((cell, r, c) => {
      if (!cell.modified && !cell.revealed && cell.type === 'soil') return;
      const d = { t: cell.type };
      if (cell.revealed) d.v = 1;
      if (cell.hidden) d.h = cell.hidden;
      if (cell.hard) d.hd = 1;
      if (cell.level && cell.level > 1) d.lv = cell.level;
      if (cell.hp != null) d.hp = cell.hp;
      if (cell.maxHp != null) d.mhp = cell.maxHp;
      if (cell.poiClaimed) d.pc = 1;
      if (cell.constructing) d.ct = { ...cell.constructing, workerOnSite: false };
      if (cell.upgrading) d.up = { ...cell.upgrading, workerOnSite: false };
      cellDeltas.push([r, c, d]);
    }, true);
    return {
      worldVersion: 12,
      worldSeed: this.worldSeed,
      discoveredPois: this.discoveredPois || {},
      exploredBounds: this.exploredBounds || { minR: 0, maxR: 10, minC: 0, maxC: 19 },
      faction: this.faction, difficulty: this.difficulty, era: this.era,
      fungus: this.fungus, clay: this.clay, amber: this.amber, evoPoints: this.evoPoints,
      organs: this.organs, potions: this.potions,
      queenHp: this.queenHp, satiety: this.satiety, hArmor: this.hArmor, hAcid: this.hAcid, hFury: this.hFury,
      raidWave: this.raidWave, raidTimer: this.raidTimer, nextRaidPreset: this.nextRaidPreset, rainBuff: this.rainBuff,
      season: this.season, seasonTimer: this.seasonTimer, nextHarshSeason: this.nextHarshSeason,
      miasma: this.miasma, laws: this.laws, relics: this.relics, relicMilestones: this.relicMilestones, stats: this.stats,
      counterAttackTimer: this.counterAttackTimer, underAttackNode: this.underAttackNode, nodeModifiers: this.nodeModifiers,
      eggs: this.eggs, eggQueue: this.eggQueue, workersCount: this.workersCount,
      roster: this.roster, cocoons: this.cocoons,
      generals: this.generals, activeGeneralId: this.activeGeneralId,
      unlockedTechs: [...this.unlockedTechs],
      clearedNodes: [...this.clearedNodes],
      tutorialStep: this.tutorialStep,
      campaignVictoryShown: !!this.campaignVictoryShown,
      cellDeltas
    };
  }

  saveToStorage(immediate = false) {
    if (typeof localStorage === 'undefined') return;
    if (immediate) {
      if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
      this._saveDirty = false;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.serializeState())); } catch {}
      return;
    }
    this._saveDirty = true;
    if (!this._saveTimer) {
      this._saveTimer = setTimeout(() => this.flushSave(), 360);
    }
  }

  flushSave() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
    if (!this._saveDirty || typeof localStorage === 'undefined') return;
    this._saveDirty = false;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.serializeState()));
    } catch {}
  }

  applySerializedData(d) {
    const isV11 = !!(d && d.worldVersion >= 11 && Array.isArray(d.cellDeltas));
    const isLegacy = !!(d && Array.isArray(d.grid) && d.grid.length === GRID_ROWS);
    if (!isV11 && !isLegacy) return false;
    this.faction = FACTIONS[d.faction] ? d.faction : 'royal';
    this.difficulty = DIFFICULTIES[d.difficulty] ? d.difficulty : 'normal';
    this.era = Math.max(1, Math.floor(d.era || 1));
    this.fungus = d.fungus; this.clay = d.clay; this.amber = d.amber; this.evoPoints = d.evoPoints ?? 1;
    this.organs = { ...this.organs, ...d.organs };
    this.potions = { ...this.potions, ...d.potions };
    this.queenHp = d.queenHp ?? 420; this.satiety = d.satiety ?? 78;
    this.hArmor = d.hArmor ?? 5; this.hAcid = d.hAcid ?? 5; this.hFury = d.hFury ?? 5;
    this.raidWave = d.raidWave ?? 1;
    this.raidMaxTimer = 150.0;
    this.raidTimer = isV11 ? (d.raidTimer ?? 140) : Math.max(115, (d.raidTimer ?? 72) * 2);
    this.nextRaidPreset = d.nextRaidPreset || this.rollRaidPreset();
    this.rainBuff = d.rainBuff ?? 0;
    this.season = d.season || 'warm';
    this.seasonTimer = isV11 ? (d.seasonTimer ?? 150) : Math.max(60, (d.seasonTimer ?? 72) * 2);
    this.nextHarshSeason = d.nextHarshSeason || 'cold';
    this.miasma = d.miasma ?? 6;
    this.laws = { ration: null, labor: null, doctrine: null, ...(d.laws || {}) };
    this.relics = Array.isArray(d.relics) ? d.relics : [];
    this.pendingRelicChoices = null;
    this.relicMilestones = Array.isArray(d.relicMilestones) ? d.relicMilestones : [];
    this.stats = { playSec: 0, battlesWon: 0, enemySlain: 0, buildingsUpgraded: 0, expeditionsDone: 0, poisFound: 0, tilesDug: 0, ...(d.stats || {}) };
    this.surfaceSpots = [];
    this.spotSpawnTimer = 38.0;
    this.activeExpeditions = [];
    this.forageCd = 0;
    this.scanCd = 0;
    this.poiPing = null;
    this.eventTimer = 85.0; this.pendingEvent = null;
    this.counterAttackTimer = isV11 ? (d.counterAttackTimer ?? 155) : Math.max(120, (d.counterAttackTimer ?? 72) * 2);
    this.underAttackNode = d.underAttackNode || null;
    this.nodeModifiers = d.nodeModifiers || {};
    if (Object.keys(this.nodeModifiers).length < WORLD_NODES.length - 1) this._rollAllNodeModifiers();
    this.eggs = { ...this.eggs, ...d.eggs };
    this.eggQueue = Array.isArray(d.eggQueue) ? d.eggQueue.map(q => ({ ...q })) : [];
    this.workersCount = d.workersCount ?? 4;
    this.roster = Array.isArray(d.roster) ? d.roster.map(s => ({ battles: 0, vetRank: 0, ...s, foraging: false })) : [];
    for (const s of this.roster) if (s.id >= _uid) _uid = s.id + 1;
    // 兼容迁移旧版单将存档到 V12 多将将军殿
    if (Array.isArray(d.generals)) {
      this.generals = d.generals.map(g => ({
        unlockedForms: ['royal'], traits: [], xp: 0, nextXp: 100,
        trainHp: 0, trainAtk: 0, trainSpd: 0, trainDR: 0, trainCrit: 0, trainCount: 0,
        battles: 0, kills: 0, injured: false, healTimer: 0,
        ...g
      }));
      for (const g of this.generals) if (g.id >= _uid) _uid = g.id + 1;
      this.activeGeneralId = d.activeGeneralId ?? (this.generals[0] ? this.generals[0].id : null);
    } else if (d.general && typeof d.general === 'object') {
      const gid = _uid++;
      const lg = d.general;
      this.generals = [{
        id: gid, name: '皇家·初代目', rarity: 'rare',
        level: lg.level || 1, xp: 0, nextXp: 100 + ((lg.level || 1) - 1) * 60,
        form: lg.form || 'royal',
        unlockedForms: lg.form === 'mantis' ? ['royal', 'mantis'] : ['royal'],
        traits: ['titan_jaw'],
        baseHp: 215, baseAtk: 23, baseSpd: 98,
        trainHp: 0, trainAtk: 0, trainSpd: 0, trainDR: 0, trainCrit: 0, trainCount: 0,
        kills: lg.kills || 0, battles: 0, injured: !!lg.injured, healTimer: 0
      }];
      this.activeGeneralId = gid;
    } else {
      this.generals = [];
      this.activeGeneralId = null;
    }
    const legacyTechMap = { eco_dig: 'dig_mandible', hero_body: 'hero_womb', hero_cd: 'hero_solo', hero_vamp: 'hero_solo' };
    this.unlockedTechs = new Set((d.unlockedTechs || []).map(id => legacyTechMap[id] || id).filter(id => TECH_TREE.some(t => t.id === id)));
    this.clearedNodes = new Set(d.clearedNodes || [0]);
    this.tutorialStep = d.tutorialStep ?? 5;
    this.campaignVictoryShown = !!d.campaignVictoryShown;
    this.cocoons = Array.isArray(d.cocoons) ? d.cocoons.map(co => ({ nudgeCd: 0, ...co })) : [];
    for (const co of this.cocoons) if (co.id >= _uid) _uid = co.id + 1;
    for (const eq of this.eggQueue) if (eq.id >= _uid) _uid = eq.id + 1;

    this.worldSeed = d.worldSeed || ((Math.floor(Math.random() * 0x7fffffff) ^ 0x51a7) >>> 0) || 1337;
    this.chunks = new Map();
    this.pois = new Map();
    this.discoveredPois = (d.discoveredPois && typeof d.discoveredPois === 'object') ? { ...d.discoveredPois } : {};
    this.exploredBounds = d.exploredBounds ? { ...d.exploredBounds } : { minR: 0, maxR: 10, minC: 0, maxC: 19 };

    // 预生成中央及相邻 8 块分块
    for (let cy = -1; cy <= 1; cy++) for (let cx = -1; cx <= 1; cx++) this.getChunk(cx, cy, true);

    if (isV11) {
      for (const [r, c, cd] of d.cellDeltas) {
        const cell = this.getCell(r, c, true);
        const type = cd.t || 'soil';
        const bSpec = BUILDINGS[type];
        const lv = cd.lv || 1;
        const mhp = bSpec ? this.getBuildingMaxHp(type, lv) : null;
        cell.type = type;
        cell.revealed = !!cd.v || type !== 'soil';
        if (cd.h !== undefined) cell.hidden = cd.h;
        else if (type !== 'soil') cell.hidden = null;
        if (cd.hd !== undefined) cell.hard = !!cd.hd;
        else if (type !== 'soil') cell.hard = false;
        cell.level = lv;
        cell.hp = mhp ? Math.min(mhp, cd.hp ?? mhp) : null;
        cell.maxHp = mhp;
        if (cd.pc) cell.poiClaimed = true;
        cell.constructing = cd.ct ? { ...cd.ct, workerOnSite: false } : null;
        cell.upgrading = cd.up ? { ...cd.up, workerOnSite: false } : null;
        cell.digging = false; cell.digActive = false; cell.digProgress = 0; cell.digCostPaid = 0;
        this._touchCell(cell, type !== 'soil');
      }
      // 同步恢复已发现 POI 状态
      for (const [pid, meta] of Object.entries(this.discoveredPois)) {
        const p = this.getPoi(pid);
        if (p) { p.discovered = !!meta.discovered; p.claimed = !!meta.claimed; }
      }
    } else {
      // 平滑迁移旧版 20×11 存档到平面无限世界（原巢保持 (5,9) 原位，四周解锁无限延展！）
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const src = d.grid[r][c];
          const cell = this.getCell(r, c, true);
          const bSpec = BUILDINGS[src.type];
          const lv = src.level || 1;
          const mhp = bSpec ? this.getBuildingMaxHp(src.type, lv) : null;
          cell.type = src.type;
          cell.hard = !!src.hard;
          cell.hidden = src.type === 'soil' ? (src.hidden || null) : null;
          cell.revealed = true;
          cell.level = lv;
          cell.hp = mhp ? Math.min(mhp, src.hp ?? mhp) : null;
          cell.maxHp = mhp;
          cell.constructing = src.constructing ? { ...src.constructing, workerOnSite: false } : null;
          cell.upgrading = src.upgrading ? { ...src.upgrading, workerOnSite: false } : null;
          cell.digging = false; cell.digActive = false; cell.digProgress = 0; cell.digCostPaid = 0;
          this._touchCell(cell, src.type !== 'soil');
        }
      }
      this.revealAround(QUEEN_R, QUEEN_C, 9.5);
    }

    if (this.tutorialStep < 2 && this.fungus < 12) {
      this.fungus = 18;
      this.starving = false;
      this.saveToStorage();
    }
    this.markTerrainDirty();
    return true;
  }

  loadFromStorage() {
    if (typeof localStorage === 'undefined') return false;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      return this.applySerializedData(JSON.parse(raw));
    } catch { return false; }
  }

  exportSaveCode() {
    const payload = JSON.stringify({ v: 9, run: this.serializeState(), meta: this.meta });
    if (typeof Buffer !== 'undefined') return 'ANT9:' + Buffer.from(payload, 'utf8').toString('base64');
    return 'ANT9:' + btoa(unescape(encodeURIComponent(payload)));
  }

  importSaveCode(code) {
    try {
      const trimmed = String(code || '').trim();
      if (!trimmed.startsWith('ANT9:')) return { ok: false, msg: '无效存档码（必须以 ANT9: 开头）' };
      const b64 = trimmed.slice(5);
      const json = typeof Buffer !== 'undefined'
        ? Buffer.from(b64, 'base64').toString('utf8')
        : decodeURIComponent(escape(atob(b64)));
      const parsed = JSON.parse(json);
      if (!parsed || !parsed.run) return { ok: false, msg: '存档码数据损坏' };
      if (parsed.meta) {
        this.meta = { ...this.loadMeta(), ...parsed.meta };
        this.saveMeta();
      }
      if (!this.applySerializedData(parsed.run)) return { ok: false, msg: '存档地图结构不兼容' };
      this.saveToStorage(true);
      sfx.levelup();
      return { ok: true, msg: `💾 存档码导入成功！已恢复【${FACTIONS[this.faction].name} · 纪元 ${this.era}】进度！` };
    } catch {
      return { ok: false, msg: '存档码解析失败，请检查是否复制完整' };
    }
  }

  clearSave(opts = {}) {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
    this._saveDirty = false;
    if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_KEY);
    this.resetFresh(opts);
    this.saveToStorage(true);
  }

  hasTech(id) { return this.unlockedTechs.has(id); }
  hasRelic(id) { return Array.isArray(this.relics) && this.relics.includes(id); }

  // ===================== V12 蚂蚁将军自主孕育、多将席位、器官定向培养与融合体系 =====================
  get general() { return this.getActiveGeneral(); }

  getActiveGeneral() {
    if (!Array.isArray(this.generals) || this.generals.length === 0) {
      this.activeGeneralId = null;
      return null;
    }
    let found = this.generals.find(g => g.id === this.activeGeneralId);
    if (!found) {
      found = this.generals[0];
      this.activeGeneralId = found.id;
    }
    return found;
  }

  maxGeneralSlots() {
    if (isDemoEdition()) return EDITION_CFG.demoMaxGenerals;
    return this.hasTech('hero_terror') ? 4 : 3;
  }

  isNodeDemoLocked(nodeId) {
    return isDemoEdition() && nodeId > EDITION_CFG.demoMaxNodeId;
  }

  isZoneDemoLocked(tier) {
    return isDemoEdition() && tier > EDITION_CFG.demoMaxZoneTier;
  }

  isTechDemoLocked(t) {
    return isDemoEdition() && !!t && t.tier > EDITION_CFG.demoMaxTechTier;
  }

  countGeneralCocoons() {
    return this.cocoons.filter(co => co.role === 'general').length;
  }

  hasGeneralTrait(traitId, gen = null) {
    const g = gen || this.getActiveGeneral();
    return !!(g && !g.injured && Array.isArray(g.traits) && g.traits.includes(traitId));
  }

  getGeneralCombatStats(gen = null) {
    const g = gen || this.getActiveGeneral();
    if (!g) return null;
    const rar = GENERAL_RARITIES[g.rarity] || GENERAL_RARITIES.rare;
    const lvOff = Math.max(0, (g.level || 1) - 1);
    const metaWarlord = this.metaLv('warlord');
    const wombHp = this.hasTech('hero_womb') ? 65 : 0;
    const wombAtk = this.hasTech('hero_womb') ? 7 : 0;
    const crestHp = this.hasRelic('royal_crest') ? 80 : 0;

    let hpMul = 1.0, atkMul = 1.0, spdMul = 1.0;
    let crit = 0.08 + (g.trainCrit || 0);
    let dmgReduce = (g.trainDR || 0);
    let lifesteal = 0;
    let cdMul = 1.0;
    let acidDmgMul = 1.0;
    let bossBonus = 0;
    let killHealPct = 0;
    let regenPct = 0;
    let knockbackMul = 1.0;
    let armyAtkMul = 1.0, armyHpMul = 1.0, armySpdMul = 1.0;

    const traits = Array.isArray(g.traits) ? g.traits : [];
    for (const tid of traits) {
      if (tid === 'titan_jaw') { atkMul *= 1.22; knockbackMul *= 1.8; }
      else if (tid === 'adamant_carapace') { hpMul *= 1.26; dmgReduce += 0.14; }
      else if (tid === 'blood_frenzy') { lifesteal += 0.18; }
      else if (tid === 'lightning_reflex') { spdMul *= 1.18; crit += 0.22; }
      else if (tid === 'acid_sovereign') { cdMul *= 0.82; acidDmgMul *= 1.45; }
      else if (tid === 'war_banner') { armyAtkMul *= 1.14; armyHpMul *= 1.12; }
      else if (tid === 'executioner') { bossBonus += 0.28; killHealPct += 0.30; }
      else if (tid === 'phoenix_shell') { regenPct += 0.025; }
    }

    if (this.hasTech('hero_solo')) { cdMul *= 0.76; lifesteal += 0.18; }
    if (this.hasTech('hero_marshal')) { armyAtkMul *= 1.16; armyHpMul *= 1.16; armySpdMul *= 1.15; }
    if (this.hasRelic('royal_crest')) { cdMul *= 0.80; }
    if (this.hasRelic('titan_mandible')) { atkMul *= 1.16; knockbackMul *= 1.5; }

    const formSpd = g.form === 'mantis' ? 20 : (g.form === 'venom_lord' ? 6 : 0);
    const maxHp = Math.round(((g.baseHp || 215) + Math.round(lvOff * 52 * rar.growth) + (g.trainHp || 0) + wombHp + crestHp + metaWarlord * 25) * hpMul);
    const atk = Math.round(((g.baseAtk || 23) + Math.round(lvOff * 6.5 * rar.growth) + (g.trainAtk || 0) + wombAtk + metaWarlord * 3) * atkMul);
    const spd = Math.round(((g.baseSpd || 98) + (g.trainSpd || 0) + formSpd) * spdMul);
    const power = Math.round(maxHp * 0.72 + atk * 7.8 + spd * 0.55 + crit * 140 + dmgReduce * 240 + lifesteal * 210);

    return {
      maxHp, atk, spd,
      crit: Math.min(0.75, crit),
      dmgReduce: Math.min(0.55, dmgReduce),
      lifesteal: Math.min(0.50, lifesteal),
      cdMul: Math.max(0.45, cdMul),
      acidDmgMul, bossBonus, killHealPct, regenPct, knockbackMul,
      armyAtkMul, armyHpMul, armySpdMul, power
    };
  }

  _createGeneral(catalyst = 'none', bldgLevel = 1) {
    let wRare = 52, wEpic = 31, wLeg = 13, wMyth = 4;
    if (bldgLevel >= 2) { wRare -= 10; wEpic += 4; wLeg += 4; wMyth += 2; }
    if (bldgLevel >= 3) { wRare -= 10; wEpic += 2; wLeg += 5; wMyth += 3; }
    if (catalyst && catalyst !== 'none') { wRare -= 10; wEpic += 5; wLeg += 3.5; wMyth += 1.5; }
    if (catalyst === 'amber') { wRare -= 14; wLeg += 9; wMyth += 5; }
    wRare = Math.max(10, wRare);
    if (this.hasTech('hero_blood')) { wEpic *= 1.8; wLeg *= 2.1; wMyth *= 2.4; }
    const totalW = wRare + wEpic + wLeg + wMyth;
    let roll = Math.random() * totalW;
    let rarity = 'rare';
    if ((roll -= wRare) < 0) rarity = 'rare';
    else if ((roll -= wEpic) < 0) rarity = 'epic';
    else if ((roll -= wLeg) < 0) rarity = 'legendary';
    else rarity = 'mythic';

    const rar = GENERAL_RARITIES[rarity];
    const usedNames = new Set(this.generals.map(x => x.name));
    let name = '';
    for (let t = 0; t < 12; t++) {
      const cand = `${GEN_PREFIXES[Math.floor(Math.random() * GEN_PREFIXES.length)]}·${GEN_SUFFIXES[Math.floor(Math.random() * GEN_SUFFIXES.length)]}`;
      if (!usedNames.has(cand)) { name = cand; break; }
    }
    if (!name) name = `${GEN_PREFIXES[Math.floor(Math.random() * GEN_PREFIXES.length)]}·王将${this.generals.length + 1}`;

    const lvMul = 1 + (bldgLevel - 1) * 0.08;
    const jitter = () => 0.92 + Math.random() * 0.16;
    const catHp = catalyst === 'beetle_core' ? 24 : (catalyst === 'amber' ? 16 : 0);
    const catAtk = catalyst === 'acid_sac' ? 4 : (catalyst === 'amber' ? 3 : 0);
    const catSpd = catalyst === 'honeydew' ? 8 : 0;

    const baseHp = Math.round(210 * rar.baseMul * lvMul * jitter() + catHp);
    const baseAtk = Math.round(22 * rar.baseMul * lvMul * jitter() + catAtk);
    const baseSpd = Math.round(96 * (1 + (rar.baseMul - 1) * 0.32) * (0.95 + Math.random() * 0.10) + catSpd);

    const catPools = {
      beetle_core: ['adamant_carapace', 'titan_jaw', 'phoenix_shell'],
      acid_sac: ['acid_sovereign', 'blood_frenzy', 'executioner'],
      honeydew: ['war_banner', 'alchemist_aura', 'earth_shaker', 'lightning_reflex'],
      amber: ['titan_jaw', 'war_banner', 'phoenix_shell', 'executioner']
    };
    const traits = [];
    const pref = catPools[catalyst];
    if (pref && Math.random() < 0.72) {
      traits.push(pref[Math.floor(Math.random() * pref.length)]);
    }
    while (traits.length < rar.traitCount) {
      const tk = GENERAL_TRAIT_KEYS[Math.floor(Math.random() * GENERAL_TRAIT_KEYS.length)];
      if (!traits.includes(tk)) traits.push(tk);
    }

    const unlockedForms = ['royal'];
    let form = 'royal';
    if (catalyst === 'acid_sac' && (rarity === 'legendary' || rarity === 'mythic') && Math.random() < 0.45) {
      unlockedForms.push('venom_lord');
      form = 'venom_lord';
    }

    return {
      id: _uid++,
      name, rarity,
      level: 1, xp: 0, nextXp: 100,
      form, unlockedForms, traits,
      baseHp, baseAtk, baseSpd,
      trainHp: 0, trainAtk: 0, trainSpd: 0, trainDR: 0, trainCrit: 0, trainCount: 0,
      kills: 0, battles: 0,
      injured: false, healTimer: 0
    };
  }

  queueBreedGeneral(r, c, catalyst = 'none') {
    let mr = r, mc = c;
    const cell = this.peekCell(mr, mc);
    if (!cell || cell.type !== 'molt_pool') {
      let found = null;
      this.forEachLoadedCell((cl, rr, cc) => { if (cl.type === 'molt_pool') { found = { r: rr, c: cc }; return false; } }, true);
      if (!found) return { ok: false, msg: '请先在蚁巢建造【斗兽蜕皮池】后再孕育蚂蚁将军！' };
      mr = found.r; mc = found.c;
    }
    const maxSlots = this.maxGeneralSlots();
    if (this.generals.length + this.countGeneralCocoons() >= maxSlots) {
      if (isDemoEdition()) {
        return { ok: false, demoLocked: true, feature: 'general_breeding', msg: `免费试玩版限育 ${maxSlots} 位初始主将！解锁完整版 (${EDITION_CFG.priceLabel}) 开放 3–4 将军同槽与王血融合！` };
      }
      return { ok: false, msg: `将军殿席位已满 (${this.generals.length + this.countGeneralCocoons()}/${maxSlots})，可点【虫王威压】扩至 4 席或融合旧将！` };
    }
    if (this.cocoons.filter(co => co.r === mr && co.c === mc).length >= 2) {
      return { ok: false, msg: '该蜕皮池已有 2 枚虫茧正在孕育，请待破茧后再投入！' };
    }
    const fCost = 12;
    if (this.eggs.gold < 1) return { ok: false, msg: '缺少【👑皇家金卵】！请先在炼蜜坊熬皇家王浆喂蚁后产金卵。' };
    if (this.fungus < fCost) return { ok: false, msg: `育将菌粮不足！孕育黄金王茧需 皇家金卵×1 + 菌粮 ${fCost}` };

    let catLabel = '纯正王血';
    if (catalyst === 'beetle_core') {
      if (this.organs.beetle_core < 1) return { ok: false, msg: '催化剂【独角仙髓】不足' };
      this.organs.beetle_core--; catLabel = '独角仙髓催化(偏重甲/巨颚)';
    } else if (catalyst === 'acid_sac') {
      if (this.organs.acid_sac < 1) return { ok: false, msg: '催化剂【火蚁酸囊】不足' };
      this.organs.acid_sac--; catLabel = '火蚁酸囊催化(偏酸王/狂战)';
    } else if (catalyst === 'honeydew') {
      if (this.organs.honeydew < 1) return { ok: false, msg: '催化剂【琥珀蜜露】不足' };
      this.organs.honeydew--; catLabel = '蜜露催化(偏统帅/内政光环)';
    } else if (catalyst === 'amber') {
      if (this.amber < 2) return { ok: false, msg: '催化剂【琥珀提纯】需消耗 2 枚琥珀' };
      this.amber -= 2; catLabel = '琥珀提纯(传奇/太古暴涨!)';
    } else {
      catalyst = 'none';
    }

    this.eggs.gold--;
    this.fungus -= fCost;
    const baseSec = 18.0;
    const maxTimer = +(Math.max(6.5, baseSec * (this.hasTech('hero_womb') ? 0.70 : 1.0) * (this.hasLaw('gene_overclock') ? 0.78 : 1.0))).toFixed(1);
    const cocoon = { id: _uid++, r: mr, c: mc, role: 'general', tier: 'gold', catalyst, cluster: false, timer: 0, maxTimer, nudgeCd: 0 };
    this.cocoons.push(cocoon);
    sfx.horn();
    this.saveToStorage();
    return { ok: true, cocoon, msg: `👑 投入【皇家金卵】与【${catLabel}】！黄金王茧开始在蜕皮池孕育（${maxTimer}s 后破茧，轻拍可催孵）！` };
  }

  setActiveGeneral(id) {
    const g = this.generals.find(x => x.id === id);
    if (!g) return { ok: false, msg: '未找到该将军' };
    this.activeGeneralId = g.id;
    sfx.pop();
    this.saveToStorage();
    return { ok: true, general: g, msg: `👑 已任命【${g.name}】为当前出征主将与母巢镇守统帅！` };
  }

  trainGeneral(id, kind) {
    const g = this.generals.find(x => x.id === id);
    if (!g) return { ok: false, msg: '未找到该将军' };
    const maxTrains = 6 + (g.level - 1) * 2;
    if ((g.trainCount || 0) >= maxTrains) {
      return { ok: false, msg: `该将军当前等级已达器官吸收上限 (${g.trainCount}/${maxTrains})，请出征升级后再投喂！` };
    }
    if (this.fungus < 6) return { ok: false, msg: '定向特训需额外消耗 6 菌粮作为营养底液' };
    if (kind === 'shell') {
      if (this.organs.beetle_core < 1) return { ok: false, msg: '需：独角仙髓×1 + 菌粮×6' };
      this.organs.beetle_core--; this.fungus -= 6;
      g.trainHp = (g.trainHp || 0) + 32;
      g.trainDR = Math.min(0.24, +((g.trainDR || 0) + 0.02).toFixed(2));
      g.trainCount = (g.trainCount || 0) + 1;
      sfx.levelup(); this.saveToStorage();
      return { ok: true, msg: `🦴 投喂独角仙髓成功！【${g.name}】永久获得 生命+32、减伤+2%！` };
    }
    if (kind === 'acid') {
      if (this.organs.acid_sac < 1) return { ok: false, msg: '需：火蚁酸囊×1 + 菌粮×6' };
      this.organs.acid_sac--; this.fungus -= 6;
      g.trainAtk = (g.trainAtk || 0) + 5;
      g.trainCrit = Math.min(0.24, +((g.trainCrit || 0) + 0.03).toFixed(2));
      g.trainCount = (g.trainCount || 0) + 1;
      sfx.acid(); this.saveToStorage();
      return { ok: true, msg: `🧪 投喂火蚁酸囊成功！【${g.name}】永久获得 攻击+5、暴击+3%！` };
    }
    if (kind === 'honey') {
      if (this.organs.honeydew < 1) return { ok: false, msg: '需：琥珀蜜露×1 + 菌粮×6' };
      this.organs.honeydew--; this.fungus -= 6;
      g.trainSpd = (g.trainSpd || 0) + 6;
      g.trainHp = (g.trainHp || 0) + 14;
      g.trainAtk = (g.trainAtk || 0) + 2;
      g.injured = false; g.healTimer = 0;
      g.trainCount = (g.trainCount || 0) + 1;
      sfx.levelup(); this.saveToStorage();
      return { ok: true, msg: `🍯 蜜露特训成功！【${g.name}】移速+6、生命+14、攻+2 并瞬间康复！` };
    }
    return { ok: false, msg: '未知特训项目' };
  }

  rerollGeneralTraits(id) {
    if (isDemoEdition()) {
      return { ok: false, demoLocked: true, feature: 'general_breeding', msg: `【基因洗练词条】为完整版 (${EDITION_CFG.priceLabel}) 专属功能！` };
    }
    const g = this.generals.find(x => x.id === id);
    if (!g) return { ok: false, msg: '未找到该将军' };
    if (this.amber < 1 || this.fungus < 10) return { ok: false, msg: '基因洗练词条需消耗【琥珀×1 + 菌粮×10】' };
    this.amber -= 1;
    this.fungus -= 10;
    const rar = GENERAL_RARITIES[g.rarity] || GENERAL_RARITIES.rare;
    const targetCount = Math.max(rar.traitCount, (g.traits || []).length);
    const oldKey = (g.traits || []).slice().sort().join(',');
    let next = [];
    for (let tries = 0; tries < 10; tries++) {
      next = [];
      while (next.length < Math.min(3, targetCount)) {
        const tk = GENERAL_TRAIT_KEYS[Math.floor(Math.random() * GENERAL_TRAIT_KEYS.length)];
        if (!next.includes(tk)) next.push(tk);
      }
      if (next.slice().sort().join(',') !== oldKey) break;
    }
    g.traits = next;
    sfx.levelup();
    this.saveToStorage();
    const names = next.map(k => `${GENERAL_TRAITS[k].icon}${GENERAL_TRAITS[k].name}`).join(' / ');
    return { ok: true, traits: next, msg: `🧬 基因洗练完成！【${g.name}】觉醒全新词条：${names}！` };
  }

  switchGeneralForm(id, formKey) {
    if (isDemoEdition() && formKey !== 'royal') {
      return { ok: false, demoLocked: true, feature: 'general_breeding', msg: `【${GENERAL_FORMS[formKey]?.name || formKey}】高阶形态为完整版 (${EDITION_CFG.priceLabel}) 专属！` };
    }
    const g = this.generals.find(x => x.id === id);
    if (!g || !GENERAL_FORMS[formKey]) return { ok: false, msg: '无效将军或形态' };
    if (!Array.isArray(g.unlockedForms)) g.unlockedForms = ['royal'];
    if (g.unlockedForms.includes(formKey)) {
      g.form = formKey;
      sfx.pop(); this.saveToStorage();
      return { ok: true, msg: `⚔️ 【${g.name}】切换至【${GENERAL_FORMS[formKey].icon}${GENERAL_FORMS[formKey].name}】形态！` };
    }
    if (formKey === 'mantis') {
      if (this.organs.mantis_blade < 1) return { ok: false, msg: '解锁【翠镰刀螂】需消耗：刀螂核心×1（攻克虫王窟掉落）' };
      this.organs.mantis_blade--;
      g.unlockedForms.push('mantis');
      g.form = 'mantis';
      sfx.horn(); this.saveToStorage();
      return { ok: true, msg: `🦗 蜕皮觉醒！【${g.name}】永久解锁【翠镰刀螂】双刀瞬步形态！` };
    }
    if (formKey === 'venom_lord') {
      if (this.organs.acid_sac < 2 || this.amber < 2) return { ok: false, msg: '解锁【腐酸毒王】需消耗：火蚁酸囊×2 + 琥珀×2' };
      this.organs.acid_sac -= 2; this.amber -= 2;
      g.unlockedForms.push('venom_lord');
      g.form = 'venom_lord';
      sfx.horn(); this.saveToStorage();
      return { ok: true, msg: `☠️ 毒腺蜕变！【${g.name}】永久解锁【腐酸毒王】酸雨天降形态！` };
    }
    return { ok: false, msg: '未知形态' };
  }

  fuseGeneral(srcId, tgtId) {
    if (isDemoEdition()) {
      return { ok: false, demoLocked: true, feature: 'general_breeding', msg: `【王血吞噬融合】为完整版 (${EDITION_CFG.priceLabel}) 专属功能！` };
    }
    if (srcId === tgtId) return { ok: false, msg: '不能与自身融合' };
    const sIdx = this.generals.findIndex(x => x.id === srcId);
    const tgt = this.generals.find(x => x.id === tgtId);
    if (sIdx < 0 || !tgt) return { ok: false, msg: '未找到融合双方将军' };
    const src = this.generals[sIdx];
    this.generals.splice(sIdx, 1);

    const xpGain = Math.round(90 + (src.level || 1) * 55);
    tgt.trainHp = (tgt.trainHp || 0) + Math.round((src.trainHp || 0) * 0.5) + 16;
    tgt.trainAtk = (tgt.trainAtk || 0) + Math.round((src.trainAtk || 0) * 0.5) + 3;
    tgt.trainSpd = (tgt.trainSpd || 0) + Math.round((src.trainSpd || 0) * 0.5);

    const notes = [`经验+${xpGain}`, '生命+16/攻+3'];
    const newTraits = (src.traits || []).filter(t => !(tgt.traits || []).includes(t));
    if (newTraits.length > 0 && (tgt.traits || []).length < 3) {
      const inherited = newTraits[Math.floor(Math.random() * newTraits.length)];
      tgt.traits.push(inherited);
      notes.push(`继承词条【${GENERAL_TRAITS[inherited].icon}${GENERAL_TRAITS[inherited].name}】`);
    } else {
      tgt.baseHp = (tgt.baseHp || 215) + 20;
      tgt.baseAtk = (tgt.baseAtk || 23) + 4;
      notes.push('血脉淬炼(底值+20血/+4攻)');
    }
    const order = ['rare', 'epic', 'legendary', 'mythic'];
    const sRank = order.indexOf(src.rarity), tRank = order.indexOf(tgt.rarity);
    if (tRank >= 0 && tRank < 3 && (sRank > tRank || Math.random() < 0.25)) {
      tgt.rarity = order[tRank + 1];
      notes.push(`✨品阶升华→${GENERAL_RARITIES[tgt.rarity].icon}${GENERAL_RARITIES[tgt.rarity].name}`);
    }
    for (const f of (src.unlockedForms || [])) {
      if (!tgt.unlockedForms.includes(f)) tgt.unlockedForms.push(f);
    }
    const xpRes = this.grantGeneralXp(xpGain, tgt);
    if (xpRes.leveled > 0) notes.push(`升至 Lv.${tgt.level}!`);
    if (this.activeGeneralId === srcId) this.activeGeneralId = tgt.id;
    sfx.horn();
    this.saveToStorage();
    return { ok: true, target: tgt, msg: `🧬 王血融合完成！【${tgt.name}】吞噬【${src.name}】精华：${notes.join(' · ')}！` };
  }

  grantGeneralXp(amount, gen = null) {
    const g = gen || this.getActiveGeneral();
    if (!g || amount <= 0) return { leveled: 0, xpAdded: 0 };
    const mul = this.hasTech('hero_blood') ? 1.45 : 1.0;
    const xpAdded = Math.round(amount * mul);
    g.xp = (g.xp || 0) + xpAdded;
    let leveled = 0;
    while (g.xp >= (g.nextXp || 100)) {
      g.xp -= (g.nextXp || 100);
      g.level = (g.level || 1) + 1;
      g.nextXp = Math.round(100 + (g.level - 1) * 70);
      g.injured = false;
      g.healTimer = 0;
      leveled++;
    }
    if (leveled > 0) sfx.levelup();
    return { leveled, xpAdded, level: g.level, name: g.name };
  }

  getEnemyMultiplier() {
    const eraM = getEraMeta(this.era).enemyScale;
    const diffM = (DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal).enemyMul;
    return +(eraM * diffM).toFixed(2);
  }

  getBuildingMaxHp(type, level = 1) {
    const spec = BUILDINGS[type];
    if (!spec) return 100;
    const lvMul = level === 3 ? 2.15 : (level === 2 ? 1.55 : 1.0);
    const facMul = this.faction === 'royal' ? 1.15 : 1.0;
    const relMul = this.hasRelic('spike_fort') ? 1.40 : 1.0;
    const techMul = this.hasTech('army_fortress') ? 1.35 : 1.0;
    return Math.round((spec.maxHp || 100) * lvMul * facMul * relMul * techMul);
  }

  getBuildTime(key) {
    const spec = BUILDINGS[key];
    if (!spec) return 8.0;
    const base = spec.buildTime || 8.0;
    const mul = (this.hasLaw('overtime_dig') ? 0.72 : 1.0)
      * (this.hasTech('dig_mandible') ? 0.82 : 1.0)
      * (this.hasRelic('auto_hive') ? 0.65 : 1.0);
    return +(Math.max(2.6, base * mul)).toFixed(1);
  }

  getUpgradeCost(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !BUILDINGS[cell.type]) return null;
    const lv = cell.level || 1;
    if (lv >= 3) return null;
    const spec = BUILDINGS[cell.type];
    const disc = Math.max(0.65, 1 - this.metaLv('blueprint') * 0.06);
    const nextLv = lv + 1;
    const clay = Math.max(4, Math.round(spec.costClay * (nextLv === 2 ? 0.9 : 1.4) * disc));
    const amber = (spec.costAmber || 0) + (nextLv === 3 ? 2 : 1);
    const timeMul = (this.hasLaw('overtime_dig') ? 0.75 : 1.0) * (this.hasRelic('auto_hive') ? 0.65 : 1.0);
    const duration = +(Math.max(4.0, (nextLv === 2 ? 9.0 : 13.0) * timeMul)).toFixed(1);
    return { nextLv, clay, amber, duration };
  }

  upgradeBuilding(r, c) {
    const cell = this.peekCell(r, c);
    if (cell && cell.upgrading) return { ok: false, msg: `该设施正在升阶施工中（剩 ${Math.max(0.1, cell.upgrading.duration - cell.upgrading.progress).toFixed(1)}s）` };
    const cost = this.getUpgradeCost(r, c);
    if (!cost) return { ok: false, msg: '该设施已达最高满阶 Lv.3！' };
    if (this.clay < cost.clay || this.amber < cost.amber) {
      return { ok: false, msg: `升阶 Lv.${cost.nextLv} 资源不足（需粘土 ${cost.clay} + 琥珀 ${cost.amber}）` };
    }
    this.clay -= cost.clay;
    this.amber -= cost.amber;
    cell.upgrading = {
      nextLv: cost.nextLv,
      progress: 0,
      duration: cost.duration,
      clayPaid: cost.clay,
      amberPaid: cost.amber,
      workerOnSite: false
    };
    this._touchCell(cell, true);
    sfx.dig();
    this.saveToStorage();
    return { ok: true, upgrading: true, duration: cost.duration, level: cost.nextLv, msg: `🔨 工蚁开始扩建【${BUILDINGS[cell.type].name}】至 Lv.${cost.nextLv}（预计 ${cost.duration}s）！` };
  }

  cancelUpgrade(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !cell.upgrading) return { ok: false, msg: '该设施当前未在升阶施工中' };
    const up = cell.upgrading;
    this.clay = Math.min(this.maxClayCap(), this.clay + (up.clayPaid || 0));
    this.amber += (up.amberPaid || 0);
    cell.upgrading = null;
    this._touchCell(cell, true);
    sfx.pop();
    this.saveToStorage();
    return { ok: true, msg: `已取消升阶施工，全额退还粘土 +${up.clayPaid}${up.amberPaid ? `、琥珀 +${up.amberPaid}` : ''}！` };
  }

  completeUpgrade(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !cell.upgrading || !BUILDINGS[cell.type]) return null;
    const nextLv = cell.upgrading.nextLv;
    cell.upgrading = null;
    cell.level = nextLv;
    cell.maxHp = this.getBuildingMaxHp(cell.type, cell.level);
    cell.hp = cell.maxHp;
    this._touchCell(cell, true);
    this.stats.buildingsUpgraded = (this.stats.buildingsUpgraded || 0) + 1;
    let achTxt = '';
    if (cell.level >= 3) {
      const a = this.unlockAchievement('lv3_bldg');
      if (a) achTxt = ` 🏆达成成就【${a.name}】(+${a.reward}永久基因点)`;
    }
    sfx.levelup();
    this.markTerrainDirty(r, c);
    this.saveToStorage();
    return { r, c, level: cell.level, name: BUILDINGS[cell.type].name, msg: `⬆️ 【${BUILDINGS[cell.type].name}】竣工升阶至 Lv.${cell.level}！（耐久 ${cell.maxHp}，效能大幅质变）${achTxt}` };
  }

  rollRelicChoices() {
    const pool = RELICS.filter(r => !this.relics.includes(r.id));
    if (!pool.length) return null;
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    this.pendingRelicChoices = copy.slice(0, 3).map(r => r.id);
    return this.pendingRelicChoices.map(id => RELICS.find(r => r.id === id));
  }

  pickRelic(id) {
    const rel = RELICS.find(r => r.id === id);
    if (!rel || this.relics.includes(id)) return { ok: false, msg: '无效遗物' };
    this.relics.push(id);
    this.pendingRelicChoices = null;
    // 若拿到【骨刺堡垒学】，立刻刷新全部现有建筑上限耐久
    if (id === 'spike_fort') {
      this.forEachLoadedCell(cell => {
        if (BUILDINGS[cell.type]) {
          cell.maxHp = this.getBuildingMaxHp(cell.type, cell.level || 1);
          cell.hp = cell.maxHp;
        }
      }, true);
    }
    let achTxt = '';
    if (this.relics.length >= 3) {
      const a = this.unlockAchievement('relic_collector');
      if (a) achTxt = ` 🏆达成成就【${a.name}】(+${a.reward}永久基因点)`;
    }
    sfx.levelup();
    this.saveToStorage();
    return { ok: true, msg: `🏺 装备远古遗物【${rel.icon}${rel.name}】：${rel.desc}${achTxt}` };
  }

  calcCampaignGrade() {
    const diff = DIFFICULTIES[this.difficulty] || DIFFICULTIES.normal;
    const cleared = Math.max(0, this.clearedNodes.size - 1);
    const score = cleared * 120 + this.unlockedTechs.size * 55 + this.relics.length * 90 + (this.stats.buildingsUpgraded || 0) * 60 + (this.era - 1) * 350;
    const grade = score >= 2100 ? 'S' : score >= 1350 ? 'A' : score >= 750 ? 'B' : 'C';
    const earnedMeta = Math.max(2, Math.round((cleared * 1.1 + this.era * 3 + this.relics.length * 1.0 + (this.clearedNodes.has(11) ? 5 : 0)) * diff.metaMul));
    return { grade, score, earnedMeta };
  }

  ascendNewEra(nextFaction, nextDiff) {
    const g = this.calcCampaignGrade();
    this.meta.genePoints += g.earnedMeta;
    this.meta.totalWins = (this.meta.totalWins || 0) + 1;
    const nextEra = this.era + 1;
    if (nextEra > this.meta.highestEra) this.meta.highestEra = nextEra;
    const a = this.unlockAchievement('era_ascend');
    this.saveMeta();
    this.resetFresh({
      faction: nextFaction || this.faction,
      difficulty: nextDiff || this.difficulty,
      era: nextEra,
      skipTutorial: true
    });
    this.saveToStorage(true);
    sfx.horn();
    return {
      ok: true,
      earnedMeta: g.earnedMeta + (a ? a.reward : 0),
      eraMeta: getEraMeta(nextEra),
      msg: `🕊️ 婚飞迁徙成功！获得永久基因点 +${g.earnedMeta}${a ? `（成就 +${a.reward}）` : ''}，已率领【${FACTIONS[this.faction].name}】踏入【${getEraMeta(nextEra).name}】！`
    };
  }

  hasLaw(id) {
    return this.laws && (this.laws.ration === id || this.laws.labor === id || this.laws.doctrine === id);
  }

  enactLaw(slot, id) {
    const group = IMPERIAL_LAWS.find(g => g.slot === slot);
    const opt = group && group.options.find(o => o.id === id);
    if (!group || !opt) return { ok: false, msg: '无效帝国法典' };
    if (this.laws[slot] === id) return { ok: false, msg: `【${opt.name}】已在施行中` };
    const isSwitch = !!this.laws[slot];
    if (isSwitch) {
      if (this.evoPoints < 1 || this.fungus < 8) {
        return { ok: false, msg: '改颁法典将引发巢内动荡，需消耗【进化点×1 + 菌粮×8】' };
      }
      this.evoPoints -= 1;
      this.fungus -= 8;
    }
    this.laws[slot] = id;
    let achTxt = '';
    if (this.laws.ration && this.laws.labor && this.laws.doctrine) {
      const a = this.unlockAchievement('first_law');
      if (a) achTxt = ` 🏆达成成就【${a.name}】(+${a.reward}永久基因点)`;
    }
    sfx.horn();
    this.saveToStorage();
    return { ok: true, msg: `📜 已颁布帝国法典【${opt.icon}${opt.name}】！${opt.pro}（${opt.con}）${achTxt}` };
  }

  getAvailableSoldiers() { return this.roster.filter(s => !s.injured && !s.foraging); }
  countInjured() { return this.roster.filter(s => s.injured).length; }
  countForaging() { return this.roster.filter(s => s.foraging).length; }

  healAllInjured() {
    const wounded = this.roster.filter(s => s.injured);
    if (!wounded.length) return { ok: false, msg: '当前没有负伤兵蚁，全军状态完好！' };
    if (this.organs.honeydew < 1 || this.fungus < 4) {
      return { ok: false, msg: '急诊救治需消耗【蜜露×1 + 菌粮×4】' };
    }
    this.organs.honeydew -= 1;
    this.fungus -= 4;
    for (const s of wounded) { s.injured = false; s.healTimer = 0; s.hp = s.maxHp; }
    sfx.levelup();
    this.saveToStorage();
    return { ok: true, count: wounded.length, msg: `💊 蜜露急诊完成！${wounded.length} 名负伤兵蚁全员康复归队！` };
  }

  addMiasma(amount) {
    this.miasma = Math.max(0, Math.min(100, this.miasma + amount));
  }

  cleanMiasma() {
    if (this.miasma < 5) return { ok: false, msg: '巢内空气清新，无需额外大扫除' };
    if (this.fungus < 4) return { ok: false, msg: '调度工蚁大扫除需消耗 4 菌粮' };
    this.fungus -= 4;
    this.miasma = Math.max(0, this.miasma - 24);
    sfx.pop();
    this.saveToStorage();
    return { ok: true, msg: `🧹 工蚁完成巢穴大扫除！腐瘴骤降 -24（当前 ${Math.round(this.miasma)}%）！` };
  }

  damageBuilding(r, c, dmg) {
    const cell = this.peekCell(r, c);
    if (!cell || !BUILDINGS[cell.type]) return null;
    const spec = BUILDINGS[cell.type];
    if (cell.maxHp == null) { cell.maxHp = spec.maxHp || 100; cell.hp = cell.maxHp; }
    cell.hp = Math.max(0, cell.hp - dmg);
    if (cell.hp <= 0) {
      const name = spec.name;
      cell.type = 'floor'; cell.level = 1; cell.hp = null; cell.maxHp = null; cell.upgrading = null;
      this.cocoons = this.cocoons.filter(co => !(co.r === r && co.c === c));
      this.addMiasma(6);
      this._touchCell(cell, true);
      this.markTerrainDirty(r, c);
      sfx.alarm();
      this.saveToStorage();
      return { destroyed: true, name };
    }
    return { destroyed: false, hp: cell.hp, maxHp: cell.maxHp, name: spec.name };
  }

  repairBuilding(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !BUILDINGS[cell.type] || !cell.maxHp || cell.hp >= cell.maxHp) {
      return { ok: false, msg: '该建筑完好无损，无需修复' };
    }
    const ratio = (cell.maxHp - cell.hp) / cell.maxHp;
    const cost = Math.max(2, Math.ceil(ratio * 5));
    if (this.clay < cost) return { ok: false, msg: `粘土不足（修复需 ${cost} 粘土）` };
    this.clay -= cost;
    cell.hp = cell.maxHp;
    this._touchCell(cell, true);
    sfx.build();
    this.saveToStorage();
    return { ok: true, cost, msg: `🔧 耗 ${cost} 粘土修缮【${BUILDINGS[cell.type].name}】至满耐久！` };
  }

  canUnlockTech(t) {
    if (!t) return { status: 'locked', affordable: false, reason: '未知天赋' };
    if (this.hasTech(t.id)) return { status: 'unlocked', affordable: false, reason: '已解锁' };
    if (this.isTechDemoLocked(t)) {
      return { status: 'demo_locked', affordable: false, demoLocked: true, reason: `完整版 (${EDITION_CFG.priceLabel}) 解锁 T3–T4 流派终极天赋` };
    }
    if (t.exclusiveWith && this.hasTech(t.exclusiveWith)) {
      const ex = TECH_TREE.find(x => x.id === t.exclusiveWith);
      return { status: 'excluded', affordable: false, reason: `与【${ex ? ex.name : t.exclusiveWith}】互斥（可洗点重修）` };
    }
    if (t.req && !this.hasTech(t.req)) {
      const prev = TECH_TREE.find(x => x.id === t.req);
      return { status: 'locked', affordable: false, reason: `需先点【${prev ? prev.name : t.req}】` };
    }
    if (t.reqAny && !t.reqAny.some(rid => this.hasTech(rid))) {
      return { status: 'locked', affordable: false, reason: '需先点亮本系第 3 层任一流派' };
    }
    const affordable = this.evoPoints >= t.costEvo && this.amber >= t.costAmber;
    return { status: affordable ? 'available' : 'cant_afford', affordable, reason: affordable ? '可立即演化' : `需 🧬${t.costEvo}${t.costAmber ? ` + 💎${t.costAmber}` : ''}` };
  }

  unlockTech(id) {
    const t = TECH_TREE.find(x => x.id === id);
    if (!t) return { ok: false, msg: '未知科技' };
    const st = this.canUnlockTech(t);
    if (st.status === 'unlocked') return { ok: false, msg: '已演化该天赋' };
    if (st.status === 'demo_locked') return { ok: false, demoLocked: true, feature: 'tech_capstones', msg: st.reason };
    if (st.status === 'excluded' || st.status === 'locked') return { ok: false, msg: st.reason };
    if (!st.affordable) {
      return { ok: false, msg: `资源不足（需进化点 ${t.costEvo}${t.costAmber ? ` + 琥珀 ${t.costAmber}` : ''}）` };
    }
    this.evoPoints -= t.costEvo;
    this.amber -= t.costAmber;
    this.unlockedTechs.add(id);

    // 既有兵蚁与洞穴建筑即时生效回顾加成！
    if (id === 'army_shell') {
      for (const s of this.roster) { s.maxHp = Math.round(s.maxHp * 1.18); s.hp = s.maxHp; }
    } else if (id === 'army_acid') {
      for (const s of this.roster) s.atk = Math.round(s.atk * 1.18);
    } else if (id === 'army_swift') {
      for (const s of this.roster) { s.spd = Math.round(s.spd * 1.18); s.crit = Math.min(0.75, (s.crit || 0.06) + 0.12); }
    } else if (id === 'army_fortress') {
      this.forEachLoadedCell(cell => {
        if (BUILDINGS[cell.type]) {
          const oldM = cell.maxHp || this.getBuildingMaxHp(cell.type, cell.level || 1);
          const newM = this.getBuildingMaxHp(cell.type, cell.level || 1);
          cell.maxHp = newM;
          cell.hp = Math.min(newM, (cell.hp || oldM) + Math.max(0, newM - oldM));
        }
      }, true);
    }

    sfx.levelup();
    const tutMsg = this.advanceTutorial(3);
    this.saveToStorage();
    return { ok: true, msg: `🧬 演化解锁【${t.name}】：${t.desc}${tutMsg}` };
  }

  resetTechTree() {
    if (this.unlockedTechs.size === 0) return { ok: false, msg: '当前尚未演化任何技能，无需洗点！' };
    if (this.fungus < 8) return { ok: false, msg: '洗点重修需消耗 8 菌粮（全额返还进化点与琥珀）' };
    let refundEvo = 0, refundAmber = 0;
    const hadShell = this.hasTech('army_shell');
    const hadAcid = this.hasTech('army_acid');
    const hadSwift = this.hasTech('army_swift');
    for (const id of this.unlockedTechs) {
      const t = TECH_TREE.find(x => x.id === id);
      if (t) { refundEvo += t.costEvo || 0; refundAmber += t.costAmber || 0; }
    }
    this.fungus -= 8;
    this.unlockedTechs.clear();
    this.evoPoints += refundEvo;
    this.amber += refundAmber;

    // 同步回退旧兵蚁与建筑的回顾加成，杜绝重复洗点刷数值
    for (const s of this.roster) {
      if (hadShell) { s.maxHp = Math.max(30, Math.round(s.maxHp / 1.18)); s.hp = Math.min(s.hp, s.maxHp); }
      if (hadAcid)  { s.atk = Math.max(6, Math.round(s.atk / 1.18)); }
      if (hadSwift) { s.spd = Math.max(36, Math.round(s.spd / 1.18)); s.crit = Math.max(0.06, +((s.crit || 0.18) - 0.12).toFixed(2)); }
    }
    this.forEachLoadedCell(cell => {
      if (BUILDINGS[cell.type]) {
        cell.maxHp = this.getBuildingMaxHp(cell.type, cell.level || 1);
        cell.hp = Math.min(cell.hp ?? cell.maxHp, cell.maxHp);
      }
    }, true);

    sfx.horn();
    this.saveToStorage();
    return { ok: true, refundEvo, refundAmber, msg: `🔄 技能树洗点完成！全额退还 🧬进化点 +${refundEvo}${refundAmber ? `、💎琥珀 +${refundAmber}` : ''}，可重新规划流派！` };
  }

  advanceTutorial(stepId) {
    if (this.tutorialStep !== stepId) return '';
    this.tutorialStep++;
    let bonus = '';
    if (stepId === 0) { this.fungus += 10; bonus = ' · 指引奖励：菌粮+10！'; }
    else if (stepId === 1) { this.clay += 8; bonus = ' · 指引奖励：粘土+8！'; }
    else if (stepId === 2) { this.evoPoints += 1; bonus = ' · 指引奖励：进化点+1！'; }
    else if (stepId === 3) { this.organs.honeydew += 1; bonus = ' · 指引奖励：蜜露+1！'; }
    else if (stepId === 4) { this.organs.royal_jelly += 1; bonus = ' · 🎉 完成全部新手指引！奖励【皇家王浆】×1！'; }
    this.saveToStorage();
    return bonus;
  }

  _initGrid() {
    this.chunks = new Map();
    this.pois = new Map();
    this.discoveredPois = {};
    this.exploredBounds = { minR: 0, maxR: 10, minC: 0, maxC: 19 };
    // 预生成中央与周边 8 个分块，让玩家四周即刻环绕墓穴/菌林/遗朝等精彩地下场景！
    for (let cy = -1; cy <= 1; cy++) {
      for (let cx = -1; cx <= 1; cx++) this.getChunk(cx, cy, true);
    }

    const carve = [
      [3,8],[3,9],[3,10],[3,11],[4,8],[4,9],[4,10],[4,11],
      [5,8],[5,9],[5,10],[5,11],[6,8],[6,9],[6,10],[6,11],[7,8],[7,9],[7,10],[7,11],
      [4,6],[4,7],[5,6],[5,7],[6,6],[6,7],[7,6],[7,7],
      [4,12],[4,13],[5,12],[5,13],[6,12],[6,13],[7,12],[7,13]
    ];
    for (const [r, c] of carve) {
      const cell = this.getCell(r, c, true);
      cell.type = 'floor'; cell.hard = false; cell.hidden = null; cell.revealed = true;
      this._touchCell(cell, true);
    }

    const qCore = this.getCell(5, 9, true); qCore.type = 'queen_core'; this._touchCell(qCore, true);
    for (const [pr, pc] of [[4,9],[6,9],[5,10],[4,10],[6,10]]) {
      const pad = this.getCell(pr, pc, true); pad.type = 'queen_pad'; this._touchCell(pad, true);
    }

    if (this.faction !== 'nomad') {
      const fg = this.getCell(4, 6, true);
      fg.type = 'fungus'; fg.level = 1;
      fg.maxHp = this.getBuildingMaxHp('fungus', 1); fg.hp = fg.maxHp;
      this._touchCell(fg, true);
    }
    const sp = this.getCell(4, 13, true);
    sp.type = 'shield_pool'; sp.level = 1;
    sp.maxHp = this.getBuildingMaxHp('shield_pool', 1); sp.hp = sp.maxHp;
    this._touchCell(sp, true);

    // 固定 [3,6] 地下水脉供新手指引第1步，并点亮初始产房视野（四周迷雾留待逐步掘进！）
    const tutSpring = this.getCell(3, 6, true);
    tutSpring.type = 'soil'; tutSpring.hidden = 'spring'; tutSpring.hard = false;
    this._touchCell(tutSpring, false);
    for (const [r, c] of carve) this.revealAround(r, c, 2.8);
    // 保证首屏内浅层表土额外散落几处惊喜盲盒
    const innerVeins = [
      [2, 9, 'amber_vein'], [8, 12, 'grub'], [5, 4, 'spring'], [2, 13, 'amber_vein'], [8, 6, 'royal_cache']
    ];
    for (const [vr, vc, vh] of innerVeins) {
      const vcCell = this.getCell(vr, vc, true);
      if (vcCell && vcCell.type === 'soil' && !vcCell.poiId) {
        vcCell.hidden = vh;
        this._touchCell(vcCell, false);
      }
    }
  }

  _initStarterArmy() {
    for (let i = 0; i < 2; i++) this.roster.push(this._createSoldier('shield', 'blue', false));
    this.roster.push(this._createSoldier('acid', 'blue', false));
    this.roster.push(this._createSoldier('assassin', 'blue', false));
    if (this.faction === 'nomad') {
      this.roster.push(this._createSoldier('shield', 'blue', false));
      this.roster.push(this._createSoldier('assassin', 'purple', false));
    }
  }

  _createSoldier(role, tier, clusterBonus = false, bldgLevel = 1) {
    const hKey = role === 'shield' ? 'shield_pool' : role === 'acid' ? 'acid_pool' : 'wind_nest';
    const hm = HATCHERY_META[hKey];
    const base = role === 'shield'
      ? { hp: 108, atk: 12, spd: 52, range: 22 }
      : role === 'acid'
      ? { hp: 62,  atk: 17, spd: 56, range: 106 + hm.bonusRange }
      : { hp: 72,  atk: 22, spd: 92, range: 22 };

    const metaBlood = 1 + this.metaLv('bloodline') * 0.05;
    const lvMul = bldgLevel === 3 ? 1.22 : (bldgLevel === 2 ? 1.10 : 1.0);
    const armorMul = (1 + (this.hArmor / 100) * 0.55) * (this.hasTech('army_shell') ? 1.18 : 1.0) * metaBlood * lvMul;
    const acidMul  = (1 + (this.hAcid / 100) * 0.50)  * (this.hasTech('army_acid') ? 1.18 : 1.0) * metaBlood * lvMul;
    const furyMul  = (1 + (this.hFury / 100) * 0.35)  * (this.hasTech('army_swift') ? 1.18 : 1.0);
    const clusterMul = clusterBonus ? 1.12 : 1.0;

    let trait = null;
    let tHp = 1, tAtk = 1, tSpd = 1, lifesteal = 0;
    let crit = 0.06 + hm.bonusCrit + (this.hasTech('army_swift') ? 0.12 : 0);
    if (tier === 'purple') {
      trait = PURPLE_TRAITS[Math.floor(Math.random() * PURPLE_TRAITS.length)];
      tHp = trait.hpMul; tAtk = trait.atkMul; tSpd = trait.spdMul;
      lifesteal = trait.lifesteal; crit += trait.crit;
    }

    const maxHp = Math.round(base.hp * armorMul * tHp * clusterMul);
    const atk = Math.round(base.atk * acidMul * tAtk * clusterMul);
    const spd = Math.round(base.spd * furyMul * tSpd);

    return {
      id: _uid++, role, tier, trait,
      hp: maxHp, maxHp, atk, spd, range: base.range,
      lifesteal, crit,
      damageReduce: hm.damageReduce,
      backlineBonus: hm.backlineBonus,
      battles: 0,
      vetRank: 0, // 0:新兵 | 1:精锐老兵(>=2战) | 2:皇家卫队长(>=5战)
      injured: false,
      healTimer: 0,
      foraging: false,
      slotX: null, slotY: null
    };
  }

  // 实时预览各孵化器在当前激素/科技/集群下的精准兵种面板（供建造与孵化界面展示）
  previewSoldierStats(role, clusterBonus = false) {
    const hKey = role === 'shield' ? 'shield_pool' : role === 'acid' ? 'acid_pool' : 'wind_nest';
    const hm = HATCHERY_META[hKey];
    const base = role === 'shield'
      ? { hp: 108, atk: 12, spd: 52, range: 22 }
      : role === 'acid'
      ? { hp: 62,  atk: 17, spd: 56, range: 106 + hm.bonusRange }
      : { hp: 72,  atk: 22, spd: 92, range: 22 };
    const armorMul = (1 + (this.hArmor / 100) * 0.55) * (this.hasTech('army_shell') ? 1.18 : 1.0);
    const acidMul  = (1 + (this.hAcid / 100) * 0.50)  * (this.hasTech('army_acid') ? 1.18 : 1.0);
    const furyMul  = (1 + (this.hFury / 100) * 0.35)  * (this.hasTech('army_swift') ? 1.18 : 1.0);
    const clusterMul = clusterBonus ? 1.12 : 1.0;
    return {
      hp: Math.round(base.hp * armorMul * clusterMul),
      atk: Math.round(base.atk * acidMul * clusterMul),
      spd: Math.round(base.spd * furyMul),
      range: base.range,
      critPct: Math.round((0.06 + hm.bonusCrit + (this.hasTech('army_swift') ? 0.12 : 0)) * 100),
      hatchSec: +((clusterBonus ? 7.6 : 10.5) * (this.hasLaw('gene_overclock') ? 0.72 : 1.0)).toFixed(1)
    };
  }

  // 大沙盘据点战力对比评估（联动 V12 自主多将体系与战力面板）
  assessNodePower(nodeId) {
    const n = WORLD_NODES[nodeId];
    if (!n || n.kind === 'home') return null;
    const gen = this.getActiveGeneral();
    if (!gen) {
      return {
        label: '尚未孕育主将',
        color: '#ff7878',
        advice: '请先在【炼蜜坊】熬皇家王浆→喂蚁后产【皇家金卵】→在【斗兽蜕皮池】亲手结茧孵出主将再出征！'
      };
    }
    const gs = this.getGeneralCombatStats(gen);
    const genScore = gs ? gs.power : 240;
    if (n.isBossOnly) {
      const ratio = genScore / Math.max(1, n.enemyGenHp * 0.78);
      if (ratio >= 1.05) return { label: '单挑胜算大', color: '#9eff85', advice: `主将【${gen.name} Lv.${gen.level}】战力达标，躲开红圈即可稳斩虫王！` };
      if (ratio >= 0.78) return { label: '旗鼓相当', color: '#ffd257', advice: '建议走位躲红圈，或先在蜕皮池投喂器官培养主将/点【育将血统】科技' };
      return { label: '强敌预警', color: '#ff7878', advice: '建议先培养主将词条与器官属性，或融合升级后再闯虫王窟！' };
    }
    const mod = this.getNodeModifier(nodeId);
    const convoyExtra = mod.id === 'convoy' ? 240 : 0;
    const avail = this.getAvailableSoldiers();
    const lawMul = (this.hasLaw('royal_feast') ? 1.11 : 1.0) * (this.hasLaw('strict_ration') ? 0.94 : 1.0) * (this.hasLaw('iron_discipline') ? 1.08 : 1.0);
    const marshalMul = (gs ? (gs.armyAtkMul + gs.armyHpMul) * 0.5 : 1.0);
    const armyScore = avail.reduce((sum, s) => sum + (s.maxHp * 0.7 + s.atk * 4.5 + (s.tier === 'purple' ? 48 : 0) + (s.isChosen ? 55 : 0)) * lawMul * marshalMul, 0);
    const eMul = this.getEnemyMultiplier();
    const myPower = Math.round(genScore + armyScore);
    const enemyPower = Math.round((n.enemyGenHp * 1.15 + (n.meleeCount * 118 + n.rangedCount * 112) * (n.enemyScale || 1) + convoyExtra) * eMul);
    const ratio = myPower / Math.max(1, enemyPower);
    const injNote = this.countInjured() > 0 ? `（另有${this.countInjured()}伤兵休养中）` : '';
    if (ratio >= 1.12) return { label: '优势碾压', color: '#9eff85', advice: `可战兵力 ${myPower} vs 敌军 ${enemyPower}${injNote}，可放心出征！` };
    if (ratio >= 0.86) return { label: '势均力敌', color: '#ffd257', advice: `可战兵力 ${myPower} vs 敌军 ${enemyPower}${injNote}，斩将破胆+药水可稳胜` };
    return { label: '敌强我弱', color: '#ff7878', advice: `可战兵力 ${myPower} vs 敌军 ${enemyPower}${injNote}，先建巢孵紫兵/治伤兵再战！` };
  }

  // ===================== 无限平面 4向 A* 寻路（支持任意正负坐标 + 节点上限防卡顿！） =====================
  findPath(sr, sc, tr, tc, stopAdjacent = false) {
    const startCell = this.peekCell(sr, sc);
    if (!startCell) return [];
    const isWalkable = cell => cell && cell.type !== 'soil';
    const isGoal = (r, c) => stopAdjacent
      ? (Math.abs(r - tr) + Math.abs(c - tc) === 1 && isWalkable(this.peekCell(r, c)))
      : (r === tr && c === tc);
    if (isGoal(sr, sc)) return [];

    const kOf = (r, c) => `${r},${c}`;
    const startKey = kOf(sr, sc);
    const open = [{ r: sr, c: sc, k: startKey, g: 0, f: Math.abs(sr - tr) + Math.abs(sc - tc) }];
    const gScore = new Map([[startKey, 0]]);
    const prev = new Map();
    const closed = new Set();
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
    let goalKey = null;
    let steps = 0;
    const MAX_STEPS = 560;

    while (open.length > 0 && steps++ < MAX_STEPS) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) if (open[i].f < open[bestIdx].f) bestIdx = i;
      const cur = open[bestIdx];
      open[bestIdx] = open[open.length - 1];
      open.pop();
      if (closed.has(cur.k)) continue;
      closed.add(cur.k);

      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr, nc = cur.c + dc;
        const nk = kOf(nr, nc);
        if (closed.has(nk)) continue;
        const nCell = this.peekCell(nr, nc);
        if (!isWalkable(nCell)) continue;
        const ng = cur.g + 1;
        if (ng < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, ng);
          prev.set(nk, cur);
          if (isGoal(nr, nc)) {
            goalKey = nk;
            prev.set('__goal__', { r: nr, c: nc, k: nk });
            break;
          }
          open.push({ r: nr, c: nc, k: nk, g: ng, f: ng + Math.abs(nr - tr) + Math.abs(nc - tc) });
        }
      }
      if (goalKey) break;
    }

    if (!goalKey) return [];
    const pts = [];
    let node = prev.get('__goal__');
    while (node && node.k !== startKey) {
      pts.push({ r: node.r, c: node.c, x: node.c * TILE_SZ + 16, y: node.r * TILE_SZ + 16 });
      node = prev.get(node.k);
    }
    pts.reverse();
    return pts;
  }

  getNeighbors(r, c, create = false) {
    const out = [];
    for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nb = this.getCell(r + dr, c + dc, create);
      if (nb) out.push(nb);
    }
    return out;
  }

  getCellSynergy(r, c, buildKey) {
    const nbs = this.getNeighbors(r, c);
    if (buildKey === 'fungus') {
      const hasSpring = nbs.some(n => n.type === 'spring');
      const hasAcid = nbs.some(n => n.type === 'acid_pool');
      let mul = 1.0;
      const tags = [];
      if (hasSpring) { mul += 1.0; tags.push({ good: true, text: '💧 紧邻地下水脉：产粮 +100%' }); }
      if (hasAcid && this.faction !== 'venom')   { mul -= 0.5; tags.push({ good: false, text: '☣️ 紧邻酸液池：毒气污染 -50%' }); }
      return { mul: Math.max(0.5, mul), tags };
    }
    if (buildKey === 'shield_pool' || buildKey === 'acid_pool' || buildKey === 'wind_nest') {
      const sameNb = nbs.some(n => n.type === buildKey);
      const tags = [];
      if (sameNb) tags.push({ good: true, text: '✨ 同类温床集群：孵化+35% / 属性+12%' });
      if (buildKey === 'acid_pool' && nbs.some(n => n.type === 'fungus')) {
        tags.push({ good: false, text: '☣️ 警告：会污染相邻真菌圃 (-50%)' });
      }
      return { cluster: sameNb, tags };
    }
    return { mul: 1.0, cluster: false, tags: [] };
  }

  maxFungusCap() {
    let fBonus = 0, sanBonus = 0;
    this.forEachLoadedCell(cell => {
      const lv = cell.level || 1;
      if (cell.type === 'fungus') fBonus += 18 + (lv - 1) * 10;
      if (cell.type === 'sanitizer') sanBonus += lv === 3 ? 46 : (lv === 2 ? 28 : 14);
    }, true);
    const outer = Math.max(0, this.clearedNodes.size - 1);
    const baseCap = 52 + fBonus + sanBonus + outer * 8 + this.metaLv('granary') * 12;
    return Math.round(baseCap * (this.hasTech('eco_store') ? 1.35 : 1.0));
  }

  maxClayCap() {
    let bCount = 0, carved = 0;
    this.forEachLoadedCell(cell => {
      if (cell.type !== 'soil') carved++;
      if (BUILDINGS[cell.type]) bCount++;
    }, true);
    const baseCap = 36 + bCount * 10 + Math.floor(Math.max(0, carved - 36) / 14) * 6;
    return Math.round(baseCap * (this.hasTech('eco_store') ? 1.35 : 1.0));
  }

  getMarchCost(nodeId) {
    const n = WORLD_NODES[nodeId];
    if (!n || n.kind === 'home') return 0;
    const isDef = !!(this.underAttackNode && this.underAttackNode.nodeId === nodeId);
    const availCnt = this.getAvailableSoldiers().length;
    const base = n.isBossOnly ? 4 : Math.max(4, Math.ceil(availCnt * 0.9));
    const droughtMul = (this.season === 'drought' && !this.hasRelic('geo_core')) ? 1.5 : 1.0;
    const defMul = isDef ? 0.5 : 1.0;
    const nomadMul = this.faction === 'nomad' ? 0.5 : 1.0;
    return Math.max(2, Math.round(base * droughtMul * defMul * nomadMul));
  }

  payMarchRations(nodeId) {
    const cost = this.getMarchCost(nodeId);
    if (this.fungus < cost) {
      return { ok: false, cost, msg: `行军口粮不足！出征需备干粮 ${cost} 菌粮（当前仅 ${this.fungus}）` };
    }
    this.fungus -= cost;
    this.saveToStorage();
    return { ok: true, cost };
  }

  calcEconomyFlow() {
    let fungusProd = 0;
    const techEcoMul = (this.hasTech('eco_fungus') ? 1.30 : 1.0)
      * (this.hasTech('eco_overdrive') ? 1.25 : 1.0)
      * (this.hasGeneralTrait('alchemist_aura') ? 1.18 : 1.0);
    const rainMul = this.rainBuff > 0 ? 1.60 : 1.0;
    const lawProdMul = this.hasLaw('eco_harmony') ? 1.12 : 1.0;
    const miasmaMul = this.faction === 'venom' ? 1.0 : (this.miasma >= 70 ? 0.65 : (this.miasma >= 35 ? 0.85 : 1.0));
    const geoImmune = this.hasRelic('geo_core');
    this.forEachLoadedCell((cell, r, c) => {
      if (cell.type === 'fungus') {
        const lv = cell.level || 1;
        const lvMul = lv === 3 ? 2.0 : (lv === 2 ? 1.45 : 1.0);
        const coldMul = (this.season === 'cold' && lv < 3 && !geoImmune) ? 0.60 : 1.0;
        const syn = this.getCellSynergy(r, c, 'fungus');
        const hasSpring = syn.mul > 1.0;
        const droughtMul = (this.season === 'drought' && !hasSpring && !geoImmune) ? 0.50 : 1.0;
        fungusProd += 2.8 * lvMul * syn.mul * techEcoMul * rainMul * coldMul * droughtMul * lawProdMul * miasmaMul;
      }
    }, true);
    const tradeMul = (1 + this.metaLv('trade') * 0.10) * (this.hasRelic('merchant_seal') ? 1.40 : 1.0);
    let mapFungus = 0;
    for (const id of this.clearedNodes) {
      const n = WORLD_NODES[id];
      if (n && n.tribute && n.tribute.fungus) mapFungus += n.tribute.fungus * tradeMul;
    }
    fungusProd += mapFungus;

    let upkeep = 1.5 + this.workersCount * 0.22;
    const overPurp = this.hasLaw('gene_overclock') ? 1.15 : 1.0;
    for (const s of this.roster) {
      upkeep += (s.tier === 'purple' ? 0.85 * overPurp : 0.48) + (s.injured ? 0.35 : 0);
    }
    if (this.hasTech('eco_upkeep')) upkeep *= 0.72;
    if (this.hasLaw('strict_ration')) upkeep *= 0.75;
    if (this.hasLaw('royal_feast')) upkeep *= 1.30;

    const cap = this.maxFungusCap();
    const safeCap = Math.round(cap * 0.75);
    const sanReduce = Math.max(0.35, 1 - this.countBuildings('sanitizer') * 0.22);
    const rationReduce = (this.hasLaw('strict_ration') ? 0.60 : 1.0) * (this.hasTech('eco_store') ? 0.50 : 1.0);
    const rawSpoil = this.fungus > safeCap ? Math.max(1, Math.floor((this.fungus - safeCap) * 0.14 * sanReduce * rationReduce)) : 0;

    const acidPools = this.countBuildings('acid_pool');
    let sanClean = 0;
    this.forEachLoadedCell(cell => {
      if (cell.type === 'sanitizer') {
        const lv = cell.level || 1;
        sanClean += lv === 3 ? 8.0 : (lv === 2 ? 5.2 : 3.2);
      }
    }, true);
    const popExcess = Math.max(0, this.workersCount + this.roster.length - 11);
    const eraMiasma = getEraMeta(this.era).miasmaMul;
    const rawGain = (acidPools * 0.85 + rawSpoil * 0.9 + popExcess * 0.20) * (this.hasLaw('overtime_dig') ? 1.35 : 1.0) * eraMiasma;
    const rawClean = sanClean + (this.hasLaw('eco_harmony') ? 1.5 : 0) + (this.hasRelic('auto_hive') ? 1.8 : 0) + 0.35;
    const miasmaDelta = Math.round((rawGain - rawClean) * 10) / 10;

    const net = Math.round((fungusProd - upkeep - rawSpoil) * 10) / 10;
    return {
      prod: Math.round(fungusProd * 10) / 10,
      mapProd: Math.round(mapFungus * 10) / 10,
      upkeep: Math.round(upkeep * 10) / 10,
      spoil: rawSpoil,
      cap,
      miasmaDelta,
      net
    };
  }

  countBuildings(key) {
    let n = 0;
    this.forEachLoadedCell(cell => { if (cell.type === key) n++; }, true);
    return n;
  }

  maxGuardCap() {
    let capBonus = 0;
    this.forEachLoadedCell(cell => {
      if (cell.type === 'shield_pool' || cell.type === 'acid_pool' || cell.type === 'wind_nest') {
        const lv = cell.level || 1;
        capBonus += lv === 3 ? 8 : (lv === 2 ? 6 : 4);
      }
    }, true);
    return Math.min(80, 6 + capBonus + (this.hasTech('army_cap') ? 8 : 0));
  }

  armyCounts() {
    const res = { shield: 0, acid: 0, assassin: 0, purple: 0 };
    for (const u of this.roster) { res[u.role]++; if (u.tier === 'purple') res.purple++; }
    return res;
  }

  // ===================== 无限平面环形递增耗时挖掘 + 人力并行约束 =====================
  isAdjacentToCarved(r, c) {
    return this.getNeighbors(r, c, false).some(n => n.type !== 'soil');
  }

  getDigSpec(r, c) {
    const zone = getZoneInfo(r, c, this.worldSeed);
    const techMul = (this.hasTech('dig_mandible') ? 0.72 : 1.0) * (this.hasTech('dig_quake') ? 0.78 : 1.0);
    const genMul = this.hasGeneralTrait('earth_shaker') ? 0.78 : 1.0;
    const lawMul = this.hasLaw('overtime_dig') ? 0.68 : (this.hasLaw('eco_harmony') ? 1.10 : 1.0);
    const lampRadius = this.hasTech('dig_abyss') ? 9.5 : 5.5;
    const lampMul = this.hasNearbyLamp(r, c, lampRadius) ? 0.78 : 1.0;
    const spdMul = techMul * genMul * lawMul * lampMul;
    const workerCut = (this.hasTech('dig_mandible') ? 2 : 0) + (this.hasTech('dig_abyss') ? 3 : 0);
    const minWorkers = Math.max(1, zone.minWorkers - workerCut);
    return {
      fungus: zone.fungusCost,
      minWorkers,
      duration: +(Math.max(1.8, zone.digSec * spdMul)).toFixed(1),
      zone,
      lampBoost: lampMul < 1.0
    };
  }

  countActiveDigs() {
    let n = 0;
    this.forEachLoadedCell(cell => { if (cell.digging) n++; }, true);
    return n;
  }

  maxConcurrentDigs() {
    return Math.max(2, Math.floor(this.workersCount * 0.65)) + (this.hasLaw('overtime_dig') ? 1 : 0);
  }

  canDig(r, c) {
    const cell = this.getCell(r, c, true);
    return !!cell && cell.type === 'soil' && !cell.digging && this.isAdjacentToCarved(r, c);
  }

  reserveDig(r, c) {
    const cell = this.getCell(r, c, true);
    // 再次点击正在挖掘中的格子可取消并退还菌粮
    if (cell && cell.type === 'soil' && cell.digging) {
      cell.digging = false;
      cell.digActive = false;
      cell.digProgress = 0;
      this.fungus += cell.digCostPaid || 0;
      cell.digCostPaid = 0;
      return { ok: false, cancelled: true, msg: '已取消挖掘并全额退还菌粮' };
    }
    if (!this.canDig(r, c)) return { ok: false, msg: '该土块暂无法挖掘' };
    if (this.countActiveDigs() >= this.maxConcurrentDigs()) {
      return { ok: false, msg: `工蚁人力已满！同时最多挖掘 ${this.maxConcurrentDigs()} 格（多孵工蚁可提升并行掘进数）` };
    }
    const spec = this.getDigSpec(r, c);
    if (this.isZoneDemoLocked(spec.zone.tier)) {
      return {
        ok: false, demoLocked: true, feature: 'deep_strata',
        msg: `【${spec.zone.name}】属于深层地底，解锁完整版 (${EDITION_CFG.priceLabel}) 即可无限向下掘进！`
      };
    }
    if (this.workersCount < spec.minWorkers) {
      return { ok: false, msg: `【${spec.zone.name}】岩层过硬！需至少 ${spec.minWorkers} 只工蚁（或点亮【强颚破岩 / 深渊钻颚】降门槛）` };
    }
    if (this.fungus < spec.fungus) {
      return { ok: false, msg: `菌粮不足！掘进【${spec.zone.short}】需 ${spec.fungus} 菌粮` };
    }
    this.fungus -= spec.fungus;
    cell.digging = true;
    cell.digActive = false;
    cell.digProgress = 0;
    cell.digDuration = spec.duration;
    cell.digCostPaid = spec.fungus;
    this._touchCell(cell, false);
    sfx.dig();
    return { ok: true, cost: spec.fungus, duration: spec.duration, hard: spec.zone.tier >= 1, zone: spec.zone };
  }

  // 每帧推进土块挖掘进度（暴雨/寒潮/饥荒均会实打实拖慢掘进效率！）
  advanceDigProgress(r, c, dt) {
    const cell = this.peekCell(r, c);
    if (!cell || !cell.digging || cell.type !== 'soil') return null;
    const rainSlow = this.rainBuff > 0 ? 0.75 : 1.0;
    const coldSlow = this.season === 'cold' ? 0.75 : 1.0;
    const starveSlow = this.starving ? 0.60 : 1.0;
    cell.digProgress += dt * rainSlow * coldSlow * starveSlow;
    if (cell.digProgress >= cell.digDuration) {
      return this.completeDig(r, c);
    }
    return null;
  }

  _rollDigSurprise(r, c, zone) {
    const tierScale = 1 + zone.tier * 0.30 + (zone.abyssRank || 0) * 0.35;
    const tMul = this.hasTech('dig_treasure') ? 1.65 : 1.0;
    const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊', royal_jelly: '👑皇家王浆' };
    const table = [
      { id: 'wild_fungus',       w: 16 },
      { id: 'amber_pocket',      w: 12 },
      { id: 'gene_spore',        w: 9 },
      { id: 'trapped_soldier',   w: 9 },
      { id: 'buried_egg_nest',   w: 10 },
      { id: 'hot_spring_mist',   w: 9 },
      { id: 'royal_drop',        w: 11 },
      { id: 'cave_in_chain',     w: 10 },
      { id: 'wandering_cache',   w: 9 },
      { id: 'hero_elixir',       w: 7 },
      { id: 'gas_pocket',        w: 6 },
      { id: 'tunnel_ambush',     w: 6 }
    ];
    let tot = 0;
    for (const it of table) tot += it.w;
    let roll = Math.random() * tot;
    let pick = 'wild_fungus';
    for (const it of table) { if ((roll -= it.w) < 0) { pick = it.id; break; } }

    if (pick === 'wild_fungus') {
      const amt = Math.round(7 * tierScale * tMul);
      this.fungus = Math.min(this.maxFungusCap(), this.fungus + amt);
      return { kind: 'wild_fungus', msg: `🍄 挖出地底肥美野菌簇！菌粮 +${amt}！`, color: '#9eff85' };
    }
    if (pick === 'amber_pocket') {
      const amb = Math.max(1, Math.round((1 + (zone.tier >= 2 ? 1 : 0)) * (this.hasTech('dig_treasure') ? 1.5 : 1)));
      const cl = Math.round(3 * tierScale);
      this.amber += amb;
      this.clay = Math.min(this.maxClayCap(), this.clay + cl);
      sfx.coin();
      return { kind: 'amber_pocket', msg: `💎 夹层惊现零星琥珀晶簇！琥珀 +${amb}、粘土 +${cl}！`, color: '#ffd257' };
    }
    if (pick === 'gene_spore') {
      const ev = this.hasTech('dig_treasure') && Math.random() < 0.35 ? 2 : 1;
      this.evoPoints += ev;
      sfx.levelup();
      return { kind: 'gene_spore', msg: `🧬 掘出远古荧光基因孢子！🧬进化点 +${ev}！`, color: '#dab8ff' };
    }
    if (pick === 'trapped_soldier') {
      const roles = ['shield', 'acid', 'assassin'];
      const role = roles[Math.floor(Math.random() * roles.length)];
      const tier = (Math.random() < (this.hasTech('dig_treasure') ? 0.55 : 0.32)) ? 'purple' : 'blue';
      const rn = { shield: '巨颚盾蚁', acid: '喷酸蚁', assassin: '镰刀刺客' }[role];
      if (this.roster.length < this.maxGuardCap()) {
        const s = this._createSoldier(role, tier, false, 1);
        this.roster.push(s);
        sfx.hatch();
        return { kind: 'trapped_soldier', rescuedSoldier: true, msg: `🐜 挖通塌方救出被困游侠【${tier === 'purple' ? '紫品精锐' : '蓝品'}${rn}】！直接宣誓入伍！`, color: '#7ad0ff' };
      }
      this.eggs.purple += 1;
      sfx.pop();
      return { kind: 'trapped_soldier', msg: '🥚 挖通塌方发现游侠遗留【精锐紫卵】×1（军营已满转为入库）！', color: '#dab8ff' };
    }
    if (pick === 'buried_egg_nest') {
      const rEgg = Math.random();
      if (rEgg < 0.28 || (this.hasTech('dig_treasure') && rEgg < 0.45)) {
        this.eggs.purple++;
        sfx.levelup();
        return { kind: 'buried_egg_nest', msg: '🥚 挖到密封完好的远古卵窖！收获【精锐紫卵】×1！', color: '#dab8ff' };
      } else if (rEgg < 0.72) {
        this.eggs.blue += 2;
        sfx.pop();
        return { kind: 'buried_egg_nest', msg: '🥚 挖到遗弃育卵窝！收获【兵用蓝卵】×2！', color: '#7ad0ff' };
      }
      this.eggs.white += 2;
      sfx.pop();
      return { kind: 'buried_egg_nest', msg: '🥚 挖到温暖工蚁育卵窝！收获【工用白卵】×2！', color: '#f5efe1' };
    }
    if (pick === 'hot_spring_mist') {
      this.queenHp = Math.min(this.queenMaxHp, this.queenHp + 55);
      this.satiety = Math.min(100, this.satiety + 22);
      this.miasma = Math.max(0, this.miasma - 12);
      sfx.pop();
      return { kind: 'hot_spring_mist', msg: '♨️ 挖穿地热微泉！温润蒸汽令蚁后回血 +55、饱食 +22、腐瘴 -12！', color: '#6be0c8' };
    }
    if (pick === 'royal_drop') {
      const jellyCh = zone.tier >= 1 ? (this.hasTech('dig_treasure') ? 0.30 : 0.16) : 0.08;
      if (Math.random() < jellyCh) {
        this.organs.royal_jelly += 1;
        sfx.levelup();
        return { kind: 'royal_drop', msg: '👑 挖出千年凝结的天然【秘制皇家王浆】×1！速喂蚁后孕育皇家金卵！', color: '#ffd257' };
      }
      const pool = ['honeydew', 'beetle_core', 'acid_sac'];
      const ok = pool[Math.floor(Math.random() * pool.length)];
      const cnt = this.hasTech('dig_treasure') && Math.random() < 0.45 ? 2 : 1;
      this.organs[ok] += cnt;
      sfx.coin();
      return { kind: 'royal_drop', msg: `🍯 土层掘出完整巨虫器官【${nm[ok]}】×${cnt}！`, color: '#ffd257' };
    }
    if (pick === 'cave_in_chain') {
      const chainTiles = this._shatterAdjacentSoil(r, c, 2 + Math.floor(Math.random() * 2));
      if (chainTiles.length > 0) {
        sfx.buildDone();
        return { kind: 'cave_in_chain', chainTiles, msg: `💥 挖中空心溶洞引发连锁崩塌！瞬间免费震开周围 ${chainTiles.length} 格暗土！`, color: '#58e8c8' };
      }
      const cl = Math.round(6 * tierScale);
      this.clay = Math.min(this.maxClayCap(), this.clay + cl);
      return { kind: 'cave_in_chain', msg: `🧱 挖开疏松软泥层！额外收获优质粘土 +${cl}！`, color: '#e8b982' };
    }
    if (pick === 'wandering_cache') {
      const f = Math.round(8 * tierScale * tMul);
      const cl = Math.round(6 * tierScale);
      this.fungus = Math.min(this.maxFungusCap(), this.fungus + f);
      this.clay = Math.min(this.maxClayCap(), this.clay + cl);
      const pool = ['honeydew', 'beetle_core', 'acid_sac'];
      const ok = pool[Math.floor(Math.random() * pool.length)];
      this.organs[ok]++;
      sfx.coin();
      return { kind: 'wandering_cache', msg: `🧳 挖出鼹鼠商队遗失补给箱！菌粮+${f}、粘土+${cl}、${nm[ok]}+1！`, color: '#ffd257' };
    }
    if (pick === 'hero_elixir') {
      const ag = this.getActiveGeneral();
      if (ag) {
        const res = this.grantGeneralXp(60, ag);
        ag.injured = false; ag.healTimer = 0;
        sfx.levelup();
        return { kind: 'hero_elixir', msg: `✨ 挖出上古虫王精魄！主将【${ag.name}】吸收经验 +${res.xpAdded}${res.leveled ? `（突破至 Lv.${ag.level}！）` : '并消除伤势！'}`, color: '#ffd257' };
      }
      this.eggs.gold += 1;
      sfx.horn();
      return { kind: 'hero_elixir', msg: '👑 绝世奇遇！挖出沉睡的上古【皇家金卵】×1！快建【斗兽蜕皮池】亲手孵出首位将军！', color: '#ffd257' };
    }
    if (pick === 'gas_pocket') {
      if (this.faction === 'venom') {
        this.organs.acid_sac += 1;
        this.fungus = Math.min(this.maxFungusCap(), this.fungus + 8);
        return { kind: 'gas_pocket', msg: '☣️ 挖破沼气毒囊！毒沼派系反向吸收：火蚁酸囊 +1、菌粮 +8！', color: '#9eff85' };
      }
      this.addMiasma(9);
      return { kind: 'gas_pocket', msg: '💨 嘶——挖破地下沼气缝隙！巢内腐瘴上升 +9%！', color: '#ff9e66' };
    }
    // tunnel_ambush: 惊动地底掠食虫（高风险高回报，先给器官悬赏再召敌！）
    const rewardKey = Math.random() < 0.5 ? 'beetle_core' : 'acid_sac';
    this.organs[rewardKey] += 1;
    const cnt = Math.min(4, 2 + Math.floor(zone.tier / 2));
    sfx.alarm();
    return { kind: 'tunnel_ambush', spawnSpiders: cnt, guardScale: zone.guardScale, msg: `⚠️ 惊动潜伏地底的 ${cnt} 只掠食毒蛛！抢先缴获【${nm[rewardKey]}+1】，家兵迎敌！`, color: '#ff7878' };
  }

  _shatterAdjacentSoil(r, c, maxCount = 2) {
    const out = [];
    const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }
    for (const [dr, dc] of dirs) {
      if (out.length >= maxCount) break;
      const nr = r + dr, nc = c + dc;
      const nb = this.getCell(nr, nc, true);
      if (!nb || nb.type !== 'soil' || nb.digging || nb.poiId || nb.hidden === 'spring' || nb.hidden === 'ancient_relic') continue;
      nb.type = 'floor'; nb.hard = false; nb.hidden = null; nb.revealed = true;
      this._touchCell(nb, true);
      this.markTerrainDirty(nr, nc);
      const z = getZoneInfo(nr, nc, this.worldSeed);
      this.clay = Math.min(this.maxClayCap(), this.clay + Math.max(2, Math.round(z.clay * 0.7)));
      out.push([nr, nc]);
    }
    if (out.length) this.revealAround(r, c, 3.6);
    return out;
  }

  completeDig(r, c) {
    const cell = this.getCell(r, c, true);
    if (!cell || cell.type !== 'soil') return null;
    const hidden = cell.hidden;
    const zone = getZoneInfo(r, c, this.worldSeed);
    cell.digging = false;
    cell.digActive = false;
    cell.digProgress = 0;
    cell.digCostPaid = 0;
    cell.hidden = null;
    cell.hard = false;
    cell.revealed = true;

    let clayGain = zone.clay;
    let amberGain = (zone.amberBonus || 0) + (zone.amberCh > 0 && Math.random() < zone.amberCh ? 1 : 0);
    if (this.hasTech('dig_abyss') && zone.tier >= 2) {
      clayGain = Math.round(clayGain * 1.5);
      if (amberGain > 0) amberGain += Math.max(1, Math.floor(amberGain * 0.5));
      else if (Math.random() < 0.45) amberGain += 1;
    }
    let event = null;
    let discoveredPoi = null;

    if (hidden === 'spring') {
      cell.type = 'spring';
      const tut = this.advanceTutorial(0);
      const a = this.unlockAchievement('first_spring');
      const aTxt = a ? ` 🏆成就【${a.name}】+${a.reward}基因点` : '';
      event = { kind: 'spring', msg: `💧 挖通【地下水脉】！四周真菌圃产粮 +100% 且无视旱季！${tut}${aTxt}`, color: '#7ad0ff' };
    } else {
      cell.type = 'floor';
      const tierScale = 1 + zone.tier * 0.28 + (zone.abyssRank || 0) * 0.35;
      const tBonus = this.hasTech('dig_treasure') ? 1.6 : 1.0;
      if (hidden === 'amber_vein') {
        amberGain += Math.round((2 + Math.floor(zone.tier * 0.6)) * tBonus); clayGain += 3;
        event = { kind: 'amber_vein', msg: `💎 挖出【${zone.short}琥珀矿脉】！琥珀 +${amberGain}、粘土 +${clayGain}！`, color: '#ffd257' };
      } else if (hidden === 'grub') {
        const fAdd = Math.round(12 * tierScale * tBonus);
        const hAdd = this.hasTech('dig_treasure') ? 2 : 1;
        this.organs.honeydew += hAdd; this.fungus = Math.min(this.maxFungusCap(), this.fungus + fAdd);
        event = { kind: 'grub', msg: `🐛 挖出【休眠肥虫】！收获：蜜露 +${hAdd}、菌粮 +${fAdd}！`, color: '#9eff85' };
      } else if (hidden === 'spider_lair') {
        sfx.alarm();
        const cnt = Math.min(6, 3 + Math.floor(zone.tier / 2));
        event = { kind: 'spider_lair', msg: `⚠️ 警报！挖穿【${zone.short}盲蛛穴】！${cnt} 只盲蛛正扑来，家兵立即迎敌！`, color: '#ff7878', spawnSpiders: cnt, guardScale: zone.guardScale };
      } else if (hidden === 'ancient_relic') {
        this.evoPoints += 1; amberGain += 1;
        sfx.levelup();
        event = { kind: 'ancient_relic', triggerRelic: true, msg: '🏛️ 挖出【远古虫族化石】！🧬进化点 +1、琥珀 +1，并触发【远古遗物三选一】！', color: '#dab8ff' };
      } else if (hidden === 'royal_cache') {
        const organPool = ['honeydew', 'beetle_core', 'acid_sac'];
        const o1 = organPool[Math.floor(Math.random() * organPool.length)];
        const o2 = organPool[Math.floor(Math.random() * organPool.length)];
        this.organs[o1]++; this.organs[o2]++; this.eggs.purple++;
        let jellyTxt = '';
        if (this.hasTech('dig_treasure') || Math.random() < 0.35) {
          this.organs.royal_jelly++; jellyTxt = '、👑皇家王浆+1';
        }
        const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊' };
        sfx.levelup();
        event = { kind: 'royal_cache', msg: `🏺 挖出【失落王室蜜窖】！惊喜暴富：${nm[o1]}+1、${nm[o2]}+1、紫卵+1${jellyTxt}！`, color: '#ffd257' };
      } else {
        // V12 高随机万象掘进奇遇（基础 32%，寻宝大师+24%，掘地督军主将+18%！）
        const surpriseCh = Math.min(0.82, 0.32 + (this.hasTech('dig_treasure') ? 0.24 : 0) + (this.hasGeneralTrait('earth_shaker') ? 0.18 : 0));
        if (Math.random() < surpriseCh) {
          event = this._rollDigSurprise(r, c, zone);
        }
      }
    }

    // 【连锁震掘】科技：额外 22% 概率震塌相邻 1~2 格暗土！
    let quakeTiles = null;
    if (this.hasTech('dig_quake') && Math.random() < 0.22) {
      quakeTiles = this._shatterAdjacentSoil(r, c, 1 + (Math.random() < 0.45 ? 1 : 0));
      if (quakeTiles.length > 0) {
        if (!event) {
          event = { kind: 'quake_chain', chainTiles: quakeTiles, msg: `💥 【连锁震掘】触发！顺带震开相邻 ${quakeTiles.length} 格暗土！`, color: '#58e8c8' };
        } else {
          event.chainTiles = [...(event.chainTiles || []), ...quakeTiles];
          event.msg += ` 💥连锁震开+${quakeTiles.length}格！`;
        }
      }
    }

    this._touchCell(cell, true);
    this.revealAround(r, c, this.hasTech('dig_sense') ? 4.5 : 3.0);
    if (this.stats) this.stats.tilesDug = (this.stats.tilesDug || 0) + 1;

    // 检测是否打通大型地下场景（墓穴 / 失落蚁朝 / 菌林 / 晶洞 / 异族暗哨 / 虫神祭坛）！
    const touchIds = new Set();
    if (cell.poiId) touchIds.add(cell.poiId);
    for (const nb of this.getNeighbors(r, c, true)) {
      if (nb.poiId) touchIds.add(nb.poiId);
    }
    for (const pid of touchIds) {
      const dp = this.discoverPoi(pid);
      if (dp) { discoveredPoi = dp; break; }
    }

    this.clay = Math.min(this.maxClayCap(), this.clay + clayGain);
    this.amber += amberGain;
    this.markTerrainDirty(r, c);
    if (!event && !discoveredPoi) sfx.digDone();
    this.saveToStorage();
    return { clayGain, amberGain, event, discoveredPoi, zone };
  }

  getBuildCost(key) {
    const spec = BUILDINGS[key];
    if (!spec) return null;
    const disc = Math.max(0.65, 1 - this.metaLv('blueprint') * 0.06);
    const rawClay = (key === 'acid_pool' && this.faction === 'venom') ? Math.max(4, spec.costClay - 3) : spec.costClay;
    const costClay = Math.max(4, Math.round(rawClay * disc));
    const costAmber = spec.costAmber || 0;
    const forbidden = key === 'fungus' && this.faction === 'nomad';
    const reason = forbidden ? '游牧派系禁建' : '';
    return {
      clay: costClay,
      amber: costAmber,
      forbidden,
      reason,
      canAfford: !forbidden && this.clay >= costClay && this.amber >= costAmber
    };
  }

  countConstructing(key = null) {
    let n = 0;
    this.forEachLoadedCell(cell => {
      const ct = cell.constructing;
      if (ct && (!key || ct.key === key)) n++;
    }, true);
    return n;
  }

  findConstructing(key) {
    let found = null;
    this.forEachLoadedCell((cell, r, c) => {
      if (cell.constructing && cell.constructing.key === key) { found = { r, c }; return false; }
    }, true);
    return found;
  }

  countActiveWorksites() {
    let n = 0;
    this.forEachLoadedCell(cell => {
      if (cell.constructing || cell.upgrading) n++;
    }, true);
    return n;
  }

  findBestBuildTile(preferredKey = null, nearR = QUEEN_R, nearC = QUEEN_C) {
    let best = null;
    let bestScore = -1e9;
    this.forEachLoadedCell((cell, r, c) => {
      if ((cell.type !== 'floor' && cell.type !== 'poi_floor') || cell.constructing) return;
      const inEggTray = (r === 7 && c >= 8 && c <= 11);
      let score = inEggTray ? -50 : 10;
      if (preferredKey) {
        const syn = this.getCellSynergy(r, c, preferredKey);
        if (preferredKey === 'fungus') {
          if (syn.mul > 1) score += 60;
          if (syn.mul < 1) score -= 40;
        } else if (syn.cluster) {
          score += 45;
        }
        if (preferredKey === 'acid_pool' && this.getNeighbors(r, c).some(n => n.type === 'fungus') && this.faction !== 'venom') {
          score -= 35;
        }
      } else {
        if (this.getNeighbors(r, c).some(n => n.type === 'spring')) score += 25;
      }
      score -= Math.hypot(r - nearR, c - nearC) * 1.4;
      if (score > bestScore) { bestScore = score; best = { r, c }; }
    }, true);
    return best;
  }

  buildAt(r, c, key) {
    const spec = BUILDINGS[key];
    if (!spec) return { ok: false, msg: '未知建筑' };
    if (key === 'fungus' && this.faction === 'nomad') {
      return { ok: false, msg: '🔥【游牧行军蚁】派系严禁农耕！请靠征战掠夺与地表抢尸获取菌粮！' };
    }
    const cell = this.peekCell(r, c);
    if (!cell || (cell.type !== 'floor' && cell.type !== 'poi_floor')) {
      return { ok: false, msg: '只能在已挖开的洞穴空地上建造（请点暗褐空地或遗迹石砖地）' };
    }
    if (cell.constructing) {
      return { ok: false, msg: `该空地正在施工【${BUILDINGS[cell.constructing.key]?.name || '设施'}】中！` };
    }
    const cost = this.getBuildCost(key);
    if (this.clay < cost.clay || this.amber < cost.amber) {
      const lacks = [];
      if (this.clay < cost.clay) lacks.push(`粘土还差 ${cost.clay - this.clay}`);
      if (this.amber < cost.amber) lacks.push(`琥珀还差 ${cost.amber - this.amber}`);
      return { ok: false, msg: `建材不足（${lacks.join('、')} · 挖土得粘土，越远产出越丰厚）` };
    }
    this.clay -= cost.clay;
    this.amber -= cost.amber;
    const duration = this.getBuildTime(key);
    cell.constructing = {
      key,
      progress: 0,
      duration,
      clayPaid: cost.clay,
      amberPaid: cost.amber,
      workerOnSite: false
    };
    this._touchCell(cell, true);
    sfx.dig();
    const tut = this.advanceTutorial(2);
    this.saveToStorage();
    return { ok: true, constructing: true, duration, r, c, key, msg: `🔨 已开工建设【${spec.name}】（工期 ${duration}s，工蚁正赶往筑巢 · 点地基可查看或取消）！${tut}` };
  }

  cancelConstruction(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !cell.constructing) return { ok: false, msg: '该地块没有正在施工的工程' };
    const ct = cell.constructing;
    this.clay = Math.min(this.maxClayCap(), this.clay + (ct.clayPaid || 0));
    this.amber += (ct.amberPaid || 0);
    const name = BUILDINGS[ct.key]?.name || '设施';
    cell.constructing = null;
    this._touchCell(cell, true);
    sfx.pop();
    this.saveToStorage();
    return { ok: true, msg: `已取消【${name}】施工，全额退还粘土 +${ct.clayPaid}${ct.amberPaid ? `、琥珀 +${ct.amberPaid}` : ''}！` };
  }

  completeConstruction(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !cell.constructing) return null;
    const key = cell.constructing.key;
    const spec = BUILDINGS[key];
    cell.constructing = null;
    if (!spec) return null;
    cell.type = key;
    cell.level = 1;
    cell.maxHp = this.getBuildingMaxHp(key, 1);
    cell.hp = cell.maxHp;
    this._touchCell(cell, true);
    if (key === 'outpost_lamp') this.revealAround(r, c, 6.0);
    let achTxt = '';
    if (key === 'barricade' || key === 'acid_turret') {
      const a = this.unlockAchievement('first_fort');
      if (a) achTxt = ` 🏆成就【${a.name}】+${a.reward}基因点`;
    }
    sfx.buildDone();
    this.markTerrainDirty(r, c);
    const syn = this.getCellSynergy(r, c, key);
    const synTxt = syn.tags.length ? ' · ' + syn.tags.map(t => t.text).join(' ') : '';
    this.saveToStorage();
    return { r, c, key, name: spec.name, msg: `✨ 竣工建成【${spec.name}】！${synTxt}${achTxt}` };
  }

  demolishAt(r, c) {
    const cell = this.peekCell(r, c);
    if (!cell || !BUILDINGS[cell.type]) return { ok: false, msg: '该地块没有可拆除的建筑' };
    if (cell.upgrading) return { ok: false, msg: '该设施正在升阶施工中，请先取消升阶后再拆除！' };
    if (this.cocoons.some(co => co.r === r && co.c === c)) {
      return { ok: false, msg: '该温床尚有虫茧孵化中，请待破茧后再拆除！' };
    }
    const spec = BUILDINGS[cell.type];
    const clayRef = Math.floor(spec.costClay * 0.6);
    const amberRef = Math.ceil(spec.costAmber * 0.5);
    cell.type = cell.poiId ? 'poi_floor' : 'floor';
    cell.level = 1;
    cell.hp = null;
    cell.maxHp = null;
    this.clay = Math.min(this.maxClayCap(), this.clay + clayRef);
    this.amber += amberRef;
    this._touchCell(cell, true);
    this.markTerrainDirty(r, c);
    sfx.digDone();
    this.saveToStorage();
    return {
      ok: true, clayRef, amberRef,
      msg: `🧨 已拆除【${spec.name}】，回收粘土 +${clayRef}${amberRef ? `、琥珀 +${amberRef}` : ''}！`
    };
  }

  rollRandomEvent() {
    const pool = RANDOM_EVENTS.filter(ev => !ev.needCleared || this.clearedNodes.size >= 2);
    const ev = pool[Math.floor(Math.random() * pool.length)] || RANDOM_EVENTS[0];
    this.pendingEvent = ev.id;
    return ev;
  }

  getEventChoiceStatus(eventId, choiceIdx) {
    let needFungus = 0, needClay = 0;
    if (eventId === 'rainstorm' && choiceIdx === 1) needClay = 6;
    else if (eventId === 'amber_spring' && choiceIdx === 0) needFungus = 8;
    else if (eventId === 'black_market' && choiceIdx === 0) needFungus = 10;
    else if (eventId === 'black_market' && choiceIdx === 1) needClay = 8;
    else if (eventId === 'enemy_spy' && choiceIdx === 0) needFungus = 6;
    const lacks = [];
    if (this.fungus < needFungus) lacks.push(`缺菌粮${needFungus - this.fungus}`);
    if (this.clay < needClay) lacks.push(`缺粘土${needClay - this.clay}`);
    return { ok: lacks.length === 0, lackText: lacks.join(' ') };
  }

  dismissRandomEvent(eventId) {
    const ev = RANDOM_EVENTS.find(e => e.id === eventId);
    this.pendingEvent = null;
    this.eventTimer = 70 + Math.floor(Math.random() * 25);
    sfx.click();
    this.saveToStorage();
    return {
      ok: true,
      msg: ev ? `🚶 已取消事件【${ev.icon}${ev.title}】，继续经营地下蚁巢。` : '🚶 已取消本次随机事件。'
    };
  }

  resolveRandomEvent(eventId, choiceIdx) {
    const ev = RANDOM_EVENTS.find(e => e.id === eventId);
    if (!ev) return { ok: false, msg: '无效事件' };
    let msg = '';
    if (eventId === 'rainstorm') {
      if (choiceIdx === 0) {
        this.rainBuff = 56.0;
        msg = '🌧️ 已引雨水灌入真菌圃！56 秒内全巢产粮 +60%（泥土湿滑挖土 -25%）';
      } else {
        if (this.clay < 6) return { ok: false, msg: '粘土不足（需 6 粘土加固堤坝）' };
        this.clay -= 6;
        this.raidTimer += 75.0;
        this.queenHp = Math.min(this.queenMaxHp, this.queenHp + 50);
        msg = '🧱 巢口防洪堤加固完成！袭巢延迟 +75 秒、蚁后回血 +50！';
      }
    } else if (eventId === 'caravan_ambush') {
      if (choiceIdx === 0) {
        if (this.roster.length >= 8) {
          this.organs.honeydew += 2; this.amber += 1; this.evoPoints += 1;
          msg = '⚔️ 禁卫军雷霆护镖大捷！无损夺回【蜜露+2、琥珀+1、🧬进化点+1】！';
        } else {
          const blueIdx = this.roster.findIndex(s => s.tier === 'blue');
          if (blueIdx >= 0) this.roster.splice(blueIdx, 1);
          else if (this.roster.length > 0) this.roster.pop();
          this.organs.honeydew += 2; this.amber += 1;
          msg = '⚔️ 兵力吃紧苦战护镖：损失 1 名兵蚁，保住了【蜜露+2、琥珀+1】！';
        }
      } else {
        const lost = Math.min(this.fungus, 8);
        this.fungus -= lost;
        msg = `🍄 商蚁弃车撤回保全性命（损失菌粮 -${lost}）`;
      }
    } else if (eventId === 'aphid_bloom') {
      if (choiceIdx === 0) {
        this.organs.honeydew += 2; this.fungus += 14;
        msg = '🍯 满载而归！抢收【琥珀蜜露 +2、菌粮 +14】！';
      } else {
        this.evoPoints += 1; this.clay += 6;
        msg = '🧬 共生腺研究大突破！获得【🧬进化点 +1、粘土 +6】！';
      }
    } else if (eventId === 'amber_spring') {
      if (choiceIdx === 0) {
        if (this.fungus < 8) return { ok: false, msg: '菌粮不足（需 8 菌粮支撑矿工开采）' };
        this.fungus -= 8; this.amber += 2; this.clay += 8;
        msg = '💎 趁热开采成功！获得【琥珀晶 +2、粘土 +8】！';
      } else {
        this.queenHp = this.queenMaxHp; this.satiety = 100;
        this.hArmor = Math.min(100, this.hArmor + 12);
        this.hAcid = Math.min(100, this.hAcid + 12);
        this.hFury = Math.min(100, this.hFury + 12);
        msg = '👑 地热温养产房！蚁后满血满饱食，三项激素全部 +12！';
      }
    } else if (eventId === 'black_market') {
      if (choiceIdx === 0) {
        if (this.fungus < 10) return { ok: false, msg: '菌粮不足（需 10 菌粮交易）' };
        this.fungus -= 10;
        const pool = ['honeydew', 'beetle_core', 'acid_sac', 'beetle_core', 'acid_sac', 'royal_jelly'];
        const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊', royal_jelly: '👑皇家王浆' };
        const a = pool[Math.floor(Math.random() * pool.length)];
        const b = pool[Math.floor(Math.random() * pool.length)];
        this.organs[a]++; this.organs[b]++;
        msg = `🧳 黑市开箱大喜！随机抽得【${nm[a]}+1、${nm[b]}+1】！`;
      } else {
        if (this.clay < 8) return { ok: false, msg: '粘土不足（需 8 粘土交易）' };
        this.clay -= 8; this.eggs.purple += 1;
        const bonusAmber = Math.random() < 0.5;
        if (bonusAmber) this.amber += 1;
        msg = `🥚 交易成交！获得【皇家紫卵 +1】${bonusAmber ? '，商人看你爽快额外赠送【琥珀 +1】！' : '！'}`;
      }
    } else if (eventId === 'gene_flux') {
      if (choiceIdx === 0) {
        if (Math.random() < 0.65) {
          for (const s of this.roster) {
            s.maxHp = Math.round(s.maxHp * 1.10); s.hp = s.maxHp;
            s.atk = Math.round(s.atk * 1.10);
          }
          msg = '⚡ 基因良性跃迁！全体现役禁卫永久获得【生命 +10%、攻击 +10%】！';
        } else {
          this.queenHp = Math.max(40, this.queenHp - 40);
          for (const s of this.roster) s.crit = Math.min(0.65, (s.crit || 0.06) + 0.08);
          msg = '🩸 基因狂暴反噬！蚁后微损 40 HP，但全军永久获得【暴击率 +8%】！';
        }
      } else {
        this.evoPoints += 1; this.eggs.blue += 1;
        msg = '🔬 稳妥封装荧光孢子样本：获得【🧬进化点 +1、蓝卵 +1】！';
      }
    } else if (eventId === 'refugee_swarm') {
      if (choiceIdx === 0) {
        this.eggs.white += 2; this.eggs.blue += 1; this.eggs.purple += 1;
        this.pendingEvent = null;
        this.eventTimer = 85 + Math.floor(Math.random() * 28);
        sfx.alarm();
        this.saveToStorage();
        return { ok: true, spawnPursuers: 3, msg: '🌋 收编流亡蚁卵（白卵+2 蓝卵+1 紫卵+1），但 3 只赤焰追兵已杀到洞口！' };
      } else {
        this.fungus += 12; this.clay += 8;
        msg = '🧱 收取过路庇护税：和平获得【菌粮 +12、粘土 +8】！';
      }
    } else if (eventId === 'enemy_spy') {
      if (choiceIdx === 0) {
        if (this.fungus < 6) return { ok: false, msg: '菌粮不足（需 6 菌粮调度巡逻队围捕）' };
        this.fungus -= 6;
        this.raidTimer += 70;
        this.evoPoints += 1;
        const ping = this.scanNearestPoi(QUEEN_R, QUEEN_C, true);
        const intel = ping.ok ? `（拷问出遗迹坐标：向${ping.dirTxt}约 ${ping.dist} 格藏有【${ping.poi.icon}${ping.poi.name}】！）` : '';
        msg = `🕵️ 围捕审讯大获全胜！袭巢延缓 +70s、进化点 +1${intel}`;
      } else {
        const lostF = Math.min(this.fungus, 5);
        this.fungus -= lostF;
        msg = `💨 密探逃窜时顺走了 ${lostF} 点菌粮，暂未引发战斗。`;
      }
    }
    this.pendingEvent = null;
    this.eventTimer = 85 + Math.floor(Math.random() * 28);
    sfx.horn();
    this.saveToStorage();
    return { ok: true, msg };
  }

  forageWildFungus() {
    if (this.forageCd > 0) {
      return { ok: false, msg: `工蚁正在外出搜寻野菌（还需 ${Math.ceil(this.forageCd)} 秒冷却）` };
    }
    this.forageCd = 14.0;
    this.fungus += 8;
    this.starving = false;
    sfx.pop();
    this.saveToStorage();
    return { ok: true, msg: '🌿 工蚁紧急外出采回【野生菌粮 +8】！' };
  }

  tickEconomy(dt, isPeaceful = true) {
    this.ecoTimer += dt;
    if (this.stats) this.stats.playSec = (this.stats.playSec || 0) + dt;
    const coldSatietyMul = (this.season === 'cold' ? 1.45 : 1.0) * (this.hasLaw('overtime_dig') ? 1.15 : 1.0) * (this.hasTech('eco_upkeep') ? 0.75 : 1.0);
    this.satiety = Math.max(0, this.satiety - dt * 0.28 * coldSatietyMul);
    if (this.rainBuff > 0) this.rainBuff = Math.max(0, this.rainBuff - dt);
    if (this.forageCd > 0) this.forageCd = Math.max(0, this.forageCd - dt);
    if (this.scanCd > 0) this.scanCd = Math.max(0, this.scanCd - dt);
    if (this.poiPing) {
      this.poiPing.ttl -= dt;
      if (this.poiPing.ttl <= 0) this.poiPing = null;
    }

    // 伤兵自然休养康复（皇家丰膳令 +40%，战地急救包遗物翻倍！）
    const healSpd = (this.hasLaw('royal_feast') ? 1.4 : 1.0) * (this.hasRelic('battle_medic') ? 2.0 : 1.0);
    let recoveredCnt = 0;
    for (const s of this.roster) {
      if (s.injured) {
        s.healTimer = (s.healTimer || 45) - dt * healSpd;
        if (s.healTimer <= 0) { s.injured = false; s.healTimer = 0; s.hp = s.maxHp; recoveredCnt++; }
      }
    }
    // 负伤将军自然缓慢自愈（拥有【涅槃虫甲】词条自愈速度 3.2 倍！）
    for (const g of this.generals) {
      if (g.injured) {
        const phx = (g.traits && g.traits.includes('phoenix_shell')) ? 3.2 : 1.0;
        g.healTimer = (g.healTimer || 60) - dt * healSpd * phx;
        if (g.healTimer <= 0) { g.injured = false; g.healTimer = 0; recoveredCnt++; }
      }
    }
    // 和平时建筑自我修缮（自动工蚁核遗物 3 倍自修！）
    if (isPeaceful) {
      const repRate = this.hasRelic('auto_hive') ? 4.2 : 1.4;
      this.forEachLoadedCell(cell => {
        if (cell.maxHp && cell.hp < cell.maxHp) cell.hp = Math.min(cell.maxHp, cell.hp + dt * repRate);
      }, true);
    }

    // 饥荒 / 瘟疫重罚（毒沼腐酸蚁免疫瘟疫掉血！）
    const plagueHurt = this.miasma >= 70 && this.faction !== 'venom';
    if ((this.starving || plagueHurt) && this.tutorialStep >= 2) {
      const drain = (this.starving ? 1.8 : 0) + (plagueHurt ? 1.3 : 0);
      this.queenHp = Math.max(1, this.queenHp - dt * drain);
    } else if (isPeaceful && this.queenHp < this.queenMaxHp && !this.starving) {
      this.queenHp = Math.min(this.queenMaxHp, this.queenHp + dt * 4.5);
    }

    // 周期性环境大考（暖季 150s <-> 寒潮/旱季 55s，适度放缓减少高频打断！）
    let seasonChanged = null;
    if (this.tutorialStep >= 2) {
      this.seasonTimer -= dt;
      if (this.seasonTimer <= 0) {
        if (this.season === 'warm') {
          this.season = this.nextHarshSeason || 'cold';
          this.seasonTimer = 55.0;
          this.nextHarshSeason = this.season === 'cold' ? 'drought' : 'cold';
          sfx.alarm();
        } else {
          this.season = 'warm';
          this.seasonTimer = 150.0;
          sfx.pop();
        }
        seasonChanged = SEASON_META[this.season];
      }
    }

    // 新手指引前 2 步暂缓袭巢倒计时与随机事件
    let triggerRaid = false;
    let raidPreset = null;
    let triggerEvent = null;
    if (this.tutorialStep >= 2) {
      const threatMul = 1 + Math.min(0.45, Math.max(0, this.clearedNodes.size - 1) * 0.06);
      this.raidTimer -= dt * threatMul;
      if (this.raidTimer <= 0) {
        raidPreset = this.nextRaidPreset || this.rollRaidPreset();
        this.nextRaidPreset = this.rollRaidPreset();
        this.raidTimer = Math.max(105, this.raidMaxTimer - this.raidWave * 4.0) + (Math.random() * 24 - 10);
        triggerRaid = true;
      }
      if (isPeaceful && !this.pendingEvent) {
        this.eventTimer -= dt;
        if (this.eventTimer <= 0) {
          this.eventTimer = 85.0 + Math.floor(Math.random() * 30);
          triggerEvent = this.rollRandomEvent();
        }
      }
    }

    // 推进所有真实耗时建造 / 建筑升阶工地
    const builtRes = [];
    const upgradedRes = [];
    const buildSlow = (this.season === 'cold' ? 0.85 : 1.0) * (this.starving ? 0.72 : 1.0);
    this.forEachLoadedCell((cell, r, c) => {
      if (cell.constructing) {
        const rate = (cell.constructing.workerOnSite ? 1.0 : 0.45) * buildSlow;
        cell.constructing.progress += dt * rate;
        if (cell.constructing.progress >= cell.constructing.duration) {
          const br = this.completeConstruction(r, c);
          if (br) builtRes.push(br);
        }
      } else if (cell.upgrading) {
        const rate = (cell.upgrading.workerOnSite ? 1.0 : 0.45) * buildSlow;
        cell.upgrading.progress += dt * rate;
        if (cell.upgrading.progress >= cell.upgrading.duration) {
          const ur = this.completeUpgrade(r, c);
          if (ur) upgradedRes.push(ur);
        }
      }
    }, true);

    // 推进蚁后真实孕育产卵队列
    const laidRes = [];
    if (this.eggQueue && this.eggQueue.length > 0) {
      const head = this.eggQueue[0];
      const laySpd = (this.hasRelic('fertile_egg') ? 1.25 : 1.0) * (this.hasTech('eco_overdrive') ? 1.40 : 1.0) * (this.starving ? 0.7 : 1.0);
      head.timer += dt * laySpd;
      if (head.timer >= head.duration) {
        this.eggQueue.shift();
        for (const [k, amt] of Object.entries(head.eggs || {})) {
          if (amt > 0 && k in this.eggs) this.eggs[k] += amt;
        }
        sfx.pop();
        this.saveToStorage();
        laidRes.push({
          eggs: head.eggs,
          label: head.label,
          color: head.color,
          msg: `🥚 蚁后产卵完成：【${head.label}】已送入皇家育卵托盘！`
        });
      }
    }

    // 推进全部虫茧（含工蚁白茧 + 三大兵蚁彩茧）真实孵化进度
    const popped = [];
    for (const co of this.cocoons) {
      if (co.nudgeCd > 0) co.nudgeCd = Math.max(0, co.nudgeCd - dt);
      const coCell = this.peekCell(co.r, co.c);
      const cellLv = (coCell && coCell.level) || 1;
      const lvSpd = cellLv >= 3 ? 1.55 : (cellLv === 2 ? 1.22 : 1.0);
      const relicSpd = (this.hasRelic('auto_hive') ? 1.35 : 1.0) * (this.hasGeneralTrait('alchemist_aura') ? 1.18 : 1.0);
      co.timer += dt * lvSpd * relicSpd;
      if (co.timer >= co.maxTimer) popped.push(co.id);
    }
    const poppedRes = [];
    for (const id of popped) { const r = this.popCocoon(id, true); if (r) poppedRes.push(r); }

    let ecoMsg = '';
    if (this.ecoTimer >= 12.0) {
      this.ecoTimer = 0;
      const flow = this.calcEconomyFlow();
      const deltaF = Math.round(flow.net);
      if (this.tutorialStep >= 2) {
        const prevM = this.miasma;
        this.miasma = Math.max(0, Math.min(100, this.miasma + flow.miasmaDelta));
        if (prevM < 70 && this.miasma >= 70) {
          sfx.alarm();
          ecoMsg = '☠️ 巢穴腐瘴突破 70% 爆发瘟疫！产粮 -35% 且蚁后中毒掉血，快建【净气菌毯室】或大扫除！';
        }
      }
      if (this.tutorialStep < 2 && deltaF < 0) {
        this.fungus = Math.max(12, this.fungus + deltaF);
        this.starving = false;
      } else if (this.fungus + deltaF < 0) {
        this.fungus = 0; this.starving = true;
        this.satiety = Math.max(0, this.satiety - 8);
        ecoMsg = '⚠️ 饥荒断粮！工蚁掘进 -40% 且蚁后掉血，速点【🌿 应急采菌】或贴水脉建真菌圃！';
      } else {
        const cap = flow.cap;
        this.fungus = Math.min(cap, this.fungus + deltaF);
        this.starving = false;
        if (this.satiety < 55 && this.fungus >= 5) {
          this.fungus -= 5; this.satiety = Math.min(100, this.satiety + 18);
        }
        const tributes = [];
        for (const id of this.clearedNodes) {
          const n = WORLD_NODES[id];
          if (!n || !n.tribute) continue;
          if (n.tribute.honeyChance && Math.random() < n.tribute.honeyChance) { this.organs.honeydew++; tributes.push('蜜露+1'); }
          if (n.tribute.amberChance && Math.random() < n.tribute.amberChance) { this.amber++; tributes.push('琥珀+1'); }
          if (n.tribute.clayChance && Math.random() < n.tribute.clayChance) { this.clay = Math.min(this.maxClayCap(), this.clay + 2); tributes.push('粘土+2'); }
        }
        if (tributes.length) ecoMsg = `🐜 沙盘商队运回进贡：${tributes.join('、')}`;
        else if (flow.spoil > 0) {
          ecoMsg = `🍂 菌粮逼近仓容(${this.fungus}/${cap})，潮湿腐坏 -${flow.spoil}！快转化为挖土/孵兵或造新真菌圃扩容！`;
        } else if (this.satiety >= 78 && this.fungus >= 14 && this.eggs.white < 4 && this.eggQueue.length === 0) {
          this.fungus -= 3;
          this.eggQueue.push({
            id: _uid++, foodKey: 'natural', eggs: { white: 1 },
            label: '工用白卵×1', color: '#f5efe1', sprite: 'egg_white',
            timer: 0, duration: 4.5
          });
          ecoMsg = '🥚 蚁后饱食耗 3 菌粮，开始孕育【工用白卵】×1（4.5s 后产出）';
        }
      }
      this.saveToStorage();
    }

    if (!ecoMsg && recoveredCnt > 0) ecoMsg = `💚 ${recoveredCnt} 名伤兵休养痊愈，重新归队可出征！`;
    return { ecoMsg, poppedRes, builtRes, upgradedRes, laidRes, triggerRaid, raidPreset, triggerEvent, seasonChanged };
  }

  // ===================== 地表限时风险采集队（派兵抢巨虫尸体 vs 遇伏博弈！） =====================
  spawnSurfaceSpot() {
    if (this.surfaceSpots.length >= 2) return null;
    const tpl = SURFACE_SPOTS[Math.floor(Math.random() * SURFACE_SPOTS.length)];
    // 避开大沙盘所有固有据点圆心 >= 40px，避免视觉重叠
    let sx = 140, sy = 200;
    for (let tries = 0; tries < 25; tries++) {
      const tx = 86 + Math.random() * 290;
      const ty = 132 + Math.random() * 142;
      const clashNode = WORLD_NODES.some(n => Math.hypot(n.x - tx, n.y - ty) < 42);
      const clashSpot = this.surfaceSpots.some(sp => Math.hypot(sp.x - tx, sp.y - ty) < 44);
      if (!clashNode && !clashSpot) { sx = Math.round(tx); sy = Math.round(ty); break; }
    }
    const spot = {
      uid: _uid++,
      tplId: tpl.id, icon: tpl.icon, name: tpl.name, color: tpl.color, desc: tpl.desc,
      baseLoot: { ...tpl.baseLoot },
      x: sx, y: sy,
      ttl: 120.0, maxTtl: 120.0,
      dispatched: false
    };
    this.surfaceSpots.push(spot);
    return spot;
  }

  dispatchExpedition(spotUid, riskTier) {
    const spot = this.surfaceSpots.find(s => s.uid === spotUid && !s.dispatched);
    if (!spot) return { ok: false, msg: '该地表采集点已消失或已有采集队前往' };
    const cfg = riskTier === 'greedy'
      ? { need: 6, dur: 24, ambush: 0.55, mul: 2.6, label: '贪婪全搬' }
      : riskTier === 'bold'
      ? { need: 4, dur: 20, ambush: 0.30, mul: 1.8, label: '重兵抢收' }
      : { need: 2, dur: 16, ambush: 0.14, mul: 1.0, label: '轻装速掠' };
    const avail = this.getAvailableSoldiers();
    if (avail.length < cfg.need) {
      return { ok: false, msg: `健康可战兵力不足（${cfg.label}需 ${cfg.need} 名健康兵护镖，当前仅 ${avail.length} 名）` };
    }
    // 优先派高战力精锐（含紫兵能提高反杀埋伏概率！）
    const picked = avail.slice(0, cfg.need);
    for (const s of picked) s.foraging = true;
    spot.dispatched = true;
    spot.ttl = Math.max(spot.ttl, cfg.dur + 5);
    const exp = {
      id: _uid++, spotUid: spot.uid, name: spot.name, icon: spot.icon,
      x: spot.x, y: spot.y, riskTier, label: cfg.label,
      ambush: cfg.ambush, mul: cfg.mul, baseLoot: { ...spot.baseLoot },
      soldierIds: picked.map(s => s.id),
      timer: cfg.dur, maxTimer: cfg.dur
    };
    this.activeExpeditions.push(exp);
    sfx.horn();
    this.saveToStorage();
    return { ok: true, exp, msg: `🐜 已派出 ${cfg.need} 名禁卫【${cfg.label}】奔赴【${spot.name}】（耗时 ${cfg.dur}s，伏击风险 ${Math.round(cfg.ambush * 100)}%）！` };
  }

  _finishExpedition(exp) {
    const guards = this.roster.filter(s => exp.soldierIds.includes(s.id));
    for (const s of guards) s.foraging = false;
    this.surfaceSpots = this.surfaceSpots.filter(sp => sp.uid !== exp.spotUid);

    const ambushed = Math.random() < exp.ambush;
    const purpleCnt = guards.filter(s => s.tier === 'purple').length;
    const tradeMul = (1 + this.metaLv('trade') * 0.10) * (this.hasRelic('merchant_seal') ? 1.40 : 1.0);
    const lootMul = (ambushed ? (purpleCnt >= 2 ? exp.mul * 0.95 : exp.mul * 0.65) : exp.mul) * tradeMul;
    const parts = [];
    const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊' };
    for (const [k, v] of Object.entries(exp.baseLoot)) {
      const fExtra = (k === 'fungus' && this.faction === 'nomad') ? 1.9 : 1.0;
      const amt = Math.max(1, Math.round(v * lootMul * fExtra));
      if (k === 'fungus') { this.fungus = Math.min(this.maxFungusCap(), this.fungus + amt); parts.push(`菌粮+${amt}`); }
      else if (k === 'clay') { this.clay = Math.min(this.maxClayCap(), this.clay + amt); parts.push(`粘土+${amt}`); }
      else if (k === 'amber') { this.amber += amt; parts.push(`琥珀+${amt}`); }
      else if (k === 'evo') { this.evoPoints += amt; parts.push(`🧬进化点+${amt}`); }
      else if (k in this.organs) { this.organs[k] += amt; parts.push(`${nm[k] || k}+${amt}`); }
    }
    if (this.stats) this.stats.expeditionsDone = (this.stats.expeditionsDone || 0) + 1;
    if (exp.riskTier === 'greedy' && !ambushed) {
      this.eggs.purple += 1;
      parts.push('紫卵+1');
    }

    let msg = '';
    if (!ambushed) {
      sfx.levelup();
      msg = `🎉 地表采集队凯旋【${exp.name}】！平安带回：${parts.join('、')}！`;
    } else {
      sfx.alarm();
      const hurtNum = exp.riskTier === 'greedy' ? Math.min(guards.length, 3) : (exp.riskTier === 'bold' ? Math.min(guards.length, 2) : 1);
      let died = 0, wounded = 0;
      for (let i = 0; i < hurtNum && i < guards.length; i++) {
        const g = guards[i];
        if (exp.riskTier === 'greedy' && i === 0 && purpleCnt === 0 && Math.random() < 0.45 && !this.hasLaw('iron_discipline')) {
          this.roster = this.roster.filter(x => x.id !== g.id);
          died++;
        } else {
          g.injured = true; g.healTimer = 42;
          wounded++;
        }
      }
      msg = `🚨 采集队在【${exp.name}】遭遇红火蚁包抄伏击！${died ? `阵亡 ${died} 名、` : ''}负伤 ${wounded} 名，拼死抢回：${parts.join('、')}！`;
    }
    this.saveToStorage();
    return msg;
  }

  // 大沙盘敌军主动反攻围城 + 地表限时采集点驱动（在蚁巢与沙盘模式下持续推进，战斗时暂停）
  tickWorldPressure(dt) {
    const out = {};
    // 1. 推进正在进行的地表采集护镖队 + 刷新限时地表巨尸/蜂巢点
    if (this.tutorialStep >= 1) {
      const doneExps = [];
      for (const exp of this.activeExpeditions) {
        exp.timer -= dt;
        if (exp.timer <= 0) doneExps.push(exp);
      }
      if (doneExps.length) {
        this.activeExpeditions = this.activeExpeditions.filter(e => e.timer > 0);
        out.expeditionMsgs = doneExps.map(e => this._finishExpedition(e));
      }
      for (const sp of this.surfaceSpots) {
        if (!sp.dispatched) sp.ttl -= dt;
      }
      this.surfaceSpots = this.surfaceSpots.filter(sp => sp.dispatched || sp.ttl > 0);
      this.spotSpawnTimer -= dt;
      if (this.spotSpawnTimer <= 0) {
        this.spotSpawnTimer = 72 + Math.floor(Math.random() * 28);
        const sp = this.spawnSurfaceSpot();
        if (sp) out.spotSpawned = sp;
      }
    }

    if (this.tutorialStep < 2) return out;
    if (this.underAttackNode) {
      this.underAttackNode.timer -= dt;
      if (this.underAttackNode.timer <= 0) {
        const lostId = this.underAttackNode.nodeId;
        this.underAttackNode = null;
        this.clearedNodes.delete(lostId);
        this.rerollNodeModifier(lostId);
        this.counterAttackTimer = 155 + Math.floor(Math.random() * 35);
        sfx.alarm();
        this.saveToStorage();
        out.nodeLost = WORLD_NODES[lostId];
        return out;
      }
      return out;
    }
    const outerCleared = [...this.clearedNodes].filter(id => id !== 0 && !WORLD_NODES[id]?.isBossOnly);
    if (outerCleared.length >= 2 && this.clearedNodes.size < WORLD_NODES.length) {
      this.counterAttackTimer -= dt;
      if (this.counterAttackTimer <= 0) {
        const frontier = outerCleared.filter(id =>
          (WORLD_NODES[id]?.links || []).some(nb => !this.clearedNodes.has(nb))
        );
        const pool = frontier.length ? frontier : outerCleared;
        const targetId = pool[Math.floor(Math.random() * pool.length)];
        const node = WORLD_NODES[targetId];
        this.underAttackNode = {
          nodeId: targetId,
          timer: 95.0,
          maxTimer: 95.0,
          label: `敌军反攻【${node.name}】`
        };
        this.rerollNodeModifier(targetId);
        sfx.alarm();
        this.saveToStorage();
        out.siegeStarted = node;
      }
    }
    return out;
  }

  resolveDefenseVictory(nodeId) {
    if (!this.underAttackNode || this.underAttackNode.nodeId !== nodeId) return null;
    this.underAttackNode = null;
    this.counterAttackTimer = 155 + Math.floor(Math.random() * 35);
    this.amber += 1;
    this.evoPoints += 1;
    const pool = ['honeydew', 'beetle_core', 'acid_sac'];
    const organKey = pool[Math.floor(Math.random() * pool.length)];
    this.organs[organKey]++;
    const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊' }[organKey];
    this.rerollNodeModifier(nodeId);
    this.saveToStorage();
    return {
      parts: ['琥珀+1', '🧬进化点+1', `${nm}+1`],
      msg: `🛡️ 成功打退敌军反攻保住【${WORLD_NODES[nodeId]?.name || '据点'}】！反击悬赏：琥珀+1、🧬进化点+1、${nm}+1！`
    };
  }

  feedQueen(foodKey) {
    if (this.eggQueue.length >= 4) {
      return { ok: false, msg: '蚁后产房孕育队列已满 (4/4)，请待当前蚁卵产出后再投喂！' };
    }
    let msg = '', itemTex = 'item_fungus', rare = false;
    let eggs = {}, duration = 2.4, color = '#f5efe1', eggSprite = 'egg_white';
    if (foodKey === 'fungus') {
      if (this.fungus < 6) return { ok: false, msg: '菌粮不足（需 6）' };
      this.fungus -= 6; this.satiety = Math.min(100, this.satiety + 24);
      this.queenHp = Math.min(this.queenMaxHp, this.queenHp + 40);
      eggs = { white: 1 }; duration = 4.5; color = '#f5efe1'; eggSprite = 'egg_white';
      msg = '投喂菌丝糕：饱食+24、回血+40，蚁后开始孕育【白卵×1】（4.5s）';
    } else if (foodKey === 'honeydew') {
      if (this.organs.honeydew < 1) return { ok: false, msg: '琥珀蜜露不足' };
      this.organs.honeydew--; this.satiety = Math.min(100, this.satiety + 32);
      this.queenHp = Math.min(this.queenMaxHp, this.queenHp + 65);
      this.hFury = Math.min(100, this.hFury + 18); itemTex = 'item_honeydew'; rare = true;
      eggs = { blue: 2 }; duration = 6.8; color = '#7ad0ff'; eggSprite = 'egg_blue';
      msg = '投喂琥珀蜜露：狂神经+18，开始孕育【蓝卵×2】（6.8s）！';
    } else if (foodKey === 'beetle_core') {
      if (this.organs.beetle_core < 1) return { ok: false, msg: '独角仙骨髓不足' };
      this.organs.beetle_core--; this.satiety = Math.min(100, this.satiety + 36);
      this.hArmor = Math.min(100, this.hArmor + 32); itemTex = 'item_beetle_core'; rare = true;
      eggs = { purple: 2 }; duration = 9.2; color = '#dab8ff'; eggSprite = 'egg_purple';
      msg = '投喂独角仙髓：铁甲素+32，开始孕育【紫卵×2】（9.2s）！';
    } else if (foodKey === 'acid_sac') {
      if (this.organs.acid_sac < 1) return { ok: false, msg: '火蚁酸囊不足' };
      this.organs.acid_sac--; this.satiety = Math.min(100, this.satiety + 30);
      this.hAcid = Math.min(100, this.hAcid + 32); itemTex = 'item_acid_sac'; rare = true;
      eggs = { purple: 2 }; duration = 9.2; color = '#dab8ff'; eggSprite = 'egg_purple';
      msg = '投喂火蚁酸囊：腐蚀素+32，开始孕育【紫卵×2】（9.2s）！';
    } else if (foodKey === 'royal_jelly') {
      if (this.organs.royal_jelly < 1) return { ok: false, msg: '秘制皇家王浆不足' };
      this.organs.royal_jelly--; this.satiety = 100; this.queenHp = this.queenMaxHp;
      this.hArmor = Math.min(100, this.hArmor + 20);
      this.hAcid  = Math.min(100, this.hAcid  + 20);
      this.hFury  = Math.min(100, this.hFury  + 20);
      itemTex = 'item_royal_jelly'; rare = true;
      eggs = { gold: 1, purple: 1 }; duration = 11.5; color = '#ffd257'; eggSprite = 'egg_gold';
      msg = '投喂皇家王浆：全激素跃升，开始孕育【皇家金卵×1 + 紫卵×1】（11.5s）！';
    } else {
      return { ok: false, msg: '无效食物' };
    }
    if (rare && this.hasTech('eco_twin')) {
      if (foodKey === 'royal_jelly' && Math.random() < 0.35) {
        eggs.gold = (eggs.gold || 0) + 1;
        msg += ' 👑【皇家双生】额外多孕 1 枚皇家金卵！';
      } else if (Math.random() < 0.45) {
        eggs.purple = (eggs.purple || 0) + 1;
        msg += ' ✨【皇家双生】额外多孕 1 枚紫卵！';
      }
    }
    if (rare && this.hasRelic('fertile_egg')) {
      if (foodKey === 'royal_jelly') { eggs.purple = (eggs.purple || 0) + 1; msg += ' 🥚【丰产腺】+1紫卵!'; }
      else { eggs.blue = (eggs.blue || 0) + 1; msg += ' 🥚【丰产腺】+1蓝卵!'; }
    }
    const labelParts = [];
    if (eggs.gold) labelParts.push(`金卵×${eggs.gold}`);
    if (eggs.purple) labelParts.push(`紫卵×${eggs.purple}`);
    if (eggs.blue) labelParts.push(`蓝卵×${eggs.blue}`);
    if (eggs.white) labelParts.push(`白卵×${eggs.white}`);
    this.eggQueue.push({
      id: _uid++, foodKey, eggs,
      label: labelParts.join('+'),
      color, sprite: eggSprite,
      timer: 0, duration
    });
    sfx.feed();
    const tut = this.advanceTutorial(1);
    this.saveToStorage();
    return { ok: true, duration, msg: msg + tut, itemTex };
  }

  queueHatch(role, r, c) {
    if (role === 'worker') {
      if (this.eggs.white < 1) return { ok: false, msg: '没有【工用白卵】（喂蚁后菌丝糕可产白卵）' };
      const wCost = EGG_META.white.hatchCost;
      if (this.fungus < wCost) return { ok: false, msg: `育幼菌粮不足！孵 1 只工蚁需 白卵×1 + 菌粮 ${wCost}` };
      // 找到有效孵化位（默认当前点击格，否则就近找真菌圃/空地）
      let hr = r, hc = c;
      const startH = this.peekCell(hr, hc);
      if (!startH || startH.type === 'soil') {
        hr = 4; hc = 6;
      }
      if (this.cocoons.filter(co => co.r === hr && co.c === hc).length >= 2) {
        let alt = null, bestD = Infinity;
        this.forEachLoadedCell((cell, rr, cc) => {
          const t = cell.type;
          if ((t === 'fungus' || HATCHERY_META[t] || t === 'floor' || t === 'poi_floor') && !cell.constructing && !(rr === 7 && cc >= 8 && cc <= 11)) {
            if (this.cocoons.filter(co => co.r === rr && co.c === cc).length < 2) {
              const d = Math.hypot(rr - hr, cc - hc);
              if (d < bestD) { bestD = d; alt = { r: rr, c: cc }; }
            }
          }
        }, true);
        if (alt) { hr = alt.r; hc = alt.c; }
        else return { ok: false, msg: '巢内温床虫茧位置已满，请待破茧后再孵工蚁！' };
      }
      this.eggs.white--; this.fungus -= wCost;
      const wTime = +(6.5 * (this.hasLaw('gene_overclock') ? 0.72 : 1.0)).toFixed(1);
      const cocoon = { id: _uid++, r: hr, c: hc, role: 'worker', tier: 'white', cluster: false, timer: 0, maxTimer: wTime, nudgeCd: 0 };
      this.cocoons.push(cocoon);
      sfx.pop(); this.saveToStorage();
      return { ok: true, cocoon, msg: `耗 ${wCost} 菌粮，工蚁正把【工用白卵】送去结茧孵化（需 ${wTime}s，轻拍虫茧可微催孵）！` };
    }
    const soldierCocoons = this.cocoons.filter(co => co.role !== 'worker' && co.role !== 'general').length;
    if (this.roster.length + soldierCocoons >= this.maxGuardCap()) {
      return { ok: false, msg: `禁卫营已满 (${this.roster.length}/${this.maxGuardCap()})，请建新温床或点【御前扩编】科技！` };
    }
    if (this.cocoons.filter(co => co.r === r && co.c === c).length >= 2) {
      return { ok: false, msg: '该温床已达并发上限（最多同时孵 2 枚虫茧），请稍候或建第二座同类温床激活集群！' };
    }
    const lawExtra = this.hasLaw('iron_discipline') ? 2 : 0;
    const pCost = EGG_META.purple.hatchCost + lawExtra;
    const bCost = EGG_META.blue.hatchCost + lawExtra;
    let tier = '', fCost = 0;
    if (this.eggs.purple > 0 && this.fungus >= pCost) {
      tier = 'purple'; fCost = pCost; this.eggs.purple--;
    } else if (this.eggs.blue > 0 && this.fungus >= bCost) {
      tier = 'blue'; fCost = bCost; this.eggs.blue--;
    } else if (this.eggs.purple > 0 || this.eggs.blue > 0) {
      const need = this.eggs.blue > 0 ? bCost : pCost;
      return { ok: false, msg: `育幼菌粮不足！孵兵除蚁卵外还需 ${need} 菌粮（紫卵${pCost}粮 / 蓝卵${bCost}粮）` };
    } else {
      return { ok: false, msg: '缺少【兵用蓝卵】或【精锐紫卵】，请点击蚁后投喂蜜露/骨髓/酸囊产卵！' };
    }
    this.fungus -= fCost;

    const hCell = this.peekCell(r, c);
    const bKey = hCell ? hCell.type : 'shield_pool';
    const syn = this.getCellSynergy(r, c, bKey);
    const baseSec = tier === 'purple' ? 14.5 : 10.5;
    const maxTimer = +(baseSec * (syn.cluster ? 0.72 : 1.0) * (this.hasLaw('gene_overclock') ? 0.72 : 1.0)).toFixed(1);
    const cocoon = { id: _uid++, r, c, role, tier, cluster: !!syn.cluster, timer: 0, maxTimer, nudgeCd: 0 };
    this.cocoons.push(cocoon);
    sfx.pop();
    const tut = this.advanceTutorial(2);
    this.saveToStorage();
    return {
      ok: true, cocoon,
      msg: `耗 ${fCost} 菌粮，【${tier === 'purple' ? '精锐紫卵' : '兵用蓝卵'}】入池结茧（需 ${maxTimer}s${syn.cluster ? ' · 集群加速' : ''} · 点击轻拍可微催孵）！${tut}`
    };
  }

  nudgeCocoon(id) {
    const co = this.cocoons.find(x => x.id === id);
    if (!co) return null;
    if (co.timer >= co.maxTimer) return { ready: true, popped: this.popCocoon(id, true) };
    if ((co.nudgeCd || 0) > 0) {
      return { ok: false, left: Math.max(0.1, co.maxTimer - co.timer).toFixed(1), msg: `虫茧正在发育中（还剩 ${Math.max(0.1, co.maxTimer - co.timer).toFixed(1)}s），别拍太急！` };
    }
    co.timer = Math.min(co.maxTimer, co.timer + 1.0);
    co.nudgeCd = 0.55;
    if (co.timer >= co.maxTimer) {
      return { ready: true, popped: this.popCocoon(id, true) };
    }
    sfx.click();
    return { ok: true, left: Math.max(0.1, co.maxTimer - co.timer).toFixed(1), msg: `✨ 轻拍温床催孵 -1.0s（还剩 ${Math.max(0.1, co.maxTimer - co.timer).toFixed(1)}s 破茧）` };
  }

  popCocoon(id, force = false) {
    const idx = this.cocoons.findIndex(x => x.id === id);
    if (idx < 0) return null;
    const co = this.cocoons[idx];
    if (!force && co.timer < co.maxTimer) return null;
    this.cocoons.splice(idx, 1);

    if (co.role === 'worker') {
      this.workersCount++;
      sfx.hatch();
      this.saveToStorage();
      return {
        isWorker: true, r: co.r, c: co.c,
        msg: `🐣 白茧破壳！【内政工蚁】+1（当前 ${this.workersCount} 只，并行挖 ${this.maxConcurrentDigs()} 格）！`
      };
    }

    if (co.role === 'general') {
      const coCell = this.peekCell(co.r, co.c);
      const bLv = (coCell && coCell.level) || 1;
      const gen = this._createGeneral(co.catalyst || 'none', bLv);
      this.generals.push(gen);
      if (!this.activeGeneralId) this.activeGeneralId = gen.id;
      const ach = this.unlockAchievement('first_general');
      const achTxt = ach ? ` 🏆成就【${ach.name}】+${ach.reward}永久基因点` : '';
      const rar = GENERAL_RARITIES[gen.rarity] || GENERAL_RARITIES.rare;
      const trNames = gen.traits.map(k => `${GENERAL_TRAITS[k].icon}${GENERAL_TRAITS[k].name}`).join(' / ');
      sfx.horn();
      this.saveToStorage();
      return {
        isGeneral: true, general: gen, r: co.r, c: co.c,
        msg: `👑 黄金王茧破壳！诞生【${rar.icon}${rar.name} · ${gen.name}】（词条：${trNames}）！${achTxt}`
      };
    }

    // V6 随机惊喜：蓝卵 15% 概率发生「返祖紫变」；紫卵 12% 概率觉醒「★天选蚁王卫」(+15% HP/ATK)！
    let finalTier = co.tier;
    let mutated = false;
    let isChosen = false;
    if (co.tier === 'blue' && Math.random() < 0.15) {
      finalTier = 'purple';
      mutated = true;
    }
    const coCell = this.peekCell(co.r, co.c);
    const bLv = (coCell && coCell.level) || 1;
    const soldier = this._createSoldier(co.role, finalTier, co.cluster, bLv);
    if (finalTier === 'purple' && !mutated && Math.random() < 0.12) {
      isChosen = true;
      soldier.isChosen = true;
      soldier.maxHp = Math.round(soldier.maxHp * 1.15);
      soldier.hp = soldier.maxHp;
      soldier.atk = Math.round(soldier.atk * 1.15);
    }
    this.roster.push(soldier);
    if (mutated || isChosen) sfx.levelup();
    else sfx.hatch();
    this.saveToStorage();
    const roleName = { shield: '巨颚盾蚁', acid: '抛射喷酸蚁', assassin: '镰刀刺客蚁' }[co.role];
    const traitTxt = soldier.trait ? ` · 词条【${soldier.trait.name}】` : '';
    const surpriseTxt = mutated ? ' ✨返祖紫变！' : (isChosen ? ' 🌟天选觉醒(+15%属性)！' : '');
    return { soldier, r: co.r, c: co.c, mutated, isChosen, msg: `🐣 破茧成虫！${surpriseTxt}${roleName}（HP:${soldier.maxHp} 攻:${soldier.atk}${traitTxt}）编入禁卫营！` };
  }

  craft(recipe) {
    if (recipe === 'jelly') {
      if (this.organs.honeydew < 1 || this.organs.beetle_core < 1) return { ok: false, msg: '需：蜜露×1 + 独角仙髓×1' };
      this.organs.honeydew--; this.organs.beetle_core--; this.organs.royal_jelly++;
      sfx.pop(); this.saveToStorage(); return { ok: true, msg: '御膳炼成：【秘制皇家王浆】+1！' };
    }
    if (recipe === 'potion') {
      if (this.organs.acid_sac < 1 || this.fungus < 6) return { ok: false, msg: '需：火蚁酸囊×1 + 菌粮×6' };
      this.organs.acid_sac--; this.fungus -= 6;
      this.potions.focus++; this.potions.fury++; this.potions.shield++;
      sfx.acid(); this.saveToStorage(); return { ok: true, msg: '萃取成功：红/金/紫三色信息素药水各 +1！' };
    }
    if (recipe === 'morph_mantis') {
      const g = this.getActiveGeneral();
      if (!g) return { ok: false, msg: '尚未孕育蚂蚁将军，请先在蜕皮池孵出主将！' };
      return this.switchGeneralForm(g.id, g.form === 'mantis' ? 'royal' : 'mantis');
    }
    if (recipe === 'upgrade_gen') {
      const g = this.getActiveGeneral();
      if (!g) return { ok: false, msg: '尚未孕育蚂蚁将军，请先用皇家金卵结茧孵出主将！' };
      if (this.eggs.gold < 1) return { ok: false, msg: '需：【皇家金卵】×1（喂蚁后皇家王浆产出）' };
      this.eggs.gold--; g.level++; g.injured = false; g.healTimer = 0; sfx.horn(); this.saveToStorage();
      return { ok: true, msg: `吞噬皇家金卵！主将【${g.name}】升至 Lv.${g.level}！` };
    }
    if (recipe === 'heal_gen') {
      const g = this.getActiveGeneral();
      if (!g) return { ok: false, msg: '尚未孕育蚂蚁将军！' };
      if (!g.injured) return { ok: false, msg: `主将【${g.name}】状态完好，无需休养` };
      if (this.fungus < 8 || this.organs.honeydew < 1) return { ok: false, msg: '需：菌粮×8 + 蜜露×1' };
      this.fungus -= 8; this.organs.honeydew--; g.injured = false; g.healTimer = 0; sfx.pop(); this.saveToStorage();
      return { ok: true, msg: `主将【${g.name}】在蜕皮池沐浴蜜露，重伤痊愈！` };
    }
    return { ok: false, msg: '未知配方' };
  }

  isNodeUnlocked(id) {
    if (this.clearedNodes.has(id)) return true;
    const node = WORLD_NODES[id];
    if (!node) return false;
    return node.links.some(nbId => this.clearedNodes.has(nbId));
  }

  dismissSoldier(id) {
    const idx = this.roster.findIndex(s => s.id === id);
    if (idx < 0) return { ok: false, msg: '未找到该兵蚁' };
    const s = this.roster.splice(idx, 1)[0];
    const refund = s.tier === 'purple' ? 5 : 3;
    this.fungus += refund;
    sfx.pop();
    this.saveToStorage();
    const roleName = { shield: '巨颚盾蚁', acid: '抛射喷酸蚁', assassin: '镰刀刺客蚁' }[s.role] || '兵蚁';
    return { ok: true, refund, soldier: s, msg: `已遣散【${s.tier === 'purple' ? '紫品' : '蓝品'}${roleName}】，回收菌粮 +${refund}！` };
  }

  recoverQueenDefeat() {
    this.queenHp = Math.round(this.queenMaxHp * 0.45);
    this.satiety = Math.max(45, this.satiety);
    const lostFungus = Math.floor(this.fungus * 0.5);
    this.fungus = Math.max(12, this.fungus - lostFungus);
    this.raidTimer = this.raidMaxTimer;
    sfx.horn();
    this.saveToStorage();
    return { lostFungus, msg: `🛡️ 亲卫拼死护驾击退残敌！蚁后恢复至 ${this.queenHp} HP（紧急消耗菌粮 -${lostFungus}）` };
  }

  grantNodeVictoryDetails(nodeId) {
    const node = WORLD_NODES[nodeId];
    if (!node) return { msg: '', parts: [], firstClear: false, tributeLabel: '', tutBonus: '' };
    const firstClear = !this.clearedNodes.has(nodeId);
    const mod = this.getNodeModifier(nodeId);
    const isDefense = !!(this.underAttackNode && this.underAttackNode.nodeId === nodeId);
    this.clearedNodes.add(nodeId);
    const parts = [];
    const eraMeta = getEraMeta(this.era);
    const nomadF = this.faction === 'nomad' ? 1.9 : 1.0;
    if (isDefense) {
      const defRes = this.resolveDefenseVictory(nodeId);
      if (defRes) parts.push(...defRes.parts);
    } else if (node.loot) {
      for (const [k, v] of Object.entries(node.loot)) {
        if (k === 'evo') {
          const gain = firstClear ? v : 1;
          this.evoPoints += gain; parts.push(`🧬进化点+${gain}`);
        } else if (k === 'fungus') {
          const gain = Math.round(v * eraMeta.lootMul * nomadF);
          this.fungus = Math.min(this.maxFungusCap(), this.fungus + gain); parts.push(`菌粮+${gain}`);
        } else if (k === 'clay') {
          const gain = Math.round(v * eraMeta.lootMul);
          this.clay = Math.min(this.maxClayCap(), this.clay + gain); parts.push(`粘土+${gain}`);
        } else if (k === 'amber') {
          const gain = Math.round(v * eraMeta.lootMul);
          this.amber += gain; parts.push(`琥珀+${gain}`);
        } else if (k in this.organs) {
          this.organs[k] += v;
          const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊', mantis_blade: '刀螂核心', royal_jelly: '皇家王浆' }[k];
          parts.push(`${nm}+${v}`);
        }
      }
    }
    if (this.stats) this.stats.battlesWon = (this.stats.battlesWon || 0) + 1;
    let triggerRelic = false;
    const outerCnt = Math.max(0, this.clearedNodes.size - 1);
    if (firstClear && (node.kind === 'boss' || outerCnt === 3 || outerCnt === 6) && !this.relicMilestones.includes(`n_${nodeId}`)) {
      this.relicMilestones.push(`n_${nodeId}`);
      triggerRelic = true;
    }
    if (nodeId === 11) this.unlockAchievement('clear_emperor');
    // 🎁【敌军辎重队】随机词条额外暴富掉落！
    if (mod && mod.id === 'convoy') {
      const pool = ['honeydew', 'beetle_core', 'acid_sac'];
      const rk = pool[Math.floor(Math.random() * pool.length)];
      const nm = { honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊' }[rk];
      this.organs[rk]++; this.amber++;
      parts.push(`🎁辎重:${nm}+1/琥珀+1`);
    }
    this.rerollNodeModifier(nodeId);
    const tutBonus = this.advanceTutorial(4);
    this.saveToStorage();
    const tributeLabel = node.tribute ? node.tribute.label : '';
    const trib = tributeLabel ? `（商队进贡：${tributeLabel}）` : '';
    const msg = isDefense
      ? `🛡️ 击退反攻守住【${node.name}】！${parts.join('、')}`
      : `🏆 攻克【${node.name}】！${parts.join('、')}${trib}${tutBonus}`;
    return { msg, parts, firstClear, isDefense, triggerRelic, tributeLabel, tutBonus, isFinalNode: nodeId === 11 };
  }

  grantNodeVictory(nodeId) {
    return this.grantNodeVictoryDetails(nodeId).msg;
  }
}
