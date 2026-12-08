// 《蚁后帝国》V12 多平台 SDK 与商业化策略适配层
// 打包脚本 scripts/build_multiplatform.mjs 会按构建目标将 BUILD_PLATFORM 写入：
// 'itch' | 'gamejolt' | 'newgrounds' | 'crazygames' | 'poki' | 'web_mirror' | 'cn_4399' | 'wechat_minigame'
export const BUILD_PLATFORM = 'web_mirror';

export const PLATFORM_META = {
  itch:            { id: 'itch',            name: 'itch.io',          externalLinks: true,  ads: false, defaultLang: 'auto' },
  gamejolt:        { id: 'gamejolt',        name: 'Game Jolt',        externalLinks: true,  ads: false, defaultLang: 'en'   },
  newgrounds:      { id: 'newgrounds',      name: 'Newgrounds',       externalLinks: true,  ads: false, defaultLang: 'en'   },
  crazygames:      { id: 'crazygames',      name: 'CrazyGames',       externalLinks: false, ads: true,  defaultLang: 'en'   },
  poki:            { id: 'poki',            name: 'Poki',             externalLinks: false, ads: true,  defaultLang: 'en'   },
  web_mirror:      { id: 'web_mirror',      name: 'Web Mirror',       externalLinks: true,  ads: false, defaultLang: 'auto' },
  cn_4399:         { id: 'cn_4399',         name: '4399 H5',          externalLinks: false, ads: false, defaultLang: 'zh'   },
  wechat_minigame: { id: 'wechat_minigame', name: 'WeChat Minigame',  externalLinks: false, ads: false, defaultLang: 'zh'   }
};

let _sdkReady = false;
let _gameplayActive = false;
let _lastMidgameAt = 0;
let _muteHook = null;
let _adBusy = false;

export function getPlatformMeta() {
  return PLATFORM_META[BUILD_PLATFORM] || PLATFORM_META.itch;
}

export function allowsExternalLinks() {
  return !!getPlatformMeta().externalLinks;
}

export function isAdMonetizedPlatform() {
  return !!getPlatformMeta().ads;
}

export function getDefaultPlatformLang() {
  const def = getPlatformMeta().defaultLang;
  if (def === 'en' || def === 'zh') return def;
  try {
    const nav = (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage)) || 'zh';
    return /^zh\b/i.test(nav) ? 'zh' : 'en';
  } catch {
    return 'zh';
  }
}

export async function initPlatformSDK({ onMuteChange } = {}) {
  _muteHook = typeof onMuteChange === 'function' ? onMuteChange : null;
  try {
    if (BUILD_PLATFORM === 'crazygames' && typeof window !== 'undefined' && window.CrazyGames?.SDK) {
      await window.CrazyGames.SDK.init();
      window.CrazyGames.SDK.game?.loadingStop?.();
      _sdkReady = true;
      return { ok: true, sdk: 'crazygames-v3' };
    }
    if (BUILD_PLATFORM === 'poki' && typeof window !== 'undefined' && window.PokiSDK) {
      await window.PokiSDK.init();
      window.PokiSDK.gameLoadingFinished?.();
      _sdkReady = true;
      return { ok: true, sdk: 'poki-v2' };
    }
  } catch (err) {
    console.warn('[PlatformSDK] init fallback:', err);
  }
  _sdkReady = false;
  return { ok: true, sdk: BUILD_PLATFORM };
}

export function notifyGameplayStart() {
  if (_gameplayActive) return;
  _gameplayActive = true;
  try {
    if (BUILD_PLATFORM === 'crazygames' && _sdkReady) window.CrazyGames?.SDK?.game?.gameplayStart?.();
    else if (BUILD_PLATFORM === 'poki' && _sdkReady) window.PokiSDK?.gameplayStart?.();
  } catch {}
}

export function notifyGameplayStop() {
  if (!_gameplayActive) return;
  _gameplayActive = false;
  try {
    if (BUILD_PLATFORM === 'crazygames' && _sdkReady) window.CrazyGames?.SDK?.game?.gameplayStop?.();
    else if (BUILD_PLATFORM === 'poki' && _sdkReady) window.PokiSDK?.gameplayStop?.();
  } catch {}
}

export function notifyHappytime() {
  try {
    if (BUILD_PLATFORM === 'crazygames' && _sdkReady) window.CrazyGames?.SDK?.game?.happytime?.();
  } catch {}
}

export async function requestMidgameAd() {
  if (!isAdMonetizedPlatform() || _adBusy) return { shown: false };
  const now = Date.now();
  if (now - _lastMidgameAt < 120_000) return { shown: false, reason: 'cooldown' };
  _adBusy = true;
  notifyGameplayStop();
  if (_muteHook) _muteHook(true);
  try {
    if (BUILD_PLATFORM === 'crazygames' && _sdkReady && window.CrazyGames?.SDK?.ad) {
      await new Promise(resolve => {
        window.CrazyGames.SDK.ad.requestAd('midgame', {
          adFinished: () => resolve(true),
          adError: () => resolve(false)
        });
      });
      _lastMidgameAt = Date.now();
      return { shown: true };
    }
    if (BUILD_PLATFORM === 'poki' && _sdkReady && window.PokiSDK?.commercialBreak) {
      await window.PokiSDK.commercialBreak();
      _lastMidgameAt = Date.now();
      return { shown: true };
    }
  } catch {} finally {
    if (_muteHook) _muteHook(false);
    _adBusy = false;
  }
  return { shown: false };
}

export async function requestRewardedAd() {
  if (!isAdMonetizedPlatform()) return { ok: false, rewarded: false, msg: 'Rewarded ads only enabled on ad portals' };
  if (_adBusy) return { ok: false, rewarded: false, msg: 'Ad already in progress' };
  _adBusy = true;
  notifyGameplayStop();
  if (_muteHook) _muteHook(true);
  try {
    if (BUILD_PLATFORM === 'crazygames' && _sdkReady && window.CrazyGames?.SDK?.ad) {
      const ok = await new Promise(resolve => {
        window.CrazyGames.SDK.ad.requestAd('rewarded', {
          adFinished: () => resolve(true),
          adError: () => resolve(false)
        });
      });
      return { ok, rewarded: ok };
    }
    if (BUILD_PLATFORM === 'poki' && _sdkReady && window.PokiSDK?.rewardedBreak) {
      const ok = !!(await window.PokiSDK.rewardedBreak());
      return { ok, rewarded: ok };
    }
    // Local preview / sandbox fallback when SDK script isn't injected yet
    return { ok: true, rewarded: true, simulated: true };
  } catch {
    return { ok: false, rewarded: false };
  } finally {
    if (_muteHook) _muteHook(false);
    notifyGameplayStart();
    _adBusy = false;
  }
}
