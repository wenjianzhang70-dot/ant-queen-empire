// 《蚁后帝国》V12 渲染层：分块离屏缓存 + 黄金王茧/神将光环 + 无限生态圈与战争迷雾 + 6类大型地下场景 + 雷达小地图
import { CHUNK_SIZE, TILE_SZ, QUEEN_R, QUEEN_C, ZONE_TIERS, POI_TYPES, GENERAL_RARITIES, chunkCoord, localCoord, BUILDINGS, HATCHERY_META, EGG_META, SEASON_META, WORLD_NODES, TUTORIAL_STEPS } from './state.js';
import { DUEL_CENTER, DUEL_RADIUS } from './battle.js';
import { trText } from './i18n.js';

const UI_FONT = '"Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
const MONO_FONT = '"Cascadia Mono", "Consolas", "Microsoft YaHei", monospace';

export const ALL_SPRITE_KEYS = [
  'tile_soil_0','tile_soil_1','tile_soil_2','tile_soil_3',
  'tile_hard_0','tile_hard_1','tile_spring',
  'tile_floor_0','tile_floor_1','tile_floor_2','tile_floor_3',
  'tile_turf_0','tile_turf_1','tile_turf_2','tile_turf_3',
  'prop_rock_a','prop_rock_b','prop_grass_a',
  'bldg_fungus','bldg_shield_pool','bldg_acid_pool','bldg_wind_nest','bldg_molt_pool','bldg_workshop',
  'cocoon_purple',
  'egg_white','egg_blue','egg_purple','egg_gold',
  'item_fungus','item_honeydew','item_beetle_core','item_acid_sac','item_mantis_blade','item_royal_jelly',
  'ant_worker_f0','ant_worker_f1','ant_shield_f0','ant_shield_f1',
  'ant_acid_f0','ant_acid_f1','ant_assassin_f0','ant_assassin_f1',
  'ant_enemy_soldier_f0','ant_enemy_soldier_f1','ant_enemy_acid_f0','ant_enemy_acid_f1',
  'enemy_spider_f0','enemy_spider_f1',
  'general_royal_f0','general_royal_f1','general_mantis_f0','general_mantis_f1','general_enemy_f0','general_enemy_f1',
  'boss_mantis_f0','boss_mantis_f1',
  'ant_queen_f0','ant_queen_f1'
];

export class PixelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (this.ctx && typeof this.ctx.fillText === 'function') {
      const _origFill = this.ctx.fillText.bind(this.ctx);
      const _origStroke = this.ctx.strokeText.bind(this.ctx);
      const _origMeasure = this.ctx.measureText.bind(this.ctx);
      this.ctx.fillText = (text, ...args) => _origFill(trText(text), ...args);
      this.ctx.strokeText = (text, ...args) => _origStroke(trText(text), ...args);
      this.ctx.measureText = text => _origMeasure(trText(text));
    }
    this.scale = 1.5; // 640x360 逻辑坐标 -> 960x540 CSS 显示坐标
    this.dpr = 1;
    this.resizeHiDPI();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.resizeHiDPI());
    }
    this.ctx.imageSmoothingEnabled = false;
    this.imgs = {};
    this.whiteCache = {};
    this.loaded = 0;

    // V11 无限世界高性能核心：分块离屏地形缓存 (LRU) + 三场景缓存 + 单帧 HiDPI 合批渲染队列
    this._chunkCache = new Map();
    this._frameCounter = 0;
    this._battleBgCanvas = null;
    this._battleBgKey = '';
    this._mapBgCanvas = null;
    this._mapBgLoaded = -1;
    this._hiQueue = [];

    for (const k of ALL_SPRITE_KEYS) {
      const im = new Image();
      im.src = `./assets/pxl/sprites/${k}.png`;
      im.onload = () => {
        this.loaded++;
        this._buildWhiteMask(k, im);
      };
      this.imgs[k] = im;
    }
  }

  _makeOffscreen(w, h) {
    if (typeof document === 'undefined') return null;
    const oc = document.createElement('canvas');
    oc.width = w; oc.height = h;
    return oc;
  }

  resizeHiDPI() {
    const dpr = typeof window !== 'undefined' ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5)) : 1;
    const targetW = Math.round(960 * dpr);
    const targetH = Math.round(540 * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.dpr = dpr;
  }

  beginLogical() {
    if (!this.canvas.width) this.resizeHiDPI();
    const c = this.ctx;
    c.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, 0, 0);
    c.imageSmoothingEnabled = false;
    this._hiQueue.length = 0;
  }

  // 合批入队：整帧所有高清文字与徽章合并为 1 次 HiDPI 上下文切换！
  _queueHi(fn) {
    this._hiQueue.push(fn);
  }

  _flushHi(offsetX = 0, offsetY = 0) {
    const q = this._hiQueue;
    if (!q.length) return;
    const c = this.ctx;
    c.save();
    c.setTransform(
      this.dpr, 0, 0, this.dpr,
      Math.round(offsetX * this.scale * this.dpr),
      Math.round(offsetY * this.scale * this.dpr)
    );
    c.imageSmoothingEnabled = true;
    for (let i = 0; i < q.length; i++) q[i](c, this.scale);
    c.restore();
    c.imageSmoothingEnabled = false;
    q.length = 0;
  }

  // 保留兼容接口（单次调用）
  inHiDPI(fn, offsetX = 0, offsetY = 0) {
    this._queueHi(fn);
    this._flushHi(offsetX, offsetY);
  }

  strokeFillText(c, text, x, y, fill, stroke = '#120e1c', lineWidth = 3) {
    c.lineJoin = 'round';
    c.lineWidth = lineWidth;
    c.strokeStyle = stroke;
    c.strokeText(text, Math.round(x), Math.round(y));
    c.fillStyle = fill;
    c.fillText(text, Math.round(x), Math.round(y));
  }

  _buildWhiteMask(key, im) {
    if (key.startsWith('tile_')) return;
    const oc = document.createElement('canvas');
    oc.width = im.naturalWidth; oc.height = im.naturalHeight;
    const octx = oc.getContext('2d');
    octx.drawImage(im, 0, 0);
    octx.globalCompositeOperation = 'source-in';
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, oc.width, oc.height);
    this.whiteCache[key] = oc;
  }

  drawShadow(x, y, rx, ry) {
    const c = this.ctx;
    c.fillStyle = 'rgba(10, 7, 16, 0.42)';
    c.beginPath();
    c.ellipse(Math.round(x), Math.round(y + 4), rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  drawSpr(key, cx, cy, rot = 0, sx = 1, sy = 1, flash = false) {
    const im = flash && this.whiteCache[key] ? this.whiteCache[key] : this.imgs[key];
    if (!im) return;
    const w = im.naturalWidth || im.width;
    const h = im.naturalHeight || im.height;
    if (!w) return;
    const c = this.ctx;
    if (!rot && sx === 1 && sy === 1) {
      c.drawImage(im, Math.round(cx - w / 2), Math.round(cy - h / 2));
      return;
    }
    c.save();
    c.translate(Math.round(cx), Math.round(cy));
    if (rot) c.rotate(rot);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    c.drawImage(im, -Math.round(w / 2), -Math.round(h / 2));
    c.restore();
  }

  _getOrBakeChunk(state, cx, cy) {
    const chunk = state.getChunk(cx, cy, true);
    const key = chunk.key;
    const hit = this._chunkCache.get(key);
    if (hit && hit.ver === chunk.version && hit.loaded === this.loaded && hit.seed === state.worldSeed) {
      hit.lastUsed = this._frameCounter;
      return hit.oc;
    }
    const chunkPx = CHUNK_SIZE * TILE_SZ;
    const oc = (hit && hit.oc) || this._makeOffscreen(chunkPx, chunkPx);
    if (!oc) return null;
    const c = oc.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.fillStyle = '#0c0916';
    c.fillRect(0, 0, chunkPx, chunkPx);

    const baseR = cy * CHUNK_SIZE;
    const baseC = cx * CHUNK_SIZE;
    for (let lr = 0; lr < CHUNK_SIZE; lr++) {
      const r = baseR + lr;
      const py = lr * TILE_SZ;
      for (let lc = 0; lc < CHUNK_SIZE; lc++) {
        const col = baseC + lc;
        const px = lc * TILE_SZ;
        const cell = chunk.cells[lr * CHUNK_SIZE + lc];
        const zInfo = ZONE_TIERS[Math.min(5, cell.zoneTier || 0)];

        if (!cell.revealed) {
          c.fillStyle = zInfo.fogTint || '#0e0a18';
          c.fillRect(px, py, TILE_SZ, TILE_SZ);
          // 迷雾下微弱地质岩纹（隐约暗示环形生态区过渡）
          if (((r * 11 + col * 7) & 3) === 0) {
            c.fillStyle = 'rgba(255,255,255,0.025)';
            c.fillRect(px + ((col * 9) & 15) + 4, py + ((r * 13) & 15) + 4, 4, 2);
          }
          continue;
        }

        const isSoil = cell.type === 'soil';
        if (isSoil) {
          const tKey = (cell.zoneTier || 0) >= 1 ? `tile_hard_${cell.variant & 1}` : `tile_soil_${cell.variant}`;
          const im = this.imgs[tKey];
          if (im && im.naturalWidth) c.drawImage(im, px, py);
          else { c.fillStyle = '#2c201b'; c.fillRect(px, py, TILE_SZ, TILE_SZ); }
          if (zInfo.soilTint) {
            c.fillStyle = zInfo.soilTint;
            c.fillRect(px, py, TILE_SZ, TILE_SZ);
          }
          // 各环特色地质纹路（红泥树根 / 灰岩裂隙 / 玄武晶点 / 古都荧光脉 / 深渊熔金裂纹）
          const tier = cell.zoneTier || 0;
          if (tier === 1 && ((r + col * 3) & 3) === 0) {
            c.fillStyle = 'rgba(218, 124, 72, 0.35)';
            c.fillRect(px + 4, py + 12, 14, 2); c.fillRect(px + 14, py + 14, 2, 8);
          } else if (tier === 2 && ((r * 5 + col) & 3) === 1) {
            c.fillStyle = 'rgba(180, 212, 238, 0.22)';
            c.fillRect(px + 3, py + 8, 22, 1); c.fillRect(px + 16, py + 8, 1, 14);
          } else if (tier === 3) {
            if (((r * 7 + col * 5) & 3) === 0) {
              c.fillStyle = 'rgba(202, 152, 255, 0.55)';
              c.fillRect(px + 9, py + 10, 3, 3); c.fillRect(px + 20, py + 21, 2, 2);
            }
          } else if (tier === 4) {
            if (((r * 3 + col * 11) & 3) === 0) {
              c.fillStyle = 'rgba(88, 232, 200, 0.48)';
              c.fillRect(px + 6, py + 15, 6, 2); c.fillRect(px + 21, py + 7, 2, 5);
            }
          } else if (tier >= 5) {
            c.fillStyle = 'rgba(14, 6, 16, 0.25)';
            c.fillRect(px, py, TILE_SZ, TILE_SZ);
            if (((r * 7 + col * 13) & 3) === 0) {
              c.fillStyle = 'rgba(255, 138, 60, 0.68)';
              c.fillRect(px + 5, py + 14, 12, 2); c.fillRect(px + 15, py + 16, 8, 2);
            }
          }
          continue;
        }

        // 已挖通地面：普通土洞 / 水脉 / 遗迹墓穴石砖地板
        if (cell.type === 'poi_floor' || cell.type === 'poi_site') {
          const tpl = POI_TYPES[cell.poiKind] || POI_TYPES.lost_dynasty;
          c.fillStyle = tpl.floorCol;
          c.fillRect(px, py, TILE_SZ, TILE_SZ);
          c.strokeStyle = 'rgba(255, 241, 196, 0.12)';
          c.lineWidth = 1;
          c.strokeRect(px + 1.5, py + 1.5, TILE_SZ - 3, TILE_SZ - 3);
          if (cell.poiRole === 'pillar') {
            c.fillStyle = tpl.borderCol;
            c.fillRect(px + 5, py + 5, 8, 8);
            c.fillStyle = 'rgba(12, 8, 20, 0.5)';
            c.fillRect(px + 7, py + 7, 4, 4);
          }
        } else {
          const tKey = cell.type === 'spring' ? 'tile_spring' : `tile_floor_${cell.variant}`;
          const im = this.imgs[tKey];
          if (im && im.naturalWidth) c.drawImage(im, px, py);
          else { c.fillStyle = '#3a2b26'; c.fillRect(px, py, TILE_SZ, TILE_SZ); }
        }

        // 4 向洞壁立体阴影（自动跨分块读取邻格！）
        const nbUp = state.peekCell(r - 1, col);
        const nbDn = state.peekCell(r + 1, col);
        const nbLt = state.peekCell(r, col - 1);
        const nbRt = state.peekCell(r, col + 1);
        if (!nbUp || nbUp.type === 'soil') {
          c.fillStyle = '#120e1c'; c.fillRect(px, py, TILE_SZ, 3);
          c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(px, py + 3, TILE_SZ, 5);
        }
        if (!nbDn || nbDn.type === 'soil') {
          c.fillStyle = '#6f5344'; c.fillRect(px, py + TILE_SZ - 3, TILE_SZ, 2);
          c.fillStyle = '#120e1c'; c.fillRect(px, py + TILE_SZ - 1, TILE_SZ, 1);
        }
        if (!nbLt || nbLt.type === 'soil') {
          c.fillStyle = '#120e1c'; c.fillRect(px, py, 2, TILE_SZ);
          c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(px + 2, py, 3, TILE_SZ);
        }
        if (!nbRt || nbRt.type === 'soil') {
          c.fillStyle = '#120e1c'; c.fillRect(px + TILE_SZ - 2, py, 2, TILE_SZ);
          c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(px + TILE_SZ - 4, py, 2, TILE_SZ);
        }
      }
    }

    // 中央母巢块 (0,0) 预烘蚁后产房暖金地光
    if (cx === 0 && cy === 0) {
      const qx = 9.5 * TILE_SZ + 16, qy = 5.2 * TILE_SZ + 22;
      const warm = c.createRadialGradient(qx, qy, 14, qx, qy, 128);
      warm.addColorStop(0, 'rgba(255, 210, 87, 0.18)');
      warm.addColorStop(0.65, 'rgba(232, 148, 35, 0.06)');
      warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = warm;
      c.fillRect(qx - 130, qy - 130, 260, 260);
    }

    this._chunkCache.set(key, { oc, ver: chunk.version, loaded: this.loaded, seed: state.worldSeed, lastUsed: this._frameCounter });
    // LRU 上限保护：最多缓存 84 块离屏分块（防止无限探索占满显存）
    if (this._chunkCache.size > 84) {
      let oldestK = null, oldestF = Infinity;
      for (const [k, v] of this._chunkCache) {
        if (v.lastUsed < oldestF) { oldestF = v.lastUsed; oldestK = k; }
      }
      if (oldestK) this._chunkCache.delete(oldestK);
    }
    return oc;
  }

  _drawPoiLandmark(c, kind, cx, cy, claimed, clock) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    const tpl = POI_TYPES[kind] || POI_TYPES.lost_dynasty;
    c.save();
    c.translate(cx, cy);
    if (!claimed) {
      c.fillStyle = tpl.color;
      c.globalAlpha = 0.16 + pulse * 0.14;
      c.beginPath(); c.arc(0, 0, 17 + pulse * 3, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    if (kind === 'mushroom_grove') {
      c.fillStyle = '#2d7a64'; c.fillRect(-3, 0, 6, 10);
      c.fillStyle = claimed ? '#4a7a6e' : '#58e8c8';
      c.beginPath(); c.ellipse(0, -2, 13, 8, 0, Math.PI, Math.PI * 2); c.fill();
      c.fillStyle = '#e0fff8';
      c.fillRect(-6, -6, 3, 2); c.fillRect(2, -7, 3, 2); c.fillRect(6, -3, 2, 2);
    } else if (kind === 'beetle_tomb') {
      c.fillStyle = '#47556b'; c.fillRect(-11, -12, 22, 24);
      c.strokeStyle = claimed ? '#6a788c' : '#9ab8d6'; c.lineWidth = 1.6;
      c.strokeRect(-10, -11, 20, 22);
      c.fillStyle = claimed ? '#2b3342' : '#ffd257';
      c.fillRect(-4, -5, 8, 10);
      c.fillStyle = '#120e1c'; c.fillRect(-2, -2, 4, 4);
    } else if (kind === 'lost_dynasty') {
      c.fillStyle = '#5c4632'; c.fillRect(-12, 6, 24, 6);
      c.fillStyle = claimed ? '#7d6b58' : '#d9a45b';
      c.beginPath(); c.moveTo(-6, 6); c.lineTo(-4, -12); c.lineTo(0, -15); c.lineTo(4, -12); c.lineTo(6, 6); c.closePath(); c.fill();
      if (!claimed) {
        c.fillStyle = '#fff1a8'; c.fillRect(-1.5, -8, 3, 9);
      }
    } else if (kind === 'amber_cavern') {
      c.fillStyle = claimed ? '#7d5b2c' : '#f2a629';
      c.beginPath(); c.moveTo(0, -14); c.lineTo(10, -2); c.lineTo(7, 11); c.lineTo(-7, 11); c.lineTo(-10, -2); c.closePath(); c.fill();
      c.fillStyle = claimed ? '#9e7c48' : '#fff1a8';
      c.beginPath(); c.moveTo(0, -10); c.lineTo(4, -2); c.lineTo(0, 6); c.lineTo(-4, -2); c.closePath(); c.fill();
    } else if (kind === 'rival_outpost') {
      c.fillStyle = '#4f202c'; c.fillRect(-12, -8, 24, 18);
      c.strokeStyle = claimed ? '#784854' : '#ff7878'; c.lineWidth = 1.6;
      c.strokeRect(-11, -7, 22, 16);
      c.fillStyle = claimed ? '#6b4d55' : '#ffd257'; c.fillRect(-11, -1, 22, 3);
      c.fillStyle = '#ff5c6c'; c.fillRect(-2, -13, 10, 6);
      c.fillStyle = '#c4baa8'; c.fillRect(-3, -14, 2, 16);
    } else {
      // insect_altar
      c.strokeStyle = claimed ? '#685485' : '#dab8ff'; c.lineWidth = 1.4;
      c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.stroke();
      const rot = clock * (claimed ? 0.4 : 1.8);
      c.rotate(rot);
      c.fillStyle = claimed ? '#503d6b' : '#b680ff';
      c.fillRect(-6, -6, 12, 12);
      c.fillStyle = claimed ? '#8f7eb0' : '#fff1a8';
      c.fillRect(-2.5, -2.5, 5, 5);
    }
    c.restore();
  }

  // ===================== 1. 无限平面洞穴 + 迷雾 + 6类大型地下场景 + 自由缩放与全局战略缩览 =====================
  renderNest(state, nestActors, hoverCell, clock, buildTarget = null, buildPreview = null, cam = null) {
    this._frameCounter++;
    this.beginLogical();
    const c = this.ctx;
    const activeCam = cam || { x: 320, y: 180, zoom: 1.0, overview: false };
    const z = activeCam.zoom || 1.0;
    const isOverview = z < 0.50 || !!activeCam.overview;
    const w2sx = wx => (wx - activeCam.x) * z + 320;
    const w2sy = wy => (wy - activeCam.y) * z + 180;
    const w2hx = wx => ((wx - activeCam.x) * z + 320) * this.scale;
    const w2hy = wy => ((wy - activeCam.y) * z + 180) * this.scale;

    let nsx = 0, nsy = 0;
    if (nestActors.shake > 0.01) {
      const mag = nestActors.shake * nestActors.shake * 5.5;
      nsx = Math.round(Math.sin(clock * 46) * mag);
      nsy = Math.round(Math.cos(clock * 54) * mag);
    }
    c.fillStyle = '#0c0916';
    c.fillRect(0, 0, 640, 360);

    // 视口裁剪范围（只遍历和绘制屏幕内可见的分块与格子，无限地图恒定 60fps！）
    const halfW = 320 / z + TILE_SZ * 2;
    const halfH = 180 / z + TILE_SZ * 2;
    const minC = Math.floor((activeCam.x - halfW) / TILE_SZ);
    const maxC = Math.floor((activeCam.x + halfW) / TILE_SZ);
    const minR = Math.floor((activeCam.y - halfH) / TILE_SZ);
    const maxR = Math.floor((activeCam.y + halfH) / TILE_SZ);
    const minCx = chunkCoord(minC), maxCx = chunkCoord(maxC);
    const minCy = chunkCoord(minR), maxCy = chunkCoord(maxR);
    const chunkPx = CHUNK_SIZE * TILE_SZ;

    c.save();
    c.translate(320 + nsx, 180 + nsy);
    c.scale(z, z);
    c.translate(-activeCam.x, -activeCam.y);

    // 1. 静态地形分块 Blit（每块 16×16 预烘，通常仅 4~9 次 drawImage！）
    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const oc = this._getOrBakeChunk(state, cx, cy);
        if (oc) c.drawImage(oc, cx * chunkPx, cy * chunkPx);
      }
    }

    // 1.2 可见区域动态地块叠加层（水脉涟漪 / 盲盒与隐藏遗迹微光 / 掘土裂纹与进度）
    if (!isOverview) {
      for (let r = minR; r <= maxR; r++) {
        for (let col = minC; col <= maxC; col++) {
          const cell = state.peekCell(r, col);
          if (!cell || !cell.revealed) continue;
          const px = col * TILE_SZ, py = r * TILE_SZ;
          if (cell.type === 'spring') {
            const p1 = (clock * 0.7 + col * 0.3) % 1;
            const p2 = (clock * 0.7 + col * 0.3 + 0.5) % 1;
            c.strokeStyle = `rgba(122, 208, 255, ${(1 - p1) * 0.65})`;
            c.lineWidth = 1.2;
            c.beginPath(); c.arc(px + 16, py + 16, 4 + p1 * 10, 0, Math.PI * 2); c.stroke();
            c.strokeStyle = `rgba(180, 235, 255, ${(1 - p2) * 0.5})`;
            c.beginPath(); c.arc(px + 16, py + 16, 4 + p2 * 10, 0, Math.PI * 2); c.stroke();
            c.fillStyle = '#e0f7ff';
            c.fillRect(px + 12 + Math.round(Math.sin(clock * 4 + r) * 2), py + 11, 2, 2);
          } else if (cell.type === 'poi_site') {
            this._drawPoiLandmark(c, cell.poiKind, px + 16, py + 16, !!cell.poiClaimed, clock);
            if (!cell.poiClaimed && z >= 0.65) {
              const tpl = POI_TYPES[cell.poiKind] || POI_TYPES.lost_dynasty;
              const bob = Math.sin(clock * 4.5) * 2;
              this._queueHi((hc) => {
                const hx = w2hx(px + 16), hy = w2hy(py - 5 + bob);
                hc.font = `bold 11.5px ${UI_FONT}`;
                hc.textAlign = 'center';
                this.strokeFillText(hc, `${tpl.icon} 点击探索`, hx, hy, tpl.color, '#120e1c', 3);
              });
            }
          } else if (cell.type === 'soil') {
            // 紧邻洞穴的暗土盲盒微光 / 隐藏大型墓穴遗朝的古壁共振微光！
            const adj = state.isAdjacentToCarved(r, col);
            if (adj && (cell.poiHint || cell.poiId)) {
              const pKind = cell.poiKind || cell.poiHint;
              const tpl = POI_TYPES[pKind] || POI_TYPES.lost_dynasty;
              const pulse = 0.45 + 0.5 * Math.sin(clock * 5 + r + col);
              c.fillStyle = tpl.color;
              c.globalAlpha = 0.22 + pulse * 0.24;
              c.fillRect(px + 3, py + 3, TILE_SZ - 6, TILE_SZ - 6);
              c.globalAlpha = 0.85;
              c.strokeStyle = tpl.color; c.lineWidth = 1.4;
              c.strokeRect(px + 3, py + 3, TILE_SZ - 6, TILE_SZ - 6);
              c.globalAlpha = 1;
              if (z >= 0.72) {
                this._queueHi((hc) => {
                  hc.font = `bold 11px ${UI_FONT}`; hc.textAlign = 'center';
                  this.strokeFillText(hc, tpl.icon, w2hx(px + 16), w2hy(py + 20), tpl.color, '#120e1c', 2.5);
                });
              }
            } else if (adj && cell.hidden) {
              const pulse = 0.45 + 0.45 * Math.sin(clock * 4.5 + r + col);
              const cx = px + 16, cy = py + 16;
              if (cell.hidden === 'spring') {
                c.fillStyle = `rgba(122, 208, 255, ${pulse * 0.52})`;
                c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
                c.strokeStyle = `rgba(180, 235, 255, ${pulse * 0.8})`; c.lineWidth = 1;
                c.beginPath(); c.arc(cx, cy, 4 + pulse * 4, 0, Math.PI * 2); c.stroke();
                c.fillStyle = '#e0f7ff'; c.fillRect(cx - 1, cy - 3, 2, 5);
              } else if (cell.hidden === 'amber_vein') {
                c.fillStyle = `rgba(255, 210, 87, ${pulse * 0.55})`;
                c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
                c.save(); c.translate(cx, cy); c.rotate(Math.PI / 4);
                c.fillStyle = '#ffd257'; c.fillRect(-3.5, -3.5, 7, 7);
                c.fillStyle = '#fff9d6'; c.fillRect(-1.5, -1.5, 3, 3);
                c.restore();
              } else if (cell.hidden === 'grub') {
                const wig = Math.sin(clock * 7 + r) * 1.3;
                c.fillStyle = `rgba(158, 255, 133, ${pulse * 0.48})`;
                c.beginPath(); c.arc(cx, cy, 8, 0, Math.PI * 2); c.fill();
                c.fillStyle = '#9eff85'; c.fillRect(cx - 4 + wig, cy - 2, 8, 4);
                c.fillStyle = '#fff1a8'; c.fillRect(cx - 2 + wig, cy - 1, 2, 2);
              } else if (cell.hidden === 'spider_lair') {
                const jx = Math.sin(clock * 22 + col) * 1.2;
                c.fillStyle = `rgba(212, 53, 69, ${0.26 + pulse * 0.34})`;
                c.fillRect(px + 3, py + 3, TILE_SZ - 6, TILE_SZ - 6);
                c.strokeStyle = 'rgba(255, 190, 190, 0.45)'; c.lineWidth = 0.8;
                c.beginPath(); c.moveTo(px + 4, py + 4); c.lineTo(px + 28, py + 28); c.moveTo(px + 28, py + 4); c.lineTo(px + 4, py + 28); c.stroke();
                c.strokeStyle = '#ff7878'; c.lineWidth = 1.5;
                c.beginPath(); c.moveTo(cx - 7 + jx, cy - 5); c.lineTo(cx + jx, cy); c.lineTo(cx + 6 + jx, cy + 6); c.stroke();
                this._queueHi((hc) => {
                  hc.font = `bold 13px ${MONO_FONT}`; hc.textAlign = 'center';
                  this.strokeFillText(hc, '!', w2hx(cx), w2hy(cy - 3), '#ff7878', '#120e1c', 2.5);
                });
              } else if (cell.hidden === 'ancient_relic') {
                c.fillStyle = `rgba(218, 184, 255, ${pulse * 0.52})`;
                c.beginPath(); c.arc(cx, cy, 8.5, 0, Math.PI * 2); c.fill();
                c.strokeStyle = '#dab8ff'; c.lineWidth = 1.2;
                c.beginPath(); c.arc(cx, cy, 5 + pulse * 3, 0, Math.PI * 2); c.stroke();
                this._queueHi((hc) => {
                  hc.font = `bold 12px ${UI_FONT}`; hc.textAlign = 'center';
                  this.strokeFillText(hc, '✦', w2hx(cx), w2hy(cy + 3), '#dab8ff', '#120e1c', 2.5);
                });
              } else if (cell.hidden === 'royal_cache') {
                c.fillStyle = `rgba(255, 210, 87, ${0.32 + pulse * 0.45})`;
                c.beginPath(); c.arc(cx, cy, 9, 0, Math.PI * 2); c.fill();
                c.strokeStyle = '#fff1a8'; c.lineWidth = 1.3;
                c.strokeRect(cx - 4.5, cy - 4.5, 9, 9);
                this._queueHi((hc) => {
                  hc.font = `bold 11px ${UI_FONT}`; hc.textAlign = 'center';
                  this.strokeFillText(hc, '🏺', w2hx(cx), w2hy(cy + 4), '#ffd257', '#120e1c', 2.5);
                });
              }
            }
            if (cell.digging) {
              const ratio = Math.min(1, cell.digProgress / Math.max(0.1, cell.digDuration));
              if (!cell.digActive) {
                c.fillStyle = 'rgba(255, 210, 87, 0.16)';
                c.fillRect(px + 2, py + 2, TILE_SZ - 4, TILE_SZ - 4);
                c.save();
                c.setLineDash([4, 3]);
                c.strokeStyle = '#ffd257'; c.lineWidth = 1.5;
                c.strokeRect(px + 2, py + 2, TILE_SZ - 4, TILE_SZ - 4);
                c.restore();
                if (z >= 0.68) {
                  this._queueHi((hc) => {
                    const cxH = w2hx(px + 16), cyH = w2hy(py + 16);
                    const bw = 42, bh = 16;
                    hc.fillStyle = 'rgba(14, 10, 24, 0.94)';
                    hc.fillRect(Math.round(cxH - bw / 2), Math.round(cyH - bh / 2), bw, bh);
                    hc.strokeStyle = '#ffd257'; hc.lineWidth = 1.1;
                    hc.strokeRect(Math.round(cxH - bw / 2) + 0.5, Math.round(cyH - bh / 2) + 0.5, bw - 1, bh - 1);
                    hc.font = `bold 11px ${UI_FONT}`;
                    hc.textAlign = 'center'; hc.textBaseline = 'middle';
                    hc.fillStyle = '#ffd257';
                    hc.fillText('赶路中', cxH, cyH + 0.5);
                  });
                }
              } else {
                const dj = Math.sin(clock * 38 + col) * 0.9;
                c.fillStyle = 'rgba(255, 210, 87, 0.24)';
                c.fillRect(px + 2 + dj, py + 2, TILE_SZ - 4, TILE_SZ - 4);
                c.strokeStyle = '#120e1c'; c.lineWidth = 1.4;
                c.beginPath();
                const mx = px + 16 + dj, my = py + 15;
                if (ratio > 0.15) { c.moveTo(mx, my); c.lineTo(mx - 6, my - 5); c.lineTo(mx - 10, my - 2); }
                if (ratio > 0.45) { c.moveTo(mx, my); c.lineTo(mx + 7, my - 4); c.lineTo(mx + 11, my + 2); }
                if (ratio > 0.72) { c.moveTo(mx, my); c.lineTo(mx - 3, my + 7); c.moveTo(mx + 2, my - 2); c.lineTo(mx + 5, my + 8); }
                c.stroke();
                c.strokeStyle = '#ffd257'; c.lineWidth = 1.5;
                c.strokeRect(px + 2 + dj, py + 2, TILE_SZ - 4, TILE_SZ - 4);
                c.fillStyle = '#120e1c'; c.fillRect(px + 3, py + 22, TILE_SZ - 6, 6);
                c.fillStyle = ratio > 0.75 ? '#9eff85' : '#ffd257';
                c.fillRect(px + 4, py + 23, Math.round((TILE_SZ - 8) * ratio), 4);
                if (z >= 0.65) {
                  const left = Math.max(0, cell.digDuration - cell.digProgress).toFixed(1);
                  this._queueHi((hc) => {
                    const cxH = w2hx(px + 16), cyH = w2hy(py + 11);
                    const bw = 38, bh = 16;
                    hc.fillStyle = 'rgba(14, 10, 24, 0.94)';
                    hc.fillRect(Math.round(cxH - bw / 2), Math.round(cyH - bh / 2), bw, bh);
                    hc.strokeStyle = '#fff1a8'; hc.lineWidth = 1.1;
                    hc.strokeRect(Math.round(cxH - bw / 2) + 0.5, Math.round(cyH - bh / 2) + 0.5, bw - 1, bh - 1);
                    hc.font = `bold 11px ${MONO_FONT}`;
                    hc.textAlign = 'center'; hc.textBaseline = 'middle';
                    hc.fillStyle = '#fff1a8';
                    hc.fillText(`${left}s`, cxH, cyH + 0.5);
                  });
                }
              }
            }
          }
        }
      }
    }

    // 2. 实体建筑 + 施工中工地蓝图 + 升阶进度 + 荧光中继灯柱 + 差异化专属特效
    for (let r = minR; r <= maxR; r++) {
      for (let col = minC; col <= maxC; col++) {
        const cellObj = state.peekCell(r, col);
        if (!cellObj || !cellObj.revealed) continue;
        if (cellObj.constructing) {
          const ct = cellObj.constructing;
          const bSpec = BUILDINGS[ct.key];
          const cx = col * TILE_SZ + 16, cy = r * TILE_SZ + 16;
          const ratio = Math.min(1, ct.progress / Math.max(0.1, ct.duration));
          const left = Math.max(0, ct.duration - ct.progress).toFixed(1);
          const colSite = ct.workerOnSite ? '#9eff85' : '#ffd257';
          c.save();
          c.fillStyle = ct.workerOnSite ? 'rgba(158, 255, 133, 0.14)' : 'rgba(255, 210, 87, 0.12)';
          c.fillRect(col * TILE_SZ + 2, r * TILE_SZ + 2, TILE_SZ - 4, TILE_SZ - 4);
          c.setLineDash([4, 2]);
          c.strokeStyle = colSite; c.lineWidth = 1.5;
          c.strokeRect(col * TILE_SZ + 2, r * TILE_SZ + 2, TILE_SZ - 4, TILE_SZ - 4);
          c.setLineDash([]);
          if (bSpec) {
            c.globalAlpha = 0.34 + ratio * 0.50;
            this.drawSpr(bSpec.sprite, cx, cy + (1 - ratio) * 4, 0, 0.85, 0.50 + ratio * 0.50);
            c.globalAlpha = 1;
          }
          c.fillStyle = '#120e1c'; c.fillRect(col * TILE_SZ + 3, r * TILE_SZ + 23, TILE_SZ - 6, 5);
          c.fillStyle = colSite; c.fillRect(col * TILE_SZ + 4, r * TILE_SZ + 24, Math.round((TILE_SZ - 8) * ratio), 3);
          c.restore();
          if (!isOverview && z >= 0.65) {
            this._queueHi((hc) => {
              const cxH = w2hx(cx), cyH = w2hy(r * TILE_SZ + 8);
              const bw = 42, bh = 16;
              hc.fillStyle = 'rgba(14, 10, 24, 0.94)'; hc.fillRect(Math.round(cxH - bw / 2), Math.round(cyH - bh / 2), bw, bh);
              hc.strokeStyle = colSite; hc.lineWidth = 1.1; hc.strokeRect(Math.round(cxH - bw / 2) + 0.5, Math.round(cyH - bh / 2) + 0.5, bw - 1, bh - 1);
              hc.font = `bold 10.5px ${MONO_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
              hc.fillStyle = colSite; hc.fillText(`🔨${left}s`, cxH, cyH + 0.5);
            });
          }
          continue;
        }
        const t = cellObj.type;
        if (!BUILDINGS[t]) continue;
        const cx = col * TILE_SZ + 16, cy = r * TILE_SZ + 16;
        const popAnim = nestActors.buildPops && nestActors.buildPops.find(bp => bp.r === r && bp.c === col);
        const bScale = popAnim ? (1 + Math.sin(popAnim.t * Math.PI) * 0.28) : 1;

        const glowCol = t === 'acid_pool' || t === 'acid_turret' ? 'rgba(68,201,94,0.26)'
          : t === 'molt_pool' ? 'rgba(169,108,230,0.26)'
          : t === 'wind_nest' ? 'rgba(212,53,69,0.26)'
          : t === 'shield_pool' ? 'rgba(255,210,87,0.24)'
          : t === 'sanitizer' ? 'rgba(107,224,200,0.28)'
          : t === 'outpost_lamp' ? 'rgba(122, 238, 224, 0.34)'
          : t === 'barricade' ? 'rgba(214,158,92,0.28)'
          : 'rgba(232,148,35,0.20)';
        c.fillStyle = glowCol;
        c.beginPath(); c.arc(cx, cy, (t === 'outpost_lamp' ? 24 : 17) + Math.sin(clock * 2.5 + col) * 1.5, 0, Math.PI * 2); c.fill();

        if (t === 'shield_pool') {
          c.strokeStyle = `rgba(255, 210, 87, ${0.42 + Math.sin(clock * 3.5) * 0.22})`;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(cx, cy, 14.5, 0, Math.PI * 2); c.stroke();
        } else if (t === 'wind_nest') {
          const rotA = clock * 3.2 + col;
          c.strokeStyle = 'rgba(255, 120, 120, 0.72)'; c.lineWidth = 1.4;
          c.beginPath(); c.arc(cx, cy, 14.5, rotA, rotA + 1.2); c.stroke();
          c.beginPath(); c.arc(cx, cy, 14.5, rotA + Math.PI, rotA + Math.PI + 1.2); c.stroke();
        } else if (t === 'molt_pool') {
          c.strokeStyle = `rgba(218, 184, 255, ${0.45 + Math.sin(clock * 4) * 0.25})`;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(cx, cy, 14 + Math.sin(clock * 3) * 1.2, 0, Math.PI * 2); c.stroke();
        }

        if (t === 'barricade') {
          c.save(); c.translate(cx, cy); c.scale(bScale, bScale);
          c.fillStyle = '#5c3c28'; c.fillRect(-13, -10, 26, 20);
          c.strokeStyle = '#d9a45b'; c.lineWidth = 2; c.strokeRect(-12, -9, 24, 18);
          c.fillStyle = '#3d2518'; c.fillRect(-9, -5, 18, 10);
          c.fillStyle = '#fff1a8';
          for (const [sx, sy] of [[-12,-12],[0,-13],[12,-12],[-12,11],[0,12],[12,11]]) {
            c.fillRect(sx - 1.5, sy - 1.5, 3, 3);
          }
          c.restore();
        } else if (t === 'acid_turret') {
          c.save(); c.translate(cx, cy); c.scale(bScale, bScale);
          c.fillStyle = '#241b30'; c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#9eff85'; c.lineWidth = 1.6; c.stroke();
          const aim = Math.sin(clock * 2.2 + col) * 1.2;
          c.rotate(aim);
          c.fillStyle = '#44c95e'; c.fillRect(-3, -12, 6, 12);
          c.fillStyle = '#d8ffd0'; c.beginPath(); c.arc(0, -10, 2.6, 0, Math.PI * 2); c.fill();
          c.restore();
        } else if (t === 'sanitizer') {
          c.save(); c.translate(cx, cy); c.scale(bScale, bScale);
          c.fillStyle = '#183638'; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#6be0c8'; c.lineWidth = 1.6; c.stroke();
          const rot = clock * 2.6;
          c.strokeStyle = 'rgba(158, 255, 224, 0.85)'; c.lineWidth = 1.8;
          for (let k = 0; k < 3; k++) {
            c.beginPath(); c.arc(0, 0, 7, rot + k * 2.1, rot + k * 2.1 + 1.0); c.stroke();
          }
          c.fillStyle = '#e0fff8'; c.beginPath(); c.arc(0, 0, 2.5, 0, Math.PI * 2); c.fill();
          c.restore();
        } else if (t === 'outpost_lamp') {
          c.save(); c.translate(cx, cy); c.scale(bScale, bScale);
          c.fillStyle = '#2c2238'; c.fillRect(-5, 3, 10, 8);
          c.fillStyle = '#52e0c4'; c.fillRect(-3, -6, 6, 10);
          c.fillStyle = '#fff9d6'; c.beginPath(); c.arc(0, -7, 5 + Math.sin(clock * 4 + col) * 0.8, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(82, 224, 196, 0.72)'; c.lineWidth = 1.4;
          c.beginPath(); c.arc(0, -7, 9 + Math.sin(clock * 3) * 1.4, 0, Math.PI * 2); c.stroke();
          c.restore();
        } else {
          this.drawSpr(BUILDINGS[t].sprite, cx, cy, 0, bScale, bScale);
        }

        const bLv = cellObj.level || 1;
        if (cellObj.upgrading) {
          const up = cellObj.upgrading;
          const uRatio = Math.min(1, up.progress / Math.max(0.1, up.duration));
          const uLeft = Math.max(0, up.duration - up.progress).toFixed(1);
          c.save();
          c.setLineDash([3, 2]);
          c.strokeStyle = '#ffd257'; c.lineWidth = 1.8;
          c.strokeRect(col * TILE_SZ + 1.5, r * TILE_SZ + 1.5, TILE_SZ - 3, TILE_SZ - 3);
          c.setLineDash([]);
          c.fillStyle = '#120e1c'; c.fillRect(col * TILE_SZ + 3, r * TILE_SZ + 24, TILE_SZ - 6, 5);
          c.fillStyle = '#ffd257'; c.fillRect(col * TILE_SZ + 4, r * TILE_SZ + 25, Math.round((TILE_SZ - 8) * uRatio), 3);
          c.restore();
          if (!isOverview && z >= 0.65) {
            this._queueHi((hc) => {
              const cxH = w2hx(cx), cyH = w2hy(r * TILE_SZ + 7);
              const bw = 42, bh = 16;
              hc.fillStyle = 'rgba(20, 14, 28, 0.95)'; hc.fillRect(Math.round(cxH - bw / 2), Math.round(cyH - bh / 2), bw, bh);
              hc.strokeStyle = '#ffd257'; hc.lineWidth = 1.1; hc.strokeRect(Math.round(cxH - bw / 2) + 0.5, Math.round(cyH - bh / 2) + 0.5, bw - 1, bh - 1);
              hc.font = `bold 10.5px ${MONO_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
              hc.fillStyle = '#ffd257'; hc.fillText(`⬆${uLeft}s`, cxH, cyH + 0.5);
            });
          }
        }
        if (bLv >= 3) {
          c.strokeStyle = `rgba(255, 210, 87, ${0.5 + Math.sin(clock * 5 + col) * 0.35})`;
          c.lineWidth = 1.6;
          c.strokeRect(col * TILE_SZ + 1.5, r * TILE_SZ + 1.5, TILE_SZ - 3, TILE_SZ - 3);
        }
        if (!isOverview && z >= 0.72) {
          if (bLv >= 2) {
            this._queueHi((hc) => {
              const txt = bLv >= 3 ? 'III' : 'II';
              const bx = Math.round(w2hx(cx + 3)), by = Math.round(w2hy(cy + 6));
              hc.fillStyle = 'rgba(18, 12, 26, 0.92)'; hc.fillRect(bx, by, 18, 13);
              hc.strokeStyle = bLv >= 3 ? '#ffd257' : '#7ad0ff'; hc.lineWidth = 1;
              hc.strokeRect(bx + 0.5, by + 0.5, 17, 12);
              hc.font = `bold 10px ${MONO_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
              hc.fillStyle = bLv >= 3 ? '#ffd257' : '#7ad0ff'; hc.fillText(txt, bx + 9, by + 7);
            });
          }
          const hm = HATCHERY_META[t];
          if (hm && !state.cocoons.some(co => co.r === r && co.c === col)) {
            this._queueHi((hc) => {
              const bx = Math.round(w2hx(cx - 15)), by = Math.round(w2hy(cy + 5));
              hc.fillStyle = 'rgba(14, 10, 24, 0.92)'; hc.fillRect(bx, by, 16, 15);
              hc.strokeStyle = hm.color; hc.lineWidth = 1.1; hc.strokeRect(bx + 0.5, by + 0.5, 15, 14);
              hc.font = `bold 11px ${UI_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
              hc.fillStyle = hm.color; hc.fillText(hm.tag, bx + 8, by + 8);
            });
          }
          const syn = state.getCellSynergy(r, col, t);
          if ((t === 'fungus' && syn.mul !== 1.0) || syn.cluster) {
            this._queueHi((hc) => {
              hc.font = `bold 11.5px ${MONO_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
              const badge = t === 'fungus' && syn.mul > 1.0 ? { txt: '2x', col: '#7ad0ff', w: 22 }
                : t === 'fungus' && syn.mul < 1.0 ? { txt: '-50', col: '#ff7878', w: 26 }
                : { txt: '★', col: '#ffd257', w: 18 };
              const bx = Math.round(w2hx(cx + 2)), by = Math.round(w2hy(cy - 16));
              hc.fillStyle = 'rgba(18,14,28,0.92)'; hc.fillRect(bx, by, badge.w, 15);
              hc.strokeStyle = badge.col; hc.lineWidth = 1; hc.strokeRect(bx + 0.5, by + 0.5, badge.w - 1, 14);
              hc.fillStyle = badge.col; hc.fillText(badge.txt, bx + badge.w / 2, by + 8);
            });
          }
        }
        if (cellObj.maxHp && cellObj.hp < cellObj.maxHp) {
          this._drawHpBar(cx - 12, cy - 15, 24, cellObj.hp / cellObj.maxHp, true);
        }
        if (!isOverview) {
          if (t === 'acid_pool') {
            for (let b = 0; b < 3; b++) {
              const p = (clock * 0.9 + b * 0.33 + r * 0.2) % 1;
              const bx = cx - 6 + b * 6, by = cy + 6 - p * 16;
              c.strokeStyle = `rgba(158, 255, 133, ${(1 - p) * 0.85})`; c.lineWidth = 1;
              c.beginPath(); c.arc(bx, by, 1.5 + p * 2, 0, Math.PI * 2); c.stroke();
            }
          } else if (t === 'fungus') {
            const synF = state.getCellSynergy(r, col, 'fungus');
            const spCnt = synF.mul > 1 ? 3 : 1;
            for (let b = 0; b < spCnt; b++) {
              const p = (clock * 0.65 + b * 0.37 + col) % 1;
              c.fillStyle = synF.mul > 1 ? `rgba(122, 208, 255, ${(1 - p) * 0.9})` : `rgba(158, 255, 133, ${(1 - p) * 0.7})`;
              c.fillRect(cx - 5 + b * 5 + Math.sin(clock * 3 + b) * 2, cy + 4 - p * 16, 2, 2);
            }
          } else if (t === 'workshop') {
            const p = (clock * 0.75 + col) % 1;
            c.fillStyle = `rgba(255, 226, 130, ${(1 - p) * 0.75})`;
            c.fillRect(cx + Math.sin(clock * 4) * 3, cy - 2 - p * 12, 2.5, 2.5);
          }
        }
      }
    }

    // 3. 皇家蚁后 + 脚下卵堆（在世界坐标 (320, 180) 处随相机平滑移动缩放！）
    const qx = 9.5 * TILE_SZ + 16, qy = 5.2 * TILE_SZ + 14;
    if (nestActors.invaders.length > 0) {
      c.fillStyle = `rgba(255, 78, 92, ${0.14 + Math.sin(clock * 7) * 0.08})`;
      c.beginPath(); c.arc(qx, qy + 8, 62, 0, Math.PI * 2); c.fill();
    }
    this.drawShadow(qx, qy + 12, 26, 36);
    const laying = state.eggQueue && state.eggQueue.length > 0;
    const qFrame = Math.floor(clock * (laying ? 4.2 : 2.0)) & 1;
    this.drawSpr(`ant_queen_f${qFrame}`, qx, qy, 0, 1 + (laying ? Math.sin(clock * 7) * 0.03 : 0), 1 + Math.sin(clock * (laying ? 7 : 3.0)) * (laying ? 0.04 : 0.025), nestActors.queenFlash > 0);
    if (state.queenHp < state.queenMaxHp || nestActors.invaders.length > 0) {
      this._drawHpBar(qx - 26, qy - 46, 52, state.queenHp / state.queenMaxHp, true);
    }
    if (laying && !isOverview) {
      const head = state.eggQueue[0];
      const eRatio = Math.min(1, head.timer / Math.max(0.1, head.duration));
      const eLeft = Math.max(0, head.duration - head.timer).toFixed(1);
      c.save();
      c.strokeStyle = head.color || '#ffd257'; c.lineWidth = 1.4;
      c.globalAlpha = 0.45 + 0.35 * Math.sin(clock * 6);
      c.beginPath(); c.arc(qx, qy + 6, 30 + Math.sin(clock * 5) * 2, 0, Math.PI * 2); c.stroke();
      c.restore();
      this._queueHi((hc) => {
        const qTxt = `🥚 孕育 ${head.label} · ${eLeft}s${state.eggQueue.length > 1 ? ` (+${state.eggQueue.length - 1})` : ''}`;
        hc.font = `bold 11.5px ${UI_FONT}`;
        const bw = Math.max(126, Math.ceil(hc.measureText(qTxt).width) + 16);
        const bx = Math.round(w2hx(qx) - bw / 2), by = Math.round(w2hy(qy - 42));
        hc.fillStyle = 'rgba(16, 12, 28, 0.94)'; hc.fillRect(bx, by, bw, 22);
        hc.strokeStyle = head.color || '#ffd257'; hc.lineWidth = 1.2; hc.strokeRect(bx + 0.5, by + 0.5, bw - 1, 21);
        hc.fillStyle = '#241b35'; hc.fillRect(bx + 4, by + 16, bw - 8, 3);
        hc.fillStyle = head.color || '#ffd257'; hc.fillRect(bx + 4, by + 16, Math.round((bw - 8) * eRatio), 3);
        hc.textAlign = 'center'; hc.textBaseline = 'top';
        hc.fillStyle = head.color || '#ffd257'; hc.fillText(qTxt, bx + bw / 2, by + 2);
      });
    }

    // 皇家育卵托盘（世界坐标 248..392, 224..258；缩览模式自动淡化防杂乱）
    if (!isOverview) {
      const eggTrayHov = !!(hoverCell && hoverCell.eggKey);
      c.fillStyle = eggTrayHov ? 'rgba(30, 22, 46, 0.94)' : 'rgba(16, 12, 26, 0.88)';
      c.fillRect(248, 224, 144, 34);
      c.strokeStyle = eggTrayHov ? '#ffd257' : '#6e3610'; c.lineWidth = eggTrayHov ? 1.5 : 1;
      c.strokeRect(248, 224, 144, 34);

      const eggTiers = ['white', 'blue', 'purple', 'gold'];
      for (let i = 0; i < 4; i++) {
        const em = EGG_META[eggTiers[i]];
        const ex = 266 + i * 36, ey = 236;
        const cnt = state.eggs[em.key];
        const isHovEgg = hoverCell && hoverCell.eggKey === em.key;
        if (isHovEgg) {
          c.fillStyle = 'rgba(255, 210, 87, 0.22)';
          c.fillRect(ex - 16, 225, 34, 32);
        }
        c.globalAlpha = cnt > 0 ? 1 : 0.42;
        if (cnt > 0) this.drawShadow(ex - 4, ey + 4, 5, 3);
        this.drawSpr(em.sprite, ex - 4, ey + (cnt > 0 ? Math.sin(clock * 3 + i) * 1.0 : 0), 0, 0.88, 0.88);
        c.globalAlpha = 1;
        if (z >= 0.72) {
          this._queueHi((hc) => {
            const bx = Math.round(w2hx(ex + 1)), by = Math.round(w2hy(ey - 5));
            const bw = cnt >= 10 ? 20 : 16, bh = 14;
            hc.fillStyle = '#120e1c'; hc.fillRect(bx, by, bw, bh);
            hc.strokeStyle = cnt > 0 ? em.color : '#4d3931'; hc.lineWidth = 1.1;
            hc.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
            hc.font = `bold 11px ${MONO_FONT}`; hc.textAlign = 'center'; hc.textBaseline = 'middle';
            hc.fillStyle = cnt > 0 ? em.color : '#737d94'; hc.fillText(`${cnt}`, bx + bw / 2, by + bh / 2 + 0.5);
            hc.font = `bold 10.5px ${UI_FONT}`; hc.fillStyle = cnt > 0 ? em.color : '#9c9286';
            hc.fillText(em.shortTag, w2hx(ex), Math.round(w2hy(ey + 15)));
          });
        }
      }
    }

    // 4. 全兵种真实孵化茧（按视口裁剪）
    const tileCocoonIdx = new Map();
    for (const co of state.cocoons) {
      if (co.r < minR || co.r > maxR || co.c < minC || co.c > maxC) continue;
      const kPos = `${co.r},${co.c}`;
      const idxOnTile = tileCocoonIdx.get(kPos) || 0;
      tileCocoonIdx.set(kPos, idxOnTile + 1);
      const offX = idxOnTile === 0 ? 0 : (idxOnTile % 2 === 1 ? 7 : -7);
      const cx = co.c * TILE_SZ + 16 + offX, cy = co.r * TILE_SZ + 14;
      const ratio = Math.min(1, co.timer / Math.max(0.1, co.maxTimer));
      const left = Math.max(0, co.maxTimer - co.timer).toFixed(1);
      const pulseFreq = ratio > 0.75 ? 11.5 : (4.5 + ratio * 3.5);
      const bounce = Math.abs(Math.sin(clock * pulseFreq + co.id)) * (1.5 + ratio * 2.3);
      const wig = ratio > 0.72 ? Math.sin(clock * 26 + co.id) * 0.14 : 0;
      const isWorker = co.role === 'worker';
      const isGeneral = co.role === 'general';
      const hKey = co.role === 'shield' ? 'shield_pool' : co.role === 'acid' ? 'acid_pool' : 'wind_nest';
      const hm = (isWorker || isGeneral) ? null : HATCHERY_META[hKey];
      const glowCol = isGeneral ? 'rgba(255, 210, 87, 0.56)' : (isWorker ? 'rgba(245, 239, 225, 0.35)' : (hm ? hm.cocoonGlow : 'rgba(169,108,230,0.45)'));
      const ringCol = isGeneral ? '#ffd257' : (isWorker ? '#f5efe1' : (co.tier === 'purple' ? '#dab8ff' : (hm ? hm.cocoonColor : '#7ad0ff')));
      const tagTxt = isGeneral ? '👑将' : (isWorker ? '工' : (hm ? hm.tag : '兵'));
      const growScale = (isGeneral ? 0.92 : 0.74) + ratio * 0.34;
      c.fillStyle = glowCol;
      c.beginPath(); c.arc(cx, cy, (isGeneral ? 13 : 10) + ratio * 3.5 + bounce * 0.4, 0, Math.PI * 2); c.fill();
      if (isGeneral) {
        c.strokeStyle = `rgba(255, 225, 120, ${0.45 + 0.45 * Math.sin(clock * 8)})`;
        c.lineWidth = 1.6;
        c.beginPath(); c.arc(cx, cy - bounce, 13.5, 0, Math.PI * 2); c.stroke();
      }
      c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(cx, cy - bounce, isGeneral ? 11.2 : 9.5, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = ringCol; c.lineWidth = isGeneral ? 2.4 : 2.0;
      c.beginPath(); c.arc(cx, cy - bounce, isGeneral ? 11.2 : 9.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio); c.stroke();
      this.drawSpr(isGeneral ? 'egg_gold' : (isWorker ? 'egg_white' : 'cocoon_purple'), cx, cy - bounce, wig, growScale, growScale);
      if (!isOverview && z >= 0.65) {
        this._queueHi((hc) => {
          const lbl = `${co.tier === 'purple' ? '★' : ''}${tagTxt} ${left}s`;
          hc.font = `bold 10.5px ${MONO_FONT}`; hc.textAlign = 'center';
          this.strokeFillText(hc, lbl, w2hx(cx), w2hy(cy - (isGeneral ? 15 : 12) - bounce), ringCol, '#120e1c', 2.6);
        });
      }
    }

    // 5. 巡逻与叼物工蚁 / 6. 留守禁卫兵 / 7. 入侵敌怪与弹幕
    for (const w of nestActors.workers) {
      const wf = Math.floor(clock * 9 + w.phase) & 1;
      this.drawShadow(w.x, w.y + 3, 7, 4);
      this.drawSpr(`ant_worker_f${wf}`, w.x, w.y, w.angle, 0.88, 0.88);
      if (w.carryTex) {
        this.drawSpr(w.carryTex, w.x + Math.sin(w.angle) * 11, w.y - Math.cos(w.angle) * 11, 0, 0.72, 0.72);
      }
    }
    const activeGen = state.getActiveGeneral ? state.getActiveGeneral() : state.general;
    for (const d of nestActors.defenders) {
      if (d.hp <= 0) continue;
      if (d.isGen && (!activeGen || activeGen.injured)) continue;
      const f = d.moving ? (Math.floor(clock * 10 + d.id) & 1) : 0;
      this.drawShadow(d.x, d.y + 4, d.isGen ? 15 : 9, d.isGen ? 9 : 5);
      if (d.isGen && activeGen) {
        const rCol = (GENERAL_RARITIES[activeGen.rarity] || GENERAL_RARITIES.rare).color;
        c.strokeStyle = rCol; c.lineWidth = 1.6;
        c.beginPath(); c.ellipse(d.x, d.y + 4, 15, 9, 0, 0, Math.PI * 2); c.stroke();
        if (activeGen.form === 'venom_lord') {
          c.fillStyle = `rgba(175, 108, 255, ${0.18 + Math.sin(clock * 5) * 0.08})`;
          c.beginPath(); c.arc(d.x, d.y, 14, 0, Math.PI * 2); c.fill();
        }
      }
      const texKey = d.isGen
        ? `${activeGen.form === 'mantis' ? 'general_mantis' : 'general_royal'}_f${f}`
        : `ant_${d.role}_f${f}`;
      this.drawSpr(texKey, d.x, d.y, d.angle, d.isGen ? 0.76 : 0.82, d.isGen ? 0.76 : 0.82, d.flash > 0);
      if (nestActors.invaders.length > 0) this._drawHpBar(d.x - 10, d.y - 16, 20, d.hp / d.maxHp, true);
    }
    for (const inv of nestActors.invaders) {
      if (inv.hp <= 0) continue;
      const f = Math.floor(clock * 11 + inv.id) & 1;
      const sc = inv.isHeavy ? 1.12 : 0.9;
      this.drawShadow(inv.x, inv.y + 4, inv.isHeavy ? 13 : 11, 6);
      if (inv.isHeavy) {
        c.strokeStyle = 'rgba(255, 210, 87, 0.85)'; c.lineWidth = 1.6;
        c.beginPath(); c.arc(inv.x, inv.y, 13, 0, Math.PI * 2); c.stroke();
      } else if (inv.isRanged) {
        c.strokeStyle = 'rgba(158, 255, 133, 0.75)'; c.lineWidth = 1.4;
        c.beginPath(); c.arc(inv.x, inv.y, 11, 0, Math.PI * 2); c.stroke();
      }
      this.drawSpr(`${inv.baseTex}_f${f}`, inv.x, inv.y, inv.angle, sc, sc, inv.flash > 0);
      this._drawHpBar(inv.x - 11, inv.y - 18, 22, inv.hp / inv.maxHp, false);
    }
    if (nestActors.projectiles && nestActors.projectiles.length) {
      for (const p of nestActors.projectiles) {
        c.fillStyle = p.color || '#9eff85';
        c.beginPath(); c.arc(p.x, p.y, 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff9d6';
        c.beginPath(); c.arc(p.x, p.y, 1.8, 0, Math.PI * 2); c.fill();
      }
    }

    // 7.6 地质探脉雷达信标（指向迷雾中隐藏的墓穴/失落遗朝！）
    if (state.poiPing) {
      const pp = state.poiPing;
      const px = pp.c * TILE_SZ + 16, py = pp.r * TILE_SZ + 16;
      const pulse = (clock * 1.1) % 1;
      c.strokeStyle = pp.color || '#58e8c8';
      c.lineWidth = 2.0 / Math.max(0.35, z);
      c.globalAlpha = 1 - pulse;
      c.beginPath(); c.arc(px, py, (10 + pulse * 42) / Math.max(0.45, z), 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.9;
      c.beginPath(); c.arc(px, py, 10 / Math.max(0.45, z), 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
      const sx = w2sx(px), sy = w2sy(py);
      const onScreen = sx >= 16 && sx <= 624 && sy >= 36 && sy <= 330;
      this._queueHi((hc) => {
        if (onScreen) {
          hc.font = `bold 12px ${UI_FONT}`; hc.textAlign = 'center';
          this.strokeFillText(hc, `📡 ${pp.icon}${pp.name} (${Math.ceil(pp.ttl)}s)`, sx * this.scale, (sy - 16) * this.scale, pp.color || '#58e8c8', '#120e1c', 3);
        } else {
          // 屏幕边缘指向箭头，引导玩家向未探索遗迹方向滚屏与掘进！
          const ang = Math.atan2(sy - 180, sx - 320);
          const ex = Math.max(76, Math.min(564, 320 + Math.cos(ang) * 265));
          const ey = Math.max(54, Math.min(312, 180 + Math.sin(ang) * 135));
          const dist = Math.round(Math.hypot(pp.c - activeCam.x / TILE_SZ, pp.r - activeCam.y / TILE_SZ));
          const txt = `📡 ${pp.icon}${pp.name} · ${dist}格`;
          hc.font = `bold 11.5px ${UI_FONT}`;
          const tw = Math.ceil(hc.measureText(txt).width) + 16;
          const bx = Math.round(ex * this.scale - tw / 2), by = Math.round(ey * this.scale - 11);
          hc.fillStyle = 'rgba(16, 12, 28, 0.94)'; hc.fillRect(bx, by, tw, 22);
          hc.strokeStyle = pp.color || '#58e8c8'; hc.lineWidth = 1.4; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 21);
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = pp.color || '#58e8c8'; hc.fillText(txt, bx + tw / 2, by + 11.5);
        }
      });
    }

    // 7.9 战略缩览模式：绘制环形难度边界虚线圈 + 已发现全部地下奇观地标徽标！
    if (isOverview) {
      c.save();
      c.setLineDash([12, 8]);
      c.lineWidth = 1.8 / Math.max(0.2, z);
      for (let i = 0; i < 5; i++) {
        const zt = ZONE_TIERS[i];
        const radPx = zt.maxDist * TILE_SZ;
        c.strokeStyle = zt.color;
        c.globalAlpha = 0.42;
        c.beginPath(); c.arc(qx, qy, radPx, 0, Math.PI * 2); c.stroke();
        this._queueHi((hc) => {
          const lx = w2hx(qx), ly = w2hy(qy - radPx);
          if (lx > 20 && lx < 940 && ly > 44 && ly < 496) {
            hc.font = `bold 11px ${UI_FONT}`; hc.textAlign = 'center';
            this.strokeFillText(hc, `── ${zt.icon}${zt.name} ──`, lx, ly, zt.color, '#0c0916', 3);
          }
        });
      }
      c.restore();

      // 蚁后地标 + 已发现全部墓穴/遗朝/晶洞地标钉
      this._queueHi((hc) => {
        const qhx = w2hx(qx), qhy = w2hy(qy - 18);
        hc.font = `bold 12.5px ${UI_FONT}`; hc.textAlign = 'center';
        this.strokeFillText(hc, '👑 皇家母巢', qhx, qhy, '#ffd257', '#0c0916', 3.5);
        for (const poi of state.pois.values()) {
          if (!poi.discovered) continue;
          const px = w2hx(poi.centerC * TILE_SZ + 16), py = w2hy(poi.centerR * TILE_SZ + 8);
          if (px < 10 || px > 950 || py < 40 || py > 505) continue;
          const lbl = `${poi.icon} ${poi.name}${poi.claimed ? ' ✓' : ' !'}`;
          hc.font = `bold 11.5px ${UI_FONT}`;
          const tw = Math.ceil(hc.measureText(lbl).width) + 12;
          hc.fillStyle = poi.claimed ? 'rgba(20, 18, 30, 0.82)' : 'rgba(28, 18, 40, 0.94)';
          hc.fillRect(Math.round(px - tw / 2), Math.round(py - 10), tw, 20);
          hc.strokeStyle = poi.claimed ? '#78728a' : poi.color;
          hc.lineWidth = 1.2;
          hc.strokeRect(Math.round(px - tw / 2) + 0.5, Math.round(py - 10) + 0.5, tw - 1, 19);
          hc.textBaseline = 'middle';
          hc.fillStyle = poi.claimed ? '#a8a0b2' : poi.color;
          hc.fillText(lbl, px, py + 0.5);
        }
      });
    }

    // 8. 世界空间反馈波纹、粒子与飘字
    if (nestActors.rings) {
      for (const rg of nestActors.rings) {
        const a = Math.max(0, rg.ttl / rg.maxTtl);
        c.save(); c.globalAlpha = a;
        c.strokeStyle = rg.color; c.lineWidth = 1.5 + a * 1.5;
        c.beginPath(); c.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
    }
    for (const p of nestActors.particles) {
      c.fillStyle = p.color;
      c.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.size), Math.round(p.size));
    }
    if (nestActors.floats.length > 0 && !isOverview) {
      this._queueHi((hc) => {
        hc.font = `bold 13px ${UI_FONT}`; hc.textAlign = 'center';
        for (const f of nestActors.floats) {
          this.strokeFillText(hc, f.txt, w2hx(f.x), w2hy(f.y), f.color, '#120e1c', 3);
        }
      });
    }

    // 8.5 新手指引网格脉冲箭头高亮
    let activeTutTarget = null;
    if (state.tutorialStep < TUTORIAL_STEPS.length && !isOverview) {
      const tStep = TUTORIAL_STEPS[state.tutorialStep];
      if (tStep && tStep.target && tStep.target.type === 'cell') {
        const tgtCell = state.peekCell(tStep.target.r, tStep.target.c);
        if (tgtCell && !tgtCell.digging) {
          activeTutTarget = tStep.target;
          const tx = tStep.target.c * TILE_SZ, ty = tStep.target.r * TILE_SZ;
          const pulse = 0.5 + 0.5 * Math.sin(clock * 6);
          c.strokeStyle = `rgba(158, 255, 133, ${0.55 + pulse * 0.45})`;
          c.lineWidth = 2.5;
          c.strokeRect(tx - 1, ty - 1, TILE_SZ + 2, TILE_SZ + 2);
          this._queueHi((hc) => {
            hc.font = `bold 14px ${UI_FONT}`; hc.textAlign = 'center';
            this.strokeFillText(hc, '▼ 点这里', w2hx(tx + 16), w2hy(ty - 7 - pulse * 3), '#9eff85', '#120e1c', 3.5);
          });
        }
      }
    }

    // 8.8 悬停提示浮卡（支持无限坐标 + 生态圈难度预览 + 大型场景奇观信息！）
    if (!isOverview && hoverCell && hoverCell.eggKey && EGG_META[hoverCell.eggKey]) {
      const em = EGG_META[hoverCell.eggKey];
      const cnt = state.eggs[em.key];
      const costStr = em.hatchCost > 0 ? ` · 孵化耗 ${em.hatchCost} 菌粮` : ' · 在蜕皮池结王茧孕育将军';
      const l1 = `🥚 ${em.name} (余 ${cnt})${costStr}  [点此查看完整指南]`;
      const l2 = `用途：${em.use}`;
      this._queueHi((hc) => {
        hc.font = `bold 12px ${UI_FONT}`; const w1 = hc.measureText(l1).width;
        hc.font = `11.5px ${UI_FONT}`; const w2 = hc.measureText(l2).width;
        const bw = Math.min(540, Math.ceil(Math.max(w1, w2)) + 20);
        const bx = Math.max(10, Math.min(950 - bw, Math.round(w2hx(320) - bw / 2)));
        const by = Math.max(44, Math.round(w2hy(224)) - 46);
        hc.fillStyle = 'rgba(16, 12, 28, 0.96)'; hc.fillRect(bx, by, bw, 40);
        hc.strokeStyle = em.color; hc.lineWidth = 1.4; hc.strokeRect(bx + 0.5, by + 0.5, bw - 1, 39);
        hc.textAlign = 'left'; hc.textBaseline = 'top';
        hc.font = `bold 12px ${UI_FONT}`; hc.fillStyle = em.color; hc.fillText(l1, bx + 10, by + 5);
        hc.font = `11.5px ${UI_FONT}`; hc.fillStyle = '#f5efe1'; hc.fillText(l2, bx + 10, by + 22);
      });
    } else if (!isOverview && hoverCell && Number.isFinite(hoverCell.r) && Number.isFinite(hoverCell.c)) {
      const cell = state.peekCell(hoverCell.r, hoverCell.c);
      if (cell && cell.revealed) {
        const hx = hoverCell.c * TILE_SZ, hy = hoverCell.r * TILE_SZ;
        if (cell.type === 'soil' && cell.digging) {
          c.strokeStyle = '#ff7878'; c.lineWidth = 1.5;
          c.strokeRect(hx + 1, hy + 1, TILE_SZ - 2, TILE_SZ - 2);
          this._queueHi((hc) => {
            hc.font = `bold 12px ${UI_FONT}`;
            const tw = Math.ceil(hc.measureText('点此/右键取消退粮').width) + 14;
            const bx = Math.max(8, Math.min(952 - tw, Math.round(w2hx(hx + 16) - tw / 2)));
            const by = Math.max(42, Math.round(w2hy(hy - 14)));
            hc.fillStyle = 'rgba(16,12,26,0.94)'; hc.fillRect(bx, by, tw, 19);
            hc.strokeStyle = '#ff7878'; hc.lineWidth = 1.2; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 18);
            hc.textAlign = 'center'; hc.textBaseline = 'middle';
            hc.fillStyle = '#ff7878'; hc.fillText('点此/右键取消退粮', bx + tw / 2, by + 10);
          });
        } else if (state.canDig(hoverCell.r, hoverCell.c)) {
          const spec = state.getDigSpec(hoverCell.r, hoverCell.c);
          const danger = cell.hidden === 'spider_lair';
          const nearPoi = cell.poiHint || cell.poiId;
          c.strokeStyle = danger ? '#ff7878' : (nearPoi ? '#58e8c8' : spec.zone.color);
          c.lineWidth = 2;
          c.strokeRect(hx + 1, hy + 1, TILE_SZ - 2, TILE_SZ - 2);
          const wReq = spec.minWorkers > state.workersCount ? ` · 🔒需${spec.minWorkers}工蚁` : '';
          const poiTag = nearPoi ? ' · ✨后面似有古迹!' : '';
          const lampTag = spec.lampBoost ? ' 🔦提速' : '';
          const lbl = danger
            ? `⚠️盲蛛穴 -${spec.fungus}粮 ${spec.duration}s${wReq}`
            : `[${spec.zone.short}] -${spec.fungus}粮 · ${spec.duration}s${lampTag}${wReq}${poiTag}`;
          const col = danger ? '#ff7878' : (spec.minWorkers > state.workersCount ? '#ff9e9e' : (nearPoi ? '#58e8c8' : '#ffd257'));
          this._queueHi((hc) => {
            hc.font = `bold 11.5px ${UI_FONT}`;
            const tw = Math.ceil(hc.measureText(lbl).width) + 14;
            const bx = Math.max(8, Math.min(952 - tw, Math.round(w2hx(hx + 16) - tw / 2)));
            const by = Math.max(42, Math.round(w2hy(hy - 15)));
            hc.fillStyle = 'rgba(16,12,26,0.95)'; hc.fillRect(bx, by, tw, 20);
            hc.strokeStyle = col; hc.lineWidth = 1.2; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 19);
            hc.textAlign = 'center'; hc.textBaseline = 'middle';
            hc.fillStyle = col; hc.fillText(lbl, bx + tw / 2, by + 10.5);
          });
        } else if (cell.type !== 'soil') {
          c.strokeStyle = '#9eff85'; c.lineWidth = 1.5;
          c.strokeRect(hx + 1, hy + 1, TILE_SZ - 2, TILE_SZ - 2);
          if (cell.type === 'outpost_lamp') {
            const lampR = state.hasTech('dig_abyss') ? 9.5 : 5.5;
            c.strokeStyle = 'rgba(82, 224, 196, 0.36)';
            c.lineWidth = 1.4; c.setLineDash([4, 4]);
            c.beginPath(); c.arc(hx + 16, hy + 16, lampR * TILE_SZ, 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
          }
          if (BUILDINGS[cell.type] || cell.type === 'spring' || cell.type === 'floor' || cell.type === 'poi_floor' || cell.type === 'poi_site') {
            let title = '', detail = '', colTitle = '#ffd257', colDet = '#e2d9cb';
            if (cell.type === 'poi_site') {
              const poi = state.getPoi(cell.poiId);
              const tpl = POI_TYPES[cell.poiKind] || POI_TYPES.lost_dynasty;
              title = `${tpl.icon} ${tpl.name} (${poi ? poi.zoneName : '地下奇观'})`;
              detail = cell.poiClaimed ? '该地下场景奇观已探索完毕，周边石砖地可自由建城！' : '点击打开场景奇遇抉择：夺宝 / 破译 / 祭祀！';
              colTitle = tpl.color; colDet = cell.poiClaimed ? '#a8a0b2' : '#fff1a8';
            } else if (cell.constructing) {
              const ct = cell.constructing;
              const pct = Math.min(99, Math.round((ct.progress / Math.max(0.1, ct.duration)) * 100));
              const left = Math.max(0, ct.duration - ct.progress).toFixed(1);
              title = `🔨 施工中：${BUILDINGS[ct.key]?.name || '设施'} (${pct}%)`;
              detail = `${ct.workerOnSite ? '工蚁全力筑巢 1.0x' : '等工蚁赶来 0.45x'} · 剩 ${left}s · 点击查看或取消退料`;
              colTitle = ct.workerOnSite ? '#9eff85' : '#ffd257'; colDet = '#f5efe1';
            } else if (state.cocoons.some(co => co.r === hoverCell.r && co.c === hoverCell.c)) {
              const co = state.cocoons.find(x => x.r === hoverCell.r && x.c === hoverCell.c);
              const pct = Math.min(99, Math.round((co.timer / Math.max(0.1, co.maxTimer)) * 100));
              const left = Math.max(0, co.maxTimer - co.timer).toFixed(1);
              const rName = { worker: '内政工蚁', general: '👑皇家蚂蚁将军', shield: '巨颚盾蚁', acid: '喷酸蚁', assassin: '镰刀刺客' }[co.role] || '兵蚁';
              title = `🥚 孵化中：${co.role === 'general' ? '黄金王茧 · ' : (co.tier === 'purple' ? '★紫品 ' : '')}${rName} (${pct}%)`;
              detail = `剩余 ${left}s 破茧 · 点击虫茧轻拍可催孵 -1.0s`;
              colTitle = co.tier === 'purple' ? '#dab8ff' : '#ffd257'; colDet = '#9eff85';
            } else if (cell.type === 'spring') {
              title = '💧 地下水脉';
              detail = '紧邻空地建【真菌圃】产粮 +100% (2x)';
              colTitle = '#7ad0ff'; colDet = '#9eff85';
            } else if (cell.type === 'floor' || cell.type === 'poi_floor') {
              const nearSpring = state.getNeighbors(hoverCell.r, hoverCell.c).some(n => n.type === 'spring');
              title = cell.type === 'poi_floor' ? '🏛️ 古代遗迹空地（可建分基地）' : (nearSpring ? '💧 水脉黄金空地（可建造）' : '🏗️ 可建空地（已挖洞穴）');
              detail = nearSpring ? '点击打开建造菜单 · 建真菌圃享 2x 产粮！' : `点击打开建造菜单 · 粘土 ${state.clay} · 琥珀 ${state.amber}`;
              colTitle = nearSpring ? '#7ad0ff' : '#9eff85'; colDet = '#f5efe1';
            } else if (cell.upgrading) {
              const up = cell.upgrading;
              const left = Math.max(0, up.duration - up.progress).toFixed(1);
              title = `⬆️ 扩建中：${BUILDINGS[cell.type].name} → Lv.${up.nextLv}`;
              detail = `${up.workerOnSite ? '工蚁施工中 1.0x' : '缓速施工 0.45x'} · 剩 ${left}s · 点开可取消退料`;
              colTitle = '#ffd257'; colDet = '#f5efe1';
            } else {
              const b = BUILDINGS[cell.type];
              const syn = state.getCellSynergy(hoverCell.r, hoverCell.c, cell.type);
              title = b.name;
              if (cell.type === 'fungus') {
                const eff = Math.round(syn.mul * (state.hasTech('eco_fungus') ? 1.3 : 1) * (state.rainBuff > 0 ? 1.6 : 1) * 100);
                detail = syn.mul > 1 ? `效率 ${eff}% (💧水脉2x) · 点开管理/拆除`
                  : syn.mul < 1 ? `效率 ${eff}% (☣️酸池污染) · 建议拆除改建`
                  : `效率 ${eff}% · 贴水脉翻倍 · 点开管理/拆除`;
                colDet = syn.mul > 1 ? '#9eff85' : (syn.mul < 1 ? '#ff7878' : '#e2d9cb');
              } else if (cell.type === 'shield_pool' || cell.type === 'acid_pool' || cell.type === 'wind_nest') {
                detail = syn.cluster ? '★ 同类集群共振 (+12%属性/+35%速) · 点开孵兵' : '旁建同类激活集群+12% · 点开孵兵/拆除';
                colDet = syn.cluster ? '#ffd257' : '#e2d9cb';
              } else if (cell.type === 'outpost_lamp') {
                const lampR = state.hasTech('dig_abyss') ? 9.5 : 5.5;
                detail = `🔦 半径 ${lampR} 格挖土提速 +22% · 照亮大片深层迷雾`;
                colDet = '#52e0c4';
              } else {
                detail = '点击操作 · 支持拆除返还建材';
              }
            }
            const tutAbove = activeTutTarget && activeTutTarget.r === hoverCell.r - 1 && activeTutTarget.c === hoverCell.c;
            this._queueHi((hc) => {
              hc.font = `bold 13px ${UI_FONT}`; const w1 = hc.measureText(title).width;
              hc.font = `12px ${UI_FONT}`; const w2 = hc.measureText(detail).width;
              const tw = Math.ceil(Math.max(w1, w2)) + 20, th = 42;
              const hxS = w2hx(hx + 16), hyTop = w2hy(hy), hyBot = w2hy(hy + TILE_SZ);
              const bx = Math.max(10, Math.min(950 - tw, Math.round(hxS - tw / 2)));
              const by = (!tutAbove && hyTop > 92) ? Math.round(hyTop - th - 6) : Math.min(460, Math.round(hyBot + 6));
              hc.fillStyle = 'rgba(16, 12, 28, 0.96)'; hc.fillRect(bx, by, tw, th);
              hc.strokeStyle = '#e89423'; hc.lineWidth = 1.5; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, th - 1);
              hc.textAlign = 'left'; hc.textBaseline = 'top';
              hc.font = `bold 13px ${UI_FONT}`; hc.fillStyle = colTitle; hc.fillText(title, bx + 10, by + 6);
              hc.font = `12px ${UI_FONT}`; hc.fillStyle = colDet; hc.fillText(detail, bx + 10, by + 23);
            });
          }
        }
      }
    }

    // 8.9 建造选址高亮 + 悬停建筑实时画布蓝图与相邻协同连线预览（只扫视口内可见空地！）
    if (buildTarget && Number.isFinite(buildTarget.r) && Number.isFinite(buildTarget.c)) {
      const pulse = 0.5 + 0.5 * Math.sin(clock * 7);
      c.save();
      c.strokeStyle = 'rgba(158, 255, 133, 0.34)';
      c.lineWidth = 1;
      c.setLineDash([3, 3]);
      for (let r = minR; r <= maxR; r++) {
        for (let col = minC; col <= maxC; col++) {
          const fc = state.peekCell(r, col);
          if (fc && (fc.type === 'floor' || fc.type === 'poi_floor') && !fc.constructing && !(r === buildTarget.r && col === buildTarget.c)) {
            c.strokeRect(col * TILE_SZ + 2, r * TILE_SZ + 2, TILE_SZ - 4, TILE_SZ - 4);
          }
        }
      }
      c.setLineDash([]);
      const bx = buildTarget.c * TILE_SZ, by = buildTarget.r * TILE_SZ;
      const tcx = bx + 16, tcy = by + 16;
      c.fillStyle = `rgba(255, 210, 87, ${0.18 + pulse * 0.14})`;
      c.fillRect(bx + 1, by + 1, TILE_SZ - 2, TILE_SZ - 2);
      c.strokeStyle = '#ffd257'; c.lineWidth = 2.2;
      c.strokeRect(bx + 1, by + 1, TILE_SZ - 2, TILE_SZ - 2);

      if (buildPreview && BUILDINGS[buildPreview]) {
        const bSpec = BUILDINGS[buildPreview];
        if (bSpec.sprite) {
          c.globalAlpha = 0.65 + pulse * 0.2;
          this.drawSpr(bSpec.sprite, tcx, tcy, 0, 0.96, 0.96);
          c.globalAlpha = 1;
        }
        if (buildPreview === 'outpost_lamp') {
          const lampR = state.hasTech('dig_abyss') ? 9.5 : 5.5;
          c.strokeStyle = 'rgba(82, 224, 196, 0.6)'; c.lineWidth = 1.6; c.setLineDash([5, 4]);
          c.beginPath(); c.arc(tcx, tcy, lampR * TILE_SZ, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
        }
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = buildTarget.r + dr, nc = buildTarget.c + dc;
          const nb = state.peekCell(nr, nc);
          if (!nb) continue;
          let beam = null;
          if (buildPreview === 'fungus' && nb.type === 'spring') beam = { col: '#7ad0ff', lbl: '💧+100%' };
          else if (buildPreview === 'fungus' && nb.type === 'acid_pool' && state.faction !== 'venom') beam = { col: '#ff6b7a', lbl: '☣️-50%' };
          else if (buildPreview === 'acid_pool' && nb.type === 'fungus' && state.faction !== 'venom') beam = { col: '#ff6b7a', lbl: '☣️污染!' };
          else if ((buildPreview === 'shield_pool' || buildPreview === 'acid_pool' || buildPreview === 'wind_nest') && nb.type === buildPreview) {
            beam = { col: '#ffd257', lbl: '★+12%集群' };
          }
          if (beam) {
            const nx = nc * TILE_SZ + 16, ny = nr * TILE_SZ + 16;
            c.strokeStyle = beam.col; c.lineWidth = 2.4;
            c.setLineDash([5, 3]); c.lineDashOffset = -clock * 22;
            c.beginPath(); c.moveTo(tcx, tcy); c.lineTo(nx, ny); c.stroke();
            c.setLineDash([]);
            c.strokeRect(nc * TILE_SZ + 1, nr * TILE_SZ + 1, TILE_SZ - 2, TILE_SZ - 2);
            const mx = (tcx + nx) * 0.5, my = (tcy + ny) * 0.5;
            this._queueHi((hc) => {
              hc.font = `bold 11.5px ${UI_FONT}`; hc.textAlign = 'center';
              this.strokeFillText(hc, beam.lbl, w2hx(mx), w2hy(my), beam.col, '#120e1c', 3);
            });
          }
        }
      }
      c.restore();
      this._queueHi((hc) => {
        hc.font = `bold 11.5px ${UI_FONT}`; hc.textAlign = 'center';
        this.strokeFillText(hc, buildPreview && BUILDINGS[buildPreview] ? `🏗️ ${BUILDINGS[buildPreview].name}` : '🏗️ 选址', w2hx(tcx), w2hy(by - 4), '#ffd257', '#120e1c', 3);
      });
    }

    c.restore(); // 结束世界相机变换，回到屏幕 640×360 空间绘制屏幕氛围与 HUD 流光球！

    // 7.8 资源飞入顶栏 HUD 发光流光球（起点用相机投影到屏幕坐标，终点直飞顶栏！）
    if (nestActors.orbs && nestActors.orbs.length) {
      for (const ob of nestActors.orbs) {
        const t = Math.min(1, ob.t / ob.dur);
        const u = 1 - t;
        const sx = ob.screenSpace ? ob.sx : w2sx(ob.sx);
        const sy = ob.screenSpace ? ob.sy : w2sy(ob.sy);
        const mx = (sx + ob.tx) * 0.5 + (ob.arcOff || 0);
        const my = Math.min(sy, ob.ty) - 26;
        const ox = u * u * sx + 2 * u * t * mx + t * t * ob.tx;
        const oy = u * u * sy + 2 * u * t * my + t * t * ob.ty;
        c.fillStyle = ob.glow || 'rgba(255,210,87,0.35)';
        c.beginPath(); c.arc(ox, oy, 5.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = ob.color || '#ffd257';
        c.beginPath(); c.arc(ox, oy, 2.8, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff';
        c.fillRect(Math.round(ox - 1), Math.round(oy - 1), 1.5, 1.5);
      }
    }

    // 屏幕级微尘孢子 + 袭巢预警 + 低血红雾 + 天气/腐瘴氛围
    for (let i = 0; i < 12; i++) {
      const mx = (i * 59 + Math.sin(clock * 0.7 + i) * 26 + 640) % 640;
      const my = (i * 33 + clock * 7) % 360;
      c.fillStyle = i % 3 === 0 ? 'rgba(122, 208, 255, 0.22)' : 'rgba(255, 220, 120, 0.20)';
      c.fillRect(Math.round(mx), Math.round(my), 1.5, 1.5);
    }
    if (state.tutorialStep >= 2 && state.raidTimer <= 10 && nestActors.invaders.length === 0) {
      const pulse = 0.5 + 0.5 * Math.sin(clock * 9);
      const pm = state.getNextRaidMeta ? state.getNextRaidMeta() : null;
      c.strokeStyle = `rgba(255, 90, 90, ${0.4 + pulse * 0.55})`;
      c.lineWidth = 3;
      c.strokeRect(2, 2, 636, 356);
      if (pm) {
        this._queueHi((hc) => {
          const txt = `🚨 敌袭预警 ${Math.ceil(state.raidTimer)}s · ${pm.icon}${pm.name} 正在逼近！`;
          hc.font = `bold 13px ${UI_FONT}`;
          const tw = Math.ceil(hc.measureText(txt).width) + 22;
          const bx = Math.round(480 - tw / 2), by = 52;
          hc.fillStyle = 'rgba(42, 12, 20, 0.92)'; hc.fillRect(bx, by, tw, 24);
          hc.strokeStyle = pm.color; hc.lineWidth = 1.5; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 23);
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = '#fff1a8'; hc.fillText(txt, bx + tw / 2, by + 12.5);
        });
      }
    }
    if (state.queenHp / Math.max(1, state.queenMaxHp) < 0.35) {
      const a = 0.14 + Math.sin(clock * 6) * 0.08;
      c.strokeStyle = `rgba(255, 70, 85, ${a + 0.22})`;
      c.lineWidth = 8;
      c.strokeRect(4, 4, 632, 352);
    }
    if (state.rainBuff > 0) {
      c.strokeStyle = 'rgba(122, 208, 255, 0.28)'; c.lineWidth = 1;
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 53 + clock * 42) % 640);
        const ry = ((i * 37 + clock * 185) % 360);
        c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx - 3, ry + 9); c.stroke();
      }
    }
    if (state.season === 'cold') {
      c.fillStyle = 'rgba(122, 208, 255, 0.08)'; c.fillRect(0, 0, 640, 360);
      c.fillStyle = 'rgba(220, 245, 255, 0.55)';
      for (let i = 0; i < 22; i++) {
        const sx = ((i * 47 + Math.sin(clock * 1.4 + i) * 18) % 640 + 640) % 640;
        const sy = ((i * 31 + clock * 26) % 360);
        c.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    } else if (state.season === 'drought') {
      c.fillStyle = 'rgba(255, 160, 48, 0.07)'; c.fillRect(0, 0, 640, 360);
    }
    if (state.miasma >= 35) {
      const mAlpha = state.miasma >= 70 ? 0.16 : 0.07;
      c.fillStyle = `rgba(130, 210, 95, ${mAlpha})`; c.fillRect(0, 0, 640, 360);
      const puffCnt = state.miasma >= 70 ? 14 : 6;
      for (let i = 0; i < puffCnt; i++) {
        const px = ((i * 71 + clock * 14) % 640);
        const py = 72 + ((i * 43 + Math.sin(clock + i) * 16) % 210);
        c.fillStyle = state.miasma >= 70 ? 'rgba(175, 108, 230, 0.24)' : 'rgba(140, 230, 120, 0.18)';
        c.beginPath(); c.arc(px, py, 16 + (i % 3) * 6, 0, Math.PI * 2); c.fill();
      }
    }

    this._flushHi(0, 0);
  }

  // ===================== 1.5 右上角交互式无限地下雷达小地图 =====================
  renderMinimap(miniCanvas, state, nestActors, cam, clock) {
    if (!miniCanvas) return null;
    const mc = miniCanvas.getContext('2d');
    const W = miniCanvas.width, H = miniCanvas.height;
    mc.imageSmoothingEnabled = false;
    mc.fillStyle = '#0b0814';
    mc.fillRect(0, 0, W, H);

    const b = state.exploredBounds || { minR: 0, maxR: 10, minC: 0, maxC: 19 };
    const camMinC = Math.floor((cam.x - 320 / cam.zoom) / TILE_SZ);
    const camMaxC = Math.ceil((cam.x + 320 / cam.zoom) / TILE_SZ);
    const camMinR = Math.floor((cam.y - 180 / cam.zoom) / TILE_SZ);
    const camMaxR = Math.ceil((cam.y + 180 / cam.zoom) / TILE_SZ);
    const pad = 4;
    let minC = Math.min(b.minC, camMinC, QUEEN_C - 14) - pad;
    let maxC = Math.max(b.maxC, camMaxC, QUEEN_C + 14) + pad;
    let minR = Math.min(b.minR, camMinR, QUEEN_R - 9) - pad;
    let maxR = Math.max(b.maxR, camMaxR, QUEEN_R + 9) + pad;
    if (state.poiPing) {
      minC = Math.min(minC, state.poiPing.c - 3); maxC = Math.max(maxC, state.poiPing.c + 3);
      minR = Math.min(minR, state.poiPing.r - 3); maxR = Math.max(maxR, state.poiPing.r + 3);
    }

    const cols = Math.max(24, maxC - minC + 1);
    const rows = Math.max(16, maxR - minR + 1);
    const tilePx = Math.min((W - 6) / cols, (H - 6) / rows);
    const offX = (W - cols * tilePx) * 0.5;
    const offY = (H - rows * tilePx) * 0.5;
    const txOf = c => offX + (c - minC) * tilePx;
    const tyOf = r => offY + (r - minR) * tilePx;

    // 淡绘 1~4 环生态圈参考虚线
    const qmx = txOf(9.5), qmy = tyOf(5.2);
    mc.save();
    mc.lineWidth = 0.8;
    for (let i = 0; i < 4; i++) {
      mc.strokeStyle = ZONE_TIERS[i].color;
      mc.globalAlpha = 0.25;
      mc.beginPath(); mc.arc(qmx, qmy, ZONE_TIERS[i].maxDist * tilePx, 0, Math.PI * 2); mc.stroke();
    }
    mc.restore();

    const cellSz = Math.max(1.4, tilePx);
    for (const ch of state.chunks.values()) {
      if (!ch.hasModified && !ch.hasCarved) continue;
      const arr = ch.cells;
      for (let i = 0; i < arr.length; i++) {
        const cell = arr[i];
        if (!cell.revealed && cell.type === 'soil') continue;
        const x = txOf(cell.c), y = tyOf(cell.r);
        if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
        if (cell.type === 'soil') {
          mc.fillStyle = cell.digging ? '#ffd257' : (ZONE_TIERS[Math.min(5, cell.zoneTier || 0)].fogTint === '#14101f' ? '#241c30' : '#2a2038');
        } else if (cell.type === 'spring') {
          mc.fillStyle = '#58c8ff';
        } else if (cell.type === 'poi_site') {
          mc.fillStyle = (POI_TYPES[cell.poiKind] || POI_TYPES.lost_dynasty).color;
        } else if (cell.type === 'poi_floor') {
          mc.fillStyle = '#6f6582';
        } else if (cell.type === 'queen_core' || cell.type === 'queen_pad') {
          mc.fillStyle = '#ffd257';
        } else if (cell.type === 'outpost_lamp') {
          mc.fillStyle = '#52e0c4';
        } else if (BUILDINGS[cell.type]) {
          mc.fillStyle = cell.type === 'fungus' ? '#66db7a' : '#e89423';
        } else {
          mc.fillStyle = '#5c463b';
        }
        mc.fillRect(x, y, cellSz, cellSz);
      }
    }

    // 已发现地下场景奇观高光菱形
    for (const poi of state.pois.values()) {
      if (!poi.discovered) continue;
      const px = txOf(poi.centerC + 0.5), py = tyOf(poi.centerR + 0.5);
      mc.fillStyle = poi.claimed ? '#8f889e' : poi.color;
      mc.beginPath(); mc.arc(px, py, poi.claimed ? 2.4 : 3.2, 0, Math.PI * 2); mc.fill();
    }
    // 地质探脉雷达脉冲点
    if (state.poiPing) {
      const px = txOf(state.poiPing.c + 0.5), py = tyOf(state.poiPing.r + 0.5);
      const pr = 2.5 + ((clock * 5) % 6);
      mc.strokeStyle = state.poiPing.color || '#58e8c8';
      mc.lineWidth = 1.2;
      mc.beginPath(); mc.arc(px, py, pr, 0, Math.PI * 2); mc.stroke();
    }
    // 蚁后金点 + 入侵红点
    mc.fillStyle = '#fff1a8';
    mc.beginPath(); mc.arc(qmx, qmy, 3.0, 0, Math.PI * 2); mc.fill();
    if (nestActors.invaders && nestActors.invaders.length) {
      const blink = Math.sin(clock * 12) > 0;
      mc.fillStyle = blink ? '#ff5c6c' : '#ffd257';
      for (const inv of nestActors.invaders) {
        mc.fillRect(txOf(inv.x / TILE_SZ) - 1.5, tyOf(inv.y / TILE_SZ) - 1.5, 3, 3);
      }
    }

    // 实时相机视口框
    const vx = txOf((cam.x - 320 / cam.zoom) / TILE_SZ);
    const vy = tyOf((cam.y - 180 / cam.zoom) / TILE_SZ);
    const vw = (640 / cam.zoom / TILE_SZ) * tilePx;
    const vh = (360 / cam.zoom / TILE_SZ) * tilePx;
    mc.strokeStyle = cam.overview ? '#58e8c8' : '#fff1a8';
    mc.lineWidth = 1.2;
    mc.strokeRect(vx, vy, vw, vh);

    return { minC, minR, tilePx, offX, offY, W, H };
  }

  _bakeWorldMapBg() {
    if (!this._mapBgCanvas) this._mapBgCanvas = this._makeOffscreen(640, 360);
    const oc = this._mapBgCanvas;
    if (!oc) return;
    const c = oc.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let r = 0; r < 12; r++) {
      for (let col = 0; col < 20; col++) {
        const v = ((r * 13 + col * 7) & 3);
        const im = this.imgs[`tile_turf_${v}`];
        if (im && im.naturalWidth) c.drawImage(im, col * 32, r * 32);
      }
    }
    const southGlow = c.createRadialGradient(224, 300, 18, 224, 300, 170);
    southGlow.addColorStop(0, 'rgba(255, 224, 120, 0.22)');
    southGlow.addColorStop(1, 'rgba(255, 224, 120, 0)');
    c.fillStyle = southGlow; c.fillRect(0, 180, 480, 180);

    c.save();
    c.strokeStyle = 'rgba(84, 168, 224, 0.34)'; c.lineWidth = 14; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 196); c.quadraticCurveTo(140, 146, 260, 186); c.quadraticCurveTo(360, 212, 460, 154); c.stroke();
    c.restore();

    const northGlow = c.createLinearGradient(0, 0, 0, 152);
    northGlow.addColorStop(0, 'rgba(110, 20, 32, 0.78)');
    northGlow.addColorStop(0.6, 'rgba(92, 20, 32, 0.32)');
    northGlow.addColorStop(1, 'rgba(92, 20, 32, 0)');
    c.fillStyle = northGlow; c.fillRect(0, 0, 640, 152);

    const mapDecoRocks = [[118, 154], [230, 162], [338, 154], [430, 134], [52, 132]];
    const rockIm = this.imgs['prop_rock_b'];
    if (rockIm && rockIm.naturalWidth) {
      const rw = rockIm.naturalWidth, rh = rockIm.naturalHeight;
      for (const [rx, ry] of mapDecoRocks) {
        c.save(); c.translate(rx, ry); c.scale(0.72, 0.72);
        c.drawImage(rockIm, -Math.round(rw / 2), -Math.round(rh / 2));
        c.restore();
      }
    }
    const flowers = [[52, 298, '#fff1a8'], [178, 268, '#ff9ec6'], [274, 278, '#fff1a8'], [78, 224, '#9eff85'], [394, 290, '#fff1a8']];
    for (const [fx, fy, fcol] of flowers) { c.fillStyle = fcol; c.fillRect(fx, fy, 2.5, 2.5); }
    this._mapBgLoaded = this.loaded;
  }

  // ===================== 2. 12 节点生态分层庭院大沙盘（离屏缓存 + 单次 HiDPI 合批！） =====================
  renderWorldMap(state, selectedId, hoverId, clock, selectedSpotUid = null) {
    this.beginLogical();
    const c = this.ctx;

    if (!this._mapBgCanvas || this._mapBgLoaded !== this.loaded) this._bakeWorldMapBg();
    if (this._mapBgCanvas) c.drawImage(this._mapBgCanvas, 0, 0);

    // 溪流流动高光虚线 + 北部飘升火星
    c.save();
    c.strokeStyle = 'rgba(166, 228, 255, 0.34)'; c.lineWidth = 3; c.setLineDash([8, 10]);
    c.lineDashOffset = -clock * 14;
    c.beginPath(); c.moveTo(0, 196); c.quadraticCurveTo(140, 146, 260, 186); c.quadraticCurveTo(360, 212, 460, 154); c.stroke();
    c.setLineDash([]); c.restore();

    for (let i = 0; i < 14; i++) {
      const ex = 60 + ((i * 41 + Math.sin(clock * 2 + i) * 12) % 340);
      const ey = 128 - ((clock * 22 + i * 19) % 100);
      c.fillStyle = i % 2 === 0 ? 'rgba(255, 120, 80, 0.55)' : 'rgba(255, 210, 87, 0.48)';
      c.fillRect(Math.round(ex), Math.round(ey), 2, 2);
    }

    const mapDecoGrass = [[32, 272], [156, 294], [298, 296], [136, 216], [310, 218], [412, 236]];
    for (const [gx, gy] of mapDecoGrass) {
      this.drawSpr('prop_grass_a', gx, gy, Math.sin(clock * 2.2 + gx) * 0.08, 0.85, 0.85);
    }

    if (state.rainBuff > 0) {
      c.strokeStyle = 'rgba(122, 208, 255, 0.36)';
      c.lineWidth = 1;
      for (let i = 0; i < 36; i++) {
        const rx = ((i * 47 + clock * 65) % 640);
        const ry = ((i * 31 + clock * 240) % 360);
        c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx - 4, ry + 11); c.stroke();
      }
    }

    this._queueHi((hc, S) => {
      hc.font = `bold 13px ${UI_FONT}`;
      hc.fillStyle = 'rgba(255, 241, 168, 0.55)';
      hc.fillText('🌿 庭院草坪区', 12 * S, 298 * S);
      hc.fillText('🪨 石滩溪流线', 12 * S, 152 * S);
      hc.fillText('🔥 皇庭禁区', 12 * S, 76 * S);
    });

    // 1. 节点道路连线 + 真实爬行的叼蜜露工蚁商队！
    const drawnPairs = new Set();
    for (const node of WORLD_NODES) {
      for (const nbId of node.links) {
        const key = node.id < nbId ? `${node.id}-${nbId}` : `${nbId}-${node.id}`;
        if (drawnPairs.has(key)) continue;
        drawnPairs.add(key);
        const nb = WORLD_NODES[nbId];
        const bothCleared = state.clearedNodes.has(node.id) && state.clearedNodes.has(nbId);
        const eitherUnlocked = state.isNodeUnlocked(node.id) && state.isNodeUnlocked(nbId);

        c.beginPath();
        c.moveTo(node.x, node.y); c.lineTo(nb.x, nb.y);
        if (bothCleared) {
          c.strokeStyle = 'rgba(232, 148, 35, 0.88)'; c.lineWidth = 3; c.setLineDash([]);
        } else if (eitherUnlocked) {
          c.strokeStyle = 'rgba(255, 210, 87, 0.55)'; c.lineWidth = 1.6; c.setLineDash([5, 4]);
        } else {
          c.strokeStyle = 'rgba(18, 14, 28, 0.45)'; c.lineWidth = 1.5; c.setLineDash([3, 5]);
        }
        c.stroke();
        c.setLineDash([]);

        // 真实微型工蚁叼着蜜露沿已打通商路爬回母巢！
        if (bothCleared) {
          const fromN = nb.id > node.id ? nb : node;
          const toN = nb.id > node.id ? node : nb;
          const t = (clock * 0.34 + node.id * 0.23) % 1;
          const cx = fromN.x + (toN.x - fromN.x) * t;
          const cy = fromN.y + (toN.y - fromN.y) * t;
          const ang = Math.atan2(toN.x - fromN.x, -(toN.y - fromN.y));
          const cf = Math.floor(clock * 8 + node.id) & 1;
          this.drawSpr(`ant_worker_f${cf}`, cx, cy, ang, 0.52, 0.52);
          this.drawSpr('item_honeydew', cx + Math.sin(ang) * 6, cy - Math.cos(ang) * 6, 0, 0.42, 0.42);
        }
      }
    }

    // 2. 12 个战略节点渲染（区分：母巢 / 牧场 / 矿脉 / 前哨 / 虫王Boss）
    for (const node of WORLD_NODES) {
      const cleared = state.clearedNodes.has(node.id);
      const unlocked = state.isNodeUnlocked(node.id);
      const isSel = selectedId === node.id;
      const isHov = hoverId === node.id;
      const rad = node.kind === 'boss' || node.kind === 'home' ? 20 : 16;

      const isSieged = !!(state.underAttackNode && state.underAttackNode.nodeId === node.id);
      // 围城反攻剧烈红圈预警 / 选中脉冲环 / 前沿脉冲环
      if (isSieged) {
        const sp = 0.5 + 0.5 * Math.sin(clock * 10);
        c.strokeStyle = `rgba(255, 70, 80, ${0.65 + sp * 0.35})`; c.lineWidth = 3.2;
        c.beginPath(); c.arc(node.x, node.y, rad + 6 + sp * 5, 0, Math.PI * 2); c.stroke();
      }
      if (isSel || isHov) {
        c.strokeStyle = '#fff1a8'; c.lineWidth = 2.8;
        c.beginPath(); c.arc(node.x, node.y, rad + 5.5, 0, Math.PI * 2); c.stroke();
      } else if (unlocked && !cleared) {
        c.strokeStyle = node.kind === 'boss'
          ? `rgba(255, 90, 90, ${0.5 + Math.sin(clock * 5 + node.id) * 0.4})`
          : `rgba(255, 210, 87, ${0.4 + Math.sin(clock * 4 + node.id) * 0.35})`;
        c.lineWidth = 2;
        c.beginPath(); c.arc(node.x, node.y, rad + 4 + Math.sin(clock * 3) * 1.5, 0, Math.PI * 2); c.stroke();
      }

      // 节点阴影与底盘
      c.fillStyle = 'rgba(10, 7, 16, 0.45)';
      c.beginPath(); c.ellipse(node.x, node.y + rad * 0.65, rad * 0.9, rad * 0.42, 0, 0, Math.PI * 2); c.fill();

      c.fillStyle = !unlocked ? '#171224'
        : isSieged ? '#5e1420'
        : cleared ? '#263a22'
        : node.kind === 'boss' ? '#521120' : '#291e1b';
      c.beginPath(); c.arc(node.x, node.y, rad, 0, Math.PI * 2); c.fill();
      c.strokeStyle = !unlocked ? '#373c4a' : isSieged ? '#ff5c6c' : cleared ? '#9eff85' : node.kind === 'boss' ? '#ff7878' : '#ffd257';
      c.lineWidth = (node.kind === 'boss' || isSieged) ? 2.6 : 2; c.stroke();

      if (!unlocked) {
        this._queueHi((hc, S) => {
          hc.font = `bold 17px ${MONO_FONT}`;
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = '#8b95ad';
          hc.fillText('?', node.x * S, node.y * S + 1);
        });
      } else {
        const icon = node.kind === 'home' ? 'ant_queen_f0'
          : node.kind === 'pasture' ? 'item_honeydew'
          : node.kind === 'mine' ? 'item_beetle_core'
          : node.bossTex ? `${node.bossTex}_f0`
          : node.kind === 'boss' ? (node.id === 7 ? 'boss_mantis_f0' : 'general_enemy_f0')
          : 'ant_enemy_soldier_f0';
        const sc = icon.includes('boss_mantis') ? 0.42 : icon.includes('queen') ? 0.34 : icon.includes('general') ? 0.55 : 0.85;
        this.drawSpr(icon, node.x, node.y, 0, sc, sc);

        const cornerTag = node.kind === 'home' ? '👑'
          : isSieged ? '🚨'
          : cleared ? '✓'
          : node.kind === 'boss' ? '💀'
          : node.kind === 'pasture' ? '🍯'
          : node.kind === 'mine' ? '💎' : '⚔';
        this._queueHi((hc, S) => {
          const cx = Math.round((node.x + rad * 0.72) * S), cy = Math.round((node.y - rad * 0.72) * S);
          hc.fillStyle = isSieged ? '#5e1420' : (cleared ? '#263a22' : '#171224');
          hc.beginPath(); hc.arc(cx, cy, 9.5, 0, Math.PI * 2); hc.fill();
          hc.strokeStyle = isSieged ? '#ff5c6c' : (cleared ? '#9eff85' : (node.kind === 'boss' ? '#ff7878' : '#ffd257'));
          hc.lineWidth = 1.2; hc.stroke();
          hc.font = `bold 10px ${UI_FONT}`;
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = isSieged ? '#fff1a8' : (cleared ? '#9eff85' : '#ffd257');
          hc.fillText(cornerTag, cx, cy + 0.5);

          if (node.kind !== 'home' && (!cleared || isSieged) && state.getNodeModifier) {
            const mod = state.getNodeModifier(node.id);
            const mx = Math.round((node.x - rad * 0.75) * S), my = Math.round((node.y - rad * 0.72) * S);
            hc.fillStyle = '#171224';
            hc.beginPath(); hc.arc(mx, my, 9, 0, Math.PI * 2); hc.fill();
            hc.strokeStyle = mod.color; hc.lineWidth = 1.1; hc.stroke();
            hc.font = `10px ${UI_FONT}`;
            hc.fillStyle = mod.color;
            hc.fillText(mod.icon, mx, my + 0.5);
          }

          if (isSieged) {
            const stxt = `🚨反攻 ${Math.ceil(state.underAttackNode.timer)}s`;
            hc.font = `bold 11px ${MONO_FONT}`;
            const sw = Math.ceil(hc.measureText(stxt).width) + 12;
            const sbx = Math.round(node.x * S - sw / 2);
            const sby = Math.round((node.y - rad - 19) * S);
            hc.fillStyle = 'rgba(82, 12, 24, 0.94)'; hc.fillRect(sbx, sby, sw, 17);
            hc.strokeStyle = '#ff5c6c'; hc.lineWidth = 1.2; hc.strokeRect(sbx + 0.5, sby + 0.5, sw - 1, 16);
            hc.fillStyle = '#fff1a8'; hc.fillText(stxt, sbx + sw / 2, sby + 9);
          }

          hc.font = `bold 12px ${UI_FONT}`;
          const w = Math.ceil(hc.measureText(node.name).width) + 12;
          const bx = Math.round(node.x * S - w / 2);
          const by = Math.round((node.y + rad + 2) * S);
          hc.fillStyle = 'rgba(16, 12, 26, 0.90)';
          hc.fillRect(bx, by, w, 18);
          hc.strokeStyle = cleared ? 'rgba(158,255,133,0.45)' : 'rgba(255,210,87,0.35)';
          hc.lineWidth = 1; hc.strokeRect(bx + 0.5, by + 0.5, w - 1, 17);
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = cleared ? '#9eff85' : '#f5efe1';
          hc.fillText(node.name, bx + w / 2, by + 9.5);
        });
      }
    }

    // 2.5 地表限时风险采集点（垂死独角仙 / 野生蜂巢 / 脱壳残骸 + 外出采集队进度环！）
    if (state.surfaceSpots && state.surfaceSpots.length) {
      for (const sp of state.surfaceSpots) {
        const exp = state.activeExpeditions && state.activeExpeditions.find(e => e.spotUid === sp.uid);
        const isSelSp = selectedSpotUid === sp.uid;
        const pulse = 0.5 + 0.5 * Math.sin(clock * 6 + sp.uid);
        if (exp) {
          c.save();
          c.setLineDash([4, 4]);
          c.strokeStyle = '#9eff85'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(224, 300); c.lineTo(sp.x, sp.y); c.stroke();
          c.restore();
          const prog = 1 - Math.max(0, exp.timer / exp.maxTimer);
          const antX = 224 + (sp.x - 224) * Math.min(1, prog * 1.4);
          const antY = 300 + (sp.y - 300) * Math.min(1, prog * 1.4);
          this.drawSpr('ant_shield_f0', antX, antY, 0, 0.65, 0.65);
        }
        c.fillStyle = `rgba(255, 210, 87, ${0.18 + pulse * 0.2})`;
        c.beginPath(); c.arc(sp.x, sp.y, 17 + pulse * 4, 0, Math.PI * 2); c.fill();
        c.fillStyle = exp ? '#1c3b28' : '#3a2210';
        c.strokeStyle = isSelSp ? '#ffffff' : (exp ? '#9eff85' : sp.color);
        c.lineWidth = isSelSp ? 2.6 : 2;
        c.save(); c.translate(sp.x, sp.y); c.rotate(Math.PI / 4);
        c.fillRect(-10, -10, 20, 20); c.strokeRect(-10, -10, 20, 20);
        c.restore();
        this._queueHi((hc, S) => {
          hc.font = `14px ${UI_FONT}`;
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillText(sp.icon, sp.x * S, sp.y * S + 1);
          const lbl = exp ? `🐜采集中 ${Math.ceil(exp.timer)}s` : `${sp.name.slice(0, 5)} ${Math.ceil(sp.ttl)}s`;
          hc.font = `bold 11px ${UI_FONT}`;
          const tw = Math.ceil(hc.measureText(lbl).width) + 10;
          const bx = Math.round(sp.x * S - tw / 2), by = Math.round((sp.y + 16) * S);
          hc.fillStyle = 'rgba(24, 14, 10, 0.92)'; hc.fillRect(bx, by, tw, 16);
          hc.strokeStyle = exp ? '#9eff85' : sp.color; hc.lineWidth = 1; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 15);
          hc.fillStyle = exp ? '#9eff85' : '#fff1a8'; hc.fillText(lbl, bx + tw / 2, by + 8.5);
        });
      }
    }

    const flow = state.calcEconomyFlow();
    this._queueHi((hc) => {
      const lx = 12, ly = 468, lw = 286, lh = 40;
      hc.fillStyle = 'rgba(16, 12, 26, 0.90)';
      hc.fillRect(lx, ly, lw, lh);
      hc.strokeStyle = '#6e3610'; hc.lineWidth = 1.2;
      hc.strokeRect(lx + 0.5, ly + 0.5, lw - 1, lh - 1);
      hc.textAlign = 'left'; hc.textBaseline = 'top';
      hc.font = `bold 12px ${UI_FONT}`;
      hc.fillStyle = '#ffd257';
      hc.fillText(`🚩 纪元${state.era || 1} · 征服 ${state.clearedNodes.size}/${WORLD_NODES.length} · 进贡 +${flow.mapProd}/周期`, lx + 9, ly + 5);
      hc.font = `11.5px ${UI_FONT}`;
      hc.fillStyle = '#dcd4c8';
      hc.fillText('✓占领  🚨反攻  🍯牧场  💎矿脉  💀虫王  ?迷雾', lx + 9, ly + 22);
    });
    this._flushHi(0, 0);
  }

  _bakeBattleBg(battle) {
    if (!this._battleBgCanvas) this._battleBgCanvas = this._makeOffscreen(640, 360);
    const oc = this._battleBgCanvas;
    if (!oc) return;
    const c = oc.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let r = 0; r < 12; r++) {
      for (let col = 0; col < 20; col++) {
        const v = ((r * 11 + col * 17 + (r ^ col) * 5) & 3);
        const im = this.imgs[`tile_turf_${v}`];
        if (im && im.naturalWidth) c.drawImage(im, col * 32, r * 32);
      }
    }
    const vig = c.createRadialGradient(320, 180, 160, 320, 180, 380);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,8,18,0.46)');
    c.fillStyle = vig; c.fillRect(0, 0, 640, 360);

    const bm = battle.stage.biome;
    if (bm === 'woods') { c.fillStyle = 'rgba(14, 34, 24, 0.24)'; c.fillRect(0, 0, 640, 360); }
    else if (bm === 'stone') { c.fillStyle = 'rgba(34, 42, 60, 0.22)'; c.fillRect(0, 0, 640, 360); }
    else if (bm === 'crimson') { c.fillStyle = 'rgba(84, 14, 26, 0.30)'; c.fillRect(0, 0, 640, 360); }

    for (const ob of battle.stage.obstacles) {
      c.fillStyle = 'rgba(10, 7, 16, 0.42)';
      c.beginPath(); c.ellipse(Math.round(ob.x), Math.round(ob.y + 11), ob.r + 3, ob.r * 0.65, 0, 0, Math.PI * 2); c.fill();
      const im = this.imgs[ob.spr];
      if (im && im.naturalWidth) c.drawImage(im, Math.round(ob.x - im.naturalWidth / 2), Math.round(ob.y - im.naturalHeight / 2));
    }
    this._battleBgKey = `${battle.stage.id}_${bm}_${this.loaded}`;
  }

  // ===================== 3. 地表沙盘战场渲染（离屏底图 + 白血延迟条 + 残影 + 冲击缩放！） =====================
  renderBattle(battle, joy) {
    this.beginLogical();
    const c = this.ctx;
    c.save();

    let shakeX = 0, shakeY = 0;
    if (battle.trauma > 0.01) {
      const mag = battle.trauma * battle.trauma * 8.5;
      shakeX = Math.round(Math.sin(battle.shakeT * 1.7) * mag);
      shakeY = Math.round(Math.cos(battle.shakeT * 2.3) * mag);
    }
    if (battle.zoomPunch > 0.001) {
      const zs = 1 + battle.zoomPunch;
      c.translate(320 + shakeX, 180 + shakeY);
      c.scale(zs, zs);
      c.translate(-320, -180);
    } else if (shakeX || shakeY) {
      c.translate(shakeX, shakeY);
    }

    const bKey = `${battle.stage.id}_${battle.stage.biome}_${this.loaded}`;
    if (!this._battleBgCanvas || this._battleBgKey !== bKey) this._bakeBattleBg(battle);
    if (this._battleBgCanvas) c.drawImage(this._battleBgCanvas, 0, 0);

    if (battle.stage.biome === 'crimson') {
      for (let i = 0; i < 16; i++) {
        const ex = (i * 47 + Math.sin(battle.animClock * 2.5 + i) * 14) % 640;
        const ey = 360 - ((battle.animClock * 32 + i * 29) % 360);
        c.fillStyle = i % 2 === 0 ? 'rgba(255, 110, 70, 0.5)' : 'rgba(255, 210, 87, 0.45)';
        c.fillRect(Math.round(ex), Math.round(ey), 2, 2);
      }
    }

    for (const g of battle.grassProps) {
      this.drawSpr('prop_grass_a', g.x, g.y, Math.sin(battle.animClock * 2.2 + g.phase) * 0.07);
    }

    // 战前排阵高亮蓝区 + 拖拽射程圈预览
    if (battle.phase === 'prep') {
      c.fillStyle = 'rgba(122, 208, 255, 0.13)';
      c.fillRect(76, 232, 488, 76);
      c.setLineDash([6, 4]);
      c.strokeStyle = '#7ad0ff'; c.lineWidth = 1.5;
      c.strokeRect(76, 232, 488, 76);
      c.setLineDash([]);
      if (battle.dragUnit) {
        const du = battle.dragUnit;
        c.fillStyle = 'rgba(255, 210, 87, 0.08)';
        c.beginPath(); c.arc(du.x, du.y, du.range || 24, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255, 210, 87, 0.72)'; c.lineWidth = 1.2;
        c.setLineDash([4, 3]);
        c.beginPath(); c.arc(du.x, du.y, du.range || 24, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        const roleN = du.role === 'shield' ? '🛡️巨颚盾蚁(前排)' : (du.role === 'acid' ? '🧪喷酸蚁(远程)' : '⚔️镰刀刺客(侧翼)');
        this._queueHi((hc, S) => {
          hc.font = `bold 11.5px ${UI_FONT}`; hc.textAlign = 'center';
          this.strokeFillText(hc, `${roleN} · 射程${du.range}`, du.x * S, (du.y - 24) * S, '#ffd257', '#120e1c', 2.8);
        });
      }
    }

    // 鼠标左键点击移动目标脉冲航点
    if (battle.moveTarget && battle.phase !== 'prep') {
      const mt = battle.moveTarget;
      const mp = 0.5 + 0.5 * Math.sin(battle.animClock * 12);
      c.strokeStyle = `rgba(122, 208, 255, ${0.55 + mp * 0.4})`; c.lineWidth = 1.6;
      c.beginPath(); c.arc(mt.x, mt.y, 7 + mp * 4, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#e0f7ff'; c.fillRect(mt.x - 1.5, mt.y - 1.5, 3, 3);
    }

    if (battle.phase === 'duel' && !battle.stage.isBossOnly) {
      c.fillStyle = 'rgba(255, 210, 87, 0.07)';
      c.beginPath(); c.arc(DUEL_CENTER.x, DUEL_CENTER.y, DUEL_RADIUS, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ffd257'; c.lineWidth = 2;
      c.beginPath(); c.arc(DUEL_CENTER.x, DUEL_CENTER.y, DUEL_RADIUS, 0, Math.PI * 2); c.stroke();
    }

    for (const pool of battle.pools) {
      const alpha = Math.min(0.65, pool.ttl / pool.maxTtl);
      c.fillStyle = `rgba(68, 201, 94, ${alpha * 0.55})`;
      c.beginPath(); c.ellipse(pool.x, pool.y, pool.r, pool.r * 0.72, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(158, 255, 133, ${alpha})`; c.lineWidth = 1.5; c.stroke();
    }

    for (const tg of battle.telegraphs) {
      const ratio = Math.min(1, tg.timer / tg.maxTimer);
      if (tg.kind === 'ring_nova') {
        c.fillStyle = `rgba(212, 53, 69, ${0.16 + ratio * 0.28})`;
        c.beginPath(); c.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#ff4455'; c.lineWidth = 3;
        c.beginPath(); c.arc(tg.x, tg.y, Math.max(8, tg.r * ratio), 0, Math.PI * 2); c.stroke();
        c.strokeStyle = '#ffd257'; c.lineWidth = 2;
        c.beginPath(); c.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); c.stroke();
      } else if (tg.kind === 'slam' || tg.kind === 'scorch_meteor') {
        c.fillStyle = tg.kind === 'scorch_meteor'
          ? `rgba(255, 130, 36, ${0.22 + ratio * 0.30})`
          : `rgba(212, 53, 69, ${0.18 + ratio * 0.25})`;
        c.beginPath(); c.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); c.fill();
        c.fillStyle = tg.kind === 'scorch_meteor' ? 'rgba(255, 210, 87, 0.36)' : 'rgba(255, 120, 120, 0.32)';
        c.beginPath(); c.arc(tg.x, tg.y, tg.r * ratio, 0, Math.PI * 2); c.fill();
        c.strokeStyle = tg.kind === 'scorch_meteor' ? '#ffd257' : '#ff7878'; c.lineWidth = 2;
        c.beginPath(); c.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); c.stroke();
      } else {
        c.fillStyle = `rgba(212, 53, 69, ${0.2 + ratio * 0.28})`;
        c.beginPath(); c.moveTo(tg.x, tg.y);
        c.arc(tg.x, tg.y, tg.r, tg.angle - tg.arc * 0.5, tg.angle + tg.arc * 0.5);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(255, 120, 120, 0.35)';
        c.beginPath(); c.moveTo(tg.x, tg.y);
        c.arc(tg.x, tg.y, tg.r * ratio, tg.angle - tg.arc * 0.5, tg.angle + tg.arc * 0.5);
        c.closePath(); c.fill();
        c.strokeStyle = '#ff7878'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(tg.x, tg.y);
        c.arc(tg.x, tg.y, tg.r, tg.angle - tg.arc * 0.5, tg.angle + tg.arc * 0.5);
        c.closePath(); c.stroke();
      }
    }

    // 冲刺与重斩幻影残影
    if (battle.afterimages && battle.afterimages.length) {
      for (const ai of battle.afterimages) {
        const a = Math.max(0, ai.ttl / ai.maxTtl) * 0.45;
        c.save(); c.globalAlpha = a;
        this.drawSpr(ai.tex, ai.x, ai.y, ai.angle, ai.sc || 1, ai.sc || 1, true);
        c.restore();
      }
    }

    for (const u of battle.units) {
      if (u.hp <= 0) continue;
      this.drawShadow(u.x, u.y + 4, 10, 6);
      if (u.team === 0) {
        if (battle.buffShield > 0) {
          c.strokeStyle = 'rgba(255, 210, 87, 0.68)'; c.lineWidth = 1.6;
          c.beginPath(); c.arc(u.x, u.y, 14, 0, Math.PI * 2); c.stroke();
        }
        if (battle.buffFury > 0) {
          c.fillStyle = 'rgba(218, 184, 255, 0.22)';
          c.beginPath(); c.arc(u.x, u.y, 13, 0, Math.PI * 2); c.fill();
        }
        if (u.tier === 'purple') {
          c.strokeStyle = 'rgba(218, 184, 255, 0.75)'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(u.x, u.y, 13, 0, Math.PI * 2); c.stroke();
        }
      } else if (u.enemyType === 'heavy') {
        c.strokeStyle = 'rgba(255, 210, 87, 0.72)'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(u.x, u.y, 12.5, 0, Math.PI * 2); c.stroke();
      } else if (u.enemyType === 'fast') {
        c.strokeStyle = 'rgba(255, 100, 120, 0.72)'; c.lineWidth = 1.3;
        c.beginPath(); c.arc(u.x, u.y, 11.5, 0, Math.PI * 2); c.stroke();
      }
      if (battle.dragUnit === u) {
        c.strokeStyle = '#ffd257'; c.lineWidth = 2;
        c.beginPath(); c.arc(u.x, u.y, 16, 0, Math.PI * 2); c.stroke();
      }
      const f = u.moving ? (Math.floor(battle.animClock * 11 + u.x) & 1) : 0;
      const baseSc = u.team === 1 && u.enemyType === 'heavy' ? 1.05 : 0.92;
      this.drawSpr(`${u.baseTex}_f${f}`, u.x, u.y, u.angle, baseSc * (u.sx || 1), baseSc * (u.sy || 1), u.flash > 0);
      this._drawHpBar(u.x - 10, u.y - 18, 20, u.hp / u.maxHp, u.team === 0, (u.hpGhost ?? u.hp) / u.maxHp);
      if (u.team === 0 && u.vetRank >= 1) {
        this._queueHi((hc, S) => {
          hc.font = `bold 11px ${UI_FONT}`;
          hc.textAlign = 'center';
          hc.fillStyle = u.vetRank >= 2 ? '#ffd257' : '#e0f7ff';
          hc.fillText(u.vetRank >= 2 ? '👑' : '★', u.x * S, (u.y - 21) * S);
        });
      }
    }

    const eg = battle.enemyGen;
    if (eg && eg.alive) {
      const f = Math.floor(battle.animClock * (eg.moving ? 9 : 3.5)) & 1;
      const sc = eg.baseTex === 'enemy_spider' ? 1.85 : (eg.isEmperor ? 1.18 : 1.0);
      this.drawShadow(eg.x, eg.y + 8, eg.isBoss ? 26 : 18, eg.isBoss ? 16 : 11);
      if (battle.buffFocus > 0) {
        const fp = 0.5 + 0.5 * Math.sin(battle.animClock * 12);
        c.strokeStyle = `rgba(255, 92, 108, ${0.55 + fp * 0.4})`; c.lineWidth = 2;
        c.beginPath(); c.arc(eg.x, eg.y, (eg.isBoss ? 28 : 20) + fp * 3, 0, Math.PI * 2); c.stroke();
      }
      if (eg.isEmperor && eg.bossPhase >= 2) {
        const pulse = 0.5 + 0.5 * Math.sin(battle.animClock * (eg.bossPhase === 3 ? 12 : 6));
        c.strokeStyle = eg.bossPhase === 3 ? `rgba(255, 210, 87, ${0.65 + pulse * 0.35})` : `rgba(255, 100, 80, ${0.5 + pulse * 0.4})`;
        c.lineWidth = eg.bossPhase === 3 ? 2.5 : 1.8;
        c.beginPath(); c.ellipse(eg.x, eg.y + 6, 24 + pulse * 4, 15 + pulse * 2.5, 0, 0, Math.PI * 2); c.stroke();
        if (eg.bossPhase === 3) {
          c.fillStyle = `rgba(212, 53, 69, ${0.15 + pulse * 0.14})`;
          c.beginPath(); c.arc(eg.x, eg.y, 26, 0, Math.PI * 2); c.fill();
        }
      }
      this.drawSpr(`${eg.baseTex}_f${f}`, eg.x, eg.y, eg.angle, sc * (eg.sx || 1), sc * (eg.sy || 1), eg.flash > 0);
      this._drawHpBar(eg.x - (eg.isBoss || eg.isEmperor ? 28 : 20), eg.y - (eg.isBoss ? 40 : 32), eg.isBoss || eg.isEmperor ? 56 : 40, eg.hp / eg.maxHp, false, (eg.hpGhost ?? eg.hp) / eg.maxHp);
      if (eg.isEmperor) {
        const pTag = eg.bossPhase === 3 ? 'P3 狂暴' : (eg.bossPhase === 2 ? 'P2 援军' : 'P1 皇威');
        const pCol = eg.bossPhase === 3 ? '#ff7878' : '#ffd257';
        this._queueHi((hc, S) => {
          hc.font = `bold 12px ${UI_FONT}`;
          const tw = Math.ceil(hc.measureText(pTag).width) + 10;
          const bx = Math.round(eg.x * S - tw / 2), by = Math.round((eg.y - 46) * S);
          hc.fillStyle = 'rgba(18,14,28,0.92)'; hc.fillRect(bx, by, tw, 17);
          hc.strokeStyle = pCol; hc.lineWidth = 1; hc.strokeRect(bx + 0.5, by + 0.5, tw - 1, 16);
          hc.textAlign = 'center'; hc.textBaseline = 'middle';
          hc.fillStyle = pCol; hc.fillText(pTag, bx + tw / 2, by + 9);
        });
      }
    }

    const pg = battle.playerGen;
    if (pg && pg.alive) {
      const f = pg.moving ? (Math.floor(battle.animClock * 11) & 1) : (Math.floor(battle.animClock * 2.5) & 1);
      this.drawShadow(pg.x, pg.y + 6, 18, 11);
      if (battle.buffShield > 0) {
        c.strokeStyle = 'rgba(255, 210, 87, 0.85)'; c.lineWidth = 2.2;
        c.beginPath(); c.ellipse(pg.x, pg.y + 4, 23, 15, 0, 0, Math.PI * 2); c.stroke();
      }
      if (battle.buffFury > 0) {
        c.fillStyle = 'rgba(218, 184, 255, 0.24)';
        c.beginPath(); c.arc(pg.x, pg.y, 20, 0, Math.PI * 2); c.fill();
      }
      if (pg.form === 'venom_lord') {
        const vp = 0.5 + 0.5 * Math.sin(battle.animClock * 7);
        c.fillStyle = `rgba(175, 108, 255, ${0.18 + vp * 0.12})`;
        c.beginPath(); c.arc(pg.x, pg.y, 22 + vp * 2, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(158, 255, 133, 0.65)'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(pg.x, pg.y, 17, 0, Math.PI * 2); c.stroke();
      }
      const rarCol = (GENERAL_RARITIES[pg.rarity] || GENERAL_RARITIES.rare).color;
      c.strokeStyle = pg.invuln > 0 ? '#7ad0ff' : rarCol;
      c.lineWidth = pg.rarity === 'mythic' || pg.rarity === 'legendary' ? 2.1 : 1.5;
      c.beginPath(); c.ellipse(pg.x, pg.y + 5, 19, 12, 0, 0, Math.PI * 2); c.stroke();
      this.drawSpr(`${pg.baseTex}_f${f}`, pg.x, pg.y, pg.angle, pg.sx || 1, pg.sy || 1, pg.flash > 0);
      this._drawHpBar(pg.x - 20, pg.y - 30, 40, pg.hp / pg.maxHp, true, (pg.hpGhost ?? pg.hp) / pg.maxHp);
      if (battle.phase === 'prep') {
        this._queueHi((hc, S) => {
          hc.font = `bold 11.5px ${UI_FONT}`;
          hc.textAlign = 'center';
          this.strokeFillText(hc, `👑 ${pg.genName || '本命将军'}（阵前迎战）`, pg.x * S, (pg.y - 36) * S, rarCol, '#120e1c', 2.8);
        });
      }
    }

    if (battle.rings) {
      for (const rg of battle.rings) {
        const a = Math.max(0, rg.ttl / rg.maxTtl);
        c.save(); c.globalAlpha = a * 0.9;
        c.strokeStyle = rg.color; c.lineWidth = rg.lw * a + 0.6;
        c.beginPath(); c.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
    }

    for (const s of battle.slashes) {
      const a = s.ttl / s.maxTtl;
      c.save(); c.translate(s.x, s.y); c.rotate(s.angle - Math.PI / 2);
      c.strokeStyle = s.color; c.globalAlpha = a; c.lineWidth = 4.5 * a + 1.2;
      c.beginPath(); c.arc(0, 0, s.r, -0.95, 0.95); c.stroke(); c.restore();
    }
    for (const p of battle.projectiles) {
      c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, 4.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(p.x - 1, p.y - 1, 2, 0, Math.PI * 2); c.fill();
    }
    for (const pt of battle.particles) {
      if (pt.streak) {
        c.strokeStyle = pt.color; c.lineWidth = Math.max(1.2, pt.size * 0.7);
        c.beginPath(); c.moveTo(pt.x, pt.y); c.lineTo(pt.x - pt.vx * 0.04, pt.y - pt.vy * 0.04); c.stroke();
      } else {
        c.fillStyle = pt.color; c.fillRect(Math.round(pt.x), Math.round(pt.y), Math.round(pt.size), Math.round(pt.size));
      }
    }
    if (battle.floats.length > 0) {
      this._queueHi((hc, S) => {
        hc.textAlign = 'center';
        for (const f of battle.floats) {
          const sz = Math.round(14 * (f.scale || 1));
          hc.font = `bold ${sz}px ${UI_FONT}`;
          hc.globalAlpha = Math.min(1, f.ttl * 2.2);
          this.strokeFillText(hc, f.txt, f.x * S, f.y * S, f.color, '#120e1c', 3.2);
        }
        hc.globalAlpha = 1;
      });
    }

    // 击杀/受击瞬闪 + 低血量危机红雾边缘提示
    if (battle.screenFlash) {
      const sf = battle.screenFlash;
      c.save(); c.globalAlpha = (sf.ttl / sf.maxTtl) * sf.alpha;
      c.fillStyle = sf.color; c.fillRect(0, 0, 640, 360);
      c.restore();
    }
    if (pg && pg.alive && pg.hp / Math.max(1, pg.maxHp) < 0.30) {
      const la = 0.28 + Math.sin(battle.animClock * 8) * 0.16;
      c.strokeStyle = `rgba(255, 68, 88, ${la})`; c.lineWidth = 10;
      c.strokeRect(5, 5, 630, 350);
    }

    if (battle.phase !== 'prep') {
      c.fillStyle = 'rgba(18, 14, 28, 0.52)';
      c.beginPath(); c.arc(joy.cx, joy.cy, 30, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255, 210, 87, 0.55)'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = 'rgba(255, 210, 87, 0.85)';
      c.beginPath(); c.arc(joy.cx + joy.vx * 24, joy.cy + joy.vy * 24, 10, 0, Math.PI * 2); c.fill();
    }
    this._flushHi(shakeX, shakeY);
    c.restore();
  }

  _drawHpBar(x, y, w, ratio, ally, ghostRatio = ratio) {
    const c = this.ctx;
    const rx = Math.round(x), ry = Math.round(y);
    const r = Math.max(0, Math.min(1, ratio));
    const gr = Math.max(r, Math.min(1, ghostRatio));
    c.fillStyle = '#120e1c'; c.fillRect(rx, ry, w, 5);
    if (gr > r + 0.005) {
      c.fillStyle = ally ? '#fff1a8' : '#ffb8b8';
      c.fillRect(rx + 1, ry + 1, Math.max(0, (w - 2) * gr), 3);
    }
    c.fillStyle = ally ? (r < 0.3 ? '#ff9e66' : '#44c95e') : '#d43545';
    c.fillRect(rx + 1, ry + 1, Math.max(0, (w - 2) * r), 3);
  }
}
