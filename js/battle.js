// 《蚁后帝国》V3 沙盘战斗引擎：全面对接 12 节点庭院大沙盘 + 战前自由排阵 + 红圈预警斗将
import { sfx, WORLD_NODES } from './state.js';

export const DUEL_CENTER = { x: 320, y: 184 };
export const DUEL_RADIUS = 78;

function makeObstaclesForNode(node) {
  if (node.biome === 'stone') {
    return [
      { x: 205, y: 175, r: 16, spr: 'prop_rock_a' },
      { x: 435, y: 175, r: 16, spr: 'prop_rock_a' },
      { x: 120, y: 244, r: 13, spr: 'prop_rock_b' },
      { x: 520, y: 244, r: 13, spr: 'prop_rock_b' }
    ];
  }
  return [
    { x: 146, y: 134, r: 16, spr: 'prop_rock_a' },
    { x: 494, y: 134, r: 16, spr: 'prop_rock_a' },
    { x: 164, y: 250, r: 13, spr: 'prop_rock_b' },
    { x: 476, y: 250, r: 13, spr: 'prop_rock_b' }
  ];
}

export const SKILL_META = {
  royal: {
    dash:   { name: '盾甲冲撞', cd: 3.6, color: '#ffd257', key: 'J' },
    strike: { name: '断头巨颚', cd: 2.4, color: '#ff7878', key: 'K' },
    ult:    { name: '高压王酸炮', cd: 7.5, color: '#9eff85', key: 'L' }
  },
  mantis: {
    dash:   { name: '疾风瞬步', cd: 2.8, color: '#7ad0ff', key: 'J' },
    strike: { name: '双镰横扫', cd: 1.9, color: '#9eff85', key: 'K' },
    ult:    { name: '剧毒三连刺', cd: 6.2, color: '#dab8ff', key: 'L' }
  },
  venom_lord: {
    dash:   { name: '毒雾突进', cd: 3.1, color: '#c58cff', key: 'J' },
    strike: { name: '腐蚀新星', cd: 2.3, color: '#9eff85', key: 'K' },
    ult:    { name: '酸雨天降', cd: 6.8, color: '#c58cff', key: 'L' }
  }
};

function compactInPlace(arr, keepFn) {
  let w = 0;
  for (let i = 0, n = arr.length; i < n; i++) {
    const item = arr[i];
    if (keepFn(item)) arr[w++] = item;
  }
  arr.length = w;
}

export class BattleEngine {
  constructor(colonyState, onToast, onReturnNest) {
    this.state = colonyState;
    this.onToast = onToast;
    this.onReturnNest = onReturnNest;

    this.active = false;
    this.stage = WORLD_NODES[2];
    this.stageObstacles = [];
    this.phase = 'prep'; // 'prep' | 'duel' | 'melee' | 'ended'
    this.duelTimer = 25.0;
    this.enemyBroken = false;

    // Game-feel: Trauma^2 屏震 + Hit-Stop 顿帧 + 微缩放冲击 + 连斩状态
    this.trauma = 0;
    this.shakeT = 0;
    this.hitStop = 0;
    this.zoomPunch = 0;
    this.screenFlash = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.justReady = { dash: 0, strike: 0, ult: 0 };
    this.moveTarget = null; // 鼠标左键战场点击移动目标 { x, y, pulse }
    this.allyAliveCount = 0;
    this.enemyAliveCount = 0;

    this.buffFury = 0;
    this.buffShield = 0;
    this.buffFocus = 0;

    this.cd = { dash: 0, strike: 0, ult: 0 };
    this.playerGen = null;
    this.enemyGen = null;
    this.units = [];
    this.projectiles = [];
    this.pools = [];       // 腐蚀酸坑 { x, y, r, ttl, maxTtl, team, tick }
    this.slashes = [];     // 刀光/咬合弧线特效 { x, y, angle, r, color, ttl, maxTtl }
    this.rings = [];       // 冲击波扩散环 { x, y, r, maxR, color, ttl, maxTtl, lw }
    this.particles = [];   // 粒子喷溅 { x, y, vx, vy, color, size, ttl, maxTtl, streak }
    this.afterimages = []; // 冲刺/重斩残影 { tex, x, y, angle, color, alpha, ttl, maxTtl, sc }
    this.floats = [];
    this.telegraphs = [];  // 敌将/刀螂虫王地面红圈预警 { kind, x, y, r, angle, arc, timer, maxTimer, dmg, done }

    this.grassProps = [];
    this.dragUnit = null;
    this.animClock = 0;
    this.battleElapsed = 0;
    this.initialAllyCount = 0;
    this.resultWin = null;
    this.resultSummary = null;
    this._finishTimer = null;
  }

  cancelFinishTimer() {
    if (this._finishTimer) {
      clearTimeout(this._finishTimer);
      this._finishTimer = null;
    }
  }

  start(nodeId) {
    const activeGen = this.state.getActiveGeneral();
    if (!activeGen) {
      this.onToast('👑 尚未孕育蚂蚁将军！请先建【炼蜜坊】熬王浆 → 喂蚁后产【皇家金卵】 → 在【斗兽蜕皮池】亲手孵出主将！');
      return false;
    }
    if (activeGen.injured) {
      this.onToast(`主将【${activeGen.name}】重伤未愈！请点【斗兽蜕皮池】蜜露沐浴或切换其他健康将军！`);
      return false;
    }
    const st = WORLD_NODES[nodeId] || WORLD_NODES[2];
    if (!st || st.kind === 'home') return false;
    const availAllies = this.state.getAvailableSoldiers();
    if (!st.isBossOnly && availAllies.length === 0) {
      const inj = this.state.countInjured(), frg = this.state.countForaging();
      this.onToast(inj > 0
        ? `全部兵蚁负伤休养中(${inj}名)！请点【🛡️ 军粮花名册】蜜露急诊或待其康复`
        : (frg > 0 ? `兵蚁均已派出地表采集(${frg}名)！请等待采集队返巢` : '禁卫营暂无可战兵蚁！请先在地下温床孵兵'));
      return false;
    }

    this.cancelFinishTimer();
    this.stage = { ...st, obstacles: makeObstaclesForNode(st) };
    this.modifier = this.state.getNodeModifier(st.id);
    this.isDefense = !!(this.state.underAttackNode && this.state.underAttackNode.nodeId === st.id);
    this.scorchTimer = 5.5;
    this.active = true;
    this.phase = st.isBossOnly ? 'duel' : 'prep';
    this.duelTimer = 25.0;
    this.battleElapsed = 0;
    this.initialAllyCount = st.isBossOnly ? 0 : availAllies.length;
    this.deployedIds = new Set(st.isBossOnly ? [] : availAllies.map(s => s.id));
    this.enemyBroken = false;
    this.trauma = 0; this.hitStop = 0; this.zoomPunch = 0; this.screenFlash = null;
    this.combo = 0; this.comboTimer = 0; this.maxCombo = 0;
    this.justReady = { dash: 0, strike: 0, ult: 0 };
    this.moveTarget = null;
    this.buffFury = 0; this.buffShield = 0; this.buffFocus = 0;
    this.cd = { dash: 0, strike: 0, ult: 0 };
    this.units = []; this.projectiles = []; this.pools = [];
    this.slashes = []; this.rings = []; this.particles = []; this.afterimages = []; this.floats = []; this.telegraphs = [];
    this.dragUnit = null; this.resultWin = null; this.resultSummary = null;

    this.grassProps = [];
    for (let i = 0; i < 16; i++) {
      const gx = 48 + ((i * 83 + nodeId * 41) % 544);
      const gy = 56 + ((i * 59 + nodeId * 29) % 256);
      if (Math.hypot(gx - DUEL_CENTER.x, gy - DUEL_CENTER.y) > 85) {
        this.grassProps.push({ x: gx, y: gy, phase: i * 0.7 });
      }
    }

    const gs = this.state.getGeneralCombatStats(activeGen);
    const form = activeGen.form || 'royal';
    const isMantis = form === 'mantis';
    const starveMul = this.state.starving ? 0.78 : 1.0;
    const modAtkMul = this.modifier.id === 'scorch' ? 1.20 : 1.0;
    const modSpdMul = this.modifier.id === 'gale' ? 1.18 : 1.0;
    const facAtkMul = (this.state.faction === 'nomad' ? 1.14 : 1.0)
      * (this.state.faction === 'venom' ? (1 + Math.min(0.30, Math.floor((this.state.miasma || 0) / 10) * 0.03)) : 1.0);
    const maxHp = Math.round((gs.maxHp + Math.round(this.state.hArmor * 0.8)) * starveMul);
    this.playerGen = {
      genId: activeGen.id, genName: activeGen.name, rarity: activeGen.rarity, form,
      x: DUEL_CENTER.x, y: DUEL_CENTER.y + 46,
      hp: maxHp, maxHp, hpGhost: maxHp, ghostHold: 0, sx: 1, sy: 1,
      atk: Math.round((gs.atk + Math.round(this.state.hAcid * 0.15)) * starveMul * modAtkMul * facAtkMul),
      spd: Math.round(gs.spd * modSpdMul),
      crit: gs.crit + (this.modifier.id === 'bloodmoon' ? 0.18 : 0),
      dmgReduce: gs.dmgReduce,
      lifesteal: gs.lifesteal,
      cdMul: gs.cdMul,
      acidDmgMul: gs.acidDmgMul,
      bossBonus: gs.bossBonus,
      killHealPct: gs.killHealPct,
      regenPct: gs.regenPct,
      knockbackMul: gs.knockbackMul,
      armyAtkMul: gs.armyAtkMul,
      armyHpMul: gs.armyHpMul,
      armySpdMul: gs.armySpdMul,
      angle: 0, autoCd: 0.4, flash: 0, invuln: 0, moving: false,
      alive: true, baseTex: isMantis ? 'general_mantis' : 'general_royal'
    };
    if (this.state.hasTech('army_cap')) this.buffShield = 4.0;

    const eMul = this.state.getEnemyMultiplier();
    const defMul = (this.isDefense ? 1.08 : 1.0) * eMul;
    const egMaxHp = Math.round(st.enemyGenHp * defMul);
    this.enemyGen = {
      x: DUEL_CENTER.x, y: DUEL_CENTER.y - 46,
      hp: egMaxHp, maxHp: egMaxHp, hpGhost: egMaxHp, ghostHold: 0, sx: 1, sy: 1,
      atk: Math.round(st.enemyGenAtk * defMul * modAtkMul),
      spd: Math.round(st.enemyGenSpd * modSpdMul),
      angle: Math.PI, aiCd: 0.75, specCd: st.isBossOnly ? 1.5 : (st.id === 11 ? 1.8 : 1.7),
      stun: 0, flash: 0, moving: false, alive: true,
      isBoss: st.isBossOnly,
      isEmperor: st.id === 11,
      bossPhase: 1,
      baseTex: st.bossTex || (st.isBossOnly ? 'boss_mantis' : 'general_enemy')
    };

    const modHint = `【${this.modifier.icon}${this.modifier.name}】`;
    if (!st.isBossOnly) {
      this._spawnAlliesDefault();
      this._spawnEnemies(st);
      this.onToast(`${this.isDefense ? '🛡️【据点回援保卫战】' : '【战前排阵】'}${st.name} ${modHint} · 拖兵调位后点擂鼓开战！${this.state.starving ? '（⚠️ 缺粮虚弱 -22%）' : ''}`);
    } else {
      sfx.horn();
      this.onToast(`【${st.name}】${modHint} 躲红圈 + 自动撕咬 + J/K/L 斩杀虫王！`);
    }
    return true;
  }

  _spawnAlliesDefault() {
    this.units = this.units.filter(u => u.team !== 0);
    // 仅出动健康且未外派采集的兵蚁，并实装帝国法典、主将统帅光环与钢铁壁垒加成！
    const avail = this.state.getAvailableSoldiers();
    const pg = this.playerGen;
    const genArmyHpMul = (pg && pg.armyHpMul) || 1.0;
    const genArmyAtkMul = (pg && pg.armyAtkMul) || 1.0;
    const genArmySpdMul = (pg && pg.armySpdMul) || 1.0;
    const lawHpMul = (this.state.hasLaw('royal_feast') ? 1.12 : 1.0) * (this.state.hasLaw('strict_ration') ? 0.92 : 1.0) * genArmyHpMul;
    const facAtkMul = (this.state.faction === 'nomad' ? 1.14 : 1.0)
      * (this.state.faction === 'venom' ? (1 + Math.min(0.30, Math.floor((this.state.miasma || 0) / 10) * 0.03)) : 1.0)
      * (this.state.hasRelic('titan_mandible') ? 1.16 : 1.0) * genArmyAtkMul;
    const lawAtkMul = (this.state.hasLaw('royal_feast') ? 1.10 : 1.0) * facAtkMul;
    const lawCritAdd = this.state.hasLaw('gene_overclock') ? 0.10 : 0;
    const lawDrAdd = (this.state.hasLaw('iron_discipline') ? 0.08 : 0) + (this.state.hasTech('army_fortress') ? 0.12 : 0);
    const vampRelic = this.state.hasRelic('vamp_fang') ? 0.12 : 0;
    const goldShell = this.state.hasRelic('gold_shell');
    const thunderEye = this.state.hasRelic('thunder_eye');
    const makeUnit = (s, x, y, cdMax) => {
      const vr = s.vetRank || 0;
      const vetMul = vr >= 2 ? 1.28 : (vr === 1 ? 1.12 : 1.0);
      const vetCrit = vr >= 2 ? 0.10 : 0;
      const mhp = Math.max(12, Math.round(s.maxHp * lawHpMul * vetMul));
      return {
        team: 0, soldierId: s.id, role: s.role, tier: s.tier, trait: s.trait, vetRank: vr,
        x: s.slotX != null ? s.slotX : x,
        y: s.slotY != null ? s.slotY : y,
        hp: mhp, maxHp: mhp, hpGhost: mhp, ghostHold: 0, sx: 1, sy: 1,
        atk: Math.round(s.atk * lawAtkMul * vetMul), spd: Math.round(s.spd * genArmySpdMul), range: s.range,
        lifesteal: (s.lifesteal || 0) + vampRelic,
        crit: (s.crit || 0.06) + lawCritAdd + vetCrit + (thunderEye && s.role === 'assassin' ? 0.18 : 0),
        damageReduce: (s.damageReduce || 0) + lawDrAdd + (goldShell && s.role === 'shield' ? 0.12 : 0),
        thorns: (goldShell && s.role === 'shield') ? 8 : 0,
        backlineBonus: s.backlineBonus || 0,
        kx: 0, ky: 0,
        angle: 0, cd: Math.random() * cdMax, flash: 0, moving: false,
        baseTex: 'ant_' + s.role
      };
    };

    const shields = avail.filter(s => s.role === 'shield');
    const acids = avail.filter(s => s.role === 'acid');
    const assassins = avail.filter(s => s.role === 'assassin');

    const placeRow = (list, yBase, spread = 30) => {
      const n = list.length;
      list.forEach((s, i) => {
        const defaultX = 320 + (i - (n - 1) / 2) * spread;
        const clampedX = Math.max(125, Math.min(445, defaultX));
        this.units.push(makeUnit(s, clampedX, yBase, 0.5));
      });
    };

    placeRow(shields, 264, 28);
    placeRow(acids, 294, 30);
    assassins.forEach((s, i) => {
      const leftSide = (i % 2 === 0);
      const rank = Math.floor(i / 2);
      const dx = leftSide ? (108 + rank * 22) : (532 - rank * 22);
      const dy = 258 + rank * 18;
      this.units.push(makeUnit(s, dx, dy, 0.4));
    });
  }

  applyFormationPreset(preset) {
    if (this.phase !== 'prep') return;
    const allies = this.units.filter(u => u.team === 0);
    const shields = allies.filter(u => u.role === 'shield');
    const acids = allies.filter(u => u.role === 'acid');
    const assassins = allies.filter(u => u.role === 'assassin');

    if (preset === 'standard') {
      shields.forEach((u, i) => { u.x = 320 + (i - (shields.length - 1) / 2) * 28; u.y = 264; });
      acids.forEach((u, i) => { u.x = 320 + (i - (acids.length - 1) / 2) * 30; u.y = 294; });
      assassins.forEach((u, i) => {
        const left = i % 2 === 0;
        u.x = left ? 142 + Math.floor(i / 2) * 20 : 486 - Math.floor(i / 2) * 20;
        u.y = 248 + Math.floor(i / 2) * 18;
      });
      this.onToast('已切换【标准盾墙阵】：重盾顶前、酸蚁居后、刺客分居两翼');
    } else if (preset === 'wedge') {
      shields.forEach((u, i) => {
        const off = i - (shields.length - 1) / 2;
        u.x = 320 + off * 26;
        u.y = 256 + Math.abs(off) * 9;
      });
      assassins.forEach((u, i) => {
        const off = i - (assassins.length - 1) / 2;
        u.x = 320 + off * 34;
        u.y = 278;
      });
      acids.forEach((u, i) => { u.x = 320 + (i - (acids.length - 1) / 2) * 28; u.y = 298; });
      this.onToast('已切换【锥形锋矢突击阵】：集中突破敌军中路！');
    }
    this._saveFormationToRoster();
    sfx.pop();
  }

  _saveFormationToRoster() {
    for (const u of this.units) {
      if (u.team === 0) {
        const s = this.state.roster.find(r => r.id === u.soldierId);
        if (s) { s.slotX = u.x; s.slotY = u.y; }
      }
    }
  }

  beginCombatFromPrep() {
    if (this.phase !== 'prep') return;
    this._saveFormationToRoster();
    this.phase = 'duel';
    sfx.horn();
    this.addTrauma(0.35);
    this.onToast('【阵前斗将 25秒】将军靠近自动撕咬普攻，躲开红圈蓄力招，J/K/L 斩杀敌将可令敌军破胆！');
  }

  _spawnEnemies(st) {
    const scale = (st.enemyScale || 1) * (this.isDefense ? 1.06 : 1.0) * this.state.getEnemyMultiplier();
    const extraEscorts = this.modifier.id === 'convoy' ? 2 : 0;
    const totalMelee = st.meleeCount + extraEscorts;
    for (let i = 0; i < totalMelee; i++) {
      const col = i % 9, row = Math.floor(i / 9);
      const isEscort = i >= st.meleeCount;
      const isHeavy = isEscort || (i % 3 === 0);
      const isFast = !isHeavy && (i % 4 === 1);
      const hp = Math.round((isHeavy ? 106 : isFast ? 72 : 84) * scale);
      const atk = Math.round((isFast ? 15 : isHeavy ? 13 : 13) * scale);
      const spd = isFast ? 74 : (isHeavy ? 50 : 60);
      this.units.push({
        team: 1, role: 'soldier', enemyType: isHeavy ? 'heavy' : (isFast ? 'fast' : 'std'),
        x: 204 + col * 29, y: 84 + row * 24,
        hp, maxHp: hp, hpGhost: hp, ghostHold: 0, sx: 1, sy: 1, atk, spd, range: 22,
        damageReduce: isHeavy ? 0.14 : 0,
        crit: isFast ? 0.14 : 0.05,
        kx: 0, ky: 0,
        angle: Math.PI, cd: Math.random() * 0.65, flash: 0, moving: false,
        baseTex: 'ant_enemy_soldier'
      });
    }
    for (let i = 0; i < st.rangedCount; i++) {
      const hp = Math.round(62 * scale);
      this.units.push({
        team: 1, role: 'acid', enemyType: 'acid',
        x: 320 + (i - (st.rangedCount - 1) / 2) * 44, y: 56,
        hp, maxHp: hp, hpGhost: hp, ghostHold: 0, sx: 1, sy: 1, atk: Math.round(16 * scale), spd: 54, range: 98,
        damageReduce: 0, crit: 0.06,
        kx: 0, ky: 0,
        angle: Math.PI, cd: Math.random() * 0.7, flash: 0, moving: false,
        baseTex: 'ant_enemy_acid'
      });
    }
  }

  // 战前排阵鼠标/手指拖拽交互
  onPrepPointerDown(x, y) {
    if (this.phase !== 'prep') return false;
    let best = null, bestD = 20;
    for (const u of this.units) {
      if (u.team !== 0) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestD) { bestD = d; best = u; }
    }
    if (best) { this.dragUnit = best; return true; }
    return false;
  }

  onPrepPointerMove(x, y) {
    if (!this.dragUnit || this.phase !== 'prep') return;
    this.dragUnit.x = Math.max(84, Math.min(556, x));
    this.dragUnit.y = Math.max(238, Math.min(302, y));
  }

  onPrepPointerUp() {
    if (this.dragUnit) {
      this._saveFormationToRoster();
      this.dragUnit = null;
      sfx.pop();
    }
  }

  triggerMeleeEarly() {
    if (this.phase === 'prep') {
      this._saveFormationToRoster();
      this.phase = 'melee';
      sfx.horn();
      this.onToast('全军跳过斗将直接发起总攻！');
    } else if (this.phase === 'duel' && !this.stage.isBossOnly) {
      this.phase = 'melee';
      sfx.horn();
      this.onToast('吹响救驾号角！全军解除战圈一拥而上！');
    }
  }

  usePotion(kind) {
    if (!this.active || this.phase === 'ended') return;
    if ((this.state.potions[kind] || 0) < 1) {
      this.onToast('该信息素药水已耗尽！回巢后可在【御膳炼蜜坊】萃取');
      return;
    }
    this.state.potions[kind]--;
    sfx.acid();
    if (kind === 'focus') {
      this.buffFocus = 8.5;
      this.addFloat(320, 150, '🔴 集火红雾！敌军易伤 +30%', '#ff7878');
    } else if (kind === 'shield') {
      const healMul = this.modifier && this.modifier.id === 'moss' ? 1.3 : 1.0;
      this.buffShield = 8.5;
      if (this.playerGen.alive) this.playerGen.hp = Math.min(this.playerGen.maxHp, this.playerGen.hp + Math.round(75 * healMul));
      for (const u of this.units) if (u.team === 0 && u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + Math.round(30 * healMul));
      this.addFloat(this.playerGen.x, this.playerGen.y - 22, '🟡 铁壁金雾！全军回血减伤', '#ffd257');
    } else if (kind === 'fury') {
      this.buffFury = 8.5;
      this.addFloat(this.playerGen.x, this.playerGen.y - 22, '🟣 狂化紫雾！全军移速攻速暴走', '#dab8ff');
    }
  }

  addTrauma(v) { this.trauma = Math.min(1.0, this.trauma + v); }
  addZoomPunch(v) { this.zoomPunch = Math.min(0.045, Math.max(this.zoomPunch, v)); }
  addScreenFlash(color, alpha = 0.24, dur = 0.16) {
    this.screenFlash = { color, alpha, ttl: dur, maxTtl: dur };
  }
  setMoveTarget(x, y) {
    if (!this.active || this.phase === 'prep' || this.phase === 'ended') return;
    const p = this._clampPos(x, y);
    this.moveTarget = { x: p.x, y: p.y, ttl: 0.45 };
    this.spawnRing(p.x, p.y, 16, '#7ad0ff', 0.24, 1.8);
  }
  _bumpCombo(x, y) {
    this.combo++;
    this.comboTimer = 4.6;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.combo >= 3 && (this.combo === 3 || this.combo === 5 || this.combo === 8 || this.combo % 5 === 0)) {
      const title = this.combo >= 10 ? `👑 ${this.combo}连无双!` : this.combo >= 5 ? `🔥 ${this.combo}连破军!` : `⚡ ${this.combo}连斩!`;
      this.addFloat(x, y - 24, title, '#ffd257', 1.35);
      sfx.combo(this.combo);
      this.addZoomPunch(0.022);
    }
  }
  _stepUnitJuice(u, dt) {
    if (!u) return;
    if (u.hpGhost == null) u.hpGhost = u.hp;
    if (u.hpGhost > u.hp) {
      if (u.ghostHold > 0) u.ghostHold -= dt;
      else u.hpGhost = Math.max(u.hp, u.hpGhost - u.maxHp * 0.72 * dt);
    } else {
      u.hpGhost = u.hp;
    }
    const k = Math.min(1, dt * 16);
    u.sx = (u.sx ?? 1) + (1 - (u.sx ?? 1)) * k;
    u.sy = (u.sy ?? 1) + (1 - (u.sy ?? 1)) * k;
  }
  addFloat(x, y, txt, color, scale = 1.0) {
    if (this.floats.length >= 42) this.floats.shift();
    this.floats.push({ x, y, txt, color, scale, ttl: 1.15, maxTtl: 1.15 });
  }
  spawnRing(x, y, maxR, color, dur = 0.28, lw = 2.5) {
    if (this.rings.length >= 28) this.rings.shift();
    this.rings.push({ x, y, r: 6, maxR, color, ttl: dur, maxTtl: dur, lw });
  }

  spawnParticles(x, y, color, count = 7, spd = 70, streak = false) {
    const cap = 160;
    const n = Math.min(count, Math.max(2, cap - this.particles.length));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = spd * (0.4 + Math.random() * 0.85);
      const ttl = 0.22 + Math.random() * 0.24;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, size: 2 + Math.random() * 2, ttl, maxTtl: ttl, streak });
    }
  }

  castSkill(sk) {
    if (!this.active || this.phase === 'prep' || this.phase === 'ended' || !this.playerGen || !this.playerGen.alive) return;
    const form = this.playerGen.form || 'royal';
    const meta = (SKILL_META[form] || SKILL_META.royal)[sk];
    if (!meta || this.cd[sk] > 0) return;
    this.cd[sk] = meta.cd * (this.playerGen.cdMul || 1.0);

    const p = this.playerGen;
    let dx = Math.sin(p.angle), dy = -Math.cos(p.angle);
    if (this.enemyGen.alive && (this.phase === 'duel' || this.stage.isBossOnly)) {
      const ex = this.enemyGen.x - p.x, ey = this.enemyGen.y - p.y;
      const el = Math.hypot(ex, ey);
      if (el > 1) { dx = ex / el; dy = ey / el; p.angle = Math.atan2(dx, -dy); }
    }

    if (sk === 'dash') {
      const dist = form === 'mantis' ? 62 : (form === 'venom_lord' ? 54 : 48);
      if (form === 'mantis') p.invuln = 0.45; // 刀螂瞬步无敌帧躲红圈！
      else if (form === 'venom_lord') p.invuln = 0.30;
      const ox = p.x, oy = p.y;
      const np = this._clampPos(p.x + dx * dist, p.y + dy * dist);
      for (let i = 0; i < 4; i++) {
        const t = i / 4;
        this.afterimages.push({
          tex: `${p.baseTex}_f0`, x: ox + (np.x - ox) * t, y: oy + (np.y - oy) * t,
          angle: p.angle, color: meta.color, ttl: 0.22 + i * 0.03, maxTtl: 0.28, sc: 1.0
        });
      }
      if (form === 'venom_lord') {
        const poolR = Math.round((this.state.hasTech('army_acid') ? 34 : 28) * (this.state.hasRelic('hot_acid') ? 1.3 : 1));
        this.pools.push({ x: ox, y: oy, r: poolR, ttl: 4.5, maxTtl: 4.5, team: 0, tick: 0.2 });
      }
      this.spawnParticles(p.x, p.y, meta.color, 10, 75, true);
      p.x = np.x; p.y = np.y;
      p.sx = 0.76; p.sy = 1.32;
      this.moveTarget = null;
      this.addTrauma(0.36);
      this.addZoomPunch(0.02);
      this.spawnRing(p.x, p.y, 46, meta.color, 0.28, 3);
      sfx.dash();
      this._hitEnemiesCircle(p.x, p.y, 38, Math.round(p.atk * (form === 'mantis' ? 0.9 : 1.1)), form === 'royal');
      this.addFloat(p.x, p.y - 20, meta.name + '!', meta.color, 1.15);
    } else if (sk === 'strike') {
      const isVenom = form === 'venom_lord';
      const rad = isVenom ? 56 : (form === 'mantis' ? 48 : 38);
      const dmg = Math.round(p.atk * (isVenom ? 1.38 : (form === 'mantis' ? 1.55 : 1.45)));
      const hx = isVenom ? p.x : (p.x + dx * 22);
      const hy = isVenom ? p.y : (p.y + dy * 22);
      p.sx = 1.28; p.sy = 0.80;
      this.afterimages.push({ tex: `${p.baseTex}_f1`, x: p.x, y: p.y, angle: p.angle, color: meta.color, ttl: 0.18, maxTtl: 0.18, sc: 1.08 });
      if (!isVenom) this.slashes.push({ x: p.x, y: p.y, angle: p.angle, r: rad, color: meta.color, ttl: 0.24, maxTtl: 0.24 });
      this.spawnRing(hx, hy, rad, meta.color, 0.28, 3.0);
      this.spawnParticles(hx, hy, meta.color, 12, 95, true);
      if (isVenom) {
        const poolR = Math.round(34 * (this.state.hasRelic('hot_acid') ? 1.3 : 1));
        this.pools.push({ x: hx, y: hy, r: poolR, ttl: 4.8, maxTtl: 4.8, team: 0, tick: 0.2 });
      }
      this.addTrauma(0.34);
      this.addZoomPunch(0.024);
      sfx.crit();
      this._hitEnemiesCircle(hx, hy, rad, dmg, false);
    } else if (sk === 'ult') {
      p.sx = 1.26; p.sy = 0.78;
      this.addTrauma(0.5);
      this.addZoomPunch(0.026);
      this.addScreenFlash(meta.color, 0.15, 0.14);
      sfx.acid();
      const shots = form === 'venom_lord' ? [-0.30, 0, 0.30] : (form === 'mantis' ? [-0.22, 0, 0.22] : [0]);
      const baseAng = Math.atan2(dy, dx);
      for (const off of shots) {
        const a = baseAng + off;
        this.projectiles.push({
          team: 0, x: p.x + Math.cos(a) * 16, y: p.y + Math.sin(a) * 16,
          vx: Math.cos(a) * 240, vy: Math.sin(a) * 240,
          dmg: Math.round(p.atk * (form === 'venom_lord' ? 1.12 : (form === 'mantis' ? 0.95 : 1.9))),
          r: 22, ttl: 1.5, leavesPool: form === 'royal' || form === 'venom_lord', color: meta.color
        });
      }
      this.addFloat(p.x, p.y - 22, meta.name + '!', meta.color, 1.2);
    }
  }

  _hitEnemiesCircle(cx, cy, rad, baseDmg, applyStun) {
    const breakBonus = this.state.hasTech('hero_terror') ? 0.40 : 0.25;
    let mult = (this.buffFocus > 0 ? 1.3 : 1.0) + (this.enemyBroken ? breakBonus : 0);
    const pg = this.playerGen;
    const isCrit = !!(pg && Math.random() < (pg.crit || 0.08));
    if (isCrit) mult *= 1.55;
    const dmg = Math.round(baseDmg * mult);
    const kbMag = 140 * ((pg && pg.knockbackMul) || 1.0);
    let hitAny = false;
    let totalDealt = 0;

    if (this.enemyGen.alive && Math.hypot(this.enemyGen.x - cx, this.enemyGen.y - cy) <= rad + (this.enemyGen.isBoss ? 22 : 14)) {
      const bossDmg = Math.round(dmg * (1 + ((pg && pg.bossBonus) || 0)));
      this._damageEnemyGen(bossDmg, applyStun);
      if (isCrit) this.addFloat(this.enemyGen.x, this.enemyGen.y - 30, '💥暴击!', '#ffd257', 1.15);
      hitAny = true;
      totalDealt += bossDmg;
    }
    if (this.phase === 'melee') {
      for (const u of this.units) {
        if (u.team === 1 && u.hp > 0 && Math.hypot(u.x - cx, u.y - cy) <= rad) {
          const kx = u.x - cx, ky = u.y - cy, kl = Math.hypot(kx, ky) || 1;
          this._damageUnit(u, dmg, kx / kl * kbMag, ky / kl * kbMag, isCrit);
          hitAny = true;
          totalDealt += dmg;
        }
      }
    }
    if (hitAny) {
      this.hitStop = Math.max(this.hitStop, 0.035);
      if (pg && pg.alive && pg.lifesteal > 0) {
        const heal = Math.max(1, Math.round(Math.min(dmg * 1.4, totalDealt) * pg.lifesteal));
        pg.hp = Math.min(pg.maxHp, pg.hp + heal);
      }
    }
  }

  _damageEnemyGen(dmg, applyStun = false) {
    const eg = this.enemyGen;
    if (!eg.alive) return;
    eg.hp -= dmg;
    eg.flash = 0.14;
    eg.ghostHold = 0.24;
    eg.sx = 1.18; eg.sy = 0.84;
    if (applyStun) eg.stun = Math.max(eg.stun, eg.isEmperor && eg.bossPhase >= 3 ? 0.35 : 0.50);
    this.spawnParticles(eg.x, eg.y, '#ff7878', 7, 92, true);
    this.addFloat(eg.x + (Math.random() - 0.5) * 16, eg.y - 20, `-${dmg}`, '#ffd257', dmg >= 45 ? 1.18 : 1.0);
    if (eg.hp <= 0) { this._onEnemyGenSlain(); return; }

    // 11 号终局皇庭 Boss【红火蚁帝皇卫帅】三阶段狂暴机制！
    if (eg.isEmperor) {
      if (eg.bossPhase === 1 && eg.hp <= eg.maxHp * 0.66) {
        eg.bossPhase = 2;
        eg.stun = 0;
        this.hitStop = 0.08;
        this.addTrauma(0.72);
        sfx.horn();
        if (this.phase === 'duel') this.phase = 'melee';
        this.spawnParticles(eg.x, eg.y, '#ff7878', 22, 130);
        this.spawnRing(eg.x, eg.y, 92, '#ff7878', 0.45, 4);
        // 召唤 3 名皇庭禁卫援军
        const guardOffsets = [[-46, 10], [46, 10], [0, -34]];
        guardOffsets.forEach(([ox, oy], idx) => {
          const pos = this._resolveObstacles(eg.x + ox, eg.y + oy, 10);
          const isAcid = idx === 2;
          const gHp = isAcid ? 76 : 112;
          this.units.push({
            team: 1, role: isAcid ? 'acid' : 'soldier',
            x: pos.x, y: pos.y, hp: gHp, maxHp: gHp,
            atk: isAcid ? 18 : 16, spd: 60, range: isAcid ? 96 : 22,
            angle: Math.PI, cd: 0.4, flash: 0.18, moving: false,
            baseTex: isAcid ? 'ant_enemy_acid' : 'ant_enemy_soldier'
          });
        });
        this.addFloat(eg.x, eg.y - 34, '🔥 二阶段：皇庭禁卫集结！', '#ffd257');
        this.onToast('🔥 帝皇卫帅进入【二阶段】！召唤 3 名皇庭援军并解锁【三连爆炎红圈】！');
      } else if (eg.bossPhase < 3 && eg.hp <= eg.maxHp * 0.33) {
        eg.bossPhase = 3;
        eg.stun = 0;
        eg.atk = Math.round(eg.atk * 1.22);
        eg.spd = Math.round(eg.spd * 1.18);
        this.hitStop = 0.09;
        this.addTrauma(0.88);
        sfx.alarm();
        this.spawnParticles(eg.x, eg.y, '#ffd257', 26, 150);
        this.spawnRing(eg.x, eg.y, 110, '#ffd257', 0.5, 4.5);
        this.addFloat(eg.x, eg.y - 36, '👑 终阶段：红火皇威全开！', '#ff7878');
        this.onToast('👑 帝皇卫帅进入【终阶段狂暴】！攻速暴涨并释放【皇庭火震 & 交叉双斩】！');
      }
    }
  }

  _damageUnit(u, rawDmg, kbX = 0, kbY = 0, isCrit = false) {
    const mossDR = this.modifier && this.modifier.id === 'moss' ? 0.12 : 0;
    const totalDR = Math.min(0.55, (u.damageReduce || 0) + mossDR);
    const dmg = totalDR > 0 ? Math.max(1, Math.round(rawDmg * (1 - totalDR))) : rawDmg;
    u.hp -= dmg;
    u.flash = 0.13;
    u.ghostHold = 0.22;
    u.sx = 1.22; u.sy = 0.80;
    if (kbX || kbY) {
      u.kx = (u.kx || 0) + kbX;
      u.ky = (u.ky || 0) + kbY;
    }
    this.spawnParticles(u.x, u.y, isCrit ? '#ffd257' : (u.team === 1 ? '#ff7878' : '#ffd257'), isCrit ? 9 : 4, isCrit ? 105 : 65, isCrit);
    if (isCrit) {
      this.addFloat(u.x, u.y - 16, `💥-${dmg}`, '#ffd257', 1.22);
      this.spawnRing(u.x, u.y, 22, '#ffd257', 0.2, 2.2);
      this.addZoomPunch(0.014);
    }
    if (u.hp <= 0) {
      this.spawnParticles(u.x, u.y, u.team === 1 ? '#d43545' : '#7486b0', 11, 95, true);
      if (u.team === 1) this._bumpCombo(u.x, u.y);
    }
  }

  _onEnemyGenSlain() {
    this.enemyGen.alive = false;
    this.enemyGen.hp = 0;
    this.telegraphs = [];
    this.hitStop = 0.085;
    this.addTrauma(0.85);
    this.addZoomPunch(0.04);
    this.addScreenFlash('#ffd257', 0.26, 0.22);
    sfx.horn();
    this._bumpCombo(this.enemyGen.x, this.enemyGen.y);
    this.spawnParticles(this.enemyGen.x, this.enemyGen.y, '#ffd257', 24, 140, true);
    this.spawnRing(this.enemyGen.x, this.enemyGen.y, 96, '#ffd257', 0.45, 4);
    const ag = this.state.getActiveGeneral();
    if (ag) ag.kills = (ag.kills || 0) + 1;
    if (this.playerGen && this.playerGen.alive && this.playerGen.killHealPct > 0) {
      const heal = Math.round(this.playerGen.maxHp * this.playerGen.killHealPct);
      this.playerGen.hp = Math.min(this.playerGen.maxHp, this.playerGen.hp + heal);
      this.addFloat(this.playerGen.x, this.playerGen.y - 26, `💀 斩首回春 +${heal}!`, '#9eff85', 1.15);
    }

    if (this.stage.isBossOnly) {
      this._finish(true);
      return;
    }
    if (this.phase === 'duel') {
      this.enemyBroken = true;
      this.phase = 'melee';
      if (this.state.hasTech('hero_terror')) this.buffFury = Math.max(this.buffFury, 6.0);
      this.addFloat(320, 168, this.state.hasTech('hero_terror') ? '🔥 破胆威压！敌护甲-40% 全军狂暴！' : '⚔️ 斩杀敌将！敌军破胆（护甲-25%）全军掩杀！', '#ffd257');
      this.onToast('阵前斩将大捷！敌军士气崩盘，精锐军团全面掩杀！');
    }
  }

  update(dt, inputVec) {
    if (!this.active) return;
    this.animClock += dt;
    this.shakeT += dt * 32;
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - dt * 1.6);
    if (this.zoomPunch > 0) this.zoomPunch = Math.max(0, this.zoomPunch - dt * 0.16);
    if (this.screenFlash) {
      this.screenFlash.ttl -= dt;
      if (this.screenFlash.ttl <= 0) this.screenFlash = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Hit-stop 顿帧（打击高光短暂停滞物理，不卡UI）
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      return;
    }

    // 零 GC 原地压缩特效数组（杜绝每帧 filter 分配新数组！）
    for (let i = 0; i < this.slashes.length; i++) this.slashes[i].ttl -= dt;
    compactInPlace(this.slashes, s => s.ttl > 0);
    for (let i = 0; i < this.rings.length; i++) {
      const rg = this.rings[i]; rg.ttl -= dt; rg.r = rg.maxR * (1 - rg.ttl / rg.maxTtl);
    }
    compactInPlace(this.rings, rg => rg.ttl > 0);
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.92; pt.vy *= 0.92; pt.ttl -= dt;
    }
    compactInPlace(this.particles, pt => pt.ttl > 0);
    for (let i = 0; i < this.afterimages.length; i++) this.afterimages[i].ttl -= dt;
    compactInPlace(this.afterimages, a => a.ttl > 0);
    for (let i = 0; i < this.floats.length; i++) {
      const f = this.floats[i]; f.y -= 26 * dt; f.ttl -= dt;
    }
    compactInPlace(this.floats, f => f.ttl > 0);

    this._stepUnitJuice(this.playerGen, dt);
    this._stepUnitJuice(this.enemyGen, dt);

    if (this.phase === 'prep' || this.phase === 'ended') return;
    this.battleElapsed += dt;

    for (const k of ['dash', 'strike', 'ult']) {
      const prev = this.cd[k];
      this.cd[k] = Math.max(0, prev - dt);
      if (prev > 0.05 && this.cd[k] === 0) {
        this.justReady[k] = 0.55;
        sfx.skillReady();
      } else if (this.justReady[k] > 0) {
        this.justReady[k] = Math.max(0, this.justReady[k] - dt);
      }
    }
    this.buffFury = Math.max(0, this.buffFury - dt);
    this.buffShield = Math.max(0, this.buffShield - dt);
    this.buffFocus = Math.max(0, this.buffFocus - dt);

    // 🔥【炽热焦土】战场词条：每 5.5 秒在战区随机落下烈焰红圈（敌我均需走位规避！）
    if (this.modifier && this.modifier.id === 'scorch') {
      this.scorchTimer -= dt;
      if (this.scorchTimer <= 0) {
        this.scorchTimer = 5.5;
        const fx = this.phase === 'duel' ? DUEL_CENTER.x + (Math.random() - 0.5) * 90 : 120 + Math.random() * 400;
        const fy = this.phase === 'duel' ? DUEL_CENTER.y + (Math.random() - 0.5) * 90 : 100 + Math.random() * 170;
        this.telegraphs.push({
          kind: 'scorch_meteor', x: fx, y: fy, r: 36, angle: 0, arc: 0,
          timer: 0, maxTimer: 1.25, dmg: 32
        });
        this.addFloat(fx, fy - 24, '🔥 焦土炎爆!', '#ff7878');
      }
    }

    // 1. 玩家将军蚁移动、实时转向 + 自动近战撕咬普攻！
    const pg = this.playerGen;
    if (pg.alive) {
      if (pg.flash > 0) pg.flash -= dt;
      if (pg.invuln > 0) pg.invuln -= dt;
      if (pg.regenPct > 0 && pg.hp < pg.maxHp) {
        pg.hp = Math.min(pg.maxHp, pg.hp + pg.maxHp * pg.regenPct * dt);
      }
      pg.moving = false;
      let moveX = inputVec.x, moveY = inputVec.y;
      if (Math.hypot(moveX, moveY) > 0.06) {
        this.moveTarget = null;
      } else if (this.moveTarget) {
        const tdx = this.moveTarget.x - pg.x, tdy = this.moveTarget.y - pg.y;
        const td = Math.hypot(tdx, tdy);
        if (td > 6) { moveX = tdx / td; moveY = tdy / td; }
        else this.moveTarget = null;
      }
      if (Math.hypot(moveX, moveY) > 0.06) {
        pg.moving = true;
        pg.angle = Math.atan2(moveX, -moveY);
        const mult = this.buffFury > 0 ? 1.35 : 1.0;
        const np = this._clampPos(pg.x + moveX * pg.spd * mult * dt, pg.y + moveY * pg.spd * mult * dt);
        pg.x = np.x; pg.y = np.y;
      }
      // 自动普攻（毒王形态中距吐毒球，刀螂高速双镰，皇家巨颚重咬！带暴击/吸血/斩首加成）
      pg.autoCd -= dt * (this.buffFury > 0 ? 1.35 : 1.0);
      if (pg.autoCd <= 0) {
        const tgt = this._nearestEnemyForGeneral(pg.x, pg.y);
        const reach = pg.form === 'venom_lord' ? 105 : (tgt && tgt.isGen && this.enemyGen.isBoss ? 52 : 38);
        if (tgt && tgt.dist <= reach) {
          pg.autoCd = pg.form === 'mantis' ? 0.55 : (pg.form === 'venom_lord' ? 0.78 : 0.72);
          pg.angle = Math.atan2(tgt.x - pg.x, -(tgt.y - pg.y));
          pg.sx = 1.18; pg.sy = 0.85;
          const isCrit = Math.random() < (pg.crit || 0.08);
          let dmg = Math.round(pg.atk * 0.76 * (this.buffFocus > 0 ? 1.3 : 1) * (isCrit ? 1.55 : 1.0));
          if (pg.form === 'venom_lord' && tgt.dist > 40) {
            const ang = Math.atan2(tgt.y - pg.y, tgt.x - pg.x);
            this.projectiles.push({
              team: 0, x: pg.x + Math.cos(ang) * 14, y: pg.y + Math.sin(ang) * 14,
              vx: Math.cos(ang) * 215, vy: Math.sin(ang) * 215,
              dmg: tgt.isGen ? Math.round(dmg * (1 + (pg.bossBonus || 0))) : dmg,
              r: 14, ttl: 0.9, leavesPool: false, color: '#c58cff'
            });
            sfx.acid();
          } else {
            this.slashes.push({ x: pg.x, y: pg.y, angle: pg.angle, r: 28, color: isCrit ? '#ffd257' : '#fff1a8', ttl: 0.14, maxTtl: 0.14 });
            sfx.hit(this.combo);
            if (tgt.isGen) {
              const bd = Math.round(dmg * (1 + (pg.bossBonus || 0)));
              this._damageEnemyGen(bd, false);
              if (isCrit) this.addFloat(tgt.x, tgt.y - 28, '💥暴击!', '#ffd257', 1.12);
              dmg = bd;
            } else {
              this._damageUnit(tgt.unit, dmg, 0, 0, isCrit);
            }
            if (pg.lifesteal > 0) pg.hp = Math.min(pg.maxHp, pg.hp + Math.max(1, Math.round(dmg * pg.lifesteal)));
          }
        }
      }
    }

    // 2. 敌方统帅 / 巨型刀螂虫王 AI（含红圈/扇形地面蓄力预警！）
    const eg = this.enemyGen;
    if (eg.alive) {
      if (eg.flash > 0) eg.flash -= dt;
      eg.moving = false;
      if (eg.stun > 0) {
        eg.stun = Math.max(0, eg.stun - dt);
      } else if (!this.telegraphs.some(t => t.kind !== 'scorch_meteor')) {
        const targetPos = pg.alive ? pg : this._nearestAllyPos(eg.x, eg.y);
        if (targetPos) {
          const dx = targetPos.x - eg.x, dy = targetPos.y - eg.y;
          const dist = Math.hypot(dx, dy);
          eg.angle = Math.atan2(dx, -dy);

          // 蓄力预警大招（需要玩家走位或 J 冲刺躲避！11 号皇庭 Boss 拥有专属三阶段大招！）
          eg.specCd -= dt;
          if (eg.specCd <= 0 && dist < 145) {
            if (eg.isEmperor && eg.bossPhase === 3) {
              eg.specCd = 2.9;
              if (Math.random() < 0.5) {
                this.telegraphs.push({
                  kind: 'ring_nova', x: eg.x, y: eg.y, r: 86,
                  angle: 0, arc: Math.PI * 2, timer: 0, maxTimer: 1.05,
                  dmg: Math.round(eg.atk * 1.55)
                });
                this.addFloat(eg.x, eg.y - 34, '👑 皇庭火震波!', '#ff7878');
              } else {
                const baseA = Math.atan2(dy, dx);
                for (const off of [-0.55, 0.55]) {
                  this.telegraphs.push({
                    kind: 'cleave', x: eg.x, y: eg.y, r: 84,
                    angle: baseA + off, arc: 0.92, timer: 0, maxTimer: 1.0,
                    dmg: Math.round(eg.atk * 1.48)
                  });
                }
                this.addFloat(eg.x, eg.y - 34, '⚔️ 帝皇交叉双斩!', '#ff7878');
              }
            } else if (eg.isEmperor && eg.bossPhase === 2) {
              eg.specCd = 3.5;
              const spots = [
                [targetPos.x, targetPos.y, 1.0],
                [Math.max(70, Math.min(570, targetPos.x - 44)), Math.max(70, Math.min(300, targetPos.y + 18)), 1.28],
                [Math.max(70, Math.min(570, targetPos.x + 44)), Math.max(70, Math.min(300, targetPos.y - 18)), 1.56]
              ];
              for (const [sx, sy, mt] of spots) {
                this.telegraphs.push({
                  kind: 'slam', x: sx, y: sy, r: 38, angle: 0, arc: 0,
                  timer: 0, maxTimer: mt, dmg: Math.round(eg.atk * 1.38)
                });
              }
              this.addFloat(eg.x, eg.y - 34, '🔥 帝皇三连爆炎!', '#ffd257');
            } else {
              eg.specCd = eg.isBoss ? 3.1 : 3.9;
              const kind = (eg.isBoss || eg.isEmperor) && Math.random() < 0.55 ? 'cleave' : 'slam';
              this.telegraphs.push({
                kind,
                x: kind === 'slam' ? targetPos.x : eg.x,
                y: kind === 'slam' ? targetPos.y : eg.y,
                r: kind === 'slam' ? (eg.isBoss ? 48 : 38) : 80,
                angle: Math.atan2(dy, dx),
                arc: 1.35,
                timer: 0,
                maxTimer: eg.isBoss ? 1.0 : 1.08,
                dmg: Math.round(eg.atk * (eg.isBoss ? 1.78 : 1.58))
              });
              this.addFloat(eg.x, eg.y - 30, eg.isBoss ? '⚠️ 刀螂蓄力横斩!' : '⚠️ 敌帅重锤预警!', '#ff7878');
            }
          } else if (dist > (eg.isBoss ? 38 : 28)) {
            eg.moving = true;
            const np = this._clampPos(eg.x + dx / dist * eg.spd * dt, eg.y + dy / dist * eg.spd * dt);
            eg.x = np.x; eg.y = np.y;
          } else {
            eg.aiCd -= dt;
            if (eg.aiCd <= 0) {
              eg.aiCd = 1.02;
              this.slashes.push({ x: eg.x, y: eg.y, angle: eg.angle, r: 30, color: '#ff7878', ttl: 0.16, maxTtl: 0.16 });
              this._damagePlayerOrAlly(targetPos, eg.atk);
            }
          }
        }
      }
    }

    // 3. 更新地面红圈/扇形蓄力预警并引爆
    for (const tg of this.telegraphs) {
      tg.timer += dt;
      if (tg.timer >= tg.maxTimer) {
        tg.done = true;
        this.addTrauma(0.45);
        sfx.crit();
        this.spawnParticles(tg.x, tg.y, '#ff7878', 14, 110);
        this.spawnRing(tg.x, tg.y, tg.r, '#ff7878', 0.32, 3.2);
        if (pg.alive) {
          let hit = false;
          if (tg.kind === 'slam' || tg.kind === 'ring_nova' || tg.kind === 'scorch_meteor') {
            hit = Math.hypot(pg.x - tg.x, pg.y - tg.y) <= tg.r;
          } else {
            const dx = pg.x - tg.x, dy = pg.y - tg.y;
            const dist = Math.hypot(dx, dy);
            let diff = Math.atan2(dy, dx) - tg.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            hit = dist <= tg.r && Math.abs(diff) <= tg.arc * 0.55;
          }
          if (hit) this._damagePlayerOrAlly(pg, tg.dmg);
          else if (tg.kind !== 'scorch_meteor') this.addFloat(pg.x, pg.y - 24, '✨ 完美闪避!', '#7ad0ff');
        }
        // 🔥 焦土火圈对范围内敌我全体生效；敌帅大招在混战中也波及我方前排！
        if (tg.kind === 'scorch_meteor') {
          if (eg.alive && Math.hypot(eg.x - tg.x, eg.y - tg.y) <= tg.r) this._damageEnemyGen(Math.round(tg.dmg * 0.75), false);
          for (const u of this.units) {
            if (u.hp > 0 && Math.hypot(u.x - tg.x, u.y - tg.y) <= tg.r) this._damageUnit(u, Math.round(tg.dmg * 0.7));
          }
        } else if (this.phase === 'melee' && (tg.kind === 'ring_nova' || tg.kind === 'slam')) {
          for (const u of this.units) {
            if (u.team === 0 && u.hp > 0 && Math.hypot(u.x - tg.x, u.y - tg.y) <= tg.r) {
              this._damagePlayerOrAlly(u, Math.round(tg.dmg * 0.52));
            }
          }
        }
      }
    }
    compactInPlace(this.telegraphs, t => !t.done);

    // 4. 斗将倒计时转全军混战
    if (this.phase === 'duel' && !this.stage.isBossOnly) {
      this.duelTimer -= dt;
      if (this.duelTimer <= 0) {
        this.phase = 'melee';
        sfx.horn();
        this.onToast('25 秒斗将结束！战圈解封，双方军团全面混战！');
      }
    }

    // 5. 全军物理混战（实时转向 + 绕石块 + 紫卵词条吸血/暴击！）
    if (this.phase === 'melee') this._stepMelee(dt);

    // 6. 抛射物与地面腐蚀酸坑
    this._stepProjectiles(dt);
    this._stepPools(dt);
  }

  _damagePlayerOrAlly(target, rawDmg) {
    if (target === this.playerGen) {
      if (!target.alive || target.invuln > 0) {
        if (target.invuln > 0) this.addFloat(target.x, target.y - 20, '瞬步闪避!', '#7ad0ff');
        return;
      }
      const shieldMul = this.buffShield > 0 ? 0.55 : 1.0;
      const mossDR = this.modifier && this.modifier.id === 'moss' ? 0.12 : 0;
      const dr = Math.min(0.60, (target.dmgReduce || 0) + mossDR);
      const dmg = Math.max(1, Math.round(rawDmg * shieldMul * (1 - dr)));
      target.hp -= dmg;
      target.flash = 0.16;
      target.ghostHold = 0.25;
      target.sx = 1.22; target.sy = 0.80;
      this.addTrauma(0.30);
      this.addScreenFlash('#d43545', 0.18, 0.14);
      sfx.hit();
      this.addFloat(target.x, target.y - 18, `-${dmg}`, '#ff7878', dmg >= 28 ? 1.15 : 1.0);
      if (target.hp <= 0) {
        target.alive = false; target.hp = 0;
        const ag = this.state.getActiveGeneral();
        if (ag) { ag.injured = true; ag.healTimer = 60; }
        if (this.stage.isBossOnly) this._finish(false);
        else if (this.phase === 'duel') {
          this.phase = 'melee';
          sfx.horn();
          this.onToast(`主将【${target.genName || '将军'}】重伤退下休养！亲卫军团怒吼压上接管战局！`);
        }
      }
    } else {
      this._damageUnit(target, this.buffShield > 0 ? Math.round(rawDmg * 0.6) : rawDmg);
    }
  }

  _stepMelee(dt) {
    let allyAlive = this.playerGen.alive ? 1 : 0;
    let enemyAlive = this.enemyGen.alive ? 1 : 0;

    for (const u of this.units) {
      if (u.hp <= 0) continue;
      this._stepUnitJuice(u, dt);
      if (u.flash > 0) u.flash -= dt;
      if (u.kx || u.ky) {
        const kp = this._resolveObstacles(u.x + (u.kx || 0) * dt, u.y + (u.ky || 0) * dt, 10);
        u.x = kp.x; u.y = kp.y;
        u.kx *= 0.80; u.ky *= 0.80;
        if (Math.abs(u.kx) < 2) u.kx = 0;
        if (Math.abs(u.ky) < 2) u.ky = 0;
      }
      if (u.team === 0) allyAlive++; else enemyAlive++;
      u.moving = false;

      const tgt = this._acquireUnitTarget(u);
      if (!tgt) continue;
      const dx = tgt.x - u.x, dy = tgt.y - u.y;
      const dist = Math.hypot(dx, dy);
      u.angle = Math.atan2(dx, -dy); // 真正面向目标转向！

      const modSpd = this.modifier && this.modifier.id === 'gale' ? 1.18 : 1.0;
      const effRange = (u.range > 45 && this.modifier && this.modifier.id === 'gale') ? Math.round(u.range * 0.84) : u.range;
      const sm = (u.team === 0 && this.buffFury > 0 ? 1.32 : 1.0) * (u.team === 1 && this.enemyBroken ? 0.88 : 1.0) * modSpd;
      if (dist > effRange) {
        u.moving = true;
        const np = this._resolveObstacles(u.x + dx / dist * u.spd * sm * dt, u.y + dy / dist * u.spd * sm * dt, 10);
        u.x = np.x; u.y = np.y;
      } else {
        u.cd -= dt * sm;
        if (u.cd <= 0) {
          u.cd = 0.92;
          let dmg = Math.round(u.atk * (this.modifier && this.modifier.id === 'scorch' ? 1.20 : 1.0));
          const bonusCrit = this.modifier && this.modifier.id === 'bloodmoon' ? 0.18 : 0;
          const isCrit = ((u.crit || 0) + bonusCrit) > 0 && Math.random() < ((u.crit || 0) + bonusCrit);
          if (isCrit) dmg = Math.round(dmg * 1.65);
          if (u.team === 0 && u.backlineBonus && !tgt.isGen && tgt.unit && tgt.unit.role === 'acid') {
            dmg = Math.round(dmg * (1 + u.backlineBonus));
          }
          const breakMul = this.modifier && this.modifier.id === 'bloodmoon' ? 1.32 : 1.18;
          if (u.team === 0 && (this.enemyBroken || this.buffFocus > 0)) dmg = Math.round(dmg * breakMul);
          if (u.team === 1 && this.buffShield > 0) dmg = Math.max(2, Math.round(dmg * 0.6));

          if (u.range > 45) {
            const acidMod = this.modifier && this.modifier.id === 'miasma' ? 1.25 : 1.0;
            this.projectiles.push({
              team: u.team, x: u.x, y: u.y,
              vx: dx / dist * 185, vy: dy / dist * 185,
              dmg: Math.round(dmg * acidMod), r: 15, ttl: 1.25, leavesPool: u.team === 0 && u.tier === 'purple',
              color: u.team === 0 ? '#9eff85' : '#ffa85c'
            });
          } else {
            this.slashes.push({ x: u.x, y: u.y, angle: u.angle, r: 16, color: isCrit ? '#ffd257' : '#f5efe1', ttl: 0.12, maxTtl: 0.12 });
            if (tgt.isGen) {
              if (u.team === 0) this._damageEnemyGen(dmg, false);
              else this._damagePlayerOrAlly(this.playerGen, dmg);
            } else {
              const kbMul = (u.team === 0 && this.state.hasRelic('titan_mandible')) ? 2.0 : 1.0;
              const kbMag = (isCrit ? 115 : 45) * kbMul;
              this._damageUnit(tgt.unit, dmg, dx / (dist || 1) * kbMag, dy / (dist || 1) * kbMag, isCrit);
              if (tgt.unit.thorns && u.team === 1) this._damageUnit(u, tgt.unit.thorns, 0, 0, false);
              if (isCrit && u.team === 0 && u.role === 'assassin' && this.state.hasRelic('thunder_eye')) {
                this.spawnRing(tgt.unit.x, tgt.unit.y, 44, '#dab8ff', 0.25, 2.5);
                for (const eo of this.units) {
                  if (eo.team === 1 && eo.hp > 0 && eo !== tgt.unit && Math.hypot(eo.x - tgt.unit.x, eo.y - tgt.unit.y) <= 46) {
                    this._damageUnit(eo, 18, 0, 0, false);
                  }
                }
              }
            }
            if (u.lifesteal > 0) {
              const lsMul = this.modifier && this.modifier.id === 'moss' ? 1.3 : 1.0;
              u.hp = Math.min(u.maxHp, u.hp + Math.round(dmg * u.lifesteal * lsMul));
            }
          }
        }
      }
    }

    // 软碰撞推挤防重叠
    for (let i = 0; i < this.units.length; i++) {
      if (this.units[i].hp <= 0) continue;
      for (let j = i + 1; j < this.units.length; j++) {
        if (this.units[j].hp <= 0) continue;
        const dx = this.units[i].x - this.units[j].x, dy = this.units[i].y - this.units[j].y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 16) {
          const p = (16 - d) * 0.32;
          this.units[i].x += dx / d * p; this.units[i].y += dy / d * p;
          this.units[j].x -= dx / d * p; this.units[j].y -= dy / d * p;
        }
      }
    }

    this.allyAliveCount = allyAlive;
    this.enemyAliveCount = enemyAlive;
    if (enemyAlive <= 0) this._finish(true);
    else if (allyAlive <= 0) this._finish(false);
  }

  _stepProjectiles(dt) {
    for (const p of this.projectiles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.ttl -= dt;
      if (Math.random() < 0.5) this.spawnParticles(p.x, p.y, p.color, 1, 18);

      let hit = false;
      if (p.team === 0) {
        if (this.enemyGen.alive && Math.hypot(this.enemyGen.x - p.x, this.enemyGen.y - p.y) <= p.r + 10) {
          this._damageEnemyGen(p.dmg, false); hit = true;
        } else if (this.phase === 'melee') {
          for (const u of this.units) {
            if (u.team === 1 && u.hp > 0 && Math.hypot(u.x - p.x, u.y - p.y) <= p.r) {
              this._damageUnit(u, p.dmg); hit = true; break;
            }
          }
        }
      } else {
        if (this.playerGen.alive && Math.hypot(this.playerGen.x - p.x, this.playerGen.y - p.y) <= p.r + 6) {
          this._damagePlayerOrAlly(this.playerGen, p.dmg); hit = true;
        } else {
          for (const u of this.units) {
            if (u.team === 0 && u.hp > 0 && Math.hypot(u.x - p.x, u.y - p.y) <= p.r) {
              this._damageUnit(u, p.dmg); hit = true; break;
            }
          }
        }
      }
      if (hit) {
        p.ttl = 0;
        this.spawnParticles(p.x, p.y, p.color, 6, 65);
        if (p.leavesPool) {
          this.spawnRing(p.x, p.y, 32, p.color, 0.26, 2.2);
          const baseR = this.state.hasTech('army_acid') ? 34 : 26;
          const poolR = Math.round(baseR * (this.state.hasRelic('hot_acid') ? 1.30 : 1.0));
          const poolDur = this.modifier && this.modifier.id === 'miasma' ? 6.3 : 4.2;
          this.pools.push({ x: p.x, y: p.y, r: poolR, ttl: poolDur, maxTtl: poolDur, team: p.team, tick: 0.25 });
        }
      }
    }
    compactInPlace(this.projectiles, p => p.ttl > 0);
  }

  _stepPools(dt) {
    for (const pool of this.pools) {
      pool.ttl -= dt;
      pool.tick -= dt;
      if (pool.tick <= 0) {
        pool.tick = 0.5;
        if (pool.team === 0) {
          const ag = this.state.getActiveGeneral();
          const gLv = ag ? ag.level : 1;
          const acidMul = (this.state.hasRelic('hot_acid') ? 1.45 : 1.0)
            * ((this.playerGen && this.playerGen.acidDmgMul) || 1.0)
            * (this.state.hasTech('army_acid') ? 1.25 : 1.0);
          const genTickDmg = Math.round((4 + gLv * 2) * acidMul);
          const unitTickDmg = Math.round((5 + Math.floor(gLv * 1.5)) * acidMul);
          if (this.enemyGen.alive && Math.hypot(this.enemyGen.x - pool.x, this.enemyGen.y - pool.y) <= pool.r + 12) {
            this._damageEnemyGen(genTickDmg, false);
          }
          if (this.phase === 'melee') {
            for (const u of this.units) {
              if (u.team === 1 && u.hp > 0 && Math.hypot(u.x - pool.x, u.y - pool.y) <= pool.r) {
                this._damageUnit(u, unitTickDmg);
              }
            }
          }
        }
      }
    }
    compactInPlace(this.pools, p => p.ttl > 0);
  }

  _acquireUnitTarget(u) {
    let best = null, bestScore = 99999;
    for (const o of this.units) {
      if (o.team === u.team || o.hp <= 0) continue;
      let d = Math.hypot(o.x - u.x, o.y - u.y);
      if (u.role === 'assassin' && o.role === 'acid') d *= 0.42; // 刺客专切敌方远程
      if (u.team === 1 && u.role === 'acid' && o.role !== 'shield') d *= 0.78; // 敌方远程优先点杀脆皮输出
      if (d < bestScore) { bestScore = d; best = { isGen: false, unit: o, x: o.x, y: o.y }; }
    }
    if (u.team === 0 && this.enemyGen.alive) {
      const dg = Math.hypot(this.enemyGen.x - u.x, this.enemyGen.y - u.y);
      if (dg < bestScore) best = { isGen: true, x: this.enemyGen.x, y: this.enemyGen.y };
    } else if (u.team === 1 && this.playerGen.alive) {
      const dp = Math.hypot(this.playerGen.x - u.x, this.playerGen.y - u.y);
      if (dp < bestScore) best = { isGen: true, x: this.playerGen.x, y: this.playerGen.y };
    }
    return best;
  }

  _nearestEnemyForGeneral(x, y) {
    let best = null, bestD = 99999;
    if (this.enemyGen.alive) {
      bestD = Math.hypot(this.enemyGen.x - x, this.enemyGen.y - y);
      best = { isGen: true, x: this.enemyGen.x, y: this.enemyGen.y, dist: bestD };
    }
    if (this.phase === 'melee') {
      for (const u of this.units) {
        if (u.team === 1 && u.hp > 0) {
          const d = Math.hypot(u.x - x, u.y - y);
          if (d < bestD) { bestD = d; best = { isGen: false, unit: u, x: u.x, y: u.y, dist: d }; }
        }
      }
    }
    return best;
  }

  _nearestAllyPos(x, y) {
    let best = null, bestD = 99999;
    for (const u of this.units) {
      if (u.team === 0 && u.hp > 0) {
        const d = Math.hypot(u.x - x, u.y - y);
        if (d < bestD) { bestD = d; best = u; }
      }
    }
    return best;
  }

  _resolveObstacles(x, y, rad) {
    let nx = Math.max(32, Math.min(608, x));
    let ny = Math.max(48, Math.min(328, y));
    for (const ob of this.stage.obstacles) {
      const dx = nx - ob.x, dy = ny - ob.y;
      const d = Math.hypot(dx, dy);
      const minD = ob.r + rad;
      if (d > 0.01 && d < minD) {
        nx = ob.x + dx / d * minD;
        ny = ob.y + dy / d * minD;
      }
    }
    return { x: nx, y: ny };
  }

  _clampPos(x, y) {
    if (this.phase === 'duel' && !this.stage.isBossOnly) {
      const dx = x - DUEL_CENTER.x, dy = y - DUEL_CENTER.y;
      const d = Math.hypot(dx, dy);
      if (d > DUEL_RADIUS - 12) {
        return { x: DUEL_CENTER.x + dx / d * (DUEL_RADIUS - 12), y: DUEL_CENTER.y + dy / d * (DUEL_RADIUS - 12) };
      }
      return { x, y };
    }
    return this._resolveObstacles(x, y, 14);
  }

  _finish(win) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.resultWin = win;

    // 战后伤亡、伤兵结算与老兵功勋晋升！
    let survivedAllies = 0;
    let woundedCount = 0;
    let rescuedCount = 0;
    let promotedCount = 0;
    if (!this.stage.isBossOnly) {
      const unitById = new Map(this.units.filter(u => u.team === 0).map(u => [u.soldierId, u]));
      const woundThreshold = this.state.hasRelic('battle_medic') ? 0.30 : (this.state.hasLaw('gene_overclock') ? 0.70 : 0.50);
      const canRescue = this.state.hasLaw('iron_discipline');
      const nextRoster = [];
      for (const s of this.state.roster) {
        if (!this.deployedIds || !this.deployedIds.has(s.id)) {
          nextRoster.push(s);
          continue;
        }
        const u = unitById.get(s.id);
        if (u && u.hp > 0) {
          survivedAllies++;
          if (win) {
            s.battles = (s.battles || 0) + 1;
            const newRank = s.battles >= 5 ? 2 : (s.battles >= 2 ? 1 : 0);
            if (newRank > (s.vetRank || 0)) {
              s.vetRank = newRank;
              promotedCount++;
              if (newRank >= 2) this.state.unlockAchievement('veteran_capt');
            }
          }
          if (u.hp / u.maxHp < woundThreshold) {
            s.injured = true; s.healTimer = 45;
            woundedCount++;
          }
          nextRoster.push(s);
        } else if (canRescue && Math.random() < 0.35) {
          s.injured = true; s.healTimer = 52;
          rescuedCount++;
          woundedCount++;
          survivedAllies++;
          nextRoster.push(s);
        }
      }
      this.state.roster = nextRoster;
    }
    const casualties = this.stage.isBossOnly ? 0 : Math.max(0, this.initialAllyCount - survivedAllies);
    const enemySlain = this.stage.isBossOnly
      ? (win ? 1 : 0)
      : (this.units.filter(u => u.team === 1 && u.hp <= 0).length + (!this.enemyGen.alive ? 1 : 0));
    if (this.state.stats) this.state.stats.enemySlain = (this.state.stats.enemySlain || 0) + enemySlain;

    const activeGen = this.state.generals.find(g => g.id === this.playerGen?.genId) || this.state.getActiveGeneral();
    let detail = { msg: '', parts: [], firstClear: false, tributeLabel: '', tutBonus: '', isFinalNode: false };
    let xpRes = { leveled: 0, xpAdded: 0, level: activeGen ? activeGen.level : 1 };
    if (win) {
      detail = this.state.grantNodeVictoryDetails(this.stage.id);
      if (activeGen) {
        activeGen.battles = (activeGen.battles || 0) + 1;
        const baseXp = Math.round((this.stage.isBossOnly ? 95 : 55) + this.stage.id * 9 + (this.isDefense ? 25 : 0));
        xpRes = this.state.grantGeneralXp(baseXp, activeGen);
        this.state.saveToStorage();
      }
      const xpNote = xpRes.xpAdded ? ` · 👑${activeGen.name} 经验+${xpRes.xpAdded}${xpRes.leveled ? `（升至 Lv.${activeGen.level}！）` : ''}` : '';
      this.onToast(detail.msg + xpNote);
    } else {
      if (activeGen) {
        activeGen.injured = true;
        activeGen.healTimer = 60;
        xpRes = this.state.grantGeneralXp(18, activeGen);
      }
      this.state.saveToStorage();
      this.onToast(`⚠️ 远征受挫！亲兵已抢回主将【${activeGen ? activeGen.name : '将军'}】至【斗兽蜕皮池】休养（绝不删号）`);
    }

    this.resultSummary = {
      win,
      nodeId: this.stage.id,
      nodeName: this.stage.name,
      bossName: this.stage.bossName || '',
      isBossOnly: !!this.stage.isBossOnly,
      isDefense: !!this.isDefense,
      modifierLabel: this.modifier ? `${this.modifier.icon}${this.modifier.name}` : '',
      isFinalNode: this.stage.id === 11,
      firstClear: win ? detail.firstClear : false,
      lootParts: win ? detail.parts : [],
      tributeLabel: win ? detail.tributeLabel : '',
      tutBonus: win ? detail.tutBonus : '',
      initialAllies: this.initialAllyCount,
      survivedAllies,
      woundedCount,
      rescuedCount,
      promotedCount,
      triggerRelic: win ? !!detail.triggerRelic : false,
      casualties,
      enemySlain,
      enemyBroken: this.enemyBroken,
      enemyGenSlain: !this.enemyGen.alive,
      genName: activeGen ? activeGen.name : '',
      genLevel: activeGen ? activeGen.level : 0,
      xpGained: xpRes.xpAdded || 0,
      genLeveledUp: xpRes.leveled || 0,
      genHp: Math.max(0, Math.round(this.playerGen.hp)),
      genMaxHp: this.playerGen.maxHp,
      genInjured: !!(activeGen && activeGen.injured),
      durationSec: Math.max(1, Math.round(this.battleElapsed))
    };

    this.cancelFinishTimer();
    this._finishTimer = setTimeout(() => {
      this._finishTimer = null;
      if (this.active && this.phase === 'ended') this.onReturnNest(this.resultSummary);
    }, 680);
  }
}
