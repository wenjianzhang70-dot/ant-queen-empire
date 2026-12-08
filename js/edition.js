// 《蚁后帝国》V12 双版本变现与授权模块（itch.io 免费试玩版 Demo + $2.99 买断完整版 Full Edition）
// 打包脚本 scripts/build_itch_release.mjs / build_multiplatform.mjs 会按构建目标写入 BUILD_EDITION
import { allowsExternalLinks, isAdMonetizedPlatform } from './platform.js';
export const BUILD_EDITION = 'demo';

export const EDITION_CFG = {
  storeUrl: 'https://wenjianzhang.itch.io/ant-queen-empire',
  purchaseUrl: 'https://wenjianzhang.itch.io/ant-queen-empire/purchase',
  priceLabel: '$2.99',
  demoMaxZoneTier: 1,   // Demo 开放：1环·表土层(0) + 2环·粘土根须圈(1)；Full 解锁 3环灰岩/4环玄武/5环古都/无尽深渊
  demoMaxNodeId: 2,     // Demo 开放：母巢(0) + 前2大战役据点(1 三叶草蚜虫牧场, 2 草坪黑蚁前哨)；Full 解锁 3~11 全部据点与巨虫首领
  demoMaxGenerals: 1,   // Demo 开放：自主孕育与培养第1位主将；Full 解锁 3~4席多将同槽 + 词条洗练 + 王血融合 + 刀螂/毒王三形态
  demoMaxTechTier: 2    // Demo 开放：四系 T1~T2 共8节点 + 洗点重修；Full 解锁 T3 互斥流派 + T4 终极基石
};

const UNLOCK_STORAGE_KEY = 'ant_queen_empire_full_v12';
const VALID_KEY_HASHES = new Set([
  '9f6ba78a', // itch.io $2.99 完整版下载包内附官方网页激活码
  'cd232237', // itch.io 备用买家激活码
  '5cb5aeb8'  // 作者赠礼/评测激活码
]);

let _runtimeOverride = null; // 仅用于本地测试 / 单测切换 'demo' | 'full' | null
let _runtimeUnlocked = false;

function fnv1aHex(str) {
  let v = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    v ^= str.charCodeAt(i);
    v = Math.imul(v, 16777619) >>> 0;
  }
  return v.toString(16).padStart(8, '0');
}

function getLocalQueryOverride() {
  try {
    if (typeof location === 'undefined') return null;
    const host = location.hostname || '';
    if (host !== '127.0.0.1' && host !== 'localhost') return null;
    const q = new URLSearchParams(location.search).get('edition');
    return (q === 'demo' || q === 'full') ? q : null;
  } catch {
    return null;
  }
}

export function isFullEdition() {
  if (_runtimeOverride === 'demo') return false;
  if (_runtimeOverride === 'full') return true;
  if (isAdMonetizedPlatform() || !allowsExternalLinks()) return true;
  const q = getLocalQueryOverride();
  if (q === 'demo') return _runtimeUnlocked;
  if (q === 'full') return true;
  if (BUILD_EDITION === 'full') return true;
  if (_runtimeUnlocked) return true;
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(UNLOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isDemoEdition() {
  return !isFullEdition();
}

export function setRuntimeEditionForTest(mode) {
  _runtimeOverride = (mode === 'demo' || mode === 'full') ? mode : null;
  if (mode === 'demo') _runtimeUnlocked = false;
}

export function activateFullEditionKey(rawCode) {
  const norm = String(rawCode || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!norm) return { ok: false, msg: '请输入完整版下载包 README 内附的激活码（格式 AQE12-...）' };
  const digest = fnv1aHex('ant-queen-v12::' + norm);
  if (!VALID_KEY_HASHES.has(digest)) {
    return { ok: false, msg: '激活码无效，请核对 itch.io 完整版下载包内 README_FULL_EDITION.txt 中的激活码' };
  }
  _runtimeUnlocked = true;
  if (_runtimeOverride === 'demo') _runtimeOverride = 'full';
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(UNLOCK_STORAGE_KEY, '1');
  } catch {}
  return {
    ok: true,
    msg: '👑 完整版激活成功！深层地底、全部11据点、多将融合、T3–T4终极科技与 3x 极速已原地全面解锁！'
  };
}

export const FEATURE_PITCHES = {
  topbar: {
    badge: 'FREE DEMO · 免费试玩版',
    title: '👑 升级《蚁后帝国》完整版 ($2.99)',
    lead: '一次买断永久拥有！解锁无尽深渊地底、全部 11 大地表据点与巨虫首领、多将血脉融合与 T3–T4 互斥终极天赋，试玩进度 100% 无损继承！'
  },
  deep_strata: {
    badge: '⛏️ 深层地底封锁',
    title: '突破 3 环灰岩墓穴 · 掘进无尽深渊遗朝！',
    lead: '免费试玩版开放前 2 环（表土 + 粘土根须）。解锁完整版即可踏破灰岩墓穴、玄武晶洞、荧光古都与无尽深渊，发掘全部 6 类大型远古地下奇观！'
  },
  world_stages: {
    badge: '⚔️ 远征疆域封锁',
    title: '解锁第 3–11 号高阶据点与巨虫首领战！',
    lead: '免费试玩版开放前 2 大前哨（三叶草蚜虫牧场、草坪黑蚁前哨）。升级完整版立刻挑战狭缝刀螂虫王窟、幽暗蛛王深穴、赤焰主营与终局红火蚁皇庭！'
  },
  general_breeding: {
    badge: '👑 虫王育将进阶',
    title: '解锁 4 席将军殿、词条洗练、王血融合与三形态！',
    lead: '免费试玩版支持孕育并培养你的第 1 位蚂蚁主将。解锁完整版后可同槽孕育 3–4 位将军、无限洗练本命词条、吞噬副将升阶，并蜕变【翠镰刀螂 / 腐酸毒王】！'
  },
  tech_capstones: {
    badge: '🧬 终极流派封锁',
    title: '解锁四系 T3 互斥流派抉择与 T4 帝国终极基石！',
    lead: '免费试玩版开放四系 T1–T2 共 8 个基础天赋与洗点重修。升级完整版即可点亮深渊钻颚、震裂掘进、虫王威压等 12 个终极流派大天赋！'
  },
  demo_clear: {
    badge: '🏆 试玩版双哨全通！',
    title: '恭喜攻克前 2 大前哨 · 真正的虫王征途才刚开始！',
    lead: '你已掌握地下掘进与虫王育将精髓！升级完整版 ($2.99) 可原地无缝延续当前存档，直奔深层远古遗迹、多将融合与 9 大高阶首领战役！'
  },
  speed_3x: {
    badge: '⚡ 完整版尊享',
    title: '解锁 3x 极速经营模式与全套完整版内容',
    lead: '完整版额外开放 3x 极速经营倍速、永久离线桌面包与无尽深渊内容，一次买断无任何内购套路！'
  }
};
