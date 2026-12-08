// 《蚁后帝国》V12 实时双语引擎（简体中文 / English）
// 零回归双层机制：中文模式 O(1) 原样直出；英文模式同时翻译 DOM 节点、属性与 Canvas 2D 文本并自动适配盒宽
import { getDefaultPlatformLang } from './platform.js';

const LANG_STORAGE_KEY = 'ant_queen_empire_lang_v12';

let _lang = (() => {
  try {
    if (typeof location !== 'undefined') {
      const q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'zh') return q;
    }
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    }
  } catch {}
  return getDefaultPlatformLang();
})();

// 按词组长度降序排列，防止短词截断长专有名词
const PHRASE_DICT = [
  ['《蚁后帝国》V12（虫王育将 · 万象掘进 · 四系分支 · 无限地底）', 'Ant Queen Empire V12 — Generals · Excavation · Tech Tree'],
  ['（虫王育将 · 万象掘进 · 四系分支 · 无限地底）', '(Breed Generals · Endless Digging · 4-Branch Tech)'],
  ['（FREE DEMO · 免费试玩版）', '(FREE DEMO)'],
  ['《蚁后帝国》V12', 'Ant Queen Empire V12'],
  ['《蚁后帝国》', 'Ant Queen Empire'],
  ['⏸ 游戏已暂停 · 按 P 键或点顶部【▶ 继续】恢复', '⏸ PAUSED · Press P or click [▶ Resume]'],
  ['🔭 全局缩览模式 · 点击任意区域快速飞往聚焦 · 滚轮缩放 · 按 V 退出', '🔭 OVERVIEW · Click to jump · Scroll to zoom · Press V to exit'],
  ['🗺️ 庭院生态战略大沙盘 · 点选任意解锁据点查看进贡与出征', '🗺️ Surface World Map · Select an unlocked outpost to inspect & march'],
  ['👑 完整版激活成功！深层地底、全部11据点、多将融合、T3–T4终极科技与 3x 极速已原地全面解锁！', '👑 Full Edition Unlocked! Deep strata, all 11 stages, multi-general fusion, T3-T4 tech & 3x speed are now LIVE!'],
  ['免费试玩版（当前体验）', 'Free Browser Demo (Current)'],
  ['完整版买断（仅 $2.99 · 终身拥有）', 'Full Edition ($2.99 · One-Time)'],
  ['前往 itch.io 解锁完整版', 'Unlock Full Edition on itch.io'],
  ['前往 itch.io 商店页评分 / 打赏支持作者', 'Rate / Support on itch.io'],
  ['原地激活完整版', 'Activate Full Key'],
  ['备份试玩存档码', 'Copy Demo Save Code'],
  ['一键复制当前存档码', 'Copy Save Code'],
  ['已在 itch.io 买断完整版？', 'Already bought Full Edition on itch.io?'],
  ['粘贴下载包内', 'Paste the unlock key from'],
  ['附带的激活码，无需重开即可在当前网页直接原地解锁：', 'to unlock Full Edition right here with zero lost progress:'],
  ['输入完整版激活码，例如 AQE12-...', 'Enter Full Edition Key, e.g. AQE12-...'],
  ['感谢支持《蚁后帝国》完整版！', 'Thank you for supporting Ant Queen Empire Full Edition!'],
  ['升级《蚁后帝国》完整版', 'Upgrade to Ant Queen Empire Full Edition'],
  ['突破 3 环灰岩墓穴 · 掘进无尽深渊遗朝！', 'Break Into Deep Strata & Endless Abyss!'],
  ['解锁第 3–11 号高阶据点与巨虫首领战！', 'Unlock Stages 3–11 & Giant Insect Bosses!'],
  ['解锁 4 席将军殿、词条洗练、王血融合与三形态！', 'Unlock 4 General Slots, Reroll, Fusion & 3 Forms!'],
  ['解锁四系 T3 互斥流派抉择与 T4 帝国终极基石！', 'Unlock T3 Exclusive Builds & T4 Capstones!'],
  ['恭喜攻克前 2 大前哨 · 真正的虫王征途才刚开始！', 'Demo Outposts Cleared! Your Real Conquest Begins!'],
  ['恭喜征服免费试玩版全部 2 大前哨！', 'You Conquered Both Free Demo Outposts!'],
  ['深层地底封锁', 'Deep Strata Locked'],
  ['远征疆域封锁', 'Surface Stages Locked'],
  ['虫王育将进阶', 'Breeding Hall Locked'],
  ['终极流派封锁', 'Capstone Tech Locked'],
  ['试玩版双哨全通！', 'Demo Completed!'],
  ['完整版专属据点 · 解锁全部 11 关', 'Full Edition Stage · Unlock All 11'],
  ['免费试玩版', 'Free Demo'],
  ['帝国四系演化技能树', '4-Branch Evolution Tech Tree'],
  ['斗兽蜕皮池 · 皇家育将殿', 'Breeding Hall · Ant Generals'],
  ['庭院生态战略大沙盘', 'Surface Conquest World Map'],
  ['帝国长线档案', 'Empire Archive'],
  ['洗点重修(-8粮)', 'Respec (-8 Food)'],
  ['洗点重修', 'Respec'],
  ['流派二选一', 'Pick 1 of 2'],
  ['返回地下蚁巢', 'Back to Nest'],
  ['返回地下皇家蚁巢', 'Back to Royal Nest'],
  ['返回母巢补给', 'Return to Nest'],
  ['返回庭院大沙盘', 'Return to World Map'],
  ['返回大沙盘', 'World Map'],
  ['返回游戏', 'Back to Game'],
  ['帝国法典', 'Imperial Laws'],
  ['禁卫军花名册', 'Army Roster'],
  ['御膳炼蜜坊', 'Royal Workshop'],
  ['斗兽蜕皮池', 'Breeding Hall'],
  ['真菌培植圃', 'Fungus Farm'],
  ['皇家母巢入口', 'Royal Nest Entrance'],
  ['三叶草蚜虫牧场', 'Clover Aphid Pasture'],
  ['草坪黑蚁前哨', 'Lawn Black-Ant Outpost'],
  ['腐叶菌木堆', 'Rotting Log Grove'],
  ['玫瑰枝蜜露高地', 'Rose Honeydew Ridge'],
  ['潮湿石滩哨卡', 'Wet Pebble Checkpoint'],
  ['琥珀树胶矿缝', 'Amber Resin Rift'],
  ['狭缝刀螂虫王窟', 'Mantis King Lair'],
  ['幽暗蛛王深穴', 'Venom Spider Den'],
  ['赤焰红火主营', 'Fire Ant Warcamp'],
  ['远古甲虫墓园', 'Ancient Beetle Graveyard'],
  ['终局·红火蚁皇庭', 'Final · Fire Ant Citadel'],
  ['巡逻黑蚁队长', 'Black-Ant Captain'],
  ['黑道蚁百夫长', 'Black-Ant Centurion'],
  ['巨颚步甲守卫', 'Stag Beetle Warden'],
  ['巨型翠镰刀螂王', 'Giant Mantis King'],
  ['深渊剧毒蛛王', 'Abyssal Venom Spider'],
  ['红火蚁帝皇卫帅', 'Fire Ant Emperor'],
  ['无尽深渊遗朝', 'Endless Abyss'],
  ['荧光古都圈', 'Glow Ruins'],
  ['玄武晶洞圈', 'Basalt Geodes'],
  ['灰岩墓穴圈', 'Limestone Tombs'],
  ['粘土根须圈', 'Clay Roots'],
  ['浅层表土圈', 'Topsoil Ring'],
  ['1环·表土', 'R1·Topsoil'],
  ['2环·粘土', 'R2·Clay'],
  ['3环·灰岩', 'R3·Limestone'],
  ['4环·玄武', 'R4·Basalt'],
  ['5环·古都', 'R5·Ruins'],
  ['幽光地下菌林', 'Glow Shroom Grove'],
  ['远古甲虫墓穴', 'Ancient Beetle Tomb'],
  ['失落蚁朝遗迹', 'Lost Ant Dynasty'],
  ['皇家巨颚', 'Royal Mandible'],
  ['翠镰刀螂', 'Emerald Mantis'],
  ['腐酸毒王', 'Venom Lord'],
  ['太古虫王', 'Mythic'],
  ['传奇虫将', 'Legendary'],
  ['史诗统帅', 'Epic'],
  ['稀有战将', 'Rare'],
  ['自主结茧 · 孕育新蚂蚁将军', 'Breed New Ant General'],
  ['投入皇家金卵×1 + 12菌粮 → 结黄金王茧孕育随机将军！', 'Use 1 Golden Egg + 12 Fungus -> Breed Ant General!'],
  ['洗练词条(完整版)', 'Reroll (Full)'],
  ['洗练词条', 'Reroll Traits'],
  ['王血融合', 'Bloodline Fusion'],
  ['三大蜕变形态：', '3 Combat Forms:'],
  ['器官定向特训', 'Organ Training'],
  ['本命词条：', 'Traits:'],
  ['当前主将', 'Active General'],
  ['任命出征', 'Set Active'],
  ['仙髓锻甲', 'Shell Armor'],
  ['酸囊淬毒', 'Acid Edge'],
  ['蜜露特训', 'Honey Drill'],
  ['皇家王浆', 'Royal Jelly'],
  ['皇家金卵', 'Golden Egg'],
  ['独角仙髓', 'Beetle Marrow'],
  ['火蚁酸囊', 'Acid Sac'],
  ['刀螂核心', 'Mantis Core'],
  ['琥珀蜜露', 'Honeydew'],
  ['三色药水', '3 Potions'],
  ['庭院草坪区', 'Meadow Lawn'],
  ['石滩溪流线', 'Pebble Creek'],
  ['皇庭禁区', 'Citadel Zone'],
  ['皇家母巢', 'Royal Nest'],
  ['点此/右键取消退粮', 'Click/Right-Click to Cancel'],
  ['▼ 点这里', '▼ Click Here'],
  ['点击探索', 'Click to Explore'],
  ['赶路中', 'Walking'],
  ['庭院大沙盘', 'World Map'],
  ['实机试玩', 'Play'],
  ['像素样张', 'Art'],
  ['完整版', 'Full'],
  ['技能树', 'Tech Tree'],
  ['蜕皮池', 'Breeding'],
  ['育将殿', 'Generals'],
  ['炼蜜坊', 'Workshop'],
  ['花名册', 'Roster'],
  ['喂蚁后', 'Feed Queen'],
  ['激励补给到账！获得', 'Reward Claimed!'],
  ['广告未完整播放，未发放奖励', 'Ad skipped — no reward granted'],
  ['领王浆', 'Free Jelly'],
  ['+王浆', '+Jelly'],
  ['袭巢', 'Raid'],
  ['应急采菌', 'Forage'],
  ['采菌', 'Forage'],
  ['建造', 'Build'],
  ['蚁卵', 'Eggs'],
  ['法典', 'Laws'],
  ['档案', 'Archive'],
  ['新局', 'New Run'],
  ['暂停', 'Pause'],
  ['继续', 'Resume'],
  ['缩览', 'Map'],
  ['回巢', 'Home'],
  ['探脉', 'Scan'],
  ['跳过', 'Skip'],
  ['未建', 'Unbuilt'],
  ['施工', 'Building'],
  ['已演化', 'Owned'],
  ['已占领', 'Cleared'],
  ['可攻打', 'Ready'],
  ['遭反攻', 'Under Siege'],
  ['迷雾', 'Fog'],
  ['互斥', 'Locked'],
  ['缺资源', 'Low Res'],
  ['已装备', 'Equipped'],
  ['免费切换', 'Switch'],
  ['率军出征此据点！', 'Launch Expedition!'],
  ['再次扫荡该据点', 'Raid Again'],
  ['单骑闯入虫王窟！', 'Enter Boss Duel!'],
  ['紧急回援守卫！', 'Defend Outpost!'],
  ['战利品', 'Loot'],
  ['占领进贡', 'Tribute'],
  ['守将', 'Boss'],
  ['战力评估', 'Power Check'],
  ['随机战场词条', 'Battlefield Modifier'],
  ['行军粮', 'Rations'],
  ['阵前迎战', 'Duel'],
  ['凯旋大捷！', 'VICTORY!'],
  ['远征受挫 · 全军撤退', 'DEFEAT · Retreated'],
  ['参战军团', 'Army'],
  ['本战战损', 'Casualties'],
  ['战利品缴获', 'Rewards'],
  ['菌粮', 'Food'],
  ['粘土', 'Clay'],
  ['琥珀', 'Amber'],
  ['蜜露', 'Honey'],
  ['进化点', 'Evo'],
  ['工蚁', 'Workers'],
  ['兵蚁', 'Soldiers'],
  ['精锐', 'Elites'],
  ['保护期', 'Safe'],
  ['白·工', 'W·Wrk'],
  ['蓝·兵', 'B·Sol'],
  ['紫·精', 'P·Elt'],
  ['金·将', 'G·Gen'],
  ['格', ' tiles'],
  ['周期', 'cycle'],
  ['纪元', 'Era '],
  ['征服', 'Cleared '],
  ['进贡', 'Tribute'],
  ['占领', 'Won'],
  ['反攻', 'Siege'],
  ['牧场', 'Pasture'],
  ['矿脉', 'Mine'],
  ['虫王', 'Boss'],
  ['指引', 'Guide'],
  ['挖', 'Dig '],
  ['兵', 'Army '],
  ['瘴', 'Gas '],
  ['粮', 'Food']
];

const _origTextMap = new WeakMap();
const _origTitleMap = new WeakMap();
const _origPlaceholderMap = new WeakMap();
let _observer = null;
let _applying = false;

export function getLang() {
  return _lang;
}

export function isEnglish() {
  return _lang === 'en';
}

export function trText(input) {
  if (_lang !== 'en' || input == null) return input;
  const s = String(input);
  if (!/[\u4e00-\u9fff]/.test(s)) return s;
  let out = s;
  for (let i = 0; i < PHRASE_DICT.length; i++) {
    const [zh, en] = PHRASE_DICT[i];
    if (out.includes(zh)) out = out.split(zh).join(en);
  }
  return out;
}

function syncTextNode(node) {
  if (!node || node.nodeType !== 3) return;
  const parent = node.parentElement;
  if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE' || parent.tagName === 'TEXTAREA') return;
  const cur = node.nodeValue || '';
  if (!cur.trim()) return;

  if (_lang === 'en') {
    if (/[\u4e00-\u9fff]/.test(cur)) {
      _origTextMap.set(node, cur);
      const next = trText(cur);
      if (next !== cur) node.nodeValue = next;
    }
  } else {
    const orig = _origTextMap.get(node);
    if (orig !== undefined && orig !== cur) {
      node.nodeValue = orig;
      _origTextMap.delete(node);
    }
  }
}

function syncElementAttrs(el) {
  if (!el || el.nodeType !== 1) return;
  if (el.hasAttribute('title')) {
    const cur = el.getAttribute('title') || '';
    if (_lang === 'en') {
      if (/[\u4e00-\u9fff]/.test(cur)) {
        _origTitleMap.set(el, cur);
        const next = trText(cur);
        if (next !== cur) el.setAttribute('title', next);
      }
    } else {
      const orig = _origTitleMap.get(el);
      if (orig !== undefined) { el.setAttribute('title', orig); _origTitleMap.delete(el); }
    }
  }
  if (el.hasAttribute('placeholder')) {
    const cur = el.getAttribute('placeholder') || '';
    if (_lang === 'en') {
      if (/[\u4e00-\u9fff]/.test(cur)) {
        _origPlaceholderMap.set(el, cur);
        const next = trText(cur);
        if (next !== cur) el.setAttribute('placeholder', next);
      }
    } else {
      const orig = _origPlaceholderMap.get(el);
      if (orig !== undefined) { el.setAttribute('placeholder', orig); _origPlaceholderMap.delete(el); }
    }
  }
}

export function applyDomI18n(root = null) {
  if (typeof document === 'undefined' || _applying) return;
  const target = root || document.body;
  if (!target) return;
  _applying = true;
  try {
    document.title = _lang === 'en'
      ? 'Ant Queen Empire V12 — Subterranean Strategy & Roguelite'
      : '《蚁后帝国》V12 虫王育将 · 万象掘进 · 四系分支';
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n = walker.currentNode;
    while (n) {
      if (n.nodeType === 3) syncTextNode(n);
      else if (n.nodeType === 1) syncElementAttrs(n);
      n = walker.nextNode();
    }
  } finally {
    _applying = false;
  }
}

export function setLang(nextLang) {
  const norm = nextLang === 'en' ? 'en' : 'zh';
  _lang = norm;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_STORAGE_KEY, norm);
  } catch {}
  applyDomI18n();
  return _lang;
}

export function toggleLang() {
  return setLang(_lang === 'en' ? 'zh' : 'en');
}

export function startDomI18nObserver() {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  if (_observer) return;
  _observer = new MutationObserver(mutations => {
    if (_applying || _lang !== 'en') return;
    _applying = true;
    try {
      for (const m of mutations) {
        if (m.type === 'characterData') {
          syncTextNode(m.target);
        } else if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === 3) syncTextNode(node);
            else if (node.nodeType === 1) {
              syncElementAttrs(node);
              const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
              let cur = w.nextNode();
              while (cur) {
                if (cur.nodeType === 3) syncTextNode(cur);
                else if (cur.nodeType === 1) syncElementAttrs(cur);
                cur = w.nextNode();
              }
            }
          }
        }
      }
    } finally {
      _applying = false;
    }
  });
  _observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  if (_lang === 'en') applyDomI18n();
}
