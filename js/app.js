// 《蚁后帝国》V12 虫王育将 · 万象掘进 · 四系分支主控：多将孕育培养 · 18+挖土奇遇 · 四系20节点分支树
import { ColonyState, BUILDINGS, HATCHERY_META, EGG_META, SEASON_META, IMPERIAL_LAWS, FACTIONS, DIFFICULTIES, getEraMeta, RELICS, META_GENES, ACHIEVEMENTS, RAID_PRESETS, WORLD_NODES, TECH_TREE, TECH_BRANCHES, GENERAL_RARITIES, GENERAL_TRAITS, GENERAL_FORMS, TUTORIAL_STEPS, RANDOM_EVENTS, CHUNK_SIZE, QUEEN_R, QUEEN_C, TILE_SZ, ZONE_TIERS, POI_TYPES, getZoneInfo, sfx } from './state.js';
import { EDITION_CFG, FEATURE_PITCHES, isDemoEdition, isFullEdition, activateFullEditionKey } from './edition.js';
import { initPlatformSDK, notifyGameplayStart, notifyGameplayStop, notifyHappytime, requestMidgameAd, requestRewardedAd, allowsExternalLinks, isAdMonetizedPlatform } from './platform.js';
import { getLang, toggleLang, applyDomI18n, startDomI18nObserver } from './i18n.js';
import { BattleEngine, SKILL_META } from './battle.js';
import { PixelRenderer } from './render.js';

const canvas = document.getElementById('game');
const renderer = new PixelRenderer(canvas);
const state = new ColonyState();
const restoredSave = state.loadFromStorage();

// 响应式等比适配 itch.io iframe、窄分屏、桌面宽屏与全屏模式（宽高双约束，消除坐标偏移与滚动条）
function fitStage() {
  const shell = document.getElementById('stage-shell');
  const wrap = document.getElementById('play-wrap');
  if (!shell || !wrap) return;
  const vw = Math.min(window.innerWidth || 980, document.documentElement.clientWidth || 980);
  const vh = Math.min(window.innerHeight || 640, document.documentElement.clientHeight || 640);
  const topbar = document.querySelector('.topbar');
  const topH = topbar ? topbar.getBoundingClientRect().height : 40;
  const availW = Math.max(320, vw - 14);
  const availH = Math.max(240, vh - topH - 14);
  const maxScale = document.fullscreenElement ? 1.8 : 1.0;
  const scale = Math.min(maxScale, availW / 966, availH / 546);
  wrap.style.zoom = '';
  wrap.style.transform = Math.abs(scale - 1) > 0.005 ? `scale(${scale})` : 'none';
  shell.style.width = Math.round(966 * scale) + 'px';
  shell.style.height = Math.round(546 * scale) + 'px';
}
window.addEventListener('resize', fitStage);
document.addEventListener('fullscreenchange', fitStage);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => fitStage()).observe(document.documentElement);
}
fitStage();

function compactInPlace(arr, keepFn) {
  let w = 0;
  for (let i = 0, n = arr.length; i < n; i++) {
    const item = arr[i];
    if (keepFn(item)) arr[w++] = item;
  }
  arr.length = w;
}

let _nestUid = 1;
const nestActors = {
  workers: [],
  defenders: [],
  invaders: [],
  projectiles: [],
  particles: [],
  rings: [],
  orbs: [],
  buildPops: [],
  floats: [],
  digQueue: [],
  haulQueue: [],
  queenFlash: 0,
  shake: 0
};

function spawnResourceOrb(fromX, fromY, kind = 'clay', count = 2) {
  const targets = {
    fungus: { tx: 42, ty: 12, color: '#9eff85', glow: 'rgba(158,255,133,0.4)' },
    clay:   { tx: 148, ty: 12, color: '#e89423', glow: 'rgba(232,148,35,0.4)' },
    amber:  { tx: 194, ty: 12, color: '#7ad0ff', glow: 'rgba(122,208,255,0.45)' },
    evo:    { tx: 224, ty: 12, color: '#dab8ff', glow: 'rgba(218,184,255,0.45)' },
    organ:  { tx: 332, ty: 12, color: '#ffd257', glow: 'rgba(255,210,87,0.45)' }
  };
  const cfg = targets[kind] || targets.clay;
  const n = Math.min(5, Math.max(1, count));
  for (let i = 0; i < n; i++) {
    const sx = fromX + (Math.random() - 0.5) * 14;
    const sy = fromY + (Math.random() - 0.5) * 14;
    nestActors.orbs.push({
      sx, sy, arcOff: (Math.random() - 0.5) * 60, tx: cfg.tx, ty: cfg.ty,
      color: cfg.color, glow: cfg.glow,
      t: -i * 0.06, dur: 0.48 + i * 0.04, step: i
    });
  }
}

function spawnNestRing(x, y, maxR = 26, color = '#ffd257', dur = 0.28) {
  nestActors.rings.push({ x, y, r: 4, maxR, color, ttl: dur, maxTtl: dur });
}
function addNestShake(v) { nestActors.shake = Math.min(1.0, nestActors.shake + v); }

function syncNestWorkersAndDefenders() {
  while (nestActors.workers.length < Math.min(14, state.workersCount)) {
    const i = nestActors.workers.length;
    nestActors.workers.push({
      x: 240 + (i % 4) * 44, y: 145 + Math.floor(i / 4) * 34,
      tx: 300, ty: 180, angle: 0, spd: 54 + (i % 3) * 6,
      phase: i * 1.1, job: null, carryTex: null, fxTimer: 0, path: []
    });
  }
  const targetDefs = [];
  const activeGen = state.getActiveGeneral();
  if (activeGen && !activeGen.injured) {
    const gs = state.getGeneralCombatStats(activeGen);
    const gHp = gs ? gs.maxHp : 240;
    const gAtk = gs ? gs.atk : 26;
    targetDefs.push({
      id: 0, isGen: true, role: 'general',
      hp: gHp, maxHp: gHp,
      atk: gAtk, spd: gs ? Math.max(76, Math.round(gs.spd * 0.88)) : 86,
      x: 396, y: 204, homeX: 396, homeY: 204, angle: 0, cd: 0, flash: 0, moving: false, path: [], pathCd: 0
    });
  }
  // 严格避开底部皇家育卵托盘（row 7）与周边实体建筑的护卫巡逻位
  const guardSlots = [
    [272, 112], [320, 112], [368, 112],
    [242, 160], [242, 204], [396, 160]
  ];
  state.roster.slice(0, 6).forEach((s, idx) => {
    const [gx, gy] = guardSlots[idx] || [320, 112];
    targetDefs.push({
      id: s.id, isGen: false, role: s.role,
      hp: s.maxHp, maxHp: s.maxHp, atk: s.atk, spd: 64,
      x: gx, y: gy, homeX: gx, homeY: gy,
      angle: 0, cd: 0, flash: 0, moving: false, path: [], pathCd: 0
    });
  });
  for (const td of targetDefs) {
    const old = nestActors.defenders.find(d => d.id === td.id);
    if (old) { td.x = old.x; td.y = old.y; td.hp = Math.min(td.maxHp, Math.max(20, old.hp)); }
  }
  nestActors.defenders = targetDefs;
}
syncNestWorkersAndDefenders();

function spawnNestFx(x, y, color, txt = '') {
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, s = 22 + Math.random() * 42;
    nestActors.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, size: 2 + Math.random() * 2, ttl: 0.32 + Math.random() * 0.2 });
  }
  if (txt) nestActors.floats.push({ x, y: y - 10, txt, color, ttl: 1.35 });
}

function pickOuterTunnelOrigin() {
  const outer = [];
  state.forEachLoadedCell((cell, r, c) => {
    if (cell.type === 'soil') return;
    const x = c * TILE_SZ + 16, y = r * TILE_SZ + 16;
    const dist = Math.hypot(x - 320, y - 180);
    if (dist > 105 && dist < 340) outer.push([x, y]);
  }, true);
  return outer.length ? outer[Math.floor(Math.random() * outer.length)] : [316, 108];
}

function spawnNestInvaders(kind, originX, originY, count, scale = 1.0) {
  sfx.alarm();
  addNestShake(0.45);
  const wv = state.raidWave;
  const scMul = Math.max(0.85, scale || 1.0);
  for (let i = 0; i < count; i++) {
    let baseTex = 'ant_enemy_soldier';
    let hp = Math.round((86 + wv * 20) * scMul);
    let atk = Math.round((15 + wv * 3) * (0.65 + scMul * 0.35));
    let spd = 56;
    let isHeavy = false, isRanged = false;
    let ox = originX, oy = originY;

    if (kind === 'spider' || kind === 'spider_tunnel') {
      baseTex = 'enemy_spider';
      hp = Math.round((96 + (kind === 'spider_tunnel' ? wv * 16 : 0)) * scMul);
      atk = Math.round((17 + (kind === 'spider_tunnel' ? wv * 2 : 0)) * (0.65 + scMul * 0.35));
      spd = 58;
      if (kind === 'spider_tunnel' && i === 0) {
        const pt = pickOuterTunnelOrigin();
        ox = pt[0]; oy = pt[1]; originX = ox; originY = oy;
      }
    } else if (kind === 'acid_sapper') {
      isRanged = (i % 2 === 1);
      baseTex = isRanged ? 'ant_enemy_acid' : 'ant_enemy_soldier';
      hp = Math.round((isRanged ? (72 + wv * 14) : (94 + wv * 20)) * scMul);
      atk = Math.round((isRanged ? (16 + wv * 3) : (15 + wv * 3)) * (0.65 + scMul * 0.35));
      spd = isRanged ? 48 : 58;
    } else if (kind === 'beetle_ram') {
      isHeavy = (i < 2);
      hp = Math.round((isHeavy ? (165 + wv * 30) : (88 + wv * 18)) * scMul);
      atk = Math.round((isHeavy ? (21 + wv * 4) : (15 + wv * 3)) * (0.65 + scMul * 0.35));
      spd = isHeavy ? 44 : 58;
    } else {
      spd = 66;
      atk = Math.round((17 + wv * 3) * (0.65 + scMul * 0.35));
    }

    nestActors.invaders.push({
      id: _nestUid++, kind, baseTex, isHeavy, isRanged,
      range: isRanged ? 94 : 22,
      x: ox + (Math.random() - 0.5) * 26,
      y: oy + (Math.random() - 0.5) * 26,
      hp, maxHp: hp, atk, spd,
      angle: 0, cd: 0.45 + Math.random() * 0.3, flash: 0
    });
  }
  spawnNestRing(originX, originY, 44, '#ff7878', 0.4);
  syncNestWorkersAndDefenders();
}

let _toastTimer = null;
function showToast(msg, level = 'auto') {
  if (!msg) return;
  const el = document.getElementById('hudToast');
  if (!el) return;
  el.textContent = '▶ ' + msg;
  const isErr = level === 'err' || (level === 'auto' && /(不足|严禁|无法|已满|需先|尚未|无效|失败|需：|不可|🔒|冷却)/.test(msg));
  const isWarn = !isErr && (level === 'warn' || (level === 'auto' && /(警报|警告|危急|🚨|⚠️|再次点击)/.test(msg)));
  el.classList.toggle('err', isErr);
  el.classList.toggle('warn', isWarn);
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  if (_toastTimer) clearTimeout(_toastTimer);
  if (isErr || isWarn) {
    _toastTimer = setTimeout(() => { el.classList.remove('err', 'warn'); }, 3200);
  }
}
window.showToast = showToast;

function showInlineNotice(id, msg) {
  const el = document.getElementById(id);
  if (!el || !msg) return;
  el.textContent = '⚠️ ' + msg;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

const battle = new BattleEngine(state, showToast, summary => showBattleResultModal(summary));

let mode = 'nest'; // 'nest' | 'map' | 'battle'
let hoverCell = null;
let selectedMapNode = 1;
let selectedMapSpot = null;
let hoverMapNode = null;
let hoverBuildKey = null;
let dragDigActive = false;
let dragDigCount = 0;
let turretTick = 0;
let popover = null;
let pendingDismissId = null;
let pendingDemolishKey = null;
let selectedCatalyst = 'none';
let inspectGeneralId = null;
let pendingFuseKey = null;
let nestEnded = false;
let eventModalOpen = false;
let poiModalOpen = false;
let queenLowWarned = false;
let paused = false;
let gameSpeed = 1; // 1x（从容慢节奏）| 2x（快进）
const _badgeCache = {};

// 无限平面地底自由相机（平滑阻尼平移 + 光标锚定滚轮缩放 + 一键全局缩览）
const nestCam = {
  x: 320, y: 180, zoom: 1.0,
  targetX: 320, targetY: 180, targetZoom: 1.0,
  overview: false, saved: null
};
const panDrag = { active: false, moved: false, startX: 0, startY: 0, camStartX: 320, camStartY: 180, button: 0 };
let suppressNextCtxMenu = false;
let miniDragActive = false;
let _miniMeta = null;
const miniCanvas = document.getElementById('nestMinimap');

function screenToWorld(pt) {
  const z = nestCam.zoom || 1;
  return { x: (pt.x - 320) / z + nestCam.x, y: (pt.y - 180) / z + nestCam.y };
}
function worldToScreen(wx, wy) {
  const z = nestCam.zoom || 1;
  return { x: (wx - nestCam.x) * z + 320, y: (wy - nestCam.y) * z + 180 };
}

function syncCamUI() {
  const ob = document.getElementById('overviewBanner');
  if (ob) ob.style.display = (mode === 'nest' && nestCam.overview) ? 'block' : 'none';
  const bo = document.getElementById('btnOverview');
  if (bo) {
    bo.classList.toggle('active', nestCam.overview);
    bo.textContent = nestCam.overview ? '🔍退出' : '🔭缩览';
  }
  const zt = document.getElementById('camZoomTxt');
  if (zt) zt.textContent = `${Math.round(nestCam.targetZoom * 100)}%`;
  const zEl = document.getElementById('camZoneTxt');
  if (zEl) {
    const cr = Math.floor(nestCam.x / TILE_SZ), rr = Math.floor(nestCam.y / TILE_SZ);
    const zi = getZoneInfo(rr, cr, state.worldSeed);
    const dTiles = Math.round(Math.hypot(nestCam.x - 320, nestCam.y - 180) / TILE_SZ);
    zEl.textContent = `${zi.icon}${zi.short}·${dTiles}格`;
    zEl.style.color = zi.color;
  }
  const sb = document.getElementById('btnScanPoi');
  if (sb) {
    sb.textContent = state.scanCd > 0 ? `📡${Math.ceil(state.scanCd)}s` : '📡探脉';
    sb.style.opacity = state.scanCd > 0 ? '0.62' : '1';
  }
}

function syncSpeedUI() {
  const bs = document.getElementById('btnSpeed');
  if (bs) {
    bs.textContent = gameSpeed >= 3 ? '⚡ 3x' : (gameSpeed >= 2 ? '⏩ 2x' : '▶ 1x');
    bs.classList.toggle('active', gameSpeed >= 2);
    bs.title = isFullEdition()
      ? '切换游戏节奏倍速 1x / 2x / 3x 完整版极速 (快捷键 X)'
      : '切换游戏节奏倍速 1x / 2x（完整版解锁 3x 极速 · 快捷键 X）';
  }
}

window.uiToggleSpeed = () => {
  if (isFullEdition()) {
    gameSpeed = gameSpeed === 1 ? 2 : (gameSpeed === 2 ? 3 : 1);
  } else {
    gameSpeed = gameSpeed === 1 ? 2 : 1;
  }
  syncSpeedUI();
  sfx.click();
  showToast(
    gameSpeed === 3
      ? '⚡ 已开启完整版专属【3x 极速经营模式】（战斗仍保持 1x 公平微操）'
      : (gameSpeed === 2 ? '⏩ 已切换至 2x 加速经营模式（战斗仍保持 1x 公平微操）' : '▶ 已恢复 1x 从容长线节奏')
  );
};

function syncEditionUI() {
  const btn = document.getElementById('btnEdition');
  const adBtn = document.getElementById('btnRewardAd');
  const langBtn = document.getElementById('btnLang');
  const sub = document.getElementById('brandSub');
  const extOk = allowsExternalLinks();
  const adMode = isAdMonetizedPlatform();
  if (langBtn) {
    langBtn.textContent = getLang() === 'en' ? '🌐 中文' : '🌐 EN';
  }
  if (adBtn) {
    adBtn.style.display = adMode ? 'inline-block' : 'none';
  }
  if (!extOk) {
    if (btn) btn.style.display = 'none';
    if (sub) sub.textContent = adMode ? '（虫王育将 · 万象掘进 · 四系分支 · 无限地底）' : '（虫王育将 · 万象掘进 · 四系分支）';
  } else if (isDemoEdition()) {
    if (btn) {
      btn.style.display = 'inline-block';
      btn.className = 'tab-btn upgrade-cta';
      btn.textContent = `👑 完整版 ${EDITION_CFG.priceLabel}`;
      btn.title = '免费试玩版：开放前2环掘进、首将养成与前2大战役；点击解锁完整版或输入激活码';
    }
    if (sub) sub.textContent = '（FREE DEMO · 免费试玩版）';
    if (gameSpeed > 2) { gameSpeed = 2; syncSpeedUI(); }
  } else {
    if (btn) {
      btn.style.display = 'inline-block';
      btn.className = 'tab-btn full-badge';
      btn.textContent = '👑 完整版';
      btn.title = '已解锁完整版全内容（含深渊地底、全部11据点、多将融合、T3–T4科技与 3x 极速）';
    }
    if (sub) sub.textContent = '（虫王育将 · 万象掘进 · 四系分支 · 无限地底）';
  }
  syncSpeedUI();
}

window.uiToggleLang = () => {
  const next = toggleLang();
  syncEditionUI();
  refreshAllUI();
  if (mode === 'map') refreshMapInspector();
  if (techEl && techEl.style.display === 'flex') renderTechTreeModal();
  applyDomI18n();
  sfx.click();
  showToast(next === 'en' ? '🌐 Switched interface language to English!' : '🌐 已切换为简体中文界面！');
};

window.uiWatchRewardedAd = async () => {
  if (!isAdMonetizedPlatform()) return;
  sfx.click();
  const prevPaused = paused;
  paused = true; syncPauseUI();
  const res = await requestRewardedAd();
  paused = prevPaused; syncPauseUI();
  if (res.ok && res.rewarded) {
    state.organs.royal_jelly = (state.organs.royal_jelly || 0) + 1;
    state.fungus = Math.min(state.maxFungusCap(), (state.fungus || 0) + 25);
    state.saveToStorage(true);
    sfx.horn();
    notifyHappytime();
    refreshAllUI();
    showToast('🎬 激励补给到账！获得 👑皇家王浆×1 + 🍄菌粮+25！');
  } else {
    showToast('广告未完整播放，未发放奖励', 'err');
  }
};

window.uiZoomStep = dir => {
  if (mode !== 'nest') return;
  const next = Math.max(0.24, Math.min(1.85, nestCam.targetZoom * (dir > 0 ? 1.25 : 0.8)));
  nestCam.targetZoom = +next.toFixed(3);
  if (nestCam.overview && next >= 0.56) nestCam.overview = false;
  if (!nestCam.overview && next <= 0.42) nestCam.overview = true;
  sfx.click();
  syncCamUI();
};

window.uiCamHome = () => {
  if (mode !== 'nest') return;
  nestCam.overview = false;
  nestCam.targetX = 320;
  nestCam.targetY = 180;
  nestCam.targetZoom = 1.0;
  sfx.click();
  syncCamUI();
};

window.uiToggleOverview = () => {
  if (mode !== 'nest') return;
  if (nestCam.overview) {
    nestCam.overview = false;
    if (nestCam.saved) {
      nestCam.targetX = nestCam.saved.x;
      nestCam.targetY = nestCam.saved.y;
      nestCam.targetZoom = Math.max(0.75, nestCam.saved.zoom || 1.0);
    } else {
      nestCam.targetZoom = 1.0;
    }
    sfx.panelClose();
  } else {
    closePopover();
    nestCam.saved = { x: nestCam.targetX, y: nestCam.targetY, zoom: nestCam.targetZoom };
    const b = state.exploredBounds || { minR: 0, maxR: 10, minC: 0, maxC: 19 };
    const minC = Math.min(b.minC, QUEEN_C - 18) - 5;
    const maxC = Math.max(b.maxC, QUEEN_C + 18) + 5;
    const minR = Math.min(b.minR, QUEEN_R - 11) - 4;
    const maxR = Math.max(b.maxR, QUEEN_R + 11) + 4;
    const spanW = Math.max(38, maxC - minC + 1) * TILE_SZ;
    const spanH = Math.max(22, maxR - minR + 1) * TILE_SZ;
    nestCam.targetX = ((minC + maxC + 1) * 0.5) * TILE_SZ;
    nestCam.targetY = ((minR + maxR + 1) * 0.5) * TILE_SZ;
    nestCam.targetZoom = Math.max(0.20, Math.min(0.45, Math.min(600 / spanW, 310 / spanH)));
    nestCam.overview = true;
    sfx.panelOpen();
    showToast('🔭 已进入全局战略缩览模式！点击任意区域平滑飞往聚焦，或按 V 退出。');
  }
  syncCamUI();
};

window.uiScanPoi = () => {
  if (mode !== 'nest') return;
  const fromR = Math.floor(nestCam.y / TILE_SZ);
  const fromC = Math.floor(nestCam.x / TILE_SZ);
  const res = state.scanNearestPoi(fromR, fromC, false);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); return; }
  refreshTopBar();
};

function updateCamera(dt) {
  // WASD / 方向键在母巢模式平滑平移镜头
  if (mode === 'nest' && !eventModalOpen && !poiModalOpen && techEl.style.display !== 'flex' && lawEl.style.display !== 'flex' && archiveEl.style.display !== 'flex') {
    const kx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    const ky = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      const panSpd = 290 / Math.max(0.3, nestCam.zoom);
      nestCam.targetX += (kx / len) * panSpd * dt;
      nestCam.targetY += (ky / len) * panSpd * dt;
    }
  }
  const k = 1 - Math.exp(-12 * dt);
  nestCam.x += (nestCam.targetX - nestCam.x) * k;
  nestCam.y += (nestCam.targetY - nestCam.y) * k;
  nestCam.zoom += (nestCam.targetZoom - nestCam.zoom) * k;
}

if (miniCanvas) {
  const moveCamFromMini = e => {
    if (!_miniMeta || mode !== 'nest') return;
    const rect = miniCanvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (miniCanvas.width / rect.width);
    const my = (e.clientY - rect.top) * (miniCanvas.height / rect.height);
    const wc = _miniMeta.minC + (mx - _miniMeta.offX) / _miniMeta.tilePx;
    const wr = _miniMeta.minR + (my - _miniMeta.offY) / _miniMeta.tilePx;
    nestCam.targetX = wc * TILE_SZ;
    nestCam.targetY = wr * TILE_SZ;
    syncCamUI();
  };
  miniCanvas.addEventListener('pointerdown', e => {
    e.stopPropagation();
    miniDragActive = true;
    moveCamFromMini(e);
    sfx.click();
  });
  window.addEventListener('pointermove', e => { if (miniDragActive) moveCamFromMini(e); });
  window.addEventListener('pointerup', () => { miniDragActive = false; });
}

window.uiPreviewBuild = key => { hoverBuildKey = key || null; };

// 统一静音级微触感悬停音效（事件委托，零 HTML 冗余）
document.body.addEventListener('pointerover', e => {
  const btn = e.target && e.target.closest ? e.target.closest('.dock-btn, .tab-btn, .pbtn, .tech-node, .law-opt, .ev-choice, .relic-card, .sbtn, .arch-tab') : null;
  if (btn && !btn.contains(e.relatedTarget)) sfx.hover();
});
let lastBattleMarchCost = 0;
let _lastHudHtml = '';

function syncPauseUI() {
  const bp = document.getElementById('btnPause');
  if (bp) {
    bp.textContent = paused ? '▶ 继续' : '⏸ 暂停';
    bp.classList.toggle('paused', paused);
  }
  const pb = document.getElementById('pauseBanner');
  if (pb) pb.style.display = paused ? 'block' : 'none';
  if (paused) notifyGameplayStop(); else notifyGameplayStart();
}

function resetRuntimeActors() {
  battle.cancelFinishTimer();
  nestActors.workers = []; nestActors.invaders = []; nestActors.projectiles = [];
  nestActors.particles = []; nestActors.rings = []; nestActors.orbs = []; nestActors.buildPops = []; nestActors.floats = [];
  nestActors.digQueue = []; nestActors.haulQueue = [];
  nestActors.queenFlash = 0; nestActors.shake = 0;
  nestEnded = false; eventModalOpen = false; poiModalOpen = false; queenLowWarned = false;
  hoverBuildKey = null; dragDigActive = false; dragDigCount = 0;
  pendingDismissId = null; pendingDemolishKey = null; pendingRelicAfterResult = false;
  selectedMapSpot = null; lastBattleMarchCost = 0; paused = false; _lastHudHtml = '';
  nestCam.x = nestCam.targetX = 320; nestCam.y = nestCam.targetY = 180;
  nestCam.zoom = nestCam.targetZoom = 1.0; nestCam.overview = false; nestCam.saved = null;
  for (const k in _bCache) delete _bCache[k];
  for (const k in _badgeCache) delete _badgeCache[k];
  syncPauseUI(); syncSpeedUI(); syncCamUI();
  closePopover(); closeTechTree(); closeLawModal(); closeArchiveModal();
  closeBattleResultModal(); closeEndingModal(); closeEventModal(); closeRelicModal(); closePoiModal();
}

// 首次交互解锁 WebAudio 芯片音乐 BGM，并同步顶栏音量/开关状态
function syncAudioControls() {
  const bm = document.getElementById('btnMute');
  const bb = document.getElementById('btnBgm');
  const vs = document.getElementById('volSlider');
  if (bm) bm.textContent = sfx.muted ? '🔇' : '🔊';
  if (bb) { bb.textContent = sfx.bgmEnabled ? '🎵' : '🔕'; bb.style.opacity = sfx.bgmEnabled ? '1' : '0.45'; }
  if (vs) vs.value = String(Math.round(sfx.volume * 100));
}
syncAudioControls();
const unlockOnce = () => { sfx.unlock(); window.removeEventListener('pointerdown', unlockOnce); window.removeEventListener('keydown', unlockOnce); };
window.addEventListener('pointerdown', unlockOnce);
window.addEventListener('keydown', unlockOnce);

const keys = {};
const joy = { cx: 64, cy: 292, vx: 0, vy: 0, active: false };

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  const inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable);
  if (k === 'escape') {
    if (inField && e.target.blur) e.target.blur();
    if (upgradeEl && upgradeEl.style.display === 'flex') { closeUpgradeModal(); return; }
    if (poiModalOpen) { closePoiModal(); return; }
    if (eventModalOpen) { window.uiCancelEvent(state.pendingEvent); return; }
    if (mode === 'map') { exitToNest(); return; }
    if (nestCam.overview) { window.uiToggleOverview(); return; }
    closePopover(); closeTechTree(); closeLawModal(); closeArchiveModal();
    return;
  }
  if (inField) return;
  if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') e.preventDefault();
  keys[k] = true;
  if (k === 'p') { window.uiTogglePause(); return; }
  if (k === 'x') { window.uiToggleSpeed(); return; }
  if (mode === 'battle') {
    const flashBtn = id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 110);
    };
    if (k === 'j') { flashBtn('btnDash'); battle.castSkill('dash'); }
    else if (k === 'k') { flashBtn('btnStrike'); battle.castSkill('strike'); }
    else if (k === 'l') { flashBtn('btnUlt'); battle.castSkill('ult'); }
    else if (k === '1') { flashBtn('btnPotFocus'); window.uiUsePotion('focus'); }
    else if (k === '2') { flashBtn('btnPotShield'); window.uiUsePotion('shield'); }
    else if (k === '3') { flashBtn('btnPotFury'); window.uiUsePotion('fury'); }
    else if (k === ' ') {
      e.preventDefault();
      if (battle.phase === 'prep') window.uiBeginCombat();
      else if (battle.phase === 'duel' && !battle.stage.isBossOnly) window.uiEarlyMelee();
    }
    return;
  }
  if (eventModalOpen || poiModalOpen || endingEl.style.display === 'flex' || relicEl.style.display === 'flex' || battleResultEl.style.display === 'flex' || (upgradeEl && upgradeEl.style.display === 'flex')) return;
  if (k === ' ') { e.preventDefault(); window.uiTogglePause(); return; }
  if (mode === 'map') {
    if (k === 'm') exitToNest();
    return;
  }
  // 母巢模式全快捷键（WASD/方向键平移 · V缩览 · H回巢 · F探脉 · +/-缩放 · B建造 / Q喂后 / E蚁卵 / G蜕皮 / C炼蜜 / T技能树 / L法典 / R花名册 / M沙盘）
  if (k === 'b') window.uiOpenBuildHelper();
  else if (k === 'q') window.openQuickPopover('queen');
  else if (k === 'e') window.openQuickPopover('eggs');
  else if (k === 'g') window.openQuickPopover('molt_pool');
  else if (k === 'c') window.openQuickPopover('workshop');
  else if (k === 't') window.openTechTree();
  else if (k === 'l') window.openLawModal();
  else if (k === 'r') window.openQuickPopover('roster');
  else if (k === 'm') enterWorldMap();
  else if (k === 'v') window.uiToggleOverview();
  else if (k === 'h') window.uiCamHome();
  else if (k === 'f') window.uiScanPoi();
  else if (k === '=' || k === '+') window.uiZoomStep(1);
  else if (k === '-') window.uiZoomStep(-1);
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function toGameCoord(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return { x: (clientX - r.left) * (640 / r.width), y: (clientY - r.top) * (360 / r.height) };
}

function hitEggTray(wpt) {
  if (nestCam.overview || nestCam.zoom < 0.50) return null;
  if (wpt.x < 248 || wpt.x > 392 || wpt.y < 224 || wpt.y > 258) return null;
  const idx = Math.max(0, Math.min(3, Math.floor((wpt.x - 248) / 36)));
  return ['white', 'blue', 'purple', 'gold'][idx];
}

function tryQueueDigAt(row, col, isDragSweep = false) {
  const cell = state.getCell(row, col, true);
  if (!cell || cell.type !== 'soil') return false;
  if (isDragSweep && cell.digging) return false;
  if (!cell.digging && !state.canDig(row, col)) return false;

  const res = state.reserveDig(row, col);
  if (!res.ok) {
    if (res.cancelled) {
      nestActors.digQueue = nestActors.digQueue.filter(j => !(j.r === row && j.c === col));
      for (const w of nestActors.workers) if (w.job && w.job.kind === 'dig' && w.job.r === row && w.job.c === col) { w.job = null; w.path = []; }
      spawnNestFx(col * TILE_SZ + 16, row * TILE_SZ + 16, '#ffd257', '已取消退粮');
      spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 22, '#ffd257', 0.24);
      showToast(res.msg); refreshAllUI();
    } else if (res.demoLocked) {
      if (!isDragSweep) {
        sfx.block();
        spawnNestFx(col * TILE_SZ + 16, row * TILE_SZ + 16, '#ffd257', '👑 完整版深层');
        spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 26, '#ffd257', 0.3);
        showToast(res.msg, 'err');
        openUpgradeModal(res.feature || 'deep_strata');
      }
    } else if (!isDragSweep) {
      sfx.block();
      const shortErr = res.msg.includes('菌粮') ? '菌粮不足!' : res.msg.includes('人力') ? '人力已满!' : '需更多工蚁!';
      spawnNestFx(col * TILE_SZ + 16, row * TILE_SZ + 16, '#ff7878', shortErr);
      spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 22, '#ff7878', 0.24);
      showToast(res.msg, 'err'); refreshAllUI();
    }
    return false;
  }
  nestActors.digQueue.push({ r: row, c: col });
  dragDigCount++;
  spawnNestFx(col * TILE_SZ + 16, row * TILE_SZ + 16, '#ffd257', `-${res.cost}粮`);
  spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 24, '#ffd257', 0.26);
  if (isDragSweep) sfx.coin(Math.min(5, dragDigCount));
  showToast(dragDigCount > 1
    ? `⛏️ 连挖队列 +${dragDigCount} 格！工蚁正按序赶往掘进（再点或右键单格可取消退粮）`
    : `[${res.zone ? res.zone.short : '表土'}] 耗 ${res.cost} 菌粮掘进（${res.duration}s · 按住拖拽可连挖 · 右键拖动平移地图）`);
  refreshAllUI();
  return true;
}

// 滚轮缩放（光标锚定：滚轮放大缩小始终锁死鼠标所指地下坐标！）
canvas.addEventListener('wheel', e => {
  if (mode !== 'nest') return;
  e.preventDefault();
  const pt = toGameCoord(e.clientX, e.clientY);
  const before = screenToWorld(pt);
  const factor = e.deltaY < 0 ? 1.16 : 0.86;
  const nextZ = Math.max(0.22, Math.min(1.85, nestCam.targetZoom * factor));
  nestCam.targetZoom = +nextZ.toFixed(3);
  nestCam.targetX = before.x - (pt.x - 320) / nextZ;
  nestCam.targetY = before.y - (pt.y - 180) / nextZ;
  if (nestCam.overview && nextZ >= 0.56) nestCam.overview = false;
  else if (!nestCam.overview && nextZ <= 0.40) nestCam.overview = true;
  syncCamUI();
}, { passive: false });

canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (suppressNextCtxMenu) { suppressNextCtxMenu = false; return; }
  if (mode === 'map') { exitToNest(); return; }
  if (mode === 'battle') { battle.moveTarget = null; return; }
  const wpt = screenToWorld(toGameCoord(e.clientX, e.clientY));
  const col = Math.floor(wpt.x / TILE_SZ), row = Math.floor(wpt.y / TILE_SZ);
  const cell = state.peekCell(row, col);
  if (cell && cell.digging) {
    tryQueueDigAt(row, col, false);
    return;
  }
  if (popover || techEl.style.display === 'flex' || lawEl.style.display === 'flex' || archiveEl.style.display === 'flex') {
    sfx.panelClose();
    closePopover(); closeTechTree(); closeLawModal(); closeArchiveModal();
  }
});

canvas.addEventListener('pointermove', e => {
  const pt = toGameCoord(e.clientX, e.clientY);
  if (panDrag.active && mode === 'nest') {
    const dx = pt.x - panDrag.startX, dy = pt.y - panDrag.startY;
    if (Math.hypot(dx, dy) > 5) panDrag.moved = true;
    const z = nestCam.zoom || 1;
    nestCam.targetX = panDrag.camStartX - dx / z;
    nestCam.targetY = panDrag.camStartY - dy / z;
    nestCam.x = nestCam.targetX;
    nestCam.y = nestCam.targetY;
    syncCamUI();
    return;
  }
  if (mode === 'nest') {
    const wpt = screenToWorld(pt);
    const eggKey = hitEggTray(wpt);
    const nc = Math.floor(wpt.x / TILE_SZ), nr = Math.floor(wpt.y / TILE_SZ);
    hoverCell = { c: nc, r: nr, eggKey };
    if (dragDigActive && !eggKey && !nestCam.overview) tryQueueDigAt(nr, nc, true);
  } else if (mode === 'map') {
    hoverMapNode = null;
    for (const n of WORLD_NODES) {
      if (Math.hypot(pt.x - n.x, pt.y - n.y) <= 22) { hoverMapNode = n.id; break; }
    }
  } else if (battle.phase === 'prep') {
    battle.onPrepPointerMove(pt.x, pt.y);
  } else if (joy.active) {
    updateJoy(pt.x, pt.y);
  }
});

canvas.addEventListener('pointerleave', () => {
  hoverCell = null;
  hoverMapNode = null;
  dragDigActive = false;
});

canvas.addEventListener('pointerdown', e => {
  const pt = toGameCoord(e.clientX, e.clientY);

  // 母巢模式：右键拖拽 / 中键拖拽 平移镜头（右键轻点 < 5px 保留取消功能！）
  if (mode === 'nest' && (e.button === 2 || e.button === 1)) {
    panDrag.active = true; panDrag.moved = false; panDrag.button = e.button;
    panDrag.startX = pt.x; panDrag.startY = pt.y;
    panDrag.camStartX = nestCam.x; panDrag.camStartY = nestCam.y;
    return;
  }
  if (e.button === 2) return;

  if (mode === 'map') {
    for (const sp of (state.surfaceSpots || [])) {
      if (Math.hypot(pt.x - sp.x, pt.y - sp.y) <= 22) {
        selectedMapSpot = sp.uid; sfx.pop(); refreshMapInspector(); return;
      }
    }
    for (const n of WORLD_NODES) {
      if (Math.hypot(pt.x - n.x, pt.y - n.y) <= 24) {
        selectedMapSpot = null; selectedMapNode = n.id; sfx.pop(); refreshMapInspector(); return;
      }
    }
    return;
  }

  if (mode === 'battle') {
    if (battle.phase === 'prep') battle.onPrepPointerDown(pt.x, pt.y);
    else if (pt.x < 130 && pt.y > 230) { joy.active = true; battle.moveTarget = null; updateJoy(pt.x, pt.y); }
    else { battle.setMoveTarget(pt.x, pt.y); sfx.click(); }
    return;
  }

  const wpt = screenToWorld(pt);

  // 全局缩览模式下左键点击：丝滑飞往点击位置并自动放大回 100%！
  if (nestCam.overview) {
    nestCam.overview = false;
    nestCam.targetX = wpt.x;
    nestCam.targetY = wpt.y;
    nestCam.targetZoom = 1.0;
    sfx.click();
    syncCamUI();
    return;
  }

  // 0. 地下遇袭时点怪集火
  for (const inv of nestActors.invaders) {
    if (inv.hp > 0 && Math.hypot(wpt.x - inv.x, wpt.y - inv.y) <= 22) {
      inv.hp -= 24; inv.flash = 0.14; sfx.hit();
      spawnNestFx(inv.x, inv.y, '#ffd257', '集火 -24!');
      spawnNestRing(inv.x, inv.y, 24, '#ffd257', 0.22);
      addNestShake(0.22);
      if (inv.hp <= 0) handleNestInvaderKilled(inv);
      return;
    }
  }

  // 0.5 点击皇家育卵托盘
  const clickedEgg = hitEggTray(wpt);
  if (clickedEgg) {
    sfx.click();
    spawnNestRing(wpt.x, wpt.y, 18, EGG_META[clickedEgg].color, 0.24);
    openPopover('eggs', 7, 9, { x: 320, y: 172 });
    return;
  }

  const col = Math.floor(wpt.x / TILE_SZ);
  const row = Math.floor(wpt.y / TILE_SZ);
  spawnNestRing(wpt.x, wpt.y, 14, 'rgba(255, 241, 168, 0.6)', 0.18);

  // 1. 点击孵化中的虫茧：轻拍催孵 -1.0s
  for (const co of state.cocoons) {
    const cx = co.c * TILE_SZ + 16, cy = co.r * TILE_SZ + 16;
    if (Math.hypot(wpt.x - cx, wpt.y - cy) <= 18) {
      const nudge = state.nudgeCocoon(co.id);
      if (nudge) {
        if (nudge.ready && nudge.popped) {
          const res = nudge.popped;
          syncNestWorkersAndDefenders();
          const colFx = res.isGeneral
            ? (GENERAL_RARITIES[res.general?.rarity]?.color || '#ffd257')
            : (res.isWorker ? '#f5efe1' : (res.soldier?.trait ? res.soldier.trait.color : '#7ad0ff'));
          const popLabel = res.isGeneral
            ? `👑 ${res.general?.name || '新主将'}诞生!`
            : (res.isWorker ? '+1工蚁!' : (res.soldier?.trait ? `★${res.soldier.trait.name}!` : '+1精锐'));
          spawnNestFx(cx, cy, colFx, popLabel);
          spawnNestRing(cx, cy, res.isGeneral ? 48 : 34, colFx, res.isGeneral ? 0.45 : 0.32);
          addNestShake(res.isGeneral ? 0.48 : 0.28);
          showToast(res.msg); refreshAllUI();
        } else if (nudge.ok) {
          spawnNestFx(cx, cy, '#ffd257', '催孵 -1.0s');
          spawnNestRing(cx, cy, 22, '#ffd257', 0.24);
          showToast(nudge.msg);
        } else {
          showToast(nudge.msg);
        }
      }
      return;
    }
  }

  const cell = state.getCell(row, col, true);
  // 2. 点击可挖暗土（支持按住拖拽连挖，再点或右键取消退粮！）
  if (cell.type === 'soil' && (cell.digging || state.canDig(row, col))) {
    closePopover();
    const wasDigging = !!cell.digging;
    dragDigCount = 0;
    const queued = tryQueueDigAt(row, col, false);
    if (!wasDigging && queued) dragDigActive = true;
    return;
  }

  if (cell.type === 'soil') {
    closePopover();
    sfx.block();
    spawnNestFx(col * TILE_SZ + 16, row * TILE_SZ + 16, '#ffb4b4', '需先挖通邻格!');
    spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 18, '#ff7878', 0.22);
    showToast('需先挖通与已有洞穴相邻的暗土，才能向外无限掘进！（右键拖拽或 WASD 可平移视角）');
    return;
  }

  sfx.click();
  if (cell.type === 'poi_site') { showPoiModal(cell.poiId); return; }
  if (cell.type === 'queen_core' || cell.type === 'queen_pad') { openPopover('queen', row, col, pt); return; }
  if (cell.constructing) { openPopover('constructing', row, col, pt); return; }
  if (BUILDINGS[cell.type]) { openPopover(cell.type, row, col, pt); return; }
  if (cell.type === 'floor' || cell.type === 'poi_floor') { openPopover('build', row, col, pt); return; }
  if (cell.type === 'spring') {
    closePopover();
    spawnNestRing(col * TILE_SZ + 16, row * TILE_SZ + 16, 26, '#7ad0ff', 0.32);
    showToast('💧 这是【地下水脉】！请点击它上下左右紧邻的空地建造【真菌培植圃】，产粮 +100% 翻倍！');
    return;
  }
  closePopover();
});

window.addEventListener('pointerup', () => {
  if (panDrag.active && panDrag.button === 2 && panDrag.moved) suppressNextCtxMenu = true;
  panDrag.active = false;
  dragDigActive = false;
  dragDigCount = 0;
  if (mode === 'battle') { battle.onPrepPointerUp(); joy.active = false; joy.vx = 0; joy.vy = 0; }
});

function updateJoy(x, y) {
  let dx = x - joy.cx, dy = y - joy.cy;
  const len = Math.hypot(dx, dy);
  if (len > 30) { dx = dx / len * 30; dy = dy / len * 30; }
  joy.vx = dx / 30; joy.vy = dy / 30;
}

// ===================== 5 步沉浸式交互新手指引 =====================
function refreshTutorialUI() {
  const card = document.getElementById('tutCard');
  document.querySelectorAll('.tut-pulse').forEach(el => el.classList.remove('tut-pulse'));

  if (mode !== 'nest' || state.tutorialStep >= TUTORIAL_STEPS.length) {
    card.style.display = 'none';
    return;
  }
  const st = TUTORIAL_STEPS[state.tutorialStep];
  card.style.display = 'block';
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
      <b style="color:#9eff85;font-size:12px;line-height:1.25;">📖 指引 (${state.tutorialStep + 1}/${TUTORIAL_STEPS.length}) · ${st.title}</b>
      <button class="xbtn" style="width:auto;padding:0 7px;font-size:11px;white-space:nowrap;flex-shrink:0;" onclick="uiSkipTutorial()">跳过</button>
    </div>
    <div style="font-size:12px;color:#f5efe1;line-height:1.45;">${st.hint}</div>
    <div style="font-size:11.5px;color:#ffd257;margin-top:4px;">完成奖励：${st.reward}</div>
  `;
  if (st.target && st.target.type === 'btn') {
    const el = document.getElementById(st.target.id);
    if (el) el.classList.add('tut-pulse');
  }
}

window.uiSkipTutorial = () => {
  state.tutorialStep = TUTORIAL_STEPS.length;
  state.saveToStorage();
  refreshTutorialUI();
  showToast('已跳过新手指引，祝你统治整片庭院生态帝国！');
};

// ===================== 12 节点可视化演化技能树面板 =====================
const techEl = document.getElementById('techModal');
window.openTechTree = () => {
  closePopover(); closeLawModal(); closeArchiveModal();
  renderTechTreeModal();
  techEl.classList.remove('modal-anim'); void techEl.offsetWidth; techEl.classList.add('modal-anim');
  techEl.style.display = 'flex';
  sfx.panelOpen();
};
function closeTechTree() { techEl.style.display = 'none'; }
window.closeTechTree = closeTechTree;

function renderTechTreeModal() {
  const renderNodeBtn = (t, compact = false) => {
    const st = state.canUnlockTech(t);
    const cls = st.status === 'unlocked' ? 'owned'
      : (st.status === 'available' ? 'avail'
      : (st.status === 'demo_locked' ? 'demo-locked'
      : (st.status === 'excluded' ? 'excluded'
      : (st.status === 'locked' ? 'locked' : ''))));
    let costStr = '';
    if (st.status === 'unlocked') costStr = '✅已演化';
    else if (st.status === 'demo_locked') costStr = '👑完整版';
    else if (st.status === 'excluded') costStr = '🚫互斥';
    else if (st.status === 'available') costStr = `✨🧬${t.costEvo}${t.costAmber ? ` 💎${t.costAmber}` : ''}`;
    else costStr = `🧬${t.costEvo}${t.costAmber ? ` 💎${t.costAmber}` : ''}${st.status === 'cant_afford' ? (compact ? '·缺' : '·缺资源') : ''}`;
    return `
      <button class="tech-node ${cls}" id="tech_${t.id}" onclick="uiUnlockTech('${t.id}')" title="${t.name}：${t.desc}（${st.reason}）">
        <div class="tn-head"><span>${t.icon} <b>${t.name}</b></span><span class="tn-cost">${costStr}</span></div>
        <div class="tn-desc">${t.desc}</div>
      </button>`;
  };

  const colsHtml = TECH_BRANCHES.map(br => {
    const t1 = TECH_TREE.find(t => t.branch === br.key && t.tier === 1);
    const t2 = TECH_TREE.find(t => t.branch === br.key && t.tier === 2);
    const t3s = TECH_TREE.filter(t => t.branch === br.key && t.tier === 3);
    const t4 = TECH_TREE.find(t => t.branch === br.key && t.tier === 4);
    const ownedCnt = TECH_TREE.filter(t => t.branch === br.key && state.hasTech(t.id)).length;
    const t1Done = t1 && state.hasTech(t1.id);
    const t2Done = t2 && state.hasTech(t2.id);
    const t3Done = t3s.some(x => state.hasTech(x.id));
    const t4Done = t4 && state.hasTech(t4.id);
    return `
      <div class="tech-col">
        <div class="tech-col-title" style="color:${br.color}">
          <span>${br.title}</span>
          <small style="color:#c4baa8;font-weight:normal;">${ownedCnt}/4</small>
        </div>
        ${renderNodeBtn(t1)}
        <div class="tech-arrow ${t2Done ? 'owned' : (t1Done ? 'lit' : '')}">${t2Done ? '┃▼' : (t1Done ? '▼' : '↓')}</div>
        ${renderNodeBtn(t2)}
        <div class="tech-fork-lbl" style="color:${t3Done ? '#9eff85' : (t2Done ? '#ffd257' : '#6c667d')}">↙ 流派二选一 ↘</div>
        <div class="tech-branch-fork">
          ${t3s.map(x => renderNodeBtn(x, true)).join('')}
        </div>
        <div class="tech-arrow ${t4Done ? 'owned' : (t3Done ? 'lit' : '')}">${t4Done ? '↘┃↙' : (t3Done ? '↘▼↙' : '↘↓↙')}</div>
        ${renderNodeBtn(t4)}
      </div>`;
  }).join('');

  const totalOwned = state.unlockedTechs.size;
  const canRespec = totalOwned > 0 && state.fungus >= 8;
  document.getElementById('techBody').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;border-bottom:1px solid #4d3931;padding-bottom:6px;gap:8px;">
      <div>
        <b style="color:#ffd257;font-size:14px;">🧬 帝国四系演化技能树</b>
        <span style="font-size:11px;color:#c4baa8;margin-left:8px;">共 20 节点 · 第3层互斥分支决定流派 · 已点 ${totalOwned}/16</span>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <span style="font-size:11.5px;color:#dab8ff;">🧬<b>${state.evoPoints}</b> · 💎<b style="color:#ffd257">${state.amber}</b> · 🍄<b style="color:#9eff85">${state.fungus}</b></span>
        <button class="dismiss-btn ${canRespec ? '' : 'unavail'}" id="btnResetTech" style="border-color:#58e8c8;color:#58e8c8;" onclick="uiResetTechTree()" title="${totalOwned > 0 ? '消耗 8 菌粮全额返还已花进化点与琥珀' : '演化至少 1 个天赋后可耗 8 菌粮全额洗点重修'}">🔄 洗点重修(-8粮)</button>
        <button class="xbtn" onclick="closeTechTree()">×</button>
      </div>
    </div>
    <div class="inline-notice" id="techNotice"></div>
    <div class="tech-grid">${colsHtml}</div>
  `;
}

window.uiUnlockTech = id => {
  const res = state.unlockTech(id);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) {
    sfx.block();
    if (res.demoLocked) {
      openUpgradeModal(res.feature || 'tech_capstones');
      return;
    }
  } else {
    syncNestWorkersAndDefenders();
  }
  renderTechTreeModal();
  if (!res.ok) showInlineNotice('techNotice', res.msg);
  refreshAllUI();
};

window.uiResetTechTree = () => {
  const res = state.resetTechTree();
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) sfx.block();
  else syncNestWorkersAndDefenders();
  renderTechTreeModal();
  if (!res.ok) showInlineNotice('techNotice', res.msg);
  refreshAllUI();
};

// ===================== 悬浮气泡（含二次确认拆除改建） =====================
const popEl = document.getElementById('worldPopover');
function closePopover() { popover = null; hoverBuildKey = null; pendingDismissId = null; pendingDemolishKey = null; pendingFuseKey = null; popEl.style.display = 'none'; }
window.closePopover = closePopover;

window.uiShowHotkeys = () => {
  closeTechTree(); closeLawModal(); closeArchiveModal();
  popover = { kind: 'hotkeys', r: -1, c: -1 };
  popEl.style.width = '372px';
  popEl.innerHTML = `
    <div class="pop-head"><span>⌨️ 键鼠高效操作一览</span><button class="xbtn" onclick="closePopover()">×</button></div>
    <div class="hatch-card">
      <div style="font-size:12px;color:#ffd257;font-weight:bold;margin-bottom:4px;">🧭 无限平面地底视角与探索</div>
      <div style="font-size:11.5px;color:#e6dfd3;line-height:1.65;">
        <b>WASD / 方向键 / 右键拖拽</b>：四向无限平移地图 · <b>滚轮 / +/-</b>：光标缩放<br>
        <span class="kcap">V</span> 全局战略缩览 &nbsp;<span class="kcap">H</span> 飞回母巢 &nbsp;<span class="kcap">F</span> 地质探脉找墓穴/遗朝 &nbsp;<span class="kcap">X</span> 1x/2x倍速
      </div>
    </div>
    <div class="hatch-card">
      <div style="font-size:12px;color:#ffd257;font-weight:bold;margin-bottom:4px;">🏠 地下母巢快捷操作</div>
      <div style="font-size:11.5px;color:#e6dfd3;line-height:1.65;">
        <b>按住左键拖拽暗土</b>：丝滑连挖 · <b>短按右键</b>：取消挖掘/关闭弹窗<br>
        <span class="kcap">B</span> 建造 &nbsp;<span class="kcap">Q</span> 喂蚁后 &nbsp;<span class="kcap">E</span> 蚁卵 &nbsp;<span class="kcap">G</span> 蜕皮池 &nbsp;<span class="kcap">C</span> 炼蜜坊<br>
        <span class="kcap">T</span> 技能树 &nbsp;<span class="kcap">L</span> 法典 &nbsp;<span class="kcap">R</span> 花名册 &nbsp;<span class="kcap">M</span> 大沙盘 &nbsp;<span class="kcap">P</span>/<span class="kcap">Space</span> 暂停
      </div>
    </div>
    <div class="hatch-card" style="border-color:#7ad0ff;">
      <div style="font-size:12px;color:#7ad0ff;font-weight:bold;margin-bottom:4px;">⚔️ 战场微操控制</div>
      <div style="font-size:11.5px;color:#e6dfd3;line-height:1.65;">
        <b>WASD / 方向键</b> 或 <b>左键点击战场任意处</b>：自由走位躲红圈<br>
        <span class="kcap">J</span>/<span class="kcap">K</span>/<span class="kcap">L</span> 三大主动技 &nbsp;<span class="kcap">1</span>/<span class="kcap">2</span>/<span class="kcap">3</span> 三色药水 &nbsp;<span class="kcap">Space</span> 开战/全军压上
      </div>
    </div>`;
  popEl.classList.remove('pop-anim'); void popEl.offsetWidth; popEl.classList.add('pop-anim');
  popEl.style.display = 'block';
  popEl.style.left = '294px';
  popEl.style.top = '72px';
  sfx.panelOpen();
};

function demolishBtnHtml(r, c, kind) {
  const cell = state.peekCell(r, c);
  if (!cell || cell.type !== kind || !BUILDINGS[kind]) return '';
  const spec = BUILDINGS[kind];
  const clayRef = Math.floor(spec.costClay * 0.6);
  const amberRef = Math.ceil(spec.costAmber * 0.5);
  const key = `${r},${c}`;
  const isConfirm = pendingDemolishKey === key;
  return `<button class="pbtn" id="btnDemolish" style="justify-content:center;border-color:${isConfirm ? '#ffd257' : '#7a333b'};background:${isConfirm ? '#8a222a' : '#2a1820'};color:${isConfirm ? '#fff1a8' : '#ffb4b4'};" onclick="uiDemolishBuilding(${r},${c})">${isConfirm ? '⚠️ 再次点击确认拆除该设施' : `🧨 拆除设施 (返粘土+${clayRef}${amberRef ? ` 琥珀+${amberRef}` : ''})`}</button>`;
}

window.uiDemolishBuilding = (r, c) => {
  const key = `${r},${c}`;
  if (pendingDemolishKey !== key) {
    pendingDemolishKey = key;
    showToast('再次点击【确认拆除】即可拆除并返还部分建材（防误触保护）');
    if (popover) openPopover(popover.kind, r, c, worldToScreen(c * TILE_SZ + 16, r * TILE_SZ + 16));
    return;
  }
  pendingDemolishKey = null;
  const res = state.demolishAt(r, c);
  showToast(res.msg);
  if (res.ok) {
    spawnNestFx(c * TILE_SZ + 16, r * TILE_SZ + 16, '#e89423', `粘土+${res.clayRef}`);
    closePopover();
  }
  refreshAllUI();
};

// ===================== 帝国法典永久抉择弹窗（冰汽时代式路线博弈） =====================
const lawEl = document.getElementById('lawModal');
function closeLawModal() { if (lawEl) lawEl.style.display = 'none'; }
window.closeLawModal = closeLawModal;
function openLawModal() {
  closePopover(); closeTechTree(); closeArchiveModal();
  const body = document.getElementById('lawBody');
  const activeCnt = Object.values(state.laws || {}).filter(Boolean).length;
  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <div>
        <b style="color:#ffd257;font-size:15px;">📜 蚁后帝国法典（已颁布 ${activeCnt}/3 项 · 永久治国路线）</b>
        <span style="font-size:11.5px;color:#c4baa8;margin-left:8px;">每项首次颁布免费，改法需【🧬进化点×1 + 菌粮×8】</span>
      </div>
      <button class="xbtn" onclick="closeLawModal()">×</button>
    </div>
    <div class="inline-notice" id="lawNotice"></div>
    <div style="display:flex;flex-direction:column;gap:8px;max-height:385px;overflow-y:auto;">
      ${IMPERIAL_LAWS.map(group => {
        const cur = state.laws[group.slot];
        return `
          <div style="background:#1c152b;border:1px solid #4d3931;border-radius:6px;padding:7px 9px;">
            <div style="font-size:12.5px;font-weight:bold;color:#ffd257;">${group.title} ${cur ? '<span style="color:#9eff85;font-size:11px;">(已颁布)</span>' : '<span style="color:#7ad0ff;font-size:11px;">(可免费择一颁布)</span>'}</div>
            <div class="law-grid">
              ${group.options.map(opt => {
                const isOn = cur === opt.id;
                return `
                  <button class="law-opt ${isOn ? 'active' : ''}" id="law_${opt.id}" onclick="uiEnactLaw('${group.slot}','${opt.id}')">
                    <div style="font-size:12.5px;font-weight:bold;color:${opt.color};">${opt.icon} ${opt.name} ${isOn ? '✓施行中' : (cur ? '(改法:1进化+8粮)' : '(免费颁布)')}</div>
                    <div style="font-size:11px;color:#9eff85;margin-top:2px;">+ ${opt.pro}</div>
                    <div style="font-size:11px;color:#ff9e9e;margin-top:1px;">- ${opt.con}</div>
                  </button>`;
              }).join('')}
            </div>
          </div>`;
      }).join('')}
    </div>`;
  lawEl.classList.remove('modal-anim'); void lawEl.offsetWidth; lawEl.classList.add('modal-anim');
  lawEl.style.display = 'flex';
  sfx.panelOpen();
}
window.openLawModal = openLawModal;
window.uiEnactLaw = (slot, id) => {
  const res = state.enactLaw(slot, id);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); showInlineNotice('lawNotice', res.msg); return; }
  openLawModal();
  refreshAllUI();
};

// ===================== 远古遗物三选一 & 帝国长线档案中心（永久基因 / 成就年鉴 / 存档码 / 派系迁徙） =====================
const relicEl = document.getElementById('relicModal');
const archiveEl = document.getElementById('archiveModal');
let archiveTab = 'genes';
let pickedFaction = state.faction || 'royal';
let pickedDiff = state.difficulty || 'normal';
let pendingRelicAfterResult = false;

function closeRelicModal() { if (relicEl) relicEl.style.display = 'none'; }
function closeArchiveModal() { if (archiveEl) archiveEl.style.display = 'none'; }
window.closeArchiveModal = closeArchiveModal;

function openRelicModal() {
  const choices = state.rollRelicChoices();
  if (!choices || !choices.length) return;
  closePopover(); closeTechTree(); closeLawModal(); closeArchiveModal();
  sfx.levelup();
  document.getElementById('relicBody').innerHTML = `
    <div class="result-card" style="width:560px;border-color:#dab8ff;">
      <div class="res-title" style="color:#dab8ff;"><span>🏺 发现远古遗物 · 三选一构筑</span><span style="font-size:11px;color:#ffd257;">已拥有 ${state.relics.length} 件</span></div>
      <div class="res-sub">选择一件远古奇珍永久融入本局帝国血脉，构筑专属流派！</div>
      <div class="relic-grid">
        ${choices.map(r => `
          <button class="relic-card" style="border-color:${r.color};" id="relic_${r.id}" onclick="uiPickRelic('${r.id}')">
            <div style="font-size:14px;font-weight:bold;color:${r.color};">${r.icon} ${r.name}</div>
            <div style="font-size:11.5px;color:#e6dfd3;line-height:1.4;">${r.desc}</div>
          </button>`).join('')}
      </div>
    </div>`;
  relicEl.style.display = 'flex';
}
window.openRelicModal = openRelicModal;

window.uiPickRelic = id => {
  const res = state.pickRelic(id);
  showToast(res.msg);
  closeRelicModal();
  refreshAllUI();
};

function openArchiveModal(tab = archiveTab) {
  archiveTab = tab || 'genes';
  closePopover(); closeTechTree(); closeLawModal();
  const body = document.getElementById('archiveBody');
  const fac = FACTIONS[state.faction] || FACTIONS.royal;
  const diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;
  const eraM = getEraMeta(state.era);
  const g = state.calcCampaignGrade();
  const canAscend = state.clearedNodes.has(11);

  let tabHtml = '';
  if (archiveTab === 'genes') {
    const ownedRelics = state.relics.map(id => RELICS.find(r => r.id === id)).filter(Boolean);
    tabHtml = `
      <div style="font-size:12px;color:#dcd4c8;margin-bottom:6px;">
        跨周目永久基因点：<b style="color:#ffd257;font-size:14px;">🧬 ${state.meta.genePoints}</b> · 历史最高：<b style="color:#9eff85">纪元 ${state.meta.highestEra}</b> · 本局遗物：${ownedRelics.length ? ownedRelics.map(r => `<span style="color:${r.color}">${r.icon}${r.name}</span>`).join(' ') : '<span style="color:#8b95ad">暂无（挖化石/斩虫王获取）</span>'}
      </div>
      <div class="arch-grid" style="max-height:330px;overflow-y:auto;">
        ${META_GENES.map(mg => {
          const lv = state.metaLv(mg.id);
          const maxed = lv >= mg.maxLv;
          const cost = mg.baseCost + lv * mg.stepCost;
          const canBuyG = state.meta.genePoints >= cost;
          return `
            <div class="arch-box ${lv > 0 ? 'done' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <b style="color:#ffd257;">${mg.icon} ${mg.name} <span style="color:#9eff85;">Lv.${lv}/${mg.maxLv}</span></b>
                ${maxed
                  ? '<span style="color:#9eff85;font-size:11px;">★满级</span>'
                  : `<button class="dismiss-btn" style="border-color:${canBuyG ? '#9eff85' : '#7a333b'};color:${canBuyG ? '#9eff85' : '#ffb4b4'};opacity:${canBuyG ? '1' : '0.72'};" onclick="uiBuyMetaGene('${mg.id}')">${canBuyG ? `升级(${cost}点)` : `需${cost}点(差${cost - state.meta.genePoints})`}</button>`}
              </div>
              <div style="color:#dcd4c8;margin-top:3px;">${mg.desc}</div>
            </div>`;
        }).join('')}
      </div>`;
  } else if (archiveTab === 'ach') {
    const mins = Math.floor((state.stats?.playSec || 0) / 60);
    const secs = Math.floor((state.stats?.playSec || 0) % 60);
    tabHtml = `
      <div class="stat-grid" style="margin-bottom:7px;">
        <div class="stat-box"><div class="stat-lbl">当前帝国评级</div><div class="stat-val" style="color:#ffd257">${g.grade} 级 (${g.score}分)</div></div>
        <div class="stat-box"><div class="stat-lbl">迁徙可结算基因</div><div class="stat-val" style="color:#9eff85">+${g.earnedMeta} 永久点</div></div>
        <div class="stat-box"><div class="stat-lbl">本局战绩 (${mins}m${secs}s)</div><div class="stat-val">胜${state.stats?.battlesWon || 0}场 · 斩${state.stats?.enemySlain || 0}敌</div></div>
      </div>
      <div class="arch-grid" style="max-height:265px;overflow-y:auto;">
        ${ACHIEVEMENTS.map(a => {
          const done = state.meta.achievements.includes(a.id);
          return `
            <div class="arch-box ${done ? 'done' : ''}">
              <div style="display:flex;justify-content:space-between;">
                <b style="color:${done ? '#9eff85' : '#ffd257'}">${a.icon} ${a.name}</b>
                <span style="color:${done ? '#9eff85' : '#dab8ff'};font-size:11px;">${done ? '✅已达成' : `+${a.reward}基因点`}</span>
              </div>
              <div style="color:#c4baa8;margin-top:2px;">${a.desc}</div>
            </div>`;
        }).join('')}
      </div>`;
  } else if (archiveTab === 'save') {
    const code = state.exportSaveCode();
    tabHtml = `
      <div class="arch-box" style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <b style="color:#ffd257;">📤 导出当前存档码（含跨周目永久基因与本局进度）</b>
          <button class="dock-btn" style="padding:3px 8px;" onclick="uiCopySaveCode()">📋 复制存档码</button>
        </div>
        <textarea id="exportCodeBox" readonly style="width:100%;height:78px;background:#120d1c;color:#9eff85;border:1px solid #4d3931;border-radius:4px;font-family:monospace;font-size:10.5px;padding:5px;resize:none;">${code}</textarea>
      </div>
      <div class="arch-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
          <b style="color:#7ad0ff;">📥 导入存档码（粘贴 ANT9:... 即可跨设备恢复！）</b>
          <button class="dock-btn war" style="padding:3px 10px;font-size:12px;" onclick="uiImportSaveCode()">💾 立即导入覆盖</button>
        </div>
        <textarea id="importCodeBox" placeholder="在此粘贴以 ANT9: 开头的存档码..." style="width:100%;height:78px;background:#120d1c;color:#f5efe1;border:1px solid #4d3931;border-radius:4px;font-family:monospace;font-size:10.5px;padding:5px;resize:none;"></textarea>
      </div>`;
  } else {
    tabHtml = `
      <div style="font-size:12px;color:#ffd257;font-weight:bold;">① 选择蚁后血统派系（影响核心玩法与建筑规则）：</div>
      <div class="fac-grid">
        ${Object.values(FACTIONS).map(f => `
          <button class="law-opt ${pickedFaction === f.id ? 'active' : ''}" id="pickFac_${f.id}" onclick="uiPickFaction('${f.id}')">
            <div style="font-size:12.5px;font-weight:bold;color:${f.color};">${f.icon} ${f.name} <small>[${f.tag}]</small></div>
            <div style="font-size:10.5px;color:#dcd4c8;margin-top:3px;line-height:1.35;">${f.desc}</div>
          </button>`).join('')}
      </div>
      <div style="font-size:12px;color:#ffd257;font-weight:bold;margin-top:8px;">② 选择生存难度：</div>
      <div class="fac-grid">
        ${Object.values(DIFFICULTIES).map(df => `
          <button class="law-opt ${pickedDiff === df.id ? 'active' : ''}" id="pickDiff_${df.id}" onclick="uiPickDiff('${df.id}')">
            <div style="font-size:12px;font-weight:bold;color:${df.color};">${df.icon} ${df.name}</div>
            <div style="font-size:10.5px;color:#dcd4c8;margin-top:2px;line-height:1.35;">${df.desc}</div>
          </button>`).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap;">
        <button class="dock-btn" id="btnStartNewFaction" onclick="uiStartNewRun()">🔄 以所选派系开启全新纪元 I</button>
        ${canAscend
          ? `<button class="dock-btn war" id="btnAscendEra" onclick="uiAscendEra()">🕊️ 婚飞迁徙 → 踏入纪元 ${state.era + 1}（+${g.earnedMeta}基因点！）</button>`
          : `<button class="dock-btn unbuilt" id="btnAscendLocked" onclick="uiAscendLockedTip()">🔒 婚飞迁徙（通关皇庭解锁）</button>`}
      </div>`;
  }

  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">
      <div>
        <b style="color:#7ad0ff;font-size:15px;">🏛️ 帝国长线档案</b>
        <span style="font-size:11.5px;color:${fac.color};margin-left:8px;">${fac.icon}${fac.name}</span>
        <span style="font-size:11.5px;color:${diff.color};margin-left:6px;">${diff.icon}${diff.name}</span>
        <span style="font-size:11.5px;color:${eraM.color};margin-left:6px;">${eraM.name}</span>
      </div>
      <button class="xbtn" onclick="closeArchiveModal()">×</button>
    </div>
    <div class="arch-tabs">
      <button class="arch-tab ${archiveTab === 'genes' ? 'active' : ''}" onclick="openArchiveModal('genes')">🧬 永久基因(${state.meta.genePoints})</button>
      <button class="arch-tab ${archiveTab === 'ach' ? 'active' : ''}" onclick="openArchiveModal('ach')">🏆 成就与年鉴(${state.meta.achievements.length}/${ACHIEVEMENTS.length})</button>
      <button class="arch-tab ${archiveTab === 'save' ? 'active' : ''}" onclick="openArchiveModal('save')">💾 存档码导入导出</button>
      <button class="arch-tab ${archiveTab === 'ascend' ? 'active' : ''}" onclick="openArchiveModal('ascend')">🕊️ 血统派系 / 婚飞迁徙</button>
    </div>
    <div class="inline-notice" id="archiveNotice"></div>
    ${tabHtml}`;
  archiveEl.classList.remove('modal-anim'); void archiveEl.offsetWidth; archiveEl.classList.add('modal-anim');
  archiveEl.style.display = 'flex';
  sfx.panelOpen();
}
window.openArchiveModal = openArchiveModal;
window.uiAscendLockedTip = () => {
  const msg = `尚未通关 11 号【终局·红火蚁皇庭】！攻克皇庭后即可解锁婚飞迁徙，携带永久基因迈入纪元 ${state.era + 1}（现在可点左侧按钮切换血统开启新周目）`;
  sfx.block();
  showToast(msg, 'err');
  showInlineNotice('archiveNotice', msg);
};
window.uiBuyMetaGene = id => {
  const res = state.buyMetaGene(id);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) sfx.block();
  openArchiveModal('genes');
  if (!res.ok) showInlineNotice('archiveNotice', res.msg);
  refreshAllUI();
};
window.uiPickFaction = id => { pickedFaction = id; openArchiveModal('ascend'); };
window.uiPickDiff = id => { pickedDiff = id; openArchiveModal('ascend'); };
window.uiStartNewRun = () => {
  state.clearSave({ faction: pickedFaction, difficulty: pickedDiff, era: 1, skipTutorial: pickedFaction !== 'royal' });
  resetRuntimeActors();
  syncNestWorkersAndDefenders();
  exitToNest();
  showToast(`👑 已率领【${FACTIONS[pickedFaction].icon}${FACTIONS[pickedFaction].name} · ${DIFFICULTIES[pickedDiff].name}】开启全新帝国纪元！`);
};
window.uiAscendEra = () => {
  const res = state.ascendNewEra(pickedFaction, pickedDiff);
  resetRuntimeActors();
  syncNestWorkersAndDefenders();
  exitToNest();
  showToast(res.msg);
};
window.uiCopySaveCode = () => {
  const box = document.getElementById('exportCodeBox');
  if (box) {
    box.select();
    try { navigator.clipboard.writeText(box.value); } catch {}
    showToast('📋 存档码已复制！妥善保存即可随时跨设备恢复长线进度！');
  }
};
window.uiImportSaveCode = () => {
  const box = document.getElementById('importCodeBox');
  const res = state.importSaveCode(box ? box.value : '');
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); showInlineNotice('archiveNotice', res.msg); return; }
  resetRuntimeActors();
  syncNestWorkersAndDefenders();
  exitToNest();
};

function openPopover(kind, r, c, anchorPt = { x: 320, y: 175 }) {
  closeTechTree(); closeLawModal(); closeArchiveModal();
  popover = { kind, r, c };
  const cellCur = (Number.isFinite(r) && Number.isFinite(c)) ? state.peekCell(r, c) : null;
  const bLvCur = (cellCur && cellCur.level) || 1;
  const repairBtnHtml = () => {
    if (!cellCur || !cellCur.maxHp || cellCur.hp >= cellCur.maxHp) return '';
    const needClay = Math.max(2, Math.ceil(((cellCur.maxHp - cellCur.hp) / cellCur.maxHp) * 5));
    const ok = state.clay >= needClay;
    return `<button class="pbtn ${ok ? 'gold' : 'unavail'}" onclick="uiRepair(${r},${c})"><img src="./assets/pxl/sprites/prop_rock_a.png"><div>🔧 修缮耐久 (${Math.round(cellCur.hp)}/${cellCur.maxHp}) → 耗 ${needClay} 粘土${ok ? '' : `<span class="lack-pill">缺粘土${needClay - state.clay}</span>`}</div></button>`;
  };
  const upgradeBtnHtml = () => {
    if (!cellCur || !BUILDINGS[cellCur.type]) return '';
    if (cellCur.upgrading) {
      const up = cellCur.upgrading;
      const pct = Math.min(99, Math.round((up.progress / Math.max(0.1, up.duration)) * 100));
      const left = Math.max(0.1, up.duration - up.progress).toFixed(1);
      return `
        <div class="hatch-card" style="border-color:#ffd257;margin-bottom:4px;">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#ffd257;font-weight:bold;">
            <span id="upTxt">🔨 正在扩建升阶 → Lv.${up.nextLv} (${pct}%)</span>
            <span id="upLeft">⏱️ 剩 ${left}s</span>
          </div>
          <div style="height:6px;background:#120e1c;border-radius:3px;margin:4px 0;overflow:hidden;">
            <div id="upBar" style="height:100%;width:${pct}%;background:#ffd257;transition:width 0.2s;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:#c4baa8;">
            <span id="upWorker">${up.workerOnSite ? '🐜 工蚁全力扩建中 (1.0x)' : '⏳ 等待工蚁到场 (缓速 0.45x)'}</span>
            <button class="dismiss-btn" onclick="uiCancelUpgrade(${r},${c})">取消退料</button>
          </div>
        </div>`;
    }
    const uc = state.getUpgradeCost(r, c);
    if (!uc) return `<div style="font-size:11px;color:#ffd257;text-align:center;padding:3px 0;">★ 已达最高满阶 Lv.3（质变特效已激活）</div>`;
    const ok = state.clay >= uc.clay && state.amber >= uc.amber;
    const lack = [];
    if (state.clay < uc.clay) lack.push(`粘土-${uc.clay - state.clay}`);
    if (state.amber < uc.amber) lack.push(`琥珀-${uc.amber - state.amber}`);
    return `<button class="pbtn ${ok ? 'gold' : 'unavail'}" id="btnUpgradeBldg" onclick="uiUpgradeBldg(${r},${c})"><img src="./assets/pxl/sprites/item_royal_jelly.png"><div>⬆️ 升阶至 Lv.${uc.nextLv}（粘土${uc.clay}+琥珀${uc.amber} · ⏱️${uc.duration}s）${ok ? '<span class="ok-pill">可升阶</span>' : `<span class="lack-pill">${lack.join(' ')}</span>`}</div></button>`;
  };
  let html = '';

  if (kind === 'constructing') {
    const ct = cellCur && cellCur.constructing;
    if (!ct) { closePopover(); return; }
    const bSpec = BUILDINGS[ct.key];
    const pct = Math.min(99, Math.round((ct.progress / Math.max(0.1, ct.duration)) * 100));
    const left = Math.max(0.1, ct.duration - ct.progress).toFixed(1);
    html = `
      <div class="pop-head"><span>🔨 设施施工中 · ${bSpec ? bSpec.name : '建筑'}</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="hatch-card" style="border-color:${ct.workerOnSite ? '#9eff85' : '#ffd257'};">
        <div style="display:flex;justify-content:space-between;font-size:12px;color:${ct.workerOnSite ? '#9eff85' : '#ffd257'};font-weight:bold;">
          <span id="conPct">建造进度 ${pct}%</span>
          <span id="conLeft">⏱️ 剩余 ${left}s</span>
        </div>
        <div style="height:7px;background:#120e1c;border-radius:4px;margin:6px 0;overflow:hidden;">
          <div id="conBar" style="height:100%;width:${pct}%;background:${ct.workerOnSite ? '#9eff85' : '#ffd257'};transition:width 0.2s;"></div>
        </div>
        <div id="conWorker" style="font-size:11px;color:#e6dfd3;">${ct.workerOnSite ? '🐜 工蚁正在现场全力砌筑（全速 1.0x）' : '⏳ 工蚁正沿走廊赶往工地（暂缓速 0.45x 施工）'}</div>
      </div>
      <div class="pop-sub">位置：第${r + 1}行第${c + 1}列 · 已投入 🧱粘土${ct.clayPaid}${ct.amberPaid ? ` 💎琥珀${ct.amberPaid}` : ''}</div>
      <div class="pop-list">
        <button class="pbtn" id="btnCancelBuild" style="justify-content:center;border-color:#ff7878;background:#3a1822;color:#ffd0d0;" onclick="uiCancelBuild(${r},${c})">❌ 取消施工（全额退还 🧱${ct.clayPaid}${ct.amberPaid ? ` 💎${ct.amberPaid}` : ''}）</button>
      </div>`;
  } else if (kind === 'queen') {
    const fOk = state.fungus >= 6;
    const hOk = state.organs.honeydew >= 1;
    const bOk = state.organs.beetle_core >= 1;
    const aOk = state.organs.acid_sac >= 1;
    const jOk = state.organs.royal_jelly >= 1;
    const eq = state.eggQueue || [];
    const queueFull = eq.length >= 4;
    const qHead = eq[0];
    const qPct = qHead ? Math.min(99, Math.round((qHead.timer / Math.max(0.1, qHead.duration)) * 100)) : 0;
    const qLeft = qHead ? Math.max(0.1, qHead.duration - qHead.timer).toFixed(1) : '0.0';
    const queueCard = qHead ? `
      <div class="hatch-card" id="queenQueueCard" style="border-color:${qHead.color || '#ffd257'};margin-bottom:5px;">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:${qHead.color || '#ffd257'};font-weight:bold;">
          <span id="qLayTxt">🥚 孕育中：${qHead.label} (${qPct}%)</span>
          <span id="qLayLeft">⏱️ ${qLeft}s · 队列 ${eq.length}/4</span>
        </div>
        <div style="height:5px;background:#120e1c;border-radius:3px;margin-top:4px;overflow:hidden;">
          <div id="qLayBar" style="height:100%;width:${qPct}%;background:${qHead.color || '#ffd257'};"></div>
        </div>
      </div>` : '';
    html = `
      <div class="pop-head"><span>👑 皇家产房 · 蚁后投喂 (HP ${Math.round(state.queenHp)}/${state.queenMaxHp})</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub">饱食 <b>${Math.round(state.satiety)}%</b> · 铁甲<b>${state.hArmor}</b> · 腐蚀<b>${state.hAcid}</b> · 狂神<b>${state.hFury}</b> · <a href="javascript:void(0)" style="color:#ffd257" onclick="openQuickPopover('eggs')">🥚查看四色卵用途</a></div>
      ${queueCard}
      <div class="pop-list">
        <button class="pbtn ${fOk && !queueFull ? '' : 'unavail'}" id="btnFeedFungus" onclick="uiFeed('fungus')"><img src="./assets/pxl/sprites/item_fungus.png"><div>喂菌丝糕 (-6粮 · ⏱️4.5s → <b>白卵×1</b> +回血)${queueFull ? '<span class="lack-pill">队列满</span>' : (fOk ? '' : `<span class="lack-pill">缺粮${6 - state.fungus}</span>`)}</div></button>
        <button class="pbtn ${hOk && !queueFull ? 'can-afford' : 'unavail'}" id="btnFeedHoney" onclick="uiFeed('honeydew')"><img src="./assets/pxl/sprites/item_honeydew.png"><div>喂琥珀蜜露 (余${state.organs.honeydew} · ⏱️6.8s → <b>蓝卵×2</b>)${queueFull ? '<span class="lack-pill">队列满</span>' : (hOk ? '<span class="ok-pill">可喂</span>' : '<span class="lack-pill">库存0</span>')}</div></button>
        <button class="pbtn ${bOk && !queueFull ? 'can-afford' : 'unavail'}" id="btnFeedBeetle" onclick="uiFeed('beetle_core')"><img src="./assets/pxl/sprites/item_beetle_core.png"><div>喂独角仙髓 (余${state.organs.beetle_core} · ⏱️9.2s → <b>紫卵×2</b>)${queueFull ? '<span class="lack-pill">队列满</span>' : (bOk ? '<span class="ok-pill">可喂</span>' : '<span class="lack-pill">库存0</span>')}</div></button>
        <button class="pbtn ${aOk && !queueFull ? 'can-afford' : 'unavail'}" id="btnFeedAcid" onclick="uiFeed('acid_sac')"><img src="./assets/pxl/sprites/item_acid_sac.png"><div>喂火蚁酸囊 (余${state.organs.acid_sac} · ⏱️9.2s → <b>紫卵×2</b>)${queueFull ? '<span class="lack-pill">队列满</span>' : (aOk ? '<span class="ok-pill">可喂</span>' : '<span class="lack-pill">库存0</span>')}</div></button>
        <button class="pbtn ${jOk && !queueFull ? 'gold' : 'unavail'}" id="btnFeedJelly" onclick="uiFeed('royal_jelly')"><img src="./assets/pxl/sprites/item_royal_jelly.png"><div>喂皇家王浆 (余${state.organs.royal_jelly} · ⏱️11.5s → <b>金卵+紫卵</b>)${queueFull ? '<span class="lack-pill">队列满</span>' : (jOk ? '<span class="ok-pill">可喂</span>' : '<span class="lack-pill">库存0</span>')}</div></button>
      </div>`;
  } else if (kind === 'eggs') {
    const tiers = ['white', 'blue', 'purple', 'gold'];
    html = `
      <div class="pop-head"><span>🥚 皇家育卵室 · 四色蚁卵全指南</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub" style="margin-bottom:5px;">每种卵对应不同单位与设施；孵兵除耗卵外还需消耗<b>育幼菌粮</b>！</div>
      <div class="pop-list" style="gap:4px;">
        ${tiers.map(t => {
          const em = EGG_META[t];
          const cnt = state.eggs[t];
          const costTag = em.hatchCost > 0 ? `耗 ${em.hatchCost} 粮` : '耗 12 粮结王茧';
          const actBtn = t === 'white'
            ? `<button class="dismiss-btn" style="border-color:#f5efe1;color:#f5efe1;" onclick="uiQuickEggUse('white')">孵工蚁</button>`
            : (t === 'gold'
              ? `<button class="dismiss-btn" style="border-color:#ffd257;color:#ffd257;" onclick="uiQuickEggUse('gold')">育将军</button>`
              : `<button class="dismiss-btn" style="border-color:${em.color};color:${em.color};" onclick="uiQuickEggUse('${t}')">去孵兵</button>`);
          return `
            <div class="roster-row" style="border-color:${cnt > 0 ? em.color : '#3a3248'};align-items:flex-start;padding:4px 6px;">
              <div class="roster-info" style="align-items:flex-start;">
                <img src="./assets/pxl/sprites/${em.sprite}.png" style="margin-top:2px;">
                <div style="line-height:1.28;">
                  <div><b style="color:${em.color}">${em.name} [${em.shortTag}]</b> · 余 <b style="color:#fff1a8">${cnt}</b> <small style="color:#ffd257">(${costTag})</small></div>
                  <div style="font-size:10.5px;color:#e6dfd3;">用途：${em.use}</div>
                  <div style="font-size:10px;color:#a8a0b2;">来源：${em.from}</div>
                </div>
              </div>
              ${actBtn}
            </div>`;
        }).join('')}
        <button class="pbtn gold" style="padding:5px 8px;" onclick="openQuickPopover('queen')"><img src="./assets/pxl/sprites/ant_queen_f0.png">👑 前往投喂蚁后 → 生产更多高阶蚁卵</button>
      </div>`;
  } else if (kind === 'build') {
    const keysOrder = ['fungus', 'outpost_lamp', 'shield_pool', 'acid_pool', 'wind_nest', 'barricade', 'acid_turret', 'sanitizer', 'workshop', 'molt_pool'];
    const zInfo = getZoneInfo(r, c, state.worldSeed);
    html = `
      <div class="pop-head"><span>⛏️ 洞穴建造（${zInfo.short} · 坐标 ${c},${r}）</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
        <span>当前建材：🧱<b style="color:#ffd257">${state.clay}</b> 💎<b style="color:#ffd257">${state.amber}</b></span>
        <span style="font-size:11px;color:#9eff85;">点其他绿框空地可换址 · 挖土+3粘土</span>
      </div>
      <div class="pop-list" style="max-height:262px;overflow-y:auto;">
        ${keysOrder.map(k => {
          const b = BUILDINGS[k];
          const hm = HATCHERY_META[k];
          const bc = state.getBuildCost(k);
          const syn = state.getCellSynergy(r, c, k);
          const synBadges = syn.tags.map(t => `<span style="color:${t.good ? '#9eff85' : '#ff7878'};display:block;font-size:11px;">${t.text}</span>`).join('');
          const cost = `粘土${bc.clay}${bc.amber ? `+琥珀${bc.amber}` : ''} · ⏱️${state.getBuildTime(k)}s`;
          const roleTag = hm ? ` <span style="color:${hm.color};font-size:11px;font-weight:bold;">[${hm.roleBadge}]</span>` : '';
          let statusPill = '<span class="ok-pill">✓可建造</span>';
          if (bc.forbidden) statusPill = `<span class="lack-pill">${bc.reason}</span>`;
          else if (!bc.canAfford) {
            const lacks = [];
            if (state.clay < bc.clay) lacks.push(`缺粘土${bc.clay - state.clay}`);
            if (state.amber < bc.amber) lacks.push(`缺琥珀${bc.amber - state.amber}`);
            statusPill = `<span class="lack-pill">${lacks.join(' ')}</span>`;
          }
          const btnCls = bc.canAfford ? 'can-afford' : 'unavail';
          return `<button class="pbtn ${btnCls}" id="buildBtn_${k}" onmouseenter="uiPreviewBuild('${k}')" onmouseleave="uiPreviewBuild(null)" onclick="uiBuild(${r},${c},'${k}')"><img src="./assets/pxl/sprites/${b.sprite}.png"><div><b>${b.name}</b>${roleTag} <span style="color:#ffd257;font-size:11px;">(${cost})</span>${statusPill}${synBadges || `<br><small>${b.desc}</small>`}</div></button>`;
        }).join('')}
      </div>`;
  } else if (kind === 'shield_pool' || kind === 'acid_pool' || kind === 'wind_nest') {
    const hm = HATCHERY_META[kind];
    const syn = state.getCellSynergy(r, c, kind);
    const st = state.previewSoldierStats(hm.role, syn.cluster);
    const lawExtra = state.hasLaw('iron_discipline') ? 2 : 0;
    const pCost = EGG_META.purple.hatchCost + lawExtra;
    const bCost = EGG_META.blue.hatchCost + lawExtra;
    const soldierCocoons = state.cocoons.filter(co => co.role !== 'worker' && co.role !== 'general').length;
    const capFull = (state.roster.length + soldierCocoons) >= state.maxGuardCap();
    const hasEgg = state.eggs.purple > 0 || state.eggs.blue > 0;
    const usePurple = state.eggs.purple > 0 && state.fungus >= pCost;
    const useBlue = !usePurple && state.eggs.blue > 0 && state.fungus >= bCost;
    const canHatchSoldier = !capFull && (usePurple || useBlue);
    const soldierLack = capFull ? '禁卫已满'
      : (!hasEgg ? '缺蓝/紫卵' : `缺菌粮`);
    const canHatchWorker = state.eggs.white > 0 && state.fungus >= EGG_META.white.hatchCost;
    const workerLack = state.eggs.white <= 0 ? '缺白卵' : `缺粮${EGG_META.white.hatchCost - state.fungus}`;
    html = `
      <div class="pop-head">
        <span>🥚 ${BUILDINGS[kind].name} <small style="color:${hm.color};font-size:11px;">[${hm.roleBadge}]</small> ${syn.cluster ? '<span style="color:#ffd257">★集群</span>' : ''}</span>
        <button class="xbtn" onclick="closePopover()">×</button>
      </div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="hatch-card" style="border-color:${hm.color};">
        <div style="font-size:12px;color:${hm.color};font-weight:bold;">★ 专属机制【${hm.passiveName}】</div>
        <div style="font-size:11.5px;color:#e6dfd3;line-height:1.4;margin-top:2px;">${hm.passiveDesc}</div>
        <div class="hatch-stats">
          <span class="h-pill">❤️ 生命 <b>${st.hp}</b></span>
          <span class="h-pill">⚔️ 攻击 <b>${st.atk}</b></span>
          <span class="h-pill">💨 移速 <b>${st.spd}</b></span>
          <span class="h-pill">🎯 射程 <b>${st.range}</b></span>
          <span class="h-pill">💥 暴击 <b>${st.critPct}%</b></span>
          <span class="h-pill">⏱️ 孵速 <b>${st.hatchSec}s</b></span>
        </div>
        <div style="font-size:11px;color:#b8c7d9;">🧬 ${hm.hormoneHint} · 紫卵额外带强力词条</div>
        <div style="font-size:11px;color:${syn.cluster ? '#9eff85' : '#ffd257'};margin-top:2px;">${syn.cluster ? '✨ 集群共振已激活：属性 +12% / 孵化提速 35%！' : hm.synergyHint}</div>
      </div>
      <div class="pop-sub">可用蚁卵：紫卵<b style="color:#dab8ff">${state.eggs.purple}</b>(耗${pCost}粮) · 蓝卵<b style="color:#7ad0ff">${state.eggs.blue}</b>(耗${bCost}粮) · 编制 ${state.roster.length + soldierCocoons}/${state.maxGuardCap()}</div>
      <div class="pop-list">
        ${repairBtnHtml()}
        ${upgradeBtnHtml()}
        <button class="pbtn ${canHatchSoldier ? 'gold' : 'unavail'}" onclick="uiHatch('${hm.role}',${r},${c})"><img src="./assets/pxl/sprites/${hm.sprite}.png"><div>搬卵进池 → 孵【${hm.unitName}】(${usePurple ? `紫卵+${pCost}粮` : `蓝卵+${bCost}粮`})${canHatchSoldier ? '<span class="ok-pill">可孵</span>' : `<span class="lack-pill">${soldierLack}</span>`}</div></button>
        <button class="pbtn ${canHatchWorker ? '' : 'unavail'}" onclick="uiHatch('worker',${r},${c})"><img src="./assets/pxl/sprites/ant_worker_f0.png"><div>用白卵 (余${state.eggs.white}) + ${EGG_META.white.hatchCost}粮 → 孵【工蚁】${canHatchWorker ? '' : `<span class="lack-pill">${workerLack}</span>`}</div></button>
        ${demolishBtnHtml(r, c, kind)}
      </div>`;
  } else if (kind === 'molt_pool') {
    const built = state.countBuildings('molt_pool') > 0;
    const activeGen = state.getActiveGeneral();
    if (!built) {
      const bc = state.getBuildCost('molt_pool');
      const lack = [];
      if (state.clay < bc.clay) lack.push(`缺粘土${bc.clay - state.clay}`);
      if (state.amber < bc.amber) lack.push(`缺琥珀${bc.amber - state.amber}`);
      const hasWorkshop = state.countBuildings('workshop') > 0;
      html = `
        <div class="pop-head"><span>🏗️ 尚未建造【斗兽蜕皮池 · 育将殿】</span><button class="xbtn" onclick="closePopover()">×</button></div>
        <div class="inline-notice" id="popNotice"></div>
        <div class="hatch-card" style="border-color:#ffd257;margin-bottom:6px;">
          <div style="font-size:12px;color:#ffd257;font-weight:bold;">👑 自主育将三步曲（从零亲手培养神将）</div>
          <div style="font-size:11px;color:#e6dfd3;line-height:1.45;margin-top:3px;">
            ① 建【御膳炼蜜坊】用蜜露+独角仙髓熬制【皇家王浆】（当前 ${state.organs.royal_jelly}）<br>
            ② 喂蚁后王浆产【👑皇家金卵】（当前 ${state.eggs.gold}，挖土奇遇也能爆！）<br>
            ③ 建成【斗兽蜕皮池】投入金卵结黄金王茧 → 孵出带稀有度、随机词条与三形态的专属将军！
          </div>
        </div>
        <div class="pop-sub">建造需 <b style="color:#ffd257">粘土 ${bc.clay} + 琥珀 ${bc.amber}</b>（当前 🧱${state.clay} 💎${state.amber}）</div>
        <div class="pop-list">
          <button class="pbtn ${bc.canAfford ? 'can-afford' : 'unavail'}" onclick="uiQuickBuildTarget('molt_pool')"><img src="./assets/pxl/sprites/bldg_molt_pool.png"><div>🏗️ 立即在推荐空地建造【斗兽蜕皮池】${bc.canAfford ? '<span class="ok-pill">可建造</span>' : `<span class="lack-pill">${lack.join(' ')}</span>`}</div></button>
          ${!hasWorkshop ? `<button class="pbtn" onclick="uiQuickBuildTarget('workshop')"><img src="./assets/pxl/sprites/bldg_workshop.png"><div>⚗️ 先建【御膳炼蜜坊】熬皇家王浆</div></button>` : ''}
          ${activeGen && activeGen.injured ? `<button class="pbtn gold" onclick="uiCraft('heal_gen')"><img src="./assets/pxl/sprites/item_honeydew.png">🌿 应急蜜露包扎主将【${activeGen.name}】(菌8+蜜1)</button>` : ''}
          <button class="pbtn" onclick="uiOpenBuildHelper()">🗺️ 打开完整洞穴建造菜单</button>
        </div>`;
    } else {
      // 确保定位到真实的蜕皮池坐标
      let mr = r, mc = c;
      const chkM = state.peekCell(mr, mc);
      if (!chkM || chkM.type !== 'molt_pool') {
        state.forEachLoadedCell((cl, rr, cc) => { if (cl.type === 'molt_pool') { mr = rr; mc = cc; return false; } }, true);
      }
      const mCell = state.peekCell(mr, mc);
      const mLv = (mCell && mCell.level) || 1;
      const genCocoons = state.cocoons.filter(co => co.role === 'general');
      const usedSlots = state.generals.length + genCocoons.length;
      const maxSlots = state.maxGeneralSlots();
      const catOpts = [
        { k: 'none',        lbl: '✨纯血(免)', ok: true },
        { k: 'beetle_core', lbl: `🪲仙髓(${state.organs.beetle_core})偏甲`, ok: state.organs.beetle_core >= 1 },
        { k: 'acid_sac',    lbl: `🧪酸囊(${state.organs.acid_sac})偏毒`, ok: state.organs.acid_sac >= 1 },
        { k: 'honeydew',    lbl: `🍯蜜露(${state.organs.honeydew})偏光环`, ok: state.organs.honeydew >= 1 },
        { k: 'amber',       lbl: `💎琥珀×2(${state.amber})传奇+`, ok: state.amber >= 2 }
      ];
      if (!catOpts.some(o => o.k === selectedCatalyst && o.ok)) selectedCatalyst = 'none';
      const breedOk = usedSlots < maxSlots && state.eggs.gold >= 1 && state.fungus >= 12;
      const breedLack = usedSlots >= maxSlots ? '席位已满'
        : (state.eggs.gold < 1 ? '缺皇家金卵' : '缺12菌粮');

      const cocoonCard = genCocoons.length ? genCocoons.map(co => {
        const pct = Math.min(99, Math.round((co.timer / Math.max(0.1, co.maxTimer)) * 100));
        const left = Math.max(0.1, co.maxTimer - co.timer).toFixed(1);
        return `
          <div class="hatch-card" id="genCocoonCard" onclick="uiNudgeCocoon(${co.id})" style="border-color:#ffd257;margin-top:5px;cursor:pointer;" title="点击轻拍黄金王茧催孵 -1.0s">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#ffd257;font-weight:bold;">
              <span id="gCocTxt">👑 黄金王茧孕育中 (${pct}%)</span>
              <span id="gCocLeft">⏱️ 剩 ${left}s · 点此轻拍催孵</span>
            </div>
            <div style="height:5px;background:#120e1c;border-radius:3px;margin-top:4px;overflow:hidden;">
              <div id="gCocBar" style="height:100%;width:${pct}%;background:#ffd257;"></div>
            </div>
          </div>`;
      }).join('') : '';

      // 选择要检视培养的将军
      let curGen = state.generals.find(x => x.id === inspectGeneralId) || activeGen || null;
      if (curGen) inspectGeneralId = curGen.id;

      let rosterHtml = '';
      if (!curGen) {
        rosterHtml = `
          <div class="hatch-card" style="border-color:#6e3610;margin-bottom:6px;">
            <div style="font-size:12px;color:#ffd257;font-weight:bold;">🥚 殿内尚无已孵化将军</div>
            <div style="font-size:11px;color:#dcd4c8;line-height:1.45;margin-top:3px;">
              在【炼蜜坊】熬皇家王浆 → 喂蚁后产【皇家金卵】→ 点击上方结黄金王茧！每次孕育随机抽取【精锐/史诗/传奇/太古神将】品阶与 10 种实效本命词条（蜕皮池升阶 Lv.2/3 与【天选王血】科技大幅提高神将爆率）！
            </div>
          </div>`;
      } else {
        const rar = GENERAL_RARITIES[curGen.rarity] || GENERAL_RARITIES.rare;
        const gs = state.getGeneralCombatStats(curGen);
        const isActive = activeGen && activeGen.id === curGen.id;
        const maxTrains = 6 + (curGen.level - 1) * 2;
        const xpPct = Math.min(100, Math.round(((curGen.xp || 0) / Math.max(1, curGen.nextXp || 100)) * 100));
        const tabsHtml = state.generals.map(g => {
          const gr = GENERAL_RARITIES[g.rarity] || GENERAL_RARITIES.rare;
          const actMark = activeGen && activeGen.id === g.id ? '★' : '';
          return `<button class="gen-tab ${g.id === curGen.id ? 'active' : ''}" style="border-color:${g.id === curGen.id ? gr.color : '#4d3931'}" onclick="uiInspectGeneral(${g.id})">${actMark}${gr.icon}${g.name} Lv.${g.level}</button>`;
        }).join('');
        const traitsHtml = (curGen.traits || []).map(tk => {
          const tr = GENERAL_TRAITS[tk];
          return tr ? `<span class="trait-pill" style="border-color:${tr.color};color:${tr.color}" title="${tr.desc}">${tr.icon} <b>${tr.name}</b> <small style="color:#dcd4c8">${tr.desc}</small></span>` : '';
        }).join('');
        const rerollOk = state.amber >= 1 && state.fungus >= 10;
        const trainFull = (curGen.trainCount || 0) >= maxTrains;
        const tShellOk = !trainFull && state.organs.beetle_core >= 1 && state.fungus >= 6;
        const tAcidOk = !trainFull && state.organs.acid_sac >= 1 && state.fungus >= 6;
        const tHoneyOk = !trainFull && state.organs.honeydew >= 1 && state.fungus >= 6;
        const formsHtml = ['royal', 'mantis', 'venom_lord'].map(fk => {
          const fm = GENERAL_FORMS[fk];
          const unlocked = (curGen.unlockedForms || ['royal']).includes(fk);
          const equipped = curGen.form === fk;
          const demoFormLock = isDemoEdition() && fk !== 'royal';
          const costLbl = demoFormLock ? '👑完整版' : (equipped ? '已装备' : (unlocked ? '免费切换' : (fk === 'mantis' ? `1刀螂核(${state.organs.mantis_blade})` : `2酸+2琥`)));
          const canDo = !demoFormLock && (unlocked || (fk === 'mantis' ? state.organs.mantis_blade >= 1 : (state.organs.acid_sac >= 2 && state.amber >= 2)));
          return `<button class="gen-mini-btn ${equipped ? 'active' : (canDo ? '' : 'unavail')}" onclick="uiMorphGeneral(${curGen.id},'${fk}')" title="${fm.desc}">${fm.icon} ${fm.name}<br><small style="color:${equipped ? '#9eff85' : '#ffd257'}">${costLbl}</small></button>`;
        }).join('');
        const others = state.generals.filter(x => x.id !== curGen.id);
        const fuseHtml = others.length ? `
          <div style="margin-top:6px;padding-top:5px;border-top:1px dashed #4d3931;">
            <div style="font-size:10.5px;color:#dab8ff;margin-bottom:3px;">🧬 王血融合（吞噬副将：继承词条+经验+50%特训+升阶机会）</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              ${others.map(o => {
                const fKey = `${o.id}_${curGen.id}`;
                const confirm = pendingFuseKey === fKey;
                return `<button class="dismiss-btn ${confirm ? 'confirm' : ''}" onclick="uiFuseGeneral(${o.id},${curGen.id})">${confirm ? `⚠️ 确认吞噬【${o.name}】?` : `🧬 吞噬 ${o.name} Lv.${o.level}`}</button>`;
              }).join('')}
            </div>
          </div>` : '';

        rosterHtml = `
          <div class="gen-tabs">${tabsHtml}</div>
          <div class="gen-card" style="border-color:${rar.color};margin-bottom:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <div>
                <b style="color:${rar.color};font-size:13px;">${rar.icon} ${curGen.name}</b>
                <span style="font-size:10.5px;color:${rar.color};margin-left:4px;">[${rar.name}]</span>
                <b style="color:#fff1a8;font-size:11.5px;margin-left:4px;">Lv.${curGen.level}</b>
                ${curGen.injured ? '<span style="color:#ff7878;font-size:10.5px;margin-left:4px;">🩹重伤</span>' : ''}
              </div>
              ${isActive
                ? '<span class="ok-pill">★ 当前主将</span>'
                : `<button class="dismiss-btn" style="border-color:#ffd257;color:#ffd257;" onclick="uiSelectGeneral(${curGen.id})">👑 任命出征</button>`}
            </div>
            <div style="display:flex;justify-content:space-between;font-size:10px;color:#c4baa8;margin-top:2px;">
              <span>经验 ${curGen.xp || 0}/${curGen.nextXp || 100} · 参战 ${curGen.battles || 0} · 斩将 ${curGen.kills || 0}</span>
              <span style="color:#ffd257;">⚡战力 ${gs.power}</span>
            </div>
            <div style="height:4px;background:#120e1c;border-radius:2px;margin:3px 0 5px 0;overflow:hidden;">
              <div style="height:100%;width:${xpPct}%;background:${rar.color};"></div>
            </div>
            <div class="hatch-stats">
              <span class="h-pill">❤️血 <b>${gs.maxHp}</b></span>
              <span class="h-pill">⚔️攻 <b>${gs.atk}</b></span>
              <span class="h-pill">💨速 <b>${gs.spd}</b></span>
              <span class="h-pill">💥暴 <b>${Math.round(gs.crit * 100)}%</b></span>
              <span class="h-pill">🛡️减 <b>${Math.round(gs.dmgReduce * 100)}%</b></span>
              <span class="h-pill">🩸吸 <b>${Math.round(gs.lifesteal * 100)}%</b></span>
            </div>
            <div style="margin-top:4px;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10.5px;color:#ffd257;">本命词条：</span>
              <button class="dismiss-btn ${(!isDemoEdition() && rerollOk) ? '' : 'unavail'}" style="border-color:#dab8ff;color:#dab8ff;" onclick="uiRerollGeneral(${curGen.id})">${isDemoEdition() ? '👑 洗练词条(完整版)' : '🎲 洗练词条 (💎1+🍄10)'}</button>
            </div>
            <div style="margin-top:2px;">${traitsHtml}</div>
            <div style="font-size:10.5px;color:#9eff85;margin-top:5px;">三大蜕变形态：</div>
            <div class="gen-act-grid">${formsHtml}</div>
            <div style="font-size:10.5px;color:#7ad0ff;margin-top:5px;">器官定向特训 (${curGen.trainCount || 0}/${maxTrains} 次)：</div>
            <div class="gen-act-grid">
              <button class="gen-mini-btn ${tShellOk ? '' : 'unavail'}" onclick="uiTrainGeneral(${curGen.id},'shell')">🦴 仙髓锻甲<br><small>+32血/+2%减 (1髓+6粮)</small></button>
              <button class="gen-mini-btn ${tAcidOk ? '' : 'unavail'}" onclick="uiTrainGeneral(${curGen.id},'acid')">🧪 酸囊淬毒<br><small>+5攻/+3%暴 (1酸+6粮)</small></button>
              <button class="gen-mini-btn ${tHoneyOk ? '' : 'unavail'}" onclick="uiTrainGeneral(${curGen.id},'honey')">🍯 蜜露特训<br><small>+6速/+14血+治伤(1蜜+6粮)</small></button>
            </div>
            ${fuseHtml}
          </div>`;
      }

      html = `
        <div class="pop-head"><span>👑 斗兽蜕皮池 · 皇家育将殿 (Lv.${mLv} · 席位 ${usedSlots}/${maxSlots})</span><button class="xbtn" onclick="closePopover()">×</button></div>
        <div class="inline-notice" id="popNotice"></div>
        <div class="gen-section">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#ffd257;font-weight:bold;">
            <span>🥚 自主结茧 · 孕育新蚂蚁将军</span>
            <span style="font-size:10.5px;color:#c4baa8;">金卵:${state.eggs.gold} · 菌粮:${state.fungus}</span>
          </div>
          <div class="cat-row">
            ${catOpts.map(o => `<button class="cat-pill ${selectedCatalyst === o.k ? 'active' : ''} ${o.ok ? '' : 'empty'}" onclick="uiSelectCatalyst('${o.k}')">${o.lbl}</button>`).join('')}
          </div>
          <button class="pbtn ${breedOk ? 'gold' : 'unavail'}" id="btnBreedGen" style="width:100%;" onclick="uiBreedGeneral(${mr},${mc})"><img src="./assets/pxl/sprites/egg_gold.png"><div>投入皇家金卵×1 + 12菌粮 → 结黄金王茧孕育随机将军！${breedOk ? '<span class="ok-pill">可孕育</span>' : `<span class="lack-pill">${breedLack}</span>`}</div></button>
          ${cocoonCard}
        </div>
        ${rosterHtml}
        <div class="pop-list">
          ${curGen && curGen.injured ? `<button class="pbtn ${state.fungus >= 8 && state.organs.honeydew >= 1 ? 'gold' : 'unavail'}" onclick="uiCraft('heal_gen')"><img src="./assets/pxl/sprites/item_honeydew.png"><div>蜜露池瞬间治愈主将 (菌8+蜜1)</div></button>` : ''}
          ${repairBtnHtml()}
          ${upgradeBtnHtml()}
          ${demolishBtnHtml(mr, mc, 'molt_pool')}
        </div>`;
    }
  } else if (kind === 'workshop') {
    const built = state.countBuildings('workshop') > 0;
    if (!built) {
      const bc = state.getBuildCost('workshop');
      const lack = [];
      if (state.clay < bc.clay) lack.push(`缺粘土${bc.clay - state.clay}`);
      if (state.amber < bc.amber) lack.push(`缺琥珀${bc.amber - state.amber}`);
      html = `
        <div class="pop-head"><span>🏗️ 尚未建造【御膳炼蜜坊】</span><button class="xbtn" onclick="closePopover()">×</button></div>
        <div class="inline-notice" id="popNotice"></div>
        <div class="pop-sub">耗 <b style="color:#ffd257">粘土 ${bc.clay}</b> 建成后即可熬制皇家王浆与三色信息素药水！（当前 🧱${state.clay}）</div>
        <div class="pop-list">
          <button class="pbtn ${bc.canAfford ? 'can-afford' : 'unavail'}" onclick="uiQuickBuildTarget('workshop')"><img src="./assets/pxl/sprites/bldg_workshop.png"><div>🏗️ 立即在推荐空地建造【御膳炼蜜坊】${bc.canAfford ? '<span class="ok-pill">一键建成</span>' : `<span class="lack-pill">${lack.join(' ')}</span>`}</div></button>
          <button class="pbtn" onclick="uiOpenBuildHelper()">🗺️ 打开完整洞穴建造菜单</button>
        </div>`;
    } else {
      const jOk = state.organs.honeydew >= 1 && state.organs.beetle_core >= 1;
      const pOk = state.organs.acid_sac >= 1 && state.fungus >= 6;
      html = `
        <div class="pop-head"><span>⚗️ 御膳炼蜜坊（一物三用）</span><button class="xbtn" onclick="closePopover()">×</button></div>
        <div class="inline-notice" id="popNotice"></div>
        <div class="pop-list">
          <button class="pbtn ${jOk ? 'gold' : 'unavail'}" onclick="uiCraft('jelly')"><img src="./assets/pxl/sprites/item_royal_jelly.png"><div>熬制【皇家王浆】×1 (蜜露${state.organs.honeydew}/1 + 独角仙髓${state.organs.beetle_core}/1)${jOk ? '<span class="ok-pill">可炼</span>' : '<span class="lack-pill">缺材料</span>'}</div></button>
          <button class="pbtn ${pOk ? 'can-afford' : 'unavail'}" onclick="uiCraft('potion')"><img src="./assets/pxl/sprites/item_acid_sac.png"><div>萃取三色信息素药水各+1 (酸囊${state.organs.acid_sac}/1 + 菌粮${state.fungus}/6)${pOk ? '<span class="ok-pill">可萃</span>' : '<span class="lack-pill">缺材料</span>'}</div></button>
          ${demolishBtnHtml(r, c, 'workshop')}
        </div>`;
    }
  } else if (kind === 'fungus') {
    const syn = state.getCellSynergy(r, c, 'fungus');
    const flow = state.calcEconomyFlow();
    const canW = state.eggs.white > 0 && state.fungus >= EGG_META.white.hatchCost;
    html = `
      <div class="pop-head"><span>🍄 真菌培植圃 (效率 ${Math.round(syn.mul * 100)}%)</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub">全巢产粮 <b>+${flow.prod}</b> / 军粮消耗 <b style="color:#ff7878">-${flow.upkeep}</b> / 净收支 <b style="color:${flow.net >= 0 ? '#9eff85' : '#ff7878'}">${flow.net >= 0 ? '+' : ''}${flow.net}</b></div>
      <div class="pop-list">
        ${repairBtnHtml()}
        ${upgradeBtnHtml()}
        <button class="pbtn ${state.forageCd > 0 ? 'unavail' : 'gold'}" id="btnForagePop" onclick="uiForage()"><img src="./assets/pxl/sprites/item_fungus.png"><div>🌿 派工蚁紧急采集野菌 (+8菌粮${state.forageCd > 0 ? ` · 冷却${Math.ceil(state.forageCd)}s` : ' · 免费防饿死'})</div></button>
        <button class="pbtn ${canW ? '' : 'unavail'}" onclick="uiHatch('worker',${r},${c})"><img src="./assets/pxl/sprites/ant_worker_f0.png"><div>用白卵 (余${state.eggs.white}) + ${EGG_META.white.hatchCost}粮 → 孵工蚁${canW ? '' : `<span class="lack-pill">${state.eggs.white <= 0 ? '缺白卵' : '缺菌粮'}</span>`}</div></button>
        ${demolishBtnHtml(r, c, 'fungus')}
      </div>`;
  } else if (kind === 'barricade' || kind === 'acid_turret' || kind === 'sanitizer' || kind === 'outpost_lamp') {
    const b = BUILDINGS[kind];
    const hpStr = cellCur && cellCur.maxHp ? `${Math.round(cellCur.hp)}/${cellCur.maxHp}` : `${b.maxHp}/${b.maxHp}`;
    const flow = state.calcEconomyFlow();
    const canClean = state.miasma >= 5 && state.fungus >= 4;
    const extraBtn = kind === 'sanitizer'
      ? `<button class="pbtn ${canClean ? 'gold' : 'unavail'}" onclick="uiCleanMiasma()"><img src="./assets/pxl/sprites/item_fungus.png"><div>🧹 派工蚁大扫除 (-4粮 → 立降 24% 腐瘴 · 当前 ${Math.round(state.miasma)}%)${canClean ? '' : `<span class="lack-pill">${state.miasma < 5 ? '空气清新' : '缺菌粮'}</span>`}</div></button>`
      : '';
    const iconTag = kind === 'barricade' ? '🛡️' : kind === 'acid_turret' ? '🎯' : kind === 'outpost_lamp' ? '🔦' : '🌬️';
    html = `
      <div class="pop-head"><span>${iconTag} ${b.name} Lv.${bLvCur} (耐久 ${hpStr})</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub">${b.desc}${kind === 'sanitizer' ? `<br>当前巢穴腐瘴：<b style="color:${state.miasma >= 70 ? '#ff7878' : state.miasma >= 35 ? '#ffd257' : '#9eff85'}">${Math.round(state.miasma)}%</b>（每周期净变 ${flow.miasmaDelta >= 0 ? '+' : ''}${flow.miasmaDelta}）` : ''}</div>
      <div class="pop-list">
        ${repairBtnHtml()}
        ${upgradeBtnHtml()}
        ${extraBtn}
        ${demolishBtnHtml(r, c, kind)}
      </div>`;
  } else if (kind === 'roster') {
    const c2 = state.armyCounts();
    const flow = state.calcEconomyFlow();
    const injCnt = state.countInjured(), frgCnt = state.countForaging();
    const roleNames = { shield: '巨颚盾蚁', acid: '喷酸蚁', assassin: '镰刀刺客' };
    const sorted = [...state.roster].sort((a, b) => {
      if (a.tier !== b.tier) return a.tier === 'purple' ? -1 : 1;
      return b.maxHp + b.atk * 4 - (a.maxHp + a.atk * 4);
    });
    const hasBlue = state.roster.some(s => s.tier === 'blue');
    html = `
      <div class="pop-head"><span>🛡️ 禁卫军花名册 (${state.getAvailableSoldiers().length}可战 / ${state.roster.length}总 · 上限${state.maxGuardCap()})</span><button class="xbtn" onclick="closePopover()">×</button></div>
      <div class="inline-notice" id="popNotice"></div>
      <div class="pop-sub">盾:${c2.shield} · 酸:${c2.acid} · 刺:${c2.assassin}（紫:${c2.purple}）${injCnt ? ` · <b style="color:#ff9e9e">🩹负伤:${injCnt}</b>` : ''}${frgCnt ? ` · <b style="color:#9eff85">🐜采集:${frgCnt}</b>` : ''} | 维护 <b style="color:#ff7878">-${flow.upkeep}</b></div>
      ${injCnt > 0 ? `<button class="pbtn gold" style="width:100%;margin-bottom:6px;" id="btnHealInjured" onclick="uiHealInjured()"><img src="./assets/pxl/sprites/item_honeydew.png">💊 蜜露急诊全军（耗1蜜露+4菌粮 → 立刻治愈全部 ${injCnt} 名伤兵！）</button>` : ''}
      ${hasBlue ? `<div style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-size:10px;color:#b6ab9d;">遣散兵蚁可腾出紫兵编制并回收菌粮</span>
        <button class="dismiss-btn" id="btnDismissWeakBlue" onclick="uiDismissWeakestBlue()">⚡ 遣散1名蓝兵 (+3粮)</button>
      </div>` : ''}
      <div class="pop-list" style="max-height:208px; overflow-y:auto;">
        ${sorted.length ? sorted.map(s => {
          const isPurp = s.tier === 'purple';
          const isConfirm = pendingDismissId === s.id;
          const vetTag = (s.vetRank || 0) >= 2 ? ` <b style="color:#ffd257">[👑卫队长·${s.battles}战]</b>`
            : ((s.vetRank || 0) === 1 ? ` <b style="color:#e0f7ff">[★老兵·${s.battles}战]</b>` : '');
          const statusTag = s.injured ? ` <b style="color:#ff7878">[🩹休养${Math.ceil(s.healTimer || 0)}s]</b>`
            : (s.foraging ? ` <b style="color:#9eff85">[🐜采集中]</b>` : '');
          const badge = (isPurp && s.trait
            ? `<b style="color:${s.trait.color}">【${s.trait.name}】</b>${roleNames[s.role]}`
            : `<b style="color:#7ad0ff">蓝品</b>·${roleNames[s.role]}`) + vetTag + statusTag;
          const statStr = `HP:${s.maxHp} 攻:${s.atk} 速:${s.spd}${isPurp ? ` 暴:${Math.round((s.crit || 0) * 100)}%` : ''}`;
          const btnHtml = s.foraging
            ? `<span style="font-size:10px;color:#9eff85;">外派中</span>`
            : (isPurp
              ? `<button class="dismiss-btn ${isConfirm ? 'confirm' : ''}" onclick="uiDismissSoldier(${s.id}, true)">${isConfirm ? '确认遣散?' : '遣散+5粮'}</button>`
              : `<button class="dismiss-btn" onclick="uiDismissSoldier(${s.id}, false)">遣散+3粮</button>`);
          return `
            <div class="roster-row ${isPurp ? '' : 'blue'}">
              <div class="roster-info">
                <img src="./assets/pxl/sprites/ant_${s.role}_f0.png">
                <div><div>${badge}</div><small style="color:#b6ab9d;font-size:10px;">${statStr}</small></div>
              </div>
              ${btnHtml}
            </div>`;
        }).join('') : '<div class="pop-sub">禁卫营暂无兵蚁，点击温床消耗蓝卵/紫卵孵化精锐！</div>'}
      </div>`;
  }

  const wasHidden = popEl.style.display !== 'block';
  popEl.style.width = kind === 'molt_pool' ? '448px' : ((kind === 'roster' || kind === 'build' || kind === 'eggs' || HATCHERY_META[kind]) ? '386px' : '318px');
  popEl.innerHTML = html;
  if (wasHidden) {
    popEl.classList.remove('pop-anim'); void popEl.offsetWidth; popEl.classList.add('pop-anim');
    sfx.panelOpen();
  }
  popEl.style.display = 'block';
  const sx = anchorPt.x * 1.5, sy = anchorPt.y * 1.5;
  const pw = popEl.offsetWidth || 312, ph = popEl.offsetHeight || 210;
  popEl.style.left = Math.max(12, Math.min(960 - pw - 12, sx - pw * 0.5)) + 'px';
  popEl.style.top  = Math.max(36, Math.min(540 - ph - 48, sy - ph * 0.45)) + 'px';
}

function reopenMoltPopover(errMsg = null) {
  if (popover && popover.kind === 'molt_pool') {
    openPopover('molt_pool', popover.r, popover.c, { x: 320, y: 170 });
    if (errMsg) showInlineNotice('popNotice', errMsg);
  }
}

window.uiSelectCatalyst = cat => {
  selectedCatalyst = cat;
  sfx.click();
  reopenMoltPopover();
};

window.uiInspectGeneral = id => {
  inspectGeneralId = id;
  pendingFuseKey = null;
  sfx.click();
  reopenMoltPopover();
};

window.uiBreedGeneral = (r, c) => {
  const res = state.queueBreedGeneral(r, c, selectedCatalyst);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok && res.cocoon) {
    const cx = res.cocoon.c * TILE_SZ + 16, cy = res.cocoon.r * TILE_SZ + 16;
    spawnNestRing(cx, cy, 42, '#ffd257', 0.42);
    nestActors.haulQueue.push({
      fromX: 316, fromY: 238, toX: cx, toY: cy, carryTex: 'egg_gold',
      onArrive: () => spawnNestFx(cx, cy, '#ffd257', `👑王茧 ${res.cocoon.maxTimer}s`)
    });
  } else {
    sfx.block();
    if (res.demoLocked) { openUpgradeModal(res.feature || 'general_breeding'); return; }
  }
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiNudgeCocoon = id => {
  const co = state.cocoons.find(x => x.id === id);
  if (!co) { reopenMoltPopover(); return; }
  const cx = co.c * TILE_SZ + 16, cy = co.r * TILE_SZ + 16;
  const nudge = state.nudgeCocoon(id);
  if (!nudge) { reopenMoltPopover(); return; }
  if (nudge.ready && nudge.popped) {
    const res = nudge.popped;
    syncNestWorkersAndDefenders();
    const colFx = res.isGeneral
      ? (GENERAL_RARITIES[res.general?.rarity]?.color || '#ffd257')
      : (res.isWorker ? '#f5efe1' : (res.soldier?.trait ? res.soldier.trait.color : '#7ad0ff'));
    const popLabel = res.isGeneral
      ? `👑 ${res.general?.name || '新主将'}诞生!`
      : (res.isWorker ? '+1工蚁!' : (res.soldier?.trait ? `★${res.soldier.trait.name}!` : '+1精锐'));
    spawnNestFx(cx, cy, colFx, popLabel);
    spawnNestRing(cx, cy, res.isGeneral ? 48 : 34, colFx, res.isGeneral ? 0.45 : 0.32);
    addNestShake(res.isGeneral ? 0.48 : 0.28);
    showToast(res.msg);
  } else if (nudge.ok) {
    spawnNestFx(cx, cy, '#ffd257', '催孵 -1.0s');
    spawnNestRing(cx, cy, 24, '#ffd257', 0.24);
    showToast(nudge.msg);
  } else {
    showToast(nudge.msg);
  }
  refreshAllUI();
  reopenMoltPopover();
};

window.uiSelectGeneral = id => {
  const res = state.setActiveGeneral(id);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); spawnNestRing(396, 204, 34, '#ffd257', 0.34); }
  else sfx.block();
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiTrainGeneral = (id, kind) => {
  const res = state.trainGeneral(id, kind);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); spawnNestFx(396, 204, '#9eff85', '★特训变强!'); }
  else sfx.block();
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiRerollGeneral = id => {
  const res = state.rerollGeneralTraits(id);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); spawnNestRing(396, 204, 36, '#dab8ff', 0.36); }
  else {
    sfx.block();
    if (res.demoLocked) { openUpgradeModal(res.feature || 'general_breeding'); return; }
  }
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiMorphGeneral = (id, formKey) => {
  const res = state.switchGeneralForm(id, formKey);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); spawnNestRing(396, 204, 40, '#9eff85', 0.38); }
  else {
    sfx.block();
    if (res.demoLocked) { openUpgradeModal(res.feature || 'general_breeding'); return; }
  }
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiFuseGeneral = (srcId, tgtId) => {
  if (isDemoEdition()) {
    sfx.block();
    openUpgradeModal('general_breeding');
    return;
  }
  const fKey = `${srcId}_${tgtId}`;
  if (pendingFuseKey !== fKey) {
    pendingFuseKey = fKey;
    sfx.click();
    showToast('再次点击【⚠️ 确认吞噬】即可永久融合副将精华并继承词条！');
    reopenMoltPopover();
    return;
  }
  pendingFuseKey = null;
  const res = state.fuseGeneral(srcId, tgtId);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    inspectGeneralId = tgtId;
    syncNestWorkersAndDefenders();
    spawnNestRing(396, 204, 52, '#ffd257', 0.45);
    addNestShake(0.35);
  } else sfx.block();
  refreshAllUI();
  reopenMoltPopover(res.ok ? null : res.msg);
};

window.uiDismissSoldier = (id, requireConfirm) => {
  if (requireConfirm && pendingDismissId !== id) {
    pendingDismissId = id;
    showToast('再次点击【确认遣散?】即可遣散该紫品精锐（防误触保护）');
    if (popover && popover.kind === 'roster') openPopover('roster', popover.r, popover.c, { x: 320, y: 175 });
    return;
  }
  pendingDismissId = null;
  const res = state.dismissSoldier(id);
  showToast(res.msg);
  if (res.ok) syncNestWorkersAndDefenders();
  refreshAllUI();
  if (popover && popover.kind === 'roster') openPopover('roster', popover.r, popover.c, { x: 320, y: 175 });
};

window.uiDismissWeakestBlue = () => {
  const blues = state.roster.filter(s => s.tier === 'blue');
  if (!blues.length) { showToast('当前没有可遣散的蓝品兵蚁'); return; }
  blues.sort((a, b) => (a.maxHp + a.atk * 4) - (b.maxHp + b.atk * 4));
  window.uiDismissSoldier(blues[0].id, false);
};

window.openQuickPopover = kind => {
  if (kind === 'workshop' || kind === 'molt_pool') {
    if (state.countBuildings(kind) === 0) {
      const site = state.findConstructing(kind);
      if (site) {
        openPopover('constructing', site.r, site.c, worldToScreen(site.c * TILE_SZ + 16, site.r * TILE_SZ + 16));
        return;
      }
    }
  }
  openPopover(kind, 5, 9, { x: (kind === 'eggs' && state.tutorialStep < TUTORIAL_STEPS.length) ? 245 : 320, y: 170 });
};

window.uiCancelBuild = (r, c) => {
  const res = state.cancelConstruction(r, c);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    for (const w of nestActors.workers) {
      if (w.job && w.job.kind === 'build' && w.job.r === r && w.job.c === c) { w.job = null; w.path = []; }
    }
    spawnNestFx(c * TILE_SZ + 16, r * TILE_SZ + 16, '#ffd257', '取消退料');
    closePopover();
  } else {
    sfx.block();
    showInlineNotice('popNotice', res.msg);
  }
  refreshAllUI();
};

window.uiCancelUpgrade = (r, c) => {
  const res = state.cancelUpgrade(r, c);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    for (const w of nestActors.workers) {
      if (w.job && w.job.kind === 'build' && w.job.r === r && w.job.c === c) { w.job = null; w.path = []; }
    }
    spawnNestFx(c * TILE_SZ + 16, r * TILE_SZ + 16, '#ffd257', '取消升阶');
    if (popover) openPopover(popover.kind, r, c, worldToScreen(c * TILE_SZ + 16, r * TILE_SZ + 16));
  } else {
    sfx.block();
    showInlineNotice('popNotice', res.msg);
  }
  refreshAllUI();
};

window.uiOpenBuildHelper = () => {
  const nearR = Math.floor(nestCam.y / TILE_SZ), nearC = Math.floor(nestCam.x / TILE_SZ);
  const tile = state.findBestBuildTile(null, nearR, nearC);
  if (!tile) {
    sfx.block();
    showToast('洞内暂无已挖空地！请先点击相邻暗土派工蚁掘进开拓新房间！', 'err');
    return;
  }
  sfx.click();
  const wx = tile.c * TILE_SZ + 16, wy = tile.r * TILE_SZ + 16;
  spawnNestRing(wx, wy, 26, '#ffd257', 0.34);
  openPopover('build', tile.r, tile.c, worldToScreen(wx, wy));
};

window.uiQuickBuildTarget = key => {
  const nearR = Math.floor(nestCam.y / TILE_SZ), nearC = Math.floor(nestCam.x / TILE_SZ);
  const tile = state.findBestBuildTile(key, nearR, nearC);
  if (!tile) {
    sfx.block();
    const msg = '洞内暂无已挖空地！请先点击相邻暗土掘进新空间！';
    showToast(msg, 'err');
    showInlineNotice('popNotice', msg);
    return;
  }
  window.uiBuild(tile.r, tile.c, key);
};

window.uiQuickEggUse = tier => {
  if (tier === 'white') {
    const res = state.queueHatch('worker', 4, 6);
    showToast(res.msg, res.ok ? 'ok' : 'err');
    if (res.ok) { syncNestWorkersAndDefenders(); spawnNestRing(208, 144, 28, '#f5efe1', 0.3); }
    else sfx.block();
    refreshAllUI();
    openPopover('eggs', 7, 9, { x: 320, y: 185 });
    if (!res.ok) showInlineNotice('popNotice', res.msg);
    return;
  }
  if (tier === 'gold') {
    openQuickPopover('molt_pool');
    return;
  }
  // 蓝卵/紫卵：自动定位到巢内第一座已建造的兵蚁孵化器！
  let foundH = null;
  state.forEachLoadedCell((cell, r, c) => {
    if (HATCHERY_META[cell.type]) { foundH = { t: cell.type, r, c }; return false; }
  }, true);
  if (foundH) {
    const wx = foundH.c * TILE_SZ + 16, wy = foundH.r * TILE_SZ + 16;
    nestCam.overview = false;
    nestCam.targetX = wx; nestCam.targetY = wy;
    openPopover(foundH.t, foundH.r, foundH.c, { x: 320, y: 175 });
    return;
  }
  sfx.block();
  const msg = '尚未建造兵蚁孵化器！请点【🏗️ 建造】或点击空地建【重甲温床 / 酸液菌池 / 疾风巢室】';
  showToast(msg, 'err');
  showInlineNotice('popNotice', msg);
};

window.uiFeed = food => {
  const res = state.feedQueen(food);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    spawnNestRing(318, 178, 36, '#ffd257', 0.34);
    nestActors.haulQueue.push({
      fromX: 208, fromY: 208, toX: 318, toY: 162, carryTex: res.itemTex,
      onArrive: () => {
        spawnNestFx(318, 178, '#ffd257', `孕育中 ${res.duration}s`);
        spawnNestRing(318, 178, 36, food === 'royal_jelly' ? '#ffd257' : '#ff9ec6', 0.34);
      }
    });
  } else {
    sfx.block();
  }
  refreshAllUI();
  if (popover && popover.kind === 'queen') {
    openPopover('queen', popover.r, popover.c, { x: 320, y: 160 });
    if (!res.ok) showInlineNotice('popNotice', res.msg);
  }
};

window.uiRepair = (r, c) => {
  const res = state.repairBuilding(r, c);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { spawnNestRing(c * TILE_SZ + 16, r * TILE_SZ + 16, 28, '#9eff85', 0.3); closePopover(); }
  else { sfx.block(); showInlineNotice('popNotice', res.msg); }
  refreshAllUI();
};

window.uiUpgradeBldg = (r, c) => {
  const res = state.upgradeBuilding(r, c);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    spawnNestRing(c * TILE_SZ + 16, r * TILE_SZ + 16, 30, '#ffd257', 0.34);
    spawnNestFx(c * TILE_SZ + 16, r * TILE_SZ + 16, '#ffd257', `🔨升阶 ${res.duration}s`);
    closePopover();
  } else {
    sfx.block();
    showInlineNotice('popNotice', res.msg);
  }
  refreshAllUI();
};

window.uiCleanMiasma = () => {
  const res = state.cleanMiasma();
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { spawnNestRing(320, 180, 60, '#6be0c8', 0.4); closePopover(); }
  else { sfx.block(); showInlineNotice('popNotice', res.msg); }
  refreshAllUI();
};

window.uiHealInjured = () => {
  const res = state.healAllInjured();
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); openPopover('roster', 5, 9, { x: 320, y: 175 }); }
  else { sfx.block(); showInlineNotice('popNotice', res.msg); }
  refreshAllUI();
};

window.uiDispatchSpot = (spotUid, riskTier) => {
  const res = state.dispatchExpedition(spotUid, riskTier);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); showInlineNotice('mapNotice', res.msg); return; }
  refreshMapInspector();
  refreshTopBar();
};

window.uiBuild = (r, c, key) => {
  const res = state.buildAt(r, c, key);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    const bx = c * TILE_SZ + 16, by = r * TILE_SZ + 16;
    spawnNestFx(bx, by, '#ffd257', `🔨开工 ${res.duration}s`);
    spawnNestRing(bx, by, 30, '#ffd257', 0.32);
    closePopover();
  } else {
    sfx.block();
    showInlineNotice('popNotice', res.msg);
  }
  refreshAllUI();
};

window.uiHatch = (role, r, c) => {
  const res = state.queueHatch(role, r, c);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    syncNestWorkersAndDefenders();
    if (res.cocoon) {
      const carryTex = role === 'worker' ? 'egg_white' : (res.cocoon.tier === 'purple' ? 'egg_purple' : 'egg_blue');
      nestActors.haulQueue.push({
        fromX: 316, fromY: 238, toX: res.cocoon.c * TILE_SZ + 16, toY: res.cocoon.r * TILE_SZ + 16,
        carryTex,
        onArrive: () => spawnNestFx(res.cocoon.c * TILE_SZ + 16, res.cocoon.r * TILE_SZ + 16, role === 'worker' ? '#f5efe1' : '#dab8ff', `结茧 ${res.cocoon.maxTimer}s`)
      });
      closePopover();
    }
  } else {
    sfx.block();
    showInlineNotice('popNotice', res.msg);
  }
  refreshAllUI();
};

window.uiCraft = recipe => {
  const res = state.craft(recipe);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) { syncNestWorkersAndDefenders(); spawnNestFx(396, 224, '#ffd257', '★ 完成!'); }
  else sfx.block();
  refreshAllUI();
  if (popover) {
    openPopover(popover.kind, popover.r, popover.c, { x: 320, y: 175 });
    if (!res.ok) showInlineNotice('popNotice', res.msg);
  }
};

// ===================== 战后结算弹窗 & 终局/战败/随机事件/地下场景奇遇处置 =====================
const battleResultEl = document.getElementById('battleResultModal');
const endingEl = document.getElementById('endingModal');
const eventEl = document.getElementById('eventModal');
const poiEl = document.getElementById('poiModal');
const upgradeEl = document.getElementById('upgradeModal');

function closeBattleResultModal() {
  battleResultEl.style.display = 'none';
  if (isAdMonetizedPlatform()) requestMidgameAd();
}
function closeEndingModal() { endingEl.style.display = 'none'; }
function closeEventModal() { eventEl.style.display = 'none'; eventModalOpen = false; }
function closePoiModal() { if (poiEl) poiEl.style.display = 'none'; poiModalOpen = false; }
function closeUpgradeModal() { if (upgradeEl) upgradeEl.style.display = 'none'; }
window.closeBattleResultModal = closeBattleResultModal;
window.closeEndingModal = closeEndingModal;
window.closeEventModal = closeEventModal;
window.closePoiModal = closePoiModal;
window.closeRelicModal = closeRelicModal;
window.closeUpgradeModal = closeUpgradeModal;

if (upgradeEl) {
  upgradeEl.addEventListener('click', e => { if (e.target === upgradeEl) closeUpgradeModal(); });
}

function openUpgradeModal(featureKey = 'topbar') {
  if (!upgradeEl || !allowsExternalLinks()) return;
  const fullNow = isFullEdition();
  const pitch = FEATURE_PITCHES[featureKey] || FEATURE_PITCHES.topbar;
  const clearedDemo = state.clearedNodes.size;
  const genCount = state.generals.length;
  const body = document.getElementById('upgradeBody');
  if (fullNow) {
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
        <div>
          <span class="upg-pill" style="background:#14362e;border-color:#6be0c8;color:#b8fff0;">✅ FULL EDITION UNLOCKED</span>
          <div style="font-size:16px;font-weight:900;color:#ffd257;">👑 感谢支持《蚁后帝国》完整版！</div>
        </div>
        <button class="xbtn" onclick="closeUpgradeModal()">×</button>
      </div>
      <div style="font-size:12px;color:#e4dccb;line-height:1.55;margin-bottom:10px;">
        你当前已解锁完整版全部内容：无尽深渊地底（6 大远古地下奇观）、全部 11 大地表据点与巨虫首领、3–4 席虫王育将殿（词条洗练 + 王血融合 + 刀螂/毒王三形态）、四系 20 节点互斥终极天赋以及 <b>⚡ 3x 极速经营模式</b>！
      </div>
      <div class="upg-cta-row">
        <button class="upg-buy-btn" onclick="uiBuyFullEdition()">⭐ 前往 itch.io 商店页评分 / 打赏支持作者</button>
        <button class="dock-btn" onclick="uiCopyDemoSaveFromUpgrade()">📤 一键复制当前存档码</button>
        <button class="dock-btn" onclick="closeUpgradeModal()">↩ 返回游戏</button>
      </div>`;
  } else {
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
        <div>
          <span class="upg-pill">${pitch.badge}</span>
          <div style="font-size:15.5px;font-weight:900;color:#ffd257;">${pitch.title}</div>
        </div>
        <button class="xbtn" onclick="closeUpgradeModal()">×</button>
      </div>
      <div style="font-size:11.5px;color:#e6dece;line-height:1.5;">${pitch.lead}</div>
      <div class="inline-notice" id="upgradeNotice"></div>
      <div class="upg-cmp">
        <div class="upg-col">
          <h4 style="color:#9eff85;">🌱 免费试玩版（当前体验）</h4>
          <ul>
            <li>地下 1–2 环掘进与 18+ 奇遇事件</li>
            <li>自主育出并特训第 1 位蚂蚁主将</li>
            <li>四系 T1–T2 基础科技与洗点重修</li>
            <li>地表前 2 大战役据点（已占领 ${clearedDemo} 处 · 已有 ${genCount} 将）</li>
            <li>1x / 2x 经营节奏与完整存档导出</li>
          </ul>
        </div>
        <div class="upg-col full">
          <h4 style="color:#ffd257;">👑 完整版买断（仅 ${EDITION_CFG.priceLabel} · 终身拥有）</h4>
          <ul>
            <li><b>无尽深渊地底</b>：灰岩墓穴 / 玄武晶洞 / 荧光古都 / 无尽深渊 & 6 类奇观</li>
            <li><b>全部 11 大据点</b>：狭缝刀螂虫王窟、幽暗蛛王深穴与终局红火蚁皇庭</li>
            <li><b>多将育将满配</b>：3–4 席同槽、词条洗练、王血吞噬融合、刀螂/毒王形态</li>
            <li><b>四系 20 节点全开</b>：T3 互斥流派分支 + T4 帝国终极基石</li>
            <li><b>完整版尊享</b>：⚡ 3x 极速档 + 永久离线版 ZIP + 网页原地激活码</li>
          </ul>
        </div>
      </div>
      <div class="upg-cta-row">
        <button class="upg-buy-btn" id="btnBuyFull" onclick="uiBuyFullEdition()">👑 前往 itch.io 解锁完整版 (${EDITION_CFG.priceLabel})</button>
        <button class="dock-btn" id="btnCopyDemoSave" onclick="uiCopyDemoSaveFromUpgrade()" title="复制当前试玩存档码，购买离线完整版后可在档案中一键无损导入">📤 备份试玩存档码</button>
      </div>
      <div class="upg-key-box">
        <div style="font-size:11px;color:#dab8ff;">🔑 <b>已在 itch.io 买断完整版？</b> 粘贴下载包内 <code>README_FULL_EDITION.txt</code> 附带的激活码，无需重开即可在当前网页直接原地解锁：</div>
        <div class="upg-key-row">
          <input id="fullKeyInput" type="text" placeholder="输入完整版激活码，例如 AQE12-..." autocomplete="off" />
          <button class="dock-btn war" id="btnActivateFullKey" onclick="uiActivateFullKey()">✨ 原地激活完整版</button>
        </div>
      </div>`;
  }
  upgradeEl.classList.remove('modal-anim'); void upgradeEl.offsetWidth; upgradeEl.classList.add('modal-anim');
  upgradeEl.style.display = 'flex';
  sfx.panelOpen();
}
window.openUpgradeModal = openUpgradeModal;
window.uiDemoClearUpgrade = () => { closeBattleResultModal(); openUpgradeModal('demo_clear'); };

window.uiBuyFullEdition = () => {
  if (!allowsExternalLinks()) return;
  sfx.coin(3);
  const url = isFullEdition() ? EDITION_CFG.storeUrl : EDITION_CFG.purchaseUrl;
  window.open(url, '_blank', 'noopener,noreferrer');
  showToast('👑 已在新窗口打开 itch.io 官方商店页！购买完整版后可粘贴激活码原地解锁或离线畅玩！');
};

window.uiCopyDemoSaveFromUpgrade = () => {
  const code = state.exportSaveCode();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).catch(() => {});
  }
  sfx.pop();
  const msg = '💾 已复制当前试玩存档码（ANT9:...）！在完整版【🏛️ 档案 → 存档码】粘贴即可 100% 继承全部进度！';
  showToast(msg);
  showInlineNotice('upgradeNotice', msg);
};

window.uiActivateFullKey = () => {
  const inp = document.getElementById('fullKeyInput');
  const res = activateFullEditionKey(inp ? inp.value : '');
  if (!res.ok) {
    sfx.block();
    showToast(res.msg, 'err');
    showInlineNotice('upgradeNotice', res.msg);
    return;
  }
  sfx.horn();
  syncEditionUI();
  closeUpgradeModal();
  if (techEl && techEl.style.display === 'flex') renderTechTreeModal();
  if (mode === 'map') refreshMapInspector();
  if (popover && popover.kind === 'molt_pool') reopenMoltPopover();
  refreshAllUI();
  showToast(res.msg);
};

function showPoiModal(poiId) {
  const poi = state.getPoi(poiId);
  if (!poi || !poi.discovered) return;
  const tpl = POI_TYPES[poi.kind] || POI_TYPES.lost_dynasty;
  if (poi.claimed) {
    showToast(`${tpl.icon} 【${poi.name}】的秘藏已发掘完毕，你可以利用这片古代遗迹石砖地建设前哨分基地！`);
    return;
  }
  closePopover(); closeTechTree(); closeLawModal(); closeArchiveModal();
  poiModalOpen = true;
  sfx.panelOpen();
  const body = document.getElementById('poiBody');
  const diffLabel = `难度阶：${poi.zoneName}${poi.abyssRank ? ` (深渊×${poi.guardScale})` : ` (守卫倍率 ×${poi.guardScale})`}`;
  body.innerHTML = `
    <div class="result-card modal-anim" style="width:486px;border-color:${tpl.color};">
      <div class="res-title" style="color:${tpl.color};">
        <span>${tpl.icon} 地下奇观 · ${tpl.name}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:11px;color:#ffd257;font-weight:normal;">${diffLabel}</span>
          <button class="xbtn" onclick="closePoiModal()" title="稍后再探 (Esc)">×</button>
        </div>
      </div>
      <div class="inline-notice" id="poiNotice"></div>
      <div class="res-sub">${tpl.desc}</div>
      ${tpl.choices.map((ch, idx) => {
        const needF = (poi.kind === 'insect_altar' && idx === 0) ? 16 : 0;
        const ok = state.fungus >= needF;
        return `
        <button class="ev-choice ${ok ? '' : 'unavail'}" id="poiChoice_${idx}" onclick="uiResolvePoi('${poi.id}', ${idx})">
          <b>${ch.label}${ok ? '' : ` <span class="lack-pill">缺菌粮${needF - state.fungus}</span>`}</b>
          <small>${ch.sub}</small>
        </button>`;
      }).join('')}
      <button class="ev-choice" style="margin-top:9px;border-color:#4d3931;background:#1b1628;text-align:center;align-items:center;" onclick="closePoiModal()">
        <b style="color:#c4baa8;font-size:12.5px;">🚶 暂不惊动，稍后再来探索</b>
      </button>
    </div>`;
  poiEl.style.display = 'flex';
}

window.uiResolvePoi = (poiId, choiceIdx) => {
  const res = state.resolvePoiChoice(poiId, choiceIdx);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); showInlineNotice('poiNotice', res.msg); return; }
  closePoiModal();
  const poi = res.poi;
  const px = poi.centerC * TILE_SZ + 16, py = poi.centerR * TILE_SZ + 16;
  spawnNestFx(px, py, poi.color || '#ffd257', `${poi.icon} 探索完成!`);
  spawnNestRing(px, py, 52, poi.color || '#ffd257', 0.48);
  addNestShake(0.45);
  spawnResourceOrb(px, py, 'amber', 3);
  if (res.spawnGuards) {
    spawnNestInvaders(res.spawnGuards.kind, px, py, res.spawnGuards.count, res.spawnGuards.scale);
  }
  if (res.triggerRelic) openRelicModal();
  syncNestWorkersAndDefenders();
  refreshAllUI();
};

function showRandomEventModal(ev) {
  if (!ev) return;
  closePopover(); closeTechTree();
  eventModalOpen = true;
  sfx.pop();
  const statuses = ev.choices.map((_, idx) => state.getEventChoiceStatus(ev.id, idx));
  const noneAffordable = statuses.every(s => !s.ok);
  const cancelLabel = noneAffordable
    ? '🚶 当前资源不足，取消本次事件（继续游戏）'
    : (ev.id === 'black_market' ? '🚶 婉拒黑市商离开（免费取消）' : '✖ 暂不处理 / 取消本次事件');
  document.getElementById('eventBody').innerHTML = `
    <div class="result-card" style="width:468px;border-color:#7ad0ff;">
      <div class="res-title" style="color:#7ad0ff;">
        <span>${ev.icon} 庭院生态事件 · ${ev.title}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:11px;color:#ffd257;font-weight:normal;">🍄${state.fungus} 🧱${state.clay}</span>
          <button class="xbtn" id="btnCloseEventX" onclick="uiCancelEvent('${ev.id}')" title="取消本次事件 (Esc)">×</button>
        </div>
      </div>
      <div class="inline-notice" id="eventNotice"></div>
      <div class="res-sub">${ev.desc}</div>
      ${ev.choices.map((ch, idx) => {
        const st = statuses[idx];
        return `
        <button class="ev-choice ${st.ok ? '' : 'unavail'}" style="${st.ok ? '' : 'opacity:0.62;border-color:#7a333b;background:#1e1522;'}" id="evChoice_${idx}" onclick="uiResolveEvent('${ev.id}', ${idx})">
          <b>${ch.label}${st.ok ? '' : ` <span class="lack-pill">${st.lackText}</span>`}</b>
          <small>${ch.sub}</small>
        </button>`;
      }).join('')}
      <button class="ev-choice" id="btnCancelEvent" style="margin-top:9px;border-color:${noneAffordable ? '#9eff85' : '#4d3931'};background:${noneAffordable ? '#1e3026' : '#1b1628'};text-align:center;align-items:center;" onclick="uiCancelEvent('${ev.id}')">
        <b style="color:${noneAffordable ? '#9eff85' : '#c4baa8'};font-size:12.5px;">${cancelLabel}</b>
      </button>
    </div>`;
  eventEl.style.display = 'flex';
}

window.uiCancelEvent = eventId => {
  const res = state.dismissRandomEvent(eventId || state.pendingEvent);
  closeEventModal();
  showToast(res.msg);
  refreshAllUI();
};

window.uiResolveEvent = (eventId, idx) => {
  const res = state.resolveRandomEvent(eventId, idx);
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (!res.ok) { sfx.block(); showInlineNotice('eventNotice', res.msg); return; }
  closeEventModal();
  if (res.spawnPursuers) {
    spawnNestInvaders('fire_rush', 316, 108, res.spawnPursuers);
  }
  syncNestWorkersAndDefenders();
  refreshAllUI();
};

function showBattleResultModal(res) {
  if (!res) { enterWorldMap(); return; }
  const isWin = !!res.win;
  const tagBadges = [];
  if (isWin && res.isDefense) tagBadges.push('<span class="loot-chip" style="border-color:#9eff85;color:#9eff85;">🛡️ 保卫战大捷</span>');
  else if (isWin && res.firstClear) tagBadges.push('<span class="loot-chip" style="border-color:#ffd257;color:#ffd257;">✨ 首次占领</span>');
  if (res.modifierLabel) tagBadges.push(`<span class="loot-chip" style="border-color:#7ad0ff;color:#7ad0ff;">${res.modifierLabel}</span>`);
  if (res.promotedCount > 0) tagBadges.push(`<span class="loot-chip" style="border-color:#ffd257;color:#ffd257;">🎖️ 老兵功勋晋升 ${res.promotedCount} 名!</span>`);
  if (res.triggerRelic) {
    pendingRelicAfterResult = true;
    tagBadges.push('<span class="loot-chip" style="border-color:#dab8ff;color:#dab8ff;">🏺 发现远古遗物三选一!</span>');
  }
  if (res.woundedCount > 0) tagBadges.push(`<span class="loot-chip" style="border-color:#ff9e9e;color:#ff9e9e;">🩹 负伤休养 ${res.woundedCount} 名</span>`);
  if (res.rescuedCount > 0) tagBadges.push(`<span class="loot-chip" style="border-color:#6be0c8;color:#6be0c8;">🛡️ 铁律抢救生还 ${res.rescuedCount} 名</span>`);
  if (res.enemyBroken) tagBadges.push('<span class="loot-chip" style="border-color:#ff9e66;color:#ffd257;">🔥 阵前斩将破胆</span>');
  if (isWin && res.isBossOnly) tagBadges.push('<span class="loot-chip" style="border-color:#dab8ff;color:#dab8ff;">⚔️ 单骑斩王</span>');

  const allyText = res.isBossOnly
    ? '单骑出征'
    : `${res.survivedAllies} / ${res.initialAllies} 存活`;
  const casText = res.isBossOnly
    ? (isWin ? '零阵亡' : '将军重伤')
    : (res.casualties > 0 ? `-${res.casualties} 兵蚁` : '全员生还');
  const genText = res.genInjured
    ? `<span style="color:#ff7878">重伤休养</span>${res.xpGained ? ` <small style="color:#ffd257">+${res.xpGained}XP</small>` : ''}`
    : `<span style="color:#9eff85">${res.genHp}/${res.genMaxHp}</span>${res.xpGained ? ` <small style="color:#ffd257">+${res.xpGained}XP${res.genLeveledUp ? ` ⬆Lv.${res.genLevel}!` : ''}</small>` : ''}`;

  const lootBlock = isWin ? `
    <div class="loot-box">
      <div style="font-size:12px;font-weight:bold;color:#9eff85;">🎁 战利品缴获${res.tributeLabel ? ` · 商队进贡【${res.tributeLabel}】` : ''}</div>
      <div class="loot-chips">
        ${res.lootParts.length ? res.lootParts.map(p => `<span class="loot-chip">${p}</span>`).join('') : '<span class="loot-chip">据点扫荡完成</span>'}
      </div>
      ${res.tutBonus ? `<div style="font-size:11px;color:#ffd257;margin-top:5px;">${res.tutBonus.replace(/^\s*·\s*/, '')}</div>` : ''}
    </div>` : `
    <div class="loot-box" style="background:#2b161d;border-color:#d43545;">
      <div style="font-size:12px;font-weight:bold;color:#ff7878;">🛡️ 败退复盘建议</div>
      <div style="font-size:11px;color:#e8d8d8;margin-top:4px;line-height:1.45;">
        亲卫已抢回本命将军至【斗兽蜕皮池】休养（绝不删号）。回巢治愈将军、点亮演化技能树或带齐三色药水后再战！
      </div>
    </div>`;

  let actionsHtml = '';
  if (isWin && res.isFinalNode) {
    actionsHtml = `
      <button class="dock-btn" onclick="uiBattleResultToMap()">🗺️ 返回大沙盘</button>
      <button class="dock-btn war" id="btnOpenVictoryEnding" onclick="uiOpenVictoryEnding()">👑 帝国统一加冕庆典！</button>`;
  } else if (isWin) {
    actionsHtml = `
      <button class="dock-btn" id="btnResultToNest" onclick="uiBattleResultToNest()">🏠 返回母巢补给</button>
      <button class="dock-btn war" id="btnResultToMap" onclick="uiBattleResultToMap()">🗺️ 返回庭院大沙盘</button>`;
  } else {
    actionsHtml = `
      <button class="dock-btn" id="btnResultToMap" onclick="uiBattleResultToMap()">🗺️ 返回大沙盘</button>
      ${res.genInjured
        ? `<button class="dock-btn war" id="btnResultToNest" onclick="uiBattleResultToNest()">🏠 回母巢治愈将军</button>`
        : `<button class="dock-btn war" id="btnRetryBattle" onclick="uiRetryBattle(${res.nodeId})">⚔️ 调整阵型再战</button>`}`;
  }

  const demoMilestone = isDemoEdition() && isWin && (res.nodeId === 2 || (state.clearedNodes.has(1) && state.clearedNodes.has(2)));
  const demoBannerHtml = demoMilestone ? `
    <div class="loot-box" style="margin-top:7px;background:linear-gradient(135deg,#352113,#23152e);border-color:#ffd257;">
      <div style="font-size:12px;font-weight:bold;color:#ffd257;">🏆 恭喜征服免费试玩版全部 2 大前哨！</div>
      <div style="font-size:11px;color:#f4ead8;margin-top:3px;line-height:1.45;">
        你可以继续留在地下 1–2 环掘进养兵，或买断完整版（仅 ${EDITION_CFG.priceLabel}）原地继承当前存档，解锁深渊地底、剩余 9 大据点与终极虫王首领！
      </div>
      <div style="margin-top:6px;">
        <button class="dock-btn war" id="btnDemoClearUpgrade" onclick="uiDemoClearUpgrade()">👑 解锁完整版 (${EDITION_CFG.priceLabel}) 继续远征！</button>
      </div>
    </div>` : '';

  document.getElementById('battleResultBody').innerHTML = `
    <div class="result-card ${isWin ? '' : 'defeat'}">
      <div class="res-title">
        <span>${isWin ? '🏆 凯旋大捷！' : '💀 远征受挫 · 全军撤退'}</span>
        <span style="font-size:11px;color:#b6ab9d;font-weight:normal;">用时 ${res.durationSec}s</span>
      </div>
      <div class="res-sub">战场：<b>${res.nodeName}</b>${res.bossName ? ` · 守将【${res.bossName}】` : ''}${tagBadges.length ? `<div class="loot-chips" style="margin-top:4px;">${tagBadges.join('')}</div>` : ''}</div>
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-lbl">参战军团</div><div class="stat-val">${allyText}</div></div>
        <div class="stat-box"><div class="stat-lbl">本战战损</div><div class="stat-val" style="color:${res.casualties > 0 || !isWin ? '#ff7878' : '#9eff85'}">${casText}</div></div>
        <div class="stat-box"><div class="stat-lbl">${res.genName ? `主将·${res.genName}` : '本命将军'}</div><div class="stat-val">${genText}</div></div>
      </div>
      ${lootBlock}
      ${demoBannerHtml}
      <div class="res-actions">${actionsHtml}</div>
    </div>`;
  battleResultEl.style.display = 'flex';
  notifyGameplayStop();
  if (isWin) notifyHappytime();
  refreshTopBar();
}

function showEndingModal(kind) {
  closePopover(); closeTechTree(); closeBattleResultModal();
  const clearedCount = state.clearedNodes.size;
  const techCount = state.unlockedTechs.size;
  const flow = state.calcEconomyFlow();
  const c2 = state.armyCounts();

  if (kind === 'victory') {
    state.campaignVictoryShown = true;
    state.saveToStorage();
    sfx.horn();
    const g = state.calcCampaignGrade();
    document.getElementById('endingBody').innerHTML = `
      <div class="result-card" style="width:520px;">
        <div class="res-title"><span>👑 纪元 ${state.era} 加冕 · 帝国评级 ${g.grade} 级！</span><span style="font-size:11px;color:#9eff85;">终局通关</span></div>
        <div class="res-sub">你率领【${FACTIONS[state.faction].name}】踏平了【终局·红火蚁皇庭】！现在可培育婚飞公主蚁携带永久基因迁往更险恶的新纪元生态！</div>
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-lbl">征服据点</div><div class="stat-val">${clearedCount} / ${WORLD_NODES.length}</div></div>
          <div class="stat-box"><div class="stat-lbl">远古遗物 / 科技</div><div class="stat-val" style="color:#dab8ff">${state.relics.length}遗物 · ${techCount}科技</div></div>
          <div class="stat-box"><div class="stat-lbl">婚飞基因结算</div><div class="stat-val" style="color:#ffd257">+${g.earnedMeta} 永久点</div></div>
        </div>
        <div class="loot-box">
          <div style="font-size:11px;color:#d8ffd0;line-height:1.5;">
            现役禁卫：<b>${state.roster.length}</b>（紫品 <b>${c2.purple}</b>） · 内政工蚁 <b>${state.workersCount}</b> · 菌粮净收支 <b>${flow.net >= 0 ? '+' : ''}${flow.net}/周期</b>
          </div>
        </div>
        <div class="res-actions">
          <button class="dock-btn" id="btnContinueEndless" onclick="uiContinueEndless()">👑 继续无尽统治</button>
          <button class="dock-btn war" id="btnAscendFromWin" onclick="closeEndingModal();openArchiveModal('ascend')">🕊️ 婚飞迁徙 → 纪元 ${state.era + 1}！</button>
        </div>
      </div>`;
  } else {
    nestEnded = true;
    sfx.alarm();
    const isIronman = !!(DIFFICULTIES[state.difficulty] && DIFFICULTIES[state.difficulty].ironman);
    const g = state.calcCampaignGrade();
    document.getElementById('endingBody').innerHTML = `
      <div class="result-card defeat" style="width:500px;">
        <div class="res-title"><span>💔 母巢陷落 · 蚁后陨落</span><span style="font-size:11px;color:#ff7878;">${isIronman ? '💀铁人一命结档' : '守巢战败'}</span></div>
        <div class="res-sub">${isIronman ? `铁人模式下母巢陷落无法回溯！本局评级 ${g.grade} 级，可结算部分永久基因后携血统重开。` : '地底入侵敌群冲破了禁卫防线，皇家蚁后生命耗尽！你可以让亲卫拼死护驾回溯，或重选血统开启新周目。'}</div>
        <div class="stat-grid">
          <div class="stat-box"><div class="stat-lbl">已征服据点</div><div class="stat-val">${clearedCount} / ${WORLD_NODES.length}</div></div>
          <div class="stat-box"><div class="stat-lbl">已演化科技</div><div class="stat-val" style="color:#dab8ff">${techCount} / ${TECH_TREE.length}</div></div>
          <div class="stat-box"><div class="stat-lbl">剩余军粮</div><div class="stat-val" style="color:#ffd257">${state.fungus}</div></div>
        </div>
        <div class="res-actions">
          ${isIronman ? '' : '<button class="dock-btn" id="btnRecoverQueen" onclick="uiRecoverQueenDefeat()">🛡️ 亲卫紧急护驾回溯（回45%血·损半粮）</button>'}
          <button class="dock-btn war" id="btnRestartAfterDefeat" onclick="closeEndingModal();openArchiveModal('ascend')">🔄 选择血统重开帝国</button>
        </div>
      </div>`;
  }
  endingEl.style.display = 'flex';
}

window.uiBattleResultToMap = () => {
  closeBattleResultModal(); enterWorldMap();
  if (pendingRelicAfterResult) { pendingRelicAfterResult = false; openRelicModal(); }
};
window.uiBattleResultToNest = () => {
  closeBattleResultModal(); exitToNest();
  if (pendingRelicAfterResult) { pendingRelicAfterResult = false; openRelicModal(); }
};
window.uiRetryBattle = nodeId => { closeBattleResultModal(); window.uiLaunchNode(nodeId); };
window.uiOpenVictoryEnding = () => showEndingModal('victory');
window.uiContinueEndless = () => {
  closeEndingModal();
  enterWorldMap();
  showToast('👑 已进入无尽统筹模式：可继续清剿剩余据点、探索无限地底并点满四系分支技能树！');
};
window.uiRecoverQueenDefeat = () => {
  const res = state.recoverQueenDefeat();
  nestActors.invaders = [];
  nestEnded = false;
  queenLowWarned = false;
  syncNestWorkersAndDefenders();
  closeEndingModal();
  refreshAllUI();
  showToast(res.msg);
};

window.uiForage = () => {
  const res = state.forageWildFungus();
  showToast(res.msg, res.ok ? 'ok' : 'err');
  if (res.ok) {
    spawnNestFx(208, 144, '#9eff85', '菌粮+8!');
    spawnResourceOrb(208, 144, 'fungus', 3);
  }
  else sfx.block();
  refreshAllUI();
  if (popover && popover.kind === 'fungus') {
    openPopover('fungus', popover.r, popover.c, worldToScreen(popover.c * TILE_SZ + 16, popover.r * TILE_SZ + 16));
    if (!res.ok) showInlineNotice('popNotice', res.msg);
  }
};

window.uiTogglePause = () => {
  paused = !paused;
  syncPauseUI();
  showToast(paused ? '⏸ 游戏已暂停（后台不再扣粮或触发袭巢）' : '▶ 游戏已恢复运行！');
};

window.uiResetSave = () => {
  state.clearSave();
  resetRuntimeActors();
  syncNestWorkersAndDefenders();
  exitToNest();
  showToast('已重置全新存档，新手指引已重新开启！');
};

// ===================== 大沙盘与战斗切换 =====================
function enterWorldMap() {
  const refundPrep = (mode === 'battle' && battle.active && battle.phase === 'prep' && lastBattleMarchCost > 0) ? lastBattleMarchCost : 0;
  lastBattleMarchCost = 0;
  if (refundPrep > 0) {
    state.fungus = Math.min(state.maxFungusCap(), state.fungus + refundPrep);
    state.saveToStorage();
  }
  battle.cancelFinishTimer();
  hoverCell = null; hoverMapNode = null;
  closePopover(); closeTechTree(); closeBattleResultModal(); closeEventModal(); closePoiModal();
  battle.active = false; mode = 'map';
  sfx.setBgmMode('map');
  document.getElementById('nestBar').style.display = 'none';
  document.getElementById('battleHud').style.display = 'none';
  document.getElementById('mapHud').style.display = 'block';
  const mp = document.getElementById('minimapPanel'); if (mp) mp.style.display = 'none';
  const ob = document.getElementById('overviewBanner'); if (ob) ob.style.display = 'none';
  refreshAllUI();
  refreshMapInspector();
  if (refundPrep > 0) showToast(`↩ 已取消出征，全额退还行军口粮 +${refundPrep}！`);
}
window.enterWorldMap = enterWorldMap;

function exitToNest() {
  battle.cancelFinishTimer();
  hoverCell = null; hoverMapNode = null;
  closeBattleResultModal(); closeEventModal(); closePoiModal();
  battle.active = false; mode = 'nest';
  sfx.setBgmMode('nest');
  document.getElementById('battleHud').style.display = 'none';
  document.getElementById('mapHud').style.display = 'none';
  document.getElementById('nestBar').style.display = 'flex';
  const mp = document.getElementById('minimapPanel'); if (mp) mp.style.display = 'block';
  syncCamUI();
  syncNestWorkersAndDefenders();
  refreshAllUI();
}
window.uiReturnNest = exitToNest;

function refreshMapInspector() {
  const card = document.getElementById('mapCard');
  // 若玩家点选了大沙盘上的【限时地表风险采集点】，展示三档风险采集派遣面板！
  if (selectedMapSpot != null) {
    const sp = (state.surfaceSpots || []).find(s => s.uid === selectedMapSpot);
    if (sp) {
      const exp = (state.activeExpeditions || []).find(e => e.spotUid === sp.uid);
      const avail = state.getAvailableSoldiers().length;
      const lootNames = { evo: '🧬进化点', fungus: '菌粮', clay: '粘土', amber: '琥珀', honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊' };
      const baseStr = Object.entries(sp.baseLoot).map(([k, v]) => `${lootNames[k] || k}+${v}`).join(' · ');
      card.innerHTML = `
        <div style="font-size:14px;font-weight:bold;color:${sp.color};margin-bottom:4px;">${sp.icon} ${sp.name} <span id="mapSpotTtl">${exp ? '🐜采集中' : `⏱️剩${Math.ceil(sp.ttl)}s`}</span></div>
        <div class="inline-notice" id="mapNotice"></div>
        <div style="font-size:11.5px;color:#dcd4c8;line-height:1.4;margin-bottom:6px;">${sp.desc}</div>
        <div style="font-size:11.5px;margin-bottom:6px;">基础战利品：<b style="color:#ffd257">${baseStr}</b></div>
        <div style="font-size:11px;color:#9eff85;margin-bottom:6px;">当前健康可派遣兵力：<b>${avail}</b> 名（外出护镖期间暂不能出征）</div>
        ${exp ? `
          <div class="power-bar" style="border-color:#9eff85;color:#9eff85;">
            <b>🐜 护镖队【${exp.label}】正在抢收...</b><br>剩余 <span id="mapExpLeft">${Math.ceil(exp.timer)}</span> 秒返巢（遇伏概率 ${Math.round(exp.ambush * 100)}%）
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:5px;">
            <button class="pbtn ${avail >= 2 ? 'can-afford' : 'unavail'}" onclick="uiDispatchSpot(${sp.uid},'safe')"><div><b>🏃 轻装速掠（派2兵 · 16s）</b>${avail >= 2 ? '' : '<span class="lack-pill">缺兵力</span>'}<br><small>1x收益 · 14% 遇伏风险</small></div></button>
            <button class="pbtn ${avail >= 4 ? 'gold' : 'unavail'}" onclick="uiDispatchSpot(${sp.uid},'bold')"><div><b>⚔️ 重兵抢收（派4兵 · 20s）</b>${avail >= 4 ? '' : '<span class="lack-pill">缺兵力</span>'}<br><small>1.8x收益 · 30% 红火蚁包抄</small></div></button>
            <button class="pbtn ${avail >= 6 ? '' : 'unavail'}" style="${avail >= 6 ? 'border-color:#ff7878;background:#3a1620;' : ''}" onclick="uiDispatchSpot(${sp.uid},'greedy')"><div><b style="color:#ff9e9e;">🔥 贪婪全搬（派6兵 · 24s）</b>${avail >= 6 ? '' : '<span class="lack-pill">缺兵力</span>'}<br><small>2.6x暴富+紫卵 · 55% 强伏击！</small></div></button>
          </div>
        `}`;
      return;
    } else {
      selectedMapSpot = null;
    }
  }

  const node = WORLD_NODES[selectedMapNode] || WORLD_NODES[1];
  const unlocked = state.isNodeUnlocked(node.id);
  const cleared = state.clearedNodes.has(node.id);
  const isSieged = !!(state.underAttackNode && state.underAttackNode.nodeId === node.id);

  const lootNames = { evo: '🧬进化点', fungus: '菌粮', clay: '粘土', amber: '琥珀', honeydew: '蜜露', beetle_core: '独角仙髓', acid_sac: '火蚁酸囊', mantis_blade: '刀螂核心', royal_jelly: '皇家王浆' };
  const lootStr = node.loot ? Object.entries(node.loot).map(([k, v]) => `${lootNames[k] || k}+${v}`).join(' · ') : '帝国核心';

  const demoNodeLock = state.isNodeDemoLocked(node.id);
  const marchCost = state.getMarchCost(node.id);
  let actionHtml = '';
  if (node.kind === 'home') actionHtml = `<button class="dock-btn" style="width:100%" onclick="uiReturnNest()">↩ 返回地下皇家蚁巢</button>`;
  else if (demoNodeLock) actionHtml = `<button class="dock-btn war" id="btnDemoNodeUnlock" style="width:100%;border-color:#ffd257;" onclick="openUpgradeModal('world_stages')">👑 完整版专属据点 · 解锁全部 11 关 (${EDITION_CFG.priceLabel})</button>`;
  else if (!unlocked) actionHtml = `<div style="color:#ff7878;font-size:11px;">🔒 战争迷雾封锁：请先攻克相邻据点</div>`;
  else if (isSieged) actionHtml = `<button class="dock-btn siege" id="btnLaunchNode" style="width:100%" onclick="uiLaunchNode(${node.id})">🛡️ 紧急回援守卫！(剩<span id="mapSiegeLeft">${Math.ceil(state.underAttackNode.timer)}</span>s · 行军粮${marchCost})</button>`;
  else actionHtml = `<button class="dock-btn war" id="btnLaunchNode" style="width:100%" onclick="uiLaunchNode(${node.id})">⚔️ ${cleared ? '再次扫荡该据点' : (node.isBossOnly ? '单骑闯入虫王窟！' : '率军出征此据点！')} (耗行军粮 ${marchCost})</button>`;

  const mod = node.kind !== 'home' ? state.getNodeModifier(node.id) : null;
  const modHtml = mod && unlocked
    ? `<div class="mod-bar" style="border-color:${mod.color};"><b style="color:${mod.color}">${mod.icon} 随机战场词条：${mod.name}</b><br><span style="color:#dcd4c8;">${mod.desc}</span></div>`
    : '';
  const siegeHtml = isSieged
    ? `<div style="margin:4px 0 6px 0;padding:5px 8px;border-radius:5px;background:#4a101d;border:1px solid #ff5c6c;font-size:11.5px;color:#fff1a8;">🚨 <b>敌军正大举反攻此据点！</b> 倒计时归零将沦陷断供，回援击退必得【琥珀+1、进化点+1、稀有器官+1】！</div>`
    : '';

  const pwr = state.assessNodePower(node.id);
  const pwrHtml = pwr && unlocked
    ? `<div class="power-bar" style="border-color:${pwr.color};"><b style="color:${pwr.color}">⚔️ 战力评估：${pwr.label}</b><br><span style="color:#dcd4c8;">${pwr.advice}</span></div>`
    : '';
  const mapGen = state.getActiveGeneral();
  const mapGenStats = mapGen ? state.getGeneralCombatStats(mapGen) : null;
  const mapGenRar = mapGen ? (GENERAL_RARITIES[mapGen.rarity] || GENERAL_RARITIES.rare) : null;
  const mapGenForm = mapGen ? (GENERAL_FORMS[mapGen.form] || GENERAL_FORMS.royal) : null;
  const genBannerHtml = (node.kind !== 'home' && unlocked && mapGen && mapGenStats)
    ? `<div style="font-size:11px;margin:4px 0;padding:4px 7px;border-radius:4px;background:#1d152c;border:1px solid ${mapGenRar.color};display:flex;justify-content:space-between;align-items:center;"><span>${mapGenRar.icon} <b style="color:${mapGenRar.color}">${mapGen.name}</b> <small style="color:#fff1a8">Lv.${mapGen.level}</small> · ${mapGenForm.icon}${mapGenForm.name}</span><b style="color:#ffd257">⚡${mapGenStats.power}</b></div>`
    : '';

  card.innerHTML = `
    <div style="font-size:14px;font-weight:bold;color:#ffd257;margin-bottom:4px;">${node.name} ${demoNodeLock ? '👑完整版' : (isSieged ? '🚨遭反攻!' : (cleared ? '✅已占领' : (unlocked ? '🔥可攻打' : '🔒迷雾')))}</div>
    <div class="inline-notice" id="mapNotice"></div>
    <div style="font-size:11.5px;color:#dcd4c8;line-height:1.4;margin-bottom:6px;">${node.desc}</div>
    ${siegeHtml}
    ${node.bossName ? `<div style="font-size:11.5px;margin-bottom:3px;">守将：<b style="color:#ff7878">${node.bossName}</b> (HP ${node.enemyGenHp})${node.isBossOnly ? ' · 纯将军单挑' : ` + ${node.meleeCount + node.rangedCount} 敌兵`}</div>` : ''}
    <div style="font-size:11.5px;margin-bottom:3px;">战利品：<b style="color:#ffd257">${lootStr}</b></div>
    ${node.tribute ? `<div style="font-size:11.5px;margin-bottom:5px;">占领进贡：<b style="color:#9eff85">${node.tribute.label}</b></div>` : ''}
    ${modHtml}
    ${genBannerHtml}
    ${pwrHtml}
    ${actionHtml}
  `;
}

window.uiLaunchNode = id => {
  if (state.isNodeDemoLocked(id)) {
    sfx.block();
    openUpgradeModal('world_stages');
    return;
  }
  const ag = state.getActiveGeneral();
  if (!ag) {
    sfx.block();
    const msg = '👑 尚未孕育蚂蚁将军！请先回巢建【炼蜜坊】熬王浆→产【皇家金卵】→在【斗兽蜕皮池】亲手孵出主将再出征！';
    showToast(msg, 'err');
    showInlineNotice('mapNotice', msg);
    return;
  }
  if (ag.injured) {
    sfx.block();
    const msg = `主将【${ag.name}】重伤休养中！请先回巢蜜露治愈或切换其他健康将军后再出征！`;
    showToast(msg, 'err');
    showInlineNotice('mapNotice', msg);
    return;
  }
  const marchRes = state.payMarchRations(id);
  if (!marchRes.ok) {
    sfx.block();
    showToast(marchRes.msg, 'err');
    showInlineNotice('mapNotice', marchRes.msg);
    return;
  }
  if (battle.start(id)) {
    lastBattleMarchCost = marchRes.cost;
    mode = 'battle';
    sfx.setBgmMode(battle.stage.isBossOnly || battle.stage.id === 11 ? 'boss' : 'battle');
    document.getElementById('mapHud').style.display = 'none';
    document.getElementById('nestBar').style.display = 'none';
    document.getElementById('battleHud').style.display = 'block';
    const mp = document.getElementById('minimapPanel'); if (mp) mp.style.display = 'none';
    const ob = document.getElementById('overviewBanner'); if (ob) ob.style.display = 'none';
    document.getElementById('btnEarlyMelee').style.display = battle.stage.isBossOnly ? 'none' : 'inline-block';
    syncSkillLabels();
    refreshBattleBars();
    refreshTutorialUI();
    refreshTopBar();
  } else {
    // 若因全军负伤/外派等原因未成功开战，全额退还行军口粮并在大沙盘内联提示
    state.fungus = Math.min(state.maxFungusCap(), state.fungus + marchRes.cost);
    sfx.block();
    const curToast = (document.getElementById('hudToast')?.textContent || '').replace(/^▶\s*/, '');
    if (curToast) showInlineNotice('mapNotice', curToast);
    refreshTopBar();
  }
};

window.uiApplyFormation = preset => battle.applyFormationPreset(preset);
window.uiBeginCombat = () => { battle.beginCombatFromPrep(); refreshBattleBars(); };
window.uiEarlyMelee = () => { battle.triggerMeleeEarly(); refreshBattleBars(); };
window.uiUsePotion = k => { battle.usePotion(k); refreshTopBar(); };
window.uiCastSkill = k => battle.castSkill(k);
window.uiToggleMute = () => { sfx.toggleMute(); syncAudioControls(); };
window.uiToggleBgm = () => { sfx.unlock(); sfx.toggleBgm(); syncAudioControls(); showToast(sfx.bgmEnabled ? '🎵 芯片背景音乐已开启' : '🔕 芯片背景音乐已关闭'); };
window.uiSetVolume = v => { sfx.unlock(); sfx.setVolume(Number(v) / 100); syncAudioControls(); };

window.switchTab = t => {
  document.getElementById('tabPlay').classList.toggle('active', t === 'play');
  document.getElementById('tabArt').classList.toggle('active', t === 'art');
  const shell = document.getElementById('stage-shell');
  if (shell) shell.style.display = t === 'play' ? 'block' : 'none';
  document.getElementById('gallery-wrap').style.display = t === 'art' ? 'flex' : 'none';
  if (t === 'play') fitStage();
};

function syncSkillLabels() {
  const ag = state.getActiveGeneral();
  const form = (battle.playerGen && battle.playerGen.form) || (ag && ag.form) || 'royal';
  const meta = SKILL_META[form] || SKILL_META.royal;
  document.getElementById('lblDash').textContent = meta.dash.name;
  document.getElementById('lblStrike').textContent = meta.strike.name;
  document.getElementById('lblUlt').textContent = meta.ult.name;
  const isM = form === 'mantis';
  const isV = form === 'venom_lord';
  const dBtn = document.getElementById('btnDash');
  const sBtn = document.getElementById('btnStrike');
  const uBtn = document.getElementById('btnUlt');
  if (dBtn) dBtn.title = `[J] ${meta.dash.name}（CD ${meta.dash.cd}s）：${isV ? '毒雾闪步躲避并在原地留下腐蚀酸坑' : (isM ? '高速瞬步 + 0.45s 无敌帧躲红圈并斩击' : '重甲冲锋击晕敌将并冲散敌阵')}`;
  if (sBtn) sBtn.title = `[K] ${meta.strike.name}（CD ${meta.strike.cd}s）：${isV ? '引爆 56px 广域腐蚀毒爆并铺设酸坑' : (isM ? '广域剧毒十字重斩，高额爆发' : '前向重颚猛咬，造成 145% 伤害')}`;
  if (uBtn) uBtn.title = `[L] ${meta.ult.name}（CD ${meta.ult.cd}s）：${isV ? '三发散射酸雨毒弹，命中全留大面积酸坑' : (isM ? '三连扇形剧毒飞刃远程齐射' : '远距王酸炮轰击并留下持续腐蚀酸坑')}`;
}

function setBtnLeadingText(btn, txt) {
  if (!btn) return;
  if (btn.firstChild && btn.firstChild.nodeType === 3) {
    if (btn.firstChild.nodeValue !== txt) btn.firstChild.nodeValue = txt;
  } else {
    btn.prepend(document.createTextNode(txt));
  }
}

function setDockBadge(id, txt, cls = null) {
  const key = `${txt}|${cls || ''}`;
  if (_badgeCache[id] === key) return;
  _badgeCache[id] = key;
  const el = document.getElementById(id);
  if (!el) return;
  if (!txt) { el.style.display = 'none'; return; }
  el.textContent = txt;
  if (cls) el.className = `dock-badge ${cls}`;
  el.style.display = 'inline-block';
}

let _prevHud = { fungus: null, clay: null, amber: null, evo: null };
function refreshTopBar() {
  const flow = state.calcEconomyFlow();
  const netCol = flow.net >= 0 ? '#9eff85' : '#ff7878';
  const netTxt = `${flow.net >= 0 ? '+' : ''}${flow.net}`;
  const pm = state.getNextRaidMeta();
  const raidUrgent = nestActors.invaders.length > 0 || (state.tutorialStep >= 2 && state.raidTimer <= 10) || !!state.underAttackNode;
  const raidTxt = nestActors.invaders.length > 0
    ? `<b style="color:#ff7878">🚨地底遇袭(${nestActors.invaders.length})!</b>`
    : (state.tutorialStep < 2
      ? '袭巢:<b>保护期</b>'
      : (state.raidTimer <= 10
        ? `<b style="color:#ff7878">🚨${pm.icon}${Math.ceil(state.raidTimer)}s!</b>`
        : `袭巢:<b>${Math.ceil(state.raidTimer)}s</b>`));
  const siegeTxt = state.underAttackNode
    ? ` · <b style="color:#ff5c6c">🚨围城${Math.ceil(state.underAttackNode.timer)}s</b>`
    : '';

  const clsOf = (k, cur) => {
    const old = _prevHud[k];
    _prevHud[k] = cur;
    if (old === null || old === cur) return '';
    return cur > old ? ' class="res-up"' : ' class="res-down"';
  };
  const sm = SEASON_META[state.season] || SEASON_META.warm;
  const nextHarsh = SEASON_META[state.nextHarshSeason] || SEASON_META.cold;
  const seasonTag = state.tutorialStep < 2
    ? ''
    : (state.season !== 'warm'
      ? ` <b style="color:${sm.color}">${sm.icon}${sm.name}${Math.ceil(state.seasonTimer)}s</b>`
      : (state.seasonTimer <= 12
        ? ` <b style="color:${nextHarsh.color}">⚠️${nextHarsh.icon}${Math.ceil(state.seasonTimer)}s</b>`
        : ` <span style="color:#9eff85">${sm.icon}${Math.ceil(state.seasonTimer)}s</span>`));
  const spoilTag = flow.spoil > 0 ? `<span style="color:#ff9e66" title="菌粮超过仓容75%正在潮湿腐坏！"> 🍂-${flow.spoil}</span>` : '';
  const rainTag = state.rainBuff > 0 ? ` <b style="color:#7ad0ff">🌧️${Math.ceil(state.rainBuff)}s</b>` : '';
  const mVal = Math.round(state.miasma || 0);
  const mCol = mVal >= 70 ? '#ff5c6c' : (mVal >= 35 ? '#ffd257' : '#6be0c8');
  const miasmaTag = ` <span class="hud-clean-btn" style="color:${mCol}" onclick="uiCleanMiasma()" title="巢穴腐瘴度（>=35减产，>=70瘟疫掉血！点击耗4粮大扫除或建净气菌毯室）">${mVal >= 70 ? '☠️瘟疫' : '☣️瘴'}${mVal}%</span>`;
  const availCnt = state.getAvailableSoldiers().length;
  const armyTxt = availCnt < state.roster.length ? `${availCnt}/${state.roster.length}(${state.maxGuardCap()})` : `${state.roster.length}/${state.maxGuardCap()}`;
  const worksCnt = state.countActiveWorksites();
  const eggCnt = state.eggQueue ? state.eggQueue.length : 0;
  const cocCnt = state.cocoons ? state.cocoons.length : 0;
  const busyTags = `${worksCnt ? ` · <b style="color:#ffd257">🔨建${worksCnt}</b>` : ''}${eggCnt ? ` · <b style="color:#ff9ec6">🥚育${eggCnt}</b>` : ''}${cocCnt ? ` · <b style="color:#dab8ff">🐣孵${cocCnt}</b>` : ''}`;
  const nextHudHtml =
    `<span class="res-grp hud-pill">🍄<b${clsOf('fungus', state.fungus)}>${state.fungus}/${flow.cap}</b>(<span style="color:${netCol}">${netTxt}</span>)${spoilTag}${rainTag}${seasonTag}${miasmaTag} 🧱<b${clsOf('clay', state.clay)}>${state.clay}/${state.maxClayCap()}</b> 💎<b${clsOf('amber', state.amber)}>${state.amber}</b> 🧬<b${clsOf('evo', state.evoPoints)} style="color:#dab8ff">${state.evoPoints}</b></span>` +
    `<span class="res-grp hud-pill">🍯<b>${state.organs.honeydew}</b> 🪲<b>${state.organs.beetle_core}</b> 🧪<b>${state.organs.acid_sac}</b> 🦗<b>${state.organs.mantis_blade}</b> 👑<b>${state.organs.royal_jelly}</b></span>` +
    `<span class="res-grp hud-pill${raidUrgent ? ' alert' : ''}">挖<b>${state.countActiveDigs()}/${state.maxConcurrentDigs()}</b>${busyTags} · 兵<b>${armyTxt}</b> · ${raidTxt}${siegeTxt}</span>`;
  if (nextHudHtml !== _lastHudHtml) {
    _lastHudHtml = nextHudHtml;
    document.getElementById('hudTop').innerHTML = nextHudHtml;
  }

  const bW = document.getElementById('dockWorkshop');
  if (bW) {
    const hasW = state.countBuildings('workshop') > 0;
    const bldW = !hasW && state.countConstructing('workshop') > 0;
    bW.classList.toggle('unbuilt', !hasW);
    setBtnLeadingText(bW, hasW ? '⚗️ 炼蜜坊' : (bldW ? '🔨 炼蜜坊(施工)' : '⚗️ 炼蜜坊(未建)'));
  }
  const bM = document.getElementById('dockMolt');
  if (bM) {
    const hasM = state.countBuildings('molt_pool') > 0;
    const bldM = !hasM && state.countConstructing('molt_pool') > 0;
    bM.classList.toggle('unbuilt', !hasM);
    setBtnLeadingText(bM, hasM ? (state.generals.length > 0 ? `👑 育将殿(${state.generals.length})` : '⚔️ 蜕皮池') : (bldM ? '🔨 蜕皮池(施工)' : '⚔️ 蜕皮池(未建)'));
  }
  const bS = document.getElementById('dockStages');
  if (bS) {
    if (state.underAttackNode) {
      bS.classList.add('siege');
      setBtnLeadingText(bS, `🚨 据点告急(${Math.ceil(state.underAttackNode.timer)}s)`);
    } else {
      bS.classList.remove('siege');
      setBtnLeadingText(bS, '🗺️ 庭院大沙盘');
    }
  }
  const fBtn = document.getElementById('btnEmergencyForage');
  if (fBtn) {
    fBtn.style.display = (mode === 'nest' && state.fungus < 10) ? 'inline-block' : 'none';
    fBtn.textContent = state.forageCd > 0 ? `🌿 采菌(${Math.ceil(state.forageCd)}s)` : '🌿 应急采菌(+8)';
  }

  // 智能底栏角标（仅数值变动时触碰 DOM，0 抖动！）
  const totalEggs = (state.eggs.white || 0) + (state.eggs.blue || 0) + (state.eggs.purple || 0) + (state.eggs.gold || 0);
  setDockBadge('badgeEggs', totalEggs > 0 ? String(totalEggs) : '', 'gold');
  const canBuyTech = state.evoPoints > 0 && TECH_TREE.some(t => state.canUnlockTech(t).affordable);
  setDockBadge('badgeTech', canBuyTech ? `+${state.evoPoints}` : '', 'purple');
  const freeLaws = ['ration', 'labor', 'doctrine'].filter(sl => !state.laws || !state.laws[sl]).length;
  setDockBadge('badgeLaws', freeLaws > 0 ? String(freeLaws) : '', 'gold');
  const agTop = state.getActiveGeneral();
  const moltBadgeTxt = (agTop && agTop.injured) ? '伤' : (state.eggs.gold > 0 ? '育' : (state.generals.length === 0 && state.countBuildings('molt_pool') > 0 ? '!' : ''));
  const moltBadgeCls = (agTop && agTop.injured) ? 'red' : 'gold';
  setDockBadge('badgeMolt', moltBadgeTxt, moltBadgeCls);
  const injCnt = state.countInjured();
  setDockBadge('badgeRoster', injCnt > 0 ? `🩹${injCnt}` : '', 'red');
}

function refreshAllUI() {
  refreshTopBar();
  refreshTutorialUI();
}
syncEditionUI();
refreshAllUI();
startDomI18nObserver();
initPlatformSDK({
  onMuteChange: muted => {
    if (muted) {
      if (!sfx.muted) { sfx._adPrevMuted = false; sfx.toggleMute(); } else sfx._adPrevMuted = true;
    } else if (sfx._adPrevMuted === false && sfx.muted) {
      sfx.toggleMute();
    }
    syncAudioControls();
  }
}).then(() => notifyGameplayStart());
if (restoredSave) showToast('已自动读取上次帝国存档（点右上【🔄 新局】可切换派系或重开指引）');

// 零抖动缓存战斗 HUD（每帧仅在状态确实变化时才写 DOM，DOM 写入量降低 ~80x！）
const _bDom = {
  prepBar: document.getElementById('prepBar'),
  liveControls: document.getElementById('liveBattleControls'),
  potions: document.getElementById('battlePotions'),
  earlyMelee: document.getElementById('btnEarlyMelee'),
  banner: document.getElementById('battleBanner'),
  pf: document.getElementById('btnPotFocus'),
  ps: document.getElementById('btnPotShield'),
  pu: document.getElementById('btnPotFury'),
  bossWrap: document.getElementById('bossBarWrap'),
  bossName: document.getElementById('bossNameTxt'),
  bossHpTxt: document.getElementById('bossHpTxt'),
  bossGhost: document.getElementById('bossHpGhost'),
  bossFill: document.getElementById('bossHpFill'),
  bossN1: document.getElementById('bossNotch1'),
  bossN2: document.getElementById('bossNotch2'),
  buffs: document.getElementById('battleBuffs'),
  combo: document.getElementById('comboBadge'),
  skills: {
    dash:   { btn: document.getElementById('btnDash'),   mask: document.getElementById('cd_dash'),   txt: document.getElementById('cdt_dash') },
    strike: { btn: document.getElementById('btnStrike'), mask: document.getElementById('cd_strike'), txt: document.getElementById('cdt_strike') },
    ult:    { btn: document.getElementById('btnUlt'),    mask: document.getElementById('cd_ult'),    txt: document.getElementById('cdt_ult') }
  }
};
const _bCache = {};
function setDiff(k, val, applyFn) {
  if (_bCache[k] !== val) { _bCache[k] = val; applyFn(val); }
}

function refreshBattleBars() {
  const isPrep = battle.phase === 'prep';
  setDiff('prepDisp', isPrep ? 'flex' : 'none', v => { _bDom.prepBar.style.display = v; });
  setDiff('liveDisp', isPrep ? 'none' : 'block', v => { _bDom.liveControls.style.display = v; });
  setDiff('potDisp', isPrep ? 'none' : 'flex', v => { _bDom.potions.style.display = v; });
  setDiff('earlyDisp', (battle.phase === 'duel' && !battle.stage.isBossOnly) ? 'inline-block' : 'none', v => { _bDom.earlyMelee.style.display = v; });

  const eg = battle.enemyGen;
  const empTag = (eg && eg.isEmperor && eg.alive)
    ? (eg.bossPhase === 3 ? ' [终阶·狂暴]' : eg.bossPhase === 2 ? ' [二阶·援军]' : ' [一阶]')
    : '';
  const modTag = battle.modifier ? ` [${battle.modifier.icon}${battle.modifier.name}]` : '';
  let bannerTxt = '';
  if (battle.phase === 'prep') bannerTxt = `${battle.isDefense ? '🛡️【据点回援】' : '【战前排阵】'}${battle.stage.name}${modTag}`;
  else if (battle.phase === 'duel') {
    bannerTxt = battle.stage.isBossOnly
      ? `【${battle.stage.name}${modTag}】将军HP:${Math.max(0, Math.round(battle.playerGen.hp))} vs ${battle.stage.bossName}HP:${Math.max(0, Math.round(eg.hp))}`
      : `【阵前斗将${empTag}${modTag}】${Math.max(0, battle.duelTimer).toFixed(1)}s | 将军:${Math.max(0, Math.round(battle.playerGen.hp))} vs 敌帅:${Math.max(0, Math.round(eg.hp))}`;
  } else if (battle.phase === 'melee') {
    bannerTxt = `【全军掩杀${empTag}${modTag}】我军:${battle.allyAliveCount} vs 敌军:${battle.enemyAliveCount} ${battle.enemyBroken ? '🔥敌军破胆!' : ''}`;
  } else {
    bannerTxt = battle.resultWin ? '🏆 凯旋大捷！战后结算中...' : '💀 全军撤退！战后复盘中...';
  }
  setDiff('banner', bannerTxt, v => { _bDom.banner.textContent = v; });

  // 顶置 Boss / 帝皇大血条（带白血延迟条与 66%/33% 狂暴刻度线！）
  const showBossBar = !isPrep && eg && eg.alive && (eg.isBoss || eg.isEmperor);
  setDiff('bossShow', showBossBar ? 'block' : 'none', v => { _bDom.bossWrap.style.display = v; });
  if (showBossBar) {
    const bName = `👑 ${battle.stage.bossName || battle.stage.name}${empTag}`;
    const bHp = `${Math.max(0, Math.round(eg.hp))} / ${eg.maxHp}`;
    const pct = Math.max(0, Math.min(100, (eg.hp / Math.max(1, eg.maxHp)) * 100)).toFixed(1) + '%';
    const gPct = Math.max(0, Math.min(100, ((eg.hpGhost ?? eg.hp) / Math.max(1, eg.maxHp)) * 100)).toFixed(1) + '%';
    const notchDisp = eg.isEmperor ? 'block' : 'none';
    setDiff('bossName', bName, v => { _bDom.bossName.textContent = v; });
    setDiff('bossHp', bHp, v => { _bDom.bossHpTxt.textContent = v; });
    setDiff('bossFill', pct, v => { _bDom.bossFill.style.width = v; });
    setDiff('bossGhost', gPct, v => { _bDom.bossGhost.style.width = v; });
    setDiff('bossNotch', notchDisp, v => { _bDom.bossN1.style.display = v; _bDom.bossN2.style.display = v; });
  }

  // 药水计数（保留右侧键帽徽标）
  const fCnt = state.potions.focus, sCnt = state.potions.shield, uCnt = state.potions.fury;
  setDiff('potF', fCnt, v => { setBtnLeadingText(_bDom.pf, `🔴 集火(${v})`); _bDom.pf.style.opacity = v > 0 ? '1' : '0.52'; });
  setDiff('potS', sCnt, v => { setBtnLeadingText(_bDom.ps, `🟡 铁壁(${v})`); _bDom.ps.style.opacity = v > 0 ? '1' : '0.52'; });
  setDiff('potU', uCnt, v => { setBtnLeadingText(_bDom.pu, `🟣 狂化(${v})`); _bDom.pu.style.opacity = v > 0 ? '1' : '0.52'; });

  // 实时 Buff 倒计时胶囊
  let buffHtml = '';
  if (!isPrep) {
    if (battle.buffFocus > 0.1) buffHtml += `<div class="buff-pill" style="border-color:#ff7878;color:#ffd0d0;">🔴 集火 +30% · ${battle.buffFocus.toFixed(1)}s</div>`;
    if (battle.buffShield > 0.1) buffHtml += `<div class="buff-pill" style="border-color:#ffd257;color:#fff1a8;">🟡 铁壁减伤 · ${battle.buffShield.toFixed(1)}s</div>`;
    if (battle.buffFury > 0.1) buffHtml += `<div class="buff-pill" style="border-color:#dab8ff;color:#efd8ff;">🟣 狂化 +35% · ${battle.buffFury.toFixed(1)}s</div>`;
  }
  setDiff('buffs', buffHtml, v => { _bDom.buffs.innerHTML = v; });

  // 实时连斩计数器
  const showCombo = !isPrep && battle.combo >= 2;
  setDiff('comboShow', showCombo ? 'block' : 'none', v => { _bDom.combo.style.display = v; });
  if (showCombo) {
    const cTxt = battle.combo >= 8 ? `👑 ${battle.combo} 连无双!` : battle.combo >= 5 ? `🔥 ${battle.combo} 连破军!` : `⚡ ${battle.combo} 连斩!`;
    setDiff('comboTxt', cTxt, v => { _bDom.combo.textContent = v; });
  }

  // 技能冷却遮罩（完整联动孤胆无双/腐酸君王/蚁王血徽 CD 倍率！）+ 转好瞬间闪光！
  const pgForm = (battle.playerGen && battle.playerGen.form) || (state.getActiveGeneral()?.form) || 'royal';
  const meta = SKILL_META[pgForm] || SKILL_META.royal;
  const cdMul = (battle.playerGen && battle.playerGen.cdMul) || 1.0;
  for (const sk of ['dash', 'strike', 'ult']) {
    const cd = battle.cd[sk], maxCd = meta[sk].cd * cdMul;
    const hVal = cd > 0.05 ? Math.min(100, Math.round((cd / maxCd) * 100)) + '%' : '0%';
    const tVal = cd > 0.05 ? cd.toFixed(1) + 's' : '';
    const ref = _bDom.skills[sk];
    setDiff('cdh_' + sk, hVal, v => { ref.mask.style.height = v; });
    setDiff('cdt_' + sk, tVal, v => { ref.txt.textContent = v; });
    const readyNow = battle.justReady && battle.justReady[sk] > 0.35;
    setDiff('ready_' + sk, readyNow, v => {
      if (v) { ref.btn.classList.remove('ready-flash'); void ref.btn.offsetWidth; ref.btn.classList.add('ready-flash'); }
    });
  }
}

function handleNestInvaderKilled(inv) {
  sfx.crit();
  state.addMiasma(4); // 洞内虫尸腐败增加腐瘴！
  spawnNestRing(inv.x, inv.y, 24, '#9eff85', 0.25);
  if (inv.kind === 'spider' || inv.kind === 'spider_tunnel') {
    state.organs.acid_sac += 1; state.fungus += 6;
    spawnNestFx(inv.x, inv.y, '#9eff85', '酸囊+1!');
  } else if (inv.isHeavy) {
    state.clay += 5; state.fungus += 8; state.organs.beetle_core += 1;
    spawnNestFx(inv.x, inv.y, '#ffd257', '独角仙髓+1!');
  } else {
    state.fungus += 6; state.clay += 2;
    if (Math.random() < 0.35) state.organs.honeydew += 1;
    spawnNestFx(inv.x, inv.y, '#9eff85', '菌粮+6 粘土+2!');
  }
  nestActors.invaders = nestActors.invaders.filter(x => x.hp > 0);
  if (nestActors.invaders.length === 0) {
    state.evoPoints += 1;
    const ag = state.getActiveGeneral();
    const xpRes = ag ? state.grantGeneralXp(35, ag) : null;
    state.saveToStorage();
    const xpTxt = xpRes && xpRes.xpAdded ? ` · 👑${ag.name} 经验+${xpRes.xpAdded}${xpRes.leveled ? `(升至Lv.${ag.level}!)` : ''}` : '';
    showToast(`🛡️ 地下守巢大捷！击退敌袭奖励【🧬 进化点 +1】与丰厚战利品${xpTxt}！`);
  }
  refreshAllUI();
}

// 网格 BFS 路点跟随器（让工蚁与守卫严格沿已挖洞穴走廊绕弯，绝不斜穿未挖墙角！）
function stepAlongPath(actor, spd, dt) {
  if (!actor.path || actor.path.length === 0) return false;
  const wp = actor.path[0];
  const dx = wp.x - actor.x, dy = wp.y - actor.y;
  const d = Math.hypot(dx, dy);
  if (d <= 5) {
    actor.x = wp.x; actor.y = wp.y;
    actor.path.shift();
    return true;
  }
  actor.angle = Math.atan2(dx, -dy);
  const step = Math.min(d, spd * dt);
  actor.x += dx / d * step;
  actor.y += dy / d * step;
  return true;
}

// ===================== 真实耗时刨土 + BFS 寻路搬运 + 守巢与随机事件循环 =====================
function updateNest(dt) {
  if (nestEnded || eventModalOpen || poiModalOpen) return;
  if (nestActors.queenFlash > 0) nestActors.queenFlash -= dt;
  if (nestActors.shake > 0) nestActors.shake = Math.max(0, nestActors.shake - dt * 2.4);
  if (nestActors.rings.length) {
    for (let i = 0; i < nestActors.rings.length; i++) {
      const rg = nestActors.rings[i]; rg.ttl -= dt; rg.r = rg.maxR * (1 - rg.ttl / rg.maxTtl);
    }
    compactInPlace(nestActors.rings, rg => rg.ttl > 0);
  }
  if (nestActors.buildPops.length) {
    for (let i = 0; i < nestActors.buildPops.length; i++) nestActors.buildPops[i].t -= dt * 3.4;
    compactInPlace(nestActors.buildPops, bp => bp.t > 0);
  }
  if (nestActors.orbs.length) {
    for (let i = 0; i < nestActors.orbs.length; i++) {
      const ob = nestActors.orbs[i];
      ob.t += dt;
      if (ob.t >= ob.dur && !ob.done) { ob.done = true; sfx.coin(ob.step || 0); }
    }
    compactInPlace(nestActors.orbs, ob => !ob.done);
  }
  const peaceful = nestActors.invaders.length === 0;
  const tickRes = state.tickEconomy(dt, peaceful);
  if (state.queenHp > state.queenMaxHp * 0.4) queenLowWarned = false;
  if (tickRes.seasonChanged) {
    const sc = tickRes.seasonChanged;
    showToast(`${sc.icon} 气候突变：【${sc.name}】！${sc.desc}`);
    addNestShake(sc.id === 'warm' ? 0.12 : 0.36);
    refreshTopBar();
  }
  if (tickRes.ecoMsg) showToast(tickRes.ecoMsg);
  for (const br of (tickRes.builtRes || [])) {
    const bx = br.c * TILE_SZ + 16, by = br.r * TILE_SZ + 16;
    nestActors.buildPops.push({ r: br.r, c: br.c, t: 1.0 });
    spawnNestFx(bx, by, '#9eff85', `✨ 建成 ${br.name}!`);
    spawnNestRing(bx, by, 38, '#9eff85', 0.36);
    addNestShake(0.28);
    showToast(br.msg);
    if (popover && popover.kind === 'constructing' && popover.r === br.r && popover.c === br.c) closePopover();
    refreshAllUI();
  }
  for (const ur of (tickRes.upgradedRes || [])) {
    const ux = ur.c * TILE_SZ + 16, uy = ur.r * TILE_SZ + 16;
    nestActors.buildPops.push({ r: ur.r, c: ur.c, t: 1.0 });
    spawnNestFx(ux, uy, '#ffd257', `⬆️ Lv.${ur.level} 竣工!`);
    spawnNestRing(ux, uy, 40, '#ffd257', 0.38);
    addNestShake(0.30);
    showToast(ur.msg);
    refreshAllUI();
  }
  for (const lr of (tickRes.laidRes || [])) {
    spawnNestFx(318, 224, lr.color || '#ffd257', `+${lr.label}!`);
    spawnNestRing(318, 232, 36, lr.color || '#ffd257', 0.36);
    showToast(lr.msg);
    refreshAllUI();
  }
  for (const pr of tickRes.poppedRes) {
    syncNestWorkersAndDefenders();
    const colFx = pr.isGeneral
      ? (GENERAL_RARITIES[pr.general?.rarity]?.color || '#ffd257')
      : (pr.isWorker ? '#f5efe1' : (pr.soldier?.trait ? pr.soldier.trait.color : '#dab8ff'));
    const lblFx = pr.isGeneral
      ? `👑${pr.general?.name || '主将'}破茧!`
      : (pr.isWorker ? '+1工蚁!' : (pr.soldier?.trait ? `★${pr.soldier.trait.name}` : '+1精锐'));
    spawnNestFx(pr.c * TILE_SZ + 16, pr.r * TILE_SZ + 16, colFx, lblFx);
    spawnNestRing(pr.c * TILE_SZ + 16, pr.r * TILE_SZ + 16, pr.isGeneral ? 48 : 30, colFx, pr.isGeneral ? 0.45 : 0.30);
    if (pr.isGeneral) addNestShake(0.45);
    showToast(pr.msg);
    if (pr.isGeneral && popover && popover.kind === 'molt_pool') reopenMoltPopover();
    refreshAllUI();
  }
  if (tickRes.triggerEvent && mode === 'nest') {
    const busy = popover || eventModalOpen
      || techEl.style.display === 'flex'
      || lawEl.style.display === 'flex'
      || archiveEl.style.display === 'flex'
      || relicEl.style.display === 'flex'
      || battleResultEl.style.display === 'flex'
      || endingEl.style.display === 'flex';
    if (!busy) { showRandomEventModal(tickRes.triggerEvent); return; }
    else { state.pendingEvent = null; state.eventTimer = 8.0; }
  }
  if (tickRes.triggerRaid && mode === 'nest') {
    const presetId = tickRes.raidPreset || 'fire_rush';
    const pm = RAID_PRESETS.find(p => p.id === presetId) || RAID_PRESETS[0];
    const waveCnt = Math.min(8, 3 + state.raidWave);
    state.raidWave++;
    spawnNestInvaders(presetId, 316, 108, waveCnt);
    showToast(`🚨 第 ${state.raidWave - 1} 波【${pm.icon}${pm.name}】(${waveCnt}只) 突袭！${pm.desc} 点击敌怪可亲自集火！`);
  }
  const wpRes = state.tickWorldPressure(dt);
  if (wpRes.expeditionMsgs && wpRes.expeditionMsgs.length) {
    showToast(wpRes.expeditionMsgs[wpRes.expeditionMsgs.length - 1]);
    syncNestWorkersAndDefenders(); refreshAllUI();
  }
  if (wpRes.spotSpawned) {
    showToast(`✨ 庭院大沙盘刷新限时采集点【${wpRes.spotSpawned.icon}${wpRes.spotSpawned.name}】！可派兵外出抢收！`);
  }
  if (wpRes.siegeStarted) {
    addNestShake(0.45);
    selectedMapNode = wpRes.siegeStarted.id;
    showToast(`🚨 战报！敌军大举反攻已占领据点【${wpRes.siegeStarted.name}】！95 秒内前往庭院大沙盘回援，否则据点沦陷！`);
    refreshAllUI();
  } else if (wpRes.nodeLost) {
    showToast(`💀 援军来迟！【${wpRes.nodeLost.name}】遭敌军反攻沦陷，商队进贡中断！（可随时重新夺回）`);
    refreshAllUI();
  }

  for (let i = 0; i < nestActors.particles.length; i++) {
    const p = nestActors.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.9; p.vy *= 0.9; p.ttl -= dt;
  }
  compactInPlace(nestActors.particles, p => p.ttl > 0);
  for (let i = 0; i < nestActors.floats.length; i++) {
    const f = nestActors.floats[i]; f.y -= 20 * dt; f.ttl -= dt;
  }
  compactInPlace(nestActors.floats, f => f.ttl > 0);

  // 先重置所有挖掘中土块的 digActive 以及所有施工/升阶工地的 workerOnSite（仅扫已改动分块！）
  const openSites = [];
  const carvedList = [];
  const turretCells = [];
  const buildingCells = [];
  state.forEachLoadedCell((cell, r, c) => {
    if (cell.digging) cell.digActive = false;
    if (cell.constructing) { cell.constructing.workerOnSite = false; openSites.push({ r, c }); }
    if (cell.upgrading) { cell.upgrading.workerOnSite = false; openSites.push({ r, c }); }
    if (cell.type !== 'soil') carvedList.push([r, c]);
    if (cell.type === 'acid_turret') turretCells.push({ r, c, level: cell.level || 1 });
    if (BUILDINGS[cell.type]) buildingCells.push({ r, c, type: cell.type, level: cell.level || 1 });
  }, true);
  const claimedBuild = new Set();
  for (const w of nestActors.workers) {
    if (w.job && w.job.kind === 'build') claimedBuild.add(`${w.job.r},${w.job.c}`);
  }

  // 1. 工蚁无限平面 A* 走廊寻路 + 长距通道加速 + 持续刨土/砌筑施工进度 + 嘴叼食物/蚁卵搬运
  for (const w of nestActors.workers) {
    const wr = Math.floor(w.y / TILE_SZ);
    const wc = Math.floor(w.x / TILE_SZ);

    if (!w.job) {
      if (nestActors.haulQueue.length > 0) {
        const h = nestActors.haulQueue.shift();
        w.job = { kind: 'haul', ...h };
        w.x = h.fromX; w.y = h.fromY; w.tx = h.toX; w.ty = h.toY; w.carryTex = h.carryTex;
        w.path = state.findPath(Math.floor(h.fromY / TILE_SZ), Math.floor(h.fromX / TILE_SZ), Math.floor(h.toY / TILE_SZ), Math.floor(h.toX / TILE_SZ), false);
      } else if (nestActors.digQueue.length > 0) {
        const dJob = nestActors.digQueue.shift();
        const dCell = state.peekCell(dJob.r, dJob.c);
        if (dCell && dCell.digging) {
          w.job = { kind: 'dig', ...dJob };
          w.tx = dJob.c * TILE_SZ + 16; w.ty = dJob.r * TILE_SZ + 16;
          w.path = state.findPath(wr, wc, dJob.r, dJob.c, true);
        }
      } else if (openSites.length > 0) {
        const site = openSites.find(s => !claimedBuild.has(`${s.r},${s.c}`)) || openSites[0];
        if (site) {
          claimedBuild.add(`${site.r},${site.c}`);
          w.job = { kind: 'build', r: site.r, c: site.c };
          w.tx = site.c * TILE_SZ + 16; w.ty = site.r * TILE_SZ + 16;
          w.path = state.findPath(wr, wc, site.r, site.c, false);
        }
      }
    }

    if (w.job && w.job.kind === 'build') {
      const cell = state.peekCell(w.job.r, w.job.c);
      const activeObj = cell && (cell.constructing || cell.upgrading);
      if (!activeObj) { w.job = null; w.path = []; continue; }
      const farBoost = Math.hypot(w.tx - w.x, w.ty - w.y) > 200 ? 1.55 : 1.0;
      if (w.path && w.path.length > 0) {
        stepAlongPath(w, w.spd * 1.65 * farBoost, dt);
        continue;
      }
      const dx = w.tx - w.x, dy = w.ty - w.y;
      const d = Math.hypot(dx, dy);
      w.angle = Math.atan2(dx, -dy);
      if (d > 14) {
        w.x += dx / d * w.spd * 1.45 * farBoost * dt;
        w.y += dy / d * w.spd * 1.45 * farBoost * dt;
      } else {
        activeObj.workerOnSite = true;
        w.fxTimer += dt;
        if (w.fxTimer >= 0.55) {
          w.fxTimer = 0;
          spawnNestFx(w.tx + (Math.random() - 0.5) * 12, w.ty + (Math.random() - 0.5) * 12, cell.upgrading ? '#ffd257' : '#d9a45b');
        }
      }
      continue;
    }

    if (w.job && w.job.kind === 'dig') {
      const cell = state.peekCell(w.job.r, w.job.c);
      if (!cell || !cell.digging) { w.job = null; w.path = []; continue; }
      const farBoost = Math.hypot(w.tx - w.x, w.ty - w.y) > 200 ? 1.65 : 1.0;
      if (w.path && w.path.length > 0) {
        stepAlongPath(w, w.spd * 1.65 * farBoost, dt);
        continue;
      }
      const dx = w.tx - w.x, dy = w.ty - w.y;
      const d = Math.hypot(dx, dy);
      w.angle = Math.atan2(dx, -dy);
      if (d > 22) {
        w.x += dx / d * w.spd * 1.45 * farBoost * dt;
        w.y += dy / d * w.spd * 1.45 * farBoost * dt;
      } else {
        cell.digActive = true;
        w.fxTimer += dt;
        if (w.fxTimer >= 0.45) {
          w.fxTimer = 0;
          spawnNestFx(w.tx + (Math.random() - 0.5) * 10, w.ty + (Math.random() - 0.5) * 10, cell.hard ? '#737d94' : '#664d40');
          sfx.dig();
        }
        const res = state.advanceDigProgress(w.job.r, w.job.c, dt);
        if (res) {
          const evCol = res.discoveredPoi ? res.discoveredPoi.color : (res.event ? res.event.color : '#e89423');
          const popTxt = res.discoveredPoi ? `${res.discoveredPoi.icon} 发现奇观!`
            : (res.event ? (res.event.kind === 'spring' ? '💧水脉!' : '✨盲盒!') : `粘土+${res.clayGain}`);
          spawnNestFx(w.tx, w.ty, evCol, popTxt);
          spawnNestRing(w.tx, w.ty, res.discoveredPoi ? 64 : (res.event ? 42 : 28), evCol, res.discoveredPoi ? 0.55 : 0.36);
          addNestShake(res.discoveredPoi ? 0.65 : (res.event ? 0.52 : 0.24));
          if (res.clayGain > 0) spawnResourceOrb(w.tx, w.ty, 'clay', Math.min(3, Math.ceil(res.clayGain / 2)));
          if (res.amberGain > 0) spawnResourceOrb(w.tx, w.ty, 'amber', res.amberGain);
          if (res.event && (res.event.kind === 'grub' || res.event.kind === 'wild_fungus')) spawnResourceOrb(w.tx, w.ty, 'fungus', 3);
          if (res.event && (res.event.kind === 'ancient_relic' || res.event.kind === 'gene_spore')) spawnResourceOrb(w.tx, w.ty, 'evo', 2);
          if (res.event && (res.event.kind === 'royal_cache' || res.event.kind === 'royal_drop' || res.event.kind === 'wandering_cache' || res.event.kind === 'hero_elixir')) spawnResourceOrb(w.tx, w.ty, 'organ', 3);
          if (res.event && res.event.kind === 'amber_pocket') spawnResourceOrb(w.tx, w.ty, 'amber', 2);
          if (res.event && res.event.rescuedSoldier) syncNestWorkersAndDefenders();
          if (res.event && Array.isArray(res.event.chainTiles)) {
            for (const [cr, cc] of res.event.chainTiles) {
              const cx2 = cc * TILE_SZ + 16, cy2 = cr * TILE_SZ + 16;
              spawnNestFx(cx2, cy2, '#58e8c8', '💥崩塌!');
              spawnNestRing(cx2, cy2, 26, '#58e8c8', 0.30);
            }
          }
          if (res.discoveredPoi) {
            const dp = res.discoveredPoi;
            spawnResourceOrb(dp.centerC * TILE_SZ + 16, dp.centerR * TILE_SZ + 16, 'evo', 2);
            showToast(`🌟 重大发现！挖通【${dp.icon}${dp.name}】(${dp.zoneName})！首探奖励 🧬进化点 +1 · 点击房间中央发光奇观展开奇遇！`);
          } else if (res.event) {
            showToast(res.event.msg);
            if (res.event.spawnSpiders) spawnNestInvaders('spider', w.tx, w.ty, res.event.spawnSpiders, res.event.guardScale || 1.0);
            if (res.event.triggerRelic) openRelicModal();
          } else {
            showToast(`掘进完成 [${res.zone ? res.zone.short : ''}]：粘土+${res.clayGain}${res.amberGain ? `、琥珀+${res.amberGain}!` : ''}（点击空地建造设施）`);
          }
          w.job = null; w.path = [];
          refreshAllUI();
        }
      }
      continue;
    }

    const moveSpd = w.job ? w.spd * 1.7 : w.spd;
    if (w.path && w.path.length > 0) {
      stepAlongPath(w, moveSpd, dt);
      continue;
    }

    const dx = w.tx - w.x, dy = w.ty - w.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) {
      if (w.job && w.job.kind === 'haul') {
        if (w.job.onArrive) w.job.onArrive();
        w.carryTex = null; w.job = null;
      }
      if (carvedList.length) {
        const pick = carvedList[Math.floor(Math.random() * carvedList.length)];
        w.tx = pick[1] * TILE_SZ + 16; w.ty = pick[0] * TILE_SZ + 16;
        w.path = state.findPath(wr, wc, pick[0], pick[1], false);
      }
    } else {
      w.angle = Math.atan2(dx, -dy);
      w.x += dx / d * moveSpd * dt; w.y += dy / d * moveSpd * dt;
    }
  }

  // 2. 地下实时守巢巷战：敌兵拆建筑 + 尖刺闸门嘲讽反伤 + 腐酸哨戒炮塔自动开火！
  const qx = 320, qy = 180;
  turretTick += dt;
  if (turretTick >= 1.1 && nestActors.invaders.length > 0 && turretCells.length > 0) {
    turretTick = 0;
    for (const tc of turretCells) {
      const tx = tc.c * TILE_SZ + 16, ty = tc.r * TILE_SZ + 16;
      let near = null, nd = 120;
      for (const inv of nestActors.invaders) {
        if (inv.hp <= 0) continue;
        const d = Math.hypot(inv.x - tx, inv.y - ty);
        if (d < nd) { nd = d; near = inv; }
      }
      if (near) {
        sfx.acid();
        const tLv = tc.level || 1;
        const fortMul = state.hasTech('army_fortress') ? 1.35 : 1.0;
        const tDmg = Math.round((tLv >= 3 ? 52 : (tLv === 2 ? 36 : 22)) * fortMul);
        const shots = tLv >= 3 ? [-0.14, 0.14] : [0];
        const baseA = Math.atan2(near.y - ty, near.x - tx);
        for (const off of shots) {
          const a = baseA + off;
          nestActors.projectiles.push({
            team: 'ally', x: tx, y: ty,
            vx: Math.cos(a) * 220, vy: Math.sin(a) * 220,
            dmg: tDmg, ttl: 0.9, color: tLv >= 3 ? '#ffd257' : '#9eff85'
          });
        }
        spawnNestRing(tx, ty, tLv >= 3 ? 24 : 18, '#9eff85', 0.22);
      }
    }
  }

  for (const inv of nestActors.invaders) {
    if (inv.hp <= 0) continue;
    if (inv.flash > 0) inv.flash -= dt;
    if (inv.slow > 0) inv.slow -= dt;
    let tgt = { kind: 'queen', x: qx, y: qy };
    let bestD = Math.hypot(qx - inv.x, qy - inv.y);
    for (const d of nestActors.defenders) {
      if (d.hp <= 0) continue;
      const dist = Math.hypot(d.x - inv.x, d.y - inv.y);
      if (dist < 88 && dist < bestD) { bestD = dist; tgt = { kind: 'def', def: d, x: d.x, y: d.y }; }
    }
    for (const bc of buildingCells) {
      const bx = bc.c * TILE_SZ + 16, by = bc.r * TILE_SZ + 16;
      const dist = Math.hypot(bx - inv.x, by - inv.y);
      const aggroR = bc.type === 'barricade' ? 62 : 34;
      if (dist < aggroR && (bc.type === 'barricade' || dist < bestD)) {
        bestD = dist;
        tgt = { kind: 'bldg', r: bc.r, c: bc.c, bType: bc.type, bLv: bc.level, x: bx, y: by };
      }
    }
    const dx = tgt.x - inv.x, dy = tgt.y - inv.y;
    const dist = Math.hypot(dx, dy);
    inv.angle = Math.atan2(dx, -dy);
    const atkRange = inv.range || 22;
    const effSpd = inv.slow > 0 ? inv.spd * 0.65 : inv.spd;
    if (dist > atkRange) { inv.x += dx / dist * effSpd * dt; inv.y += dy / dist * effSpd * dt; }
    else {
      inv.cd -= dt;
      if (inv.cd <= 0) {
        inv.cd = inv.isRanged ? 1.35 : 0.96;
        if (inv.isRanged) {
          sfx.acid();
          nestActors.projectiles.push({
            team: 'enemy', x: inv.x, y: inv.y,
            vx: dx / (dist || 1) * 165, vy: dy / (dist || 1) * 165,
            dmg: inv.atk, ttl: 1.1, color: '#ffa85c'
          });
        } else if (tgt.kind === 'bldg') {
          const bRes = state.damageBuilding(tgt.r, tgt.c, inv.atk);
          sfx.hit();
          spawnNestFx(tgt.x, tgt.y, '#ff9e66', bRes && bRes.destroyed ? `💥摧毁!` : `-${inv.atk}`);
          if (tgt.bType === 'barricade') {
            const bLv = tgt.bLv || 1;
            const thorns = (bLv >= 3 ? 36 : (bLv === 2 ? 22 : 12)) + (state.hasRelic('spike_fort') ? 10 : 0);
            inv.hp -= thorns; inv.flash = 0.14; inv.slow = 1.6;
            spawnNestFx(inv.x, inv.y, '#ffd257', `尖刺-${thorns}!`);
            if (inv.hp <= 0) handleNestInvaderKilled(inv);
          }
          if (bRes && bRes.destroyed) {
            addNestShake(0.42);
            showToast(`💥 警告！入侵敌兵摧毁了【${bRes.name}】！快在窄廊建【尖刺粘土闸门 + 腐酸炮塔】封锁防线！`);
            refreshAllUI();
          }
        } else if (tgt.kind === 'queen') {
          state.queenHp = Math.max(0, state.queenHp - inv.atk);
          const stolen = Math.min(state.fungus, 2);
          state.fungus -= stolen;
          nestActors.queenFlash = 0.16;
          addNestShake(0.28);
          spawnNestFx(qx, qy - 12, '#ff7878', stolen > 0 ? `蚁后-${inv.atk} 抢粮-${stolen}!` : `蚁后 -${inv.atk}!`);
          if (state.queenHp <= 0) {
            showEndingModal('defeat');
            return;
          }
          if (!queenLowWarned && state.queenHp <= state.queenMaxHp * 0.3) {
            queenLowWarned = true;
            sfx.alarm();
            showToast('🚨 危急！蚁后血量低于 30%，快点击敌怪集火或投喂蚁后回血！');
          }
        } else { tgt.def.hp -= inv.atk; tgt.def.flash = 0.12; }
      }
    }
  }
  for (const p of nestActors.projectiles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.ttl -= dt;
    let hit = false;
    if (p.team === 'ally') {
      for (const inv of nestActors.invaders) {
        if (inv.hp > 0 && Math.hypot(inv.x - p.x, inv.y - p.y) < 16) {
          inv.hp -= p.dmg; inv.flash = 0.14; inv.slow = 1.2; hit = true;
          spawnNestFx(inv.x, inv.y, '#9eff85', `哨塔-${p.dmg}`);
          if (inv.hp <= 0) handleNestInvaderKilled(inv);
          break;
        }
      }
    } else {
      for (const d of nestActors.defenders) {
        if (d.hp > 0 && Math.hypot(d.x - p.x, d.y - p.y) < 15) {
          d.hp -= p.dmg; d.flash = 0.14; hit = true;
          spawnNestFx(d.x, d.y, '#9eff85'); break;
        }
      }
      if (!hit && Math.hypot(qx - p.x, qy - p.y) < 28) {
        state.queenHp = Math.max(0, state.queenHp - p.dmg);
        nestActors.queenFlash = 0.16; hit = true;
        spawnNestFx(qx, qy - 12, '#9eff85', `酸蚀 -${p.dmg}!`);
        if (state.queenHp <= 0) { showEndingModal('defeat'); return; }
      }
    }
    if (hit) p.ttl = 0;
  }
  nestActors.projectiles = nestActors.projectiles.filter(p => p.ttl > 0);

  for (const d of nestActors.defenders) {
    if (d.flash > 0) d.flash -= dt;
    if (d.pathCd > 0) d.pathCd -= dt;
    d.moving = false;
    const dr = Math.floor(d.y / TILE_SZ);
    const dc = Math.floor(d.x / TILE_SZ);
    if (peaceful) {
      if (d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + dt * 10);
      if (d.homeX != null && d.homeY != null) {
        const hdx = d.homeX - d.x, hdy = d.homeY - d.y;
        const hd = Math.hypot(hdx, hdy);
        if (hd > 4) {
          d.moving = true;
          if ((!d.path || d.path.length === 0) && hd > 36 && d.pathCd <= 0) {
            d.path = state.findPath(dr, dc, Math.floor(d.homeY / TILE_SZ), Math.floor(d.homeX / TILE_SZ), false);
            d.pathCd = 0.6;
          }
          if (d.path && d.path.length > 0) {
            stepAlongPath(d, d.spd * 0.95, dt);
          } else {
            d.angle = Math.atan2(hdx, -hdy);
            d.x += hdx / hd * d.spd * 0.9 * dt;
            d.y += hdy / hd * d.spd * 0.9 * dt;
          }
        } else {
          d.path = [];
          d.angle = 0;
        }
      }
      continue;
    }
    if (d.hp <= 0) continue;
    let best = null, bestD = 99999;
    for (const inv of nestActors.invaders) {
      if (inv.hp <= 0) continue;
      const dist = Math.hypot(inv.x - d.x, inv.y - d.y);
      if (dist < bestD) { bestD = dist; best = inv; }
    }
    if (best) {
      const dx = best.x - d.x, dy = best.y - d.y;
      const chaseBoost = bestD > 180 ? 1.5 : 1.0;
      if (bestD > 20) {
        d.moving = true;
        if (bestD > 34 && d.pathCd <= 0) {
          d.path = state.findPath(dr, dc, Math.floor(best.y / TILE_SZ), Math.floor(best.x / TILE_SZ), false);
          d.pathCd = 0.35;
        }
        if (bestD > 26 && d.path && d.path.length > 0) {
          stepAlongPath(d, d.spd * chaseBoost, dt);
        } else {
          d.angle = Math.atan2(dx, -dy);
          d.x += dx / bestD * d.spd * chaseBoost * dt; d.y += dy / bestD * d.spd * chaseBoost * dt;
        }
      } else {
        d.angle = Math.atan2(dx, -dy);
        d.cd -= dt;
        if (d.cd <= 0) {
          d.cd = 0.76;
          const dealt = best.isHeavy ? Math.max(1, Math.round(d.atk * 0.76)) : d.atk;
          best.hp -= dealt; best.flash = 0.12; sfx.hit();
          if (best.hp <= 0) handleNestInvaderKilled(best);
        }
      }
    }
  }
}

let lastT = performance.now(), clock = 0, uiAccum = 0, miniAccum = 0;

function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  const simDt = dt * gameSpeed;
  lastT = now; clock += dt; uiAccum += dt; miniAccum += dt;

  if (mode === 'nest') {
    updateCamera(dt);
    if (!paused) updateNest(simDt);
    const buildTarget = (popover && popover.kind === 'build') ? { r: popover.r, c: popover.c } : null;
    renderer.renderNest(state, nestActors, hoverCell, clock, buildTarget, buildTarget ? hoverBuildKey : null, nestCam);
    if (miniCanvas && miniAccum >= 0.10) {
      miniAccum = 0;
      _miniMeta = renderer.renderMinimap(miniCanvas, state, nestActors, nestCam, clock);
    }
    if (uiAccum >= 0.45) {
      uiAccum = 0;
      refreshTopBar();
      syncCamUI();
      if (popover && !paused) {
        const pCell = (Number.isFinite(popover.r) && Number.isFinite(popover.c)) ? state.peekCell(popover.r, popover.c) : null;
        if (popover.kind === 'constructing' && pCell && pCell.constructing) {
          const ct = pCell.constructing;
          const pct = Math.min(99, Math.round((ct.progress / Math.max(0.1, ct.duration)) * 100));
          const left = Math.max(0.1, ct.duration - ct.progress).toFixed(1);
          const ePct = document.getElementById('conPct'); if (ePct) ePct.textContent = `建造进度 ${pct}%`;
          const eLeft = document.getElementById('conLeft'); if (eLeft) eLeft.textContent = `⏱️ 剩余 ${left}s`;
          const eBar = document.getElementById('conBar'); if (eBar) eBar.style.width = `${pct}%`;
          const eW = document.getElementById('conWorker'); if (eW) eW.textContent = ct.workerOnSite ? '🐜 工蚁正在现场全力砌筑（全速 1.0x）' : '⏳ 工蚁正沿走廊赶往工地（暂缓速 0.45x 施工）';
        } else if (popover.kind === 'queen') {
          const eq = state.eggQueue || [];
          const qHead = eq[0];
          const qCard = document.getElementById('queenQueueCard');
          if (qHead && qCard) {
            const qPct = Math.min(99, Math.round((qHead.timer / Math.max(0.1, qHead.duration)) * 100));
            const qLeft = Math.max(0.1, qHead.duration - qHead.timer).toFixed(1);
            const eTxt = document.getElementById('qLayTxt'); if (eTxt) eTxt.textContent = `🥚 孕育中：${qHead.label} (${qPct}%)`;
            const eLeft = document.getElementById('qLayLeft'); if (eLeft) eLeft.textContent = `⏱️ ${qLeft}s · 队列 ${eq.length}/4`;
            const eBar = document.getElementById('qLayBar'); if (eBar) eBar.style.width = `${qPct}%`;
          } else if (!!qHead !== !!qCard) {
            openPopover('queen', popover.r, popover.c, { x: 320, y: 160 });
          }
        } else if (popover.kind === 'molt_pool') {
          const gCo = state.cocoons.find(co => co.role === 'general');
          const gCard = document.getElementById('genCocoonCard');
          if (gCo && gCard) {
            const pct = Math.min(99, Math.round((gCo.timer / Math.max(0.1, gCo.maxTimer)) * 100));
            const left = Math.max(0.1, gCo.maxTimer - gCo.timer).toFixed(1);
            const eTxt = document.getElementById('gCocTxt'); if (eTxt) eTxt.textContent = `👑 黄金王茧孕育中 (${pct}%)`;
            const eLeft = document.getElementById('gCocLeft'); if (eLeft) eLeft.textContent = `⏱️ 剩 ${left}s · 点此轻拍催孵`;
            const eBar = document.getElementById('gCocBar'); if (eBar) eBar.style.width = `${pct}%`;
          }
        } else if (pCell && pCell.upgrading && BUILDINGS[popover.kind]) {
          const up = pCell.upgrading;
          const pct = Math.min(99, Math.round((up.progress / Math.max(0.1, up.duration)) * 100));
          const left = Math.max(0.1, up.duration - up.progress).toFixed(1);
          const eTxt = document.getElementById('upTxt'); if (eTxt) eTxt.textContent = `🔨 正在扩建升阶 → Lv.${up.nextLv} (${pct}%)`;
          const eLeft = document.getElementById('upLeft'); if (eLeft) eLeft.textContent = `⏱️ 剩 ${left}s`;
          const eBar = document.getElementById('upBar'); if (eBar) eBar.style.width = `${pct}%`;
          const eW = document.getElementById('upWorker'); if (eW) eW.textContent = up.workerOnSite ? '🐜 工蚁全力扩建中 (1.0x)' : '⏳ 等待工蚁到场 (缓速 0.45x)';
        }
      }
    }
  } else if (mode === 'map') {
    if (!paused) {
      const wpRes = state.tickWorldPressure(simDt);
      if (wpRes.expeditionMsgs && wpRes.expeditionMsgs.length) {
        showToast(wpRes.expeditionMsgs[wpRes.expeditionMsgs.length - 1]);
        refreshMapInspector(); refreshTopBar();
      }
      if (wpRes.spotSpawned) {
        showToast(`✨ 地表刷新限时采集点【${wpRes.spotSpawned.icon}${wpRes.spotSpawned.name}】！点击菱形标派兵抢收！`);
        refreshMapInspector();
      }
      if (wpRes.siegeStarted) {
        selectedMapSpot = null;
        selectedMapNode = wpRes.siegeStarted.id;
        showToast(`🚨 战报！敌军大举反攻【${wpRes.siegeStarted.name}】！快点右侧按钮紧急回援！`);
        refreshMapInspector(); refreshTopBar();
      } else if (wpRes.nodeLost) {
        showToast(`💀 援军来迟！【${wpRes.nodeLost.name}】已沦陷断供！（可随时重新攻克）`);
        refreshMapInspector(); refreshTopBar();
      }
    }
    renderer.renderWorldMap(state, selectedMapNode, hoverMapNode, clock, selectedMapSpot);
    if (uiAccum >= 0.45) {
      uiAccum = 0;
      refreshTopBar();
      // 原地更新大沙盘围城/采集点倒计时，绝不反复重绘按钮吞掉点击！
      if (selectedMapSpot != null) {
        const sp = (state.surfaceSpots || []).find(s => s.uid === selectedMapSpot);
        if (!sp) { selectedMapSpot = null; refreshMapInspector(); }
        else {
          const exp = (state.activeExpeditions || []).find(e => e.spotUid === sp.uid);
          const elTtl = document.getElementById('mapSpotTtl');
          if (elTtl) elTtl.textContent = exp ? '🐜采集中' : `⏱️剩${Math.ceil(sp.ttl)}s`;
          const elExp = document.getElementById('mapExpLeft');
          if (exp && elExp) elExp.textContent = String(Math.ceil(exp.timer));
        }
      } else if (state.underAttackNode) {
        const elS = document.getElementById('mapSiegeLeft');
        if (elS) elS.textContent = String(Math.ceil(state.underAttackNode.timer));
      }
    }
  } else {
    let mx = joy.vx, my = joy.vy;
    const kx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0);
    const ky = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0);
    if (kx !== 0 || ky !== 0) { const kl = Math.hypot(kx, ky); mx = kx / kl; my = ky / kl; }
    if (!paused) battle.update(dt, { x: mx, y: my });
    refreshBattleBars();
    renderer.renderBattle(battle, joy);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
