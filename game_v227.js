/* 斗英雄 · 网页版 v0.1
 * 单页 HTML5 版本，用于浏览器与 H5 平台。
 * 数值基准取自桌面版：1 心 = 20 血，基础移速 120 px/s，翻滚体力 50/每次 15。
 */

'use strict';

window.addEventListener('error', function (e) { try { var d = document.getElementById('__diag'); if (!d) { d = document.createElement('div'); d.id = '__diag'; document.body.appendChild(d); } d.textContent = (d.textContent ? d.textContent + ' || ' : '') + 'E:' + (e.message || '') + ' L' + (e.lineno || 0); } catch (_) { } });

const DEBUG = location.search.indexOf('debug') >= 0;
// 画面尺寸上限（4399 要求游戏画面不超过 800×600）。
// 取值顺序：window.DH_MAX → URL 上的 ?max=800x600 → <meta name="dh-max">。
function readMaxSize() {
  if (window.DH_MAX) return window.DH_MAX;
  const q = /[?&]max=(\d+)x(\d+)/.exec(location.search);
  if (q) return { w: +q[1], h: +q[2] };
  const meta = document.querySelector('meta[name="dh-max"]');
  if (meta && meta.content) {
    const m = /^(\d+)\s*x\s*(\d+)$/.exec(meta.content.trim());
    if (m) return { w: +m[1], h: +m[2] };
  }
  return null;
}
const _maxSize = readMaxSize();
const MAXW = (_maxSize && _maxSize.w) || 0;
const MAXH = (_maxSize && _maxSize.h) || 0;

// 操作方式：默认自动判断；玩家可手动锁定，结果记在本地。
// 不用 ontouchstart 作为主判据——带触摸屏的笔记本会被误判成手机。
const CTL_KEY = 'douhero_ctl_v1';
function detectTouch() {
  const q = location.search;
  if (q.indexOf('touch=1') >= 0) return true;
  if (q.indexOf('touch=0') >= 0) return false;
  try {
    const v = localStorage.getItem(CTL_KEY);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch (e) { /* 隐私模式可能禁用存储 */ }
  try {
    if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches
      && window.matchMedia('(hover: none)').matches) return true;
  } catch (e) { /* 老浏览器没有 matchMedia */ }
  // v2.23：只有真触屏才按屏幕尺寸判——桌面窗口 720 高时原来会被误判成手机，
  // 结果网页版在电脑上一开就是摇杆和攻击键。
  const sw = screen.width || 9999, sh = screen.height || 9999;
  const touchPts = navigator.maxTouchPoints || navigator.msMaxTouchPoints || 0;
  return touchPts > 0 && Math.min(sw, sh) <= 820;
}
let IS_TOUCH = detectTouch();   // v2.23：原来硬编码 true，桌面打开也会套手机壳
window.addEventListener('error', ev => {
  if (DEBUG) document.title = 'ERR|' + ev.message + '|' + (ev.lineno || '');
});

let VW = 1280; const VH = 720;      // 逻辑分辨率（宽度随屏幕比例自适应）
const VIEW_ZOOM = 1.40;             // 镜头放大，角色更大、画面更满
const WORLD_W = 1900, WORLD_H = 1400;
const MATCH_TIME = 180;             // 默认死斗 3 分钟

// ---------- 模式（复刻桌面版的多模式入口） ----------
// 六个模式与桌面版一一对应，玩家在两端看到的入口完全一致
const MODES = {
  tutorial: { name: '新手引导', time: 180, rank: false, desc: '三档 · 每档 1 分钟', tut: true, weak: 1 },
  classic:  { name: '限时死斗', time: 180, rank: true, desc: '六人混战 · 3 分钟' },
  team:     { name: '3v3 推塔', time: 480, rank: true, desc: '兵线推进 · 三塔对拆 · 8 分钟', team: 1, towers: 3, towerHp: 250 },
  fun:      { name: '娱乐模式', time: 420, rank: true, desc: '经验 ×2 · 塔伤 ×1.6 · 7 分钟', team: 1, towers: 3, towerHp: 215, fun: 1 },
  horde:    { name: '狂潮混战', time: 150, rank: true, desc: '10 人 · 敌人更硬更痛 · 150 秒', bots: 9, hard: 1 },
  rush:     { name: '极速乱斗', time: 90, rank: true, desc: '90 秒 · 移速攻速全加速' },
};
// 模式系数：六个模式真的玩起来不一样，而不是只改时长
function modeK() {
  const m = MODES[curMode] || {};
  return {
    expK: m.fun ? 2 : (m.hard ? 1.2 : 1),
    botHpK: m.hard ? 1.35 : 1,
    botDmgK: m.hard ? 1.3 : 1,
    spdK: m.rush ? 1.12 : (m.fun ? 1.08 : 1),
    rateK: m.rush ? 0.85 : 1,
    respawnK: m.rush ? 0.65 : 1
  };
}

// AI 数量：默认 5 人局（推塔为 2 队友 + 3 敌人），狂潮为 9 人
function botCount() { return (MODES[curMode] && MODES[curMode].bots) || 5; }
let curMode = 'classic';
const MODE_KEY = 'dh_mode_v1';
try {
  const sm = localStorage.getItem(MODE_KEY);
  if (sm && MODES[sm]) curMode = sm;
} catch (e) { /* 忽略 */ }

// ---------- 账号（等级 / 金币 / 钻石） ----------
const PROF_KEY = 'dh_profile_v1';
function loadProfile() {
  let p = { lv: 1, exp: 0, coins: 0, gems: 0, games: 0 };
  try {
    const raw = localStorage.getItem(PROF_KEY);
    if (raw) p = Object.assign(p, JSON.parse(raw));
  } catch (e) { /* 忽略 */ }
  return p;
}
function saveProfile(p) {
  try { localStorage.setItem(PROF_KEY, JSON.stringify(p)); } catch (e) { /* 忽略 */ }
}
let PROFILE = loadProfile();
function expNeed(lv) { return 60 + lv * 45; }
function addProfileExp(n) {
  PROFILE.exp += n;
  let need = expNeed(PROFILE.lv);
  while (PROFILE.exp >= need) { PROFILE.exp -= need; PROFILE.lv++; need = expNeed(PROFILE.lv); }
  saveProfile(PROFILE);
}
// 换头像：手机上也和电脑版一样，选图 -> 拖动 + 缩放取景 -> 存进档案
let avImg = null;
function applyAvatar() {
  if (!PROFILE.avatar) { avImg = null; renderAccount(); return; }
  const im = new Image();
  im.onload = function () { avImg = im; renderAccount(); };
  im.onerror = function () { avImg = null; renderAccount(); };
  im.src = PROFILE.avatar;
}
function setupAvatar() {
  if (document.getElementById('avaBtn')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const ctl = document.getElementById('ctlBtn');
  const btn = document.createElement('button');
  btn.id = 'avaBtn';
  btn.textContent = '换头像';
  btn.className = 'mini';
  if (ctl && ctl.parentNode) ctl.parentNode.insertBefore(btn, ctl.nextSibling);
  else menu.appendChild(btn);

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.style.display = 'none';
  document.body.appendChild(file);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;'
    + 'background:rgba(36,28,22,.55);z-index:74;padding:16px;';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(340px,90vw);background:#fff8ef;border-radius:18px;padding:16px 16px 14px;'
    + 'box-shadow:0 18px 50px rgba(60,40,20,.35);font-family:"Microsoft YaHei",sans-serif;text-align:center;';
  box.innerHTML = '<div style="font-size:17px;font-weight:bold;color:#4a3728;">换头像</div>'
    + '<div style="font-size:12px;color:#8b7561;margin:4px 0 10px;">拖动调整位置，拉滑块缩放，圆框里就是最终效果。</div>'
    + '<canvas id="avaCv" width="220" height="220" style="width:min(220px,60vw);height:min(220px,60vw);border-radius:50%;'
    + 'touch-action:none;background:#3a2b22;"></canvas>'
    + '<div style="margin:12px 2px 0;"><input id="avaZoom" type="range" min="100" max="320" value="100" style="width:100%;"></div>'
    + '<div style="display:flex;gap:10px;margin-top:14px;">'
    + '<button id="avaCancel" style="flex:1;height:38px;border:0;border-radius:10px;background:#efe3d2;color:#5a4632;font-size:14px;cursor:pointer;">取消</button>'
    + '<button id="avaPick" style="flex:1;height:38px;border:0;border-radius:10px;background:#efe3d2;color:#5a4632;font-size:14px;cursor:pointer;">选图</button>'
    + '<button id="avaSave" style="flex:1;height:38px;border:0;border-radius:10px;background:#e8a33c;color:#fff;font-size:14px;cursor:pointer;">保存</button>'
    + '</div>';
  layer.appendChild(box);
  document.body.appendChild(layer);

  const cvEl = box.querySelector('#avaCv');
  const zoom = box.querySelector('#avaZoom');
  const SIZE = 220;
  let img = null, baseS = 1, zoomS = 1, ox = 0, oy = 0;

  function draw() {
    const g = cvEl.getContext('2d');
    g.clearRect(0, 0, SIZE, SIZE);
    g.save();
    g.beginPath(); g.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, 6.28); g.clip();
    g.fillStyle = '#3a2b22';
    g.fillRect(0, 0, SIZE, SIZE);
    if (img) {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'medium';
      g.drawImage(img, ox, oy, img.naturalWidth * baseS * zoomS, img.naturalHeight * baseS * zoomS);
    }
    g.restore();
    g.strokeStyle = '#e8a33c';
    g.lineWidth = 2;
    g.beginPath(); g.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, 6.28); g.stroke();
  }

  function fit() {
    if (!img) return;
    baseS = Math.max(SIZE / img.naturalWidth, SIZE / img.naturalHeight);
    zoomS = 1;
    zoom.value = 100;
    zoom._prev = 1;
    ox = (SIZE - img.naturalWidth * baseS) / 2;
    oy = (SIZE - img.naturalHeight * baseS) / 2;
    draw();
  }

  let drag = null;
  cvEl.addEventListener('pointerdown', function (e) {
    if (!img) return;
    e.preventDefault();
    cvEl.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ox: ox, oy: oy };
  });
  cvEl.addEventListener('pointermove', function (e) {
    if (!drag) return;
    e.preventDefault();
    const r = cvEl.getBoundingClientRect();
    const k = SIZE / (r.width || SIZE);
    ox = drag.ox + (e.clientX - drag.x) * k;
    oy = drag.oy + (e.clientY - drag.y) * k;
    draw();
  });
  const drop = function () { drag = null; };
  cvEl.addEventListener('pointerup', drop);
  cvEl.addEventListener('pointercancel', drop);

  zoom.addEventListener('input', function () {
    zoomS = parseInt(zoom.value, 10) / 100;
    const cx = SIZE / 2, cy = SIZE / 2;
    ox = cx - (cx - ox) * (zoomS / (zoom._prev || 1));
    oy = cy - (cy - oy) * (zoomS / (zoom._prev || 1));
    zoom._prev = zoomS;
    draw();
  });

  box.querySelector('#avaPick').onclick = function () { file.click(); };
  file.onchange = function () {
    const f = file.files && file.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = function () {
      const im = new Image();
      im.onload = function () { img = im; fit(); };
      im.src = String(rd.result);
    };
    rd.readAsDataURL(f);
    file.value = '';
  };
  box.querySelector('#avaCancel').onclick = function () { layer.style.display = 'none'; };
  box.querySelector('#avaSave').onclick = function () {
    if (!img) { box.querySelector('#avaPick').click(); return; }
    const out = document.createElement('canvas');
    out.width = 192; out.height = 192;
    const og = out.getContext('2d');
    og.fillStyle = '#3a2b22';
    og.fillRect(0, 0, 192, 192);
    og.drawImage(cvEl, 0, 0, SIZE, SIZE, 0, 0, 192, 192);
    PROFILE.avatar = out.toDataURL('image/jpeg', 0.9);
    saveProfile(PROFILE);
    applyAvatar();
    layer.style.display = 'none';
  };
  btn.onclick = function () { zoom._prev = 1; layer.style.display = 'flex'; draw(); };
}

function renderAccount() {
  const av = document.getElementById('avatarCv');
  if (av && avImg && PROFILE.avatar) {
    const g0 = av.getContext('2d');
    g0.clearRect(0, 0, av.width, av.height);
    g0.save();
    g0.beginPath(); g0.arc(av.width / 2, av.height / 2, av.width / 2, 0, 6.28); g0.clip();
    g0.imageSmoothingEnabled = true;
    g0.imageSmoothingQuality = 'high';
    g0.drawImage(avImg, 0, 0, av.width, av.height);
    g0.restore();
    return;
  }
  if (av) {
    const g = av.getContext('2d');
    g.clearRect(0, 0, av.width, av.height);
    const hd = HERO_ART[pickedHero];
    if (hd && hd.complete && hd.naturalWidth) {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      const sw2 = Math.min(hd.naturalWidth, hd.naturalHeight * 0.72);
      const sh2 = Math.min(hd.naturalHeight, sw2 * 1.32);
      g.save();
      g.beginPath(); g.arc(av.width / 2, av.height / 2, av.width / 2, 0, 6.28); g.clip();
      g.drawImage(hd, (hd.naturalWidth - sw2) / 2, 0, sw2, sh2, 0, 0, av.width, av.height);
      g.restore();
    } else if (SPR.ready) {
      const h = HEROES.find(x => x.id === pickedHero) || HEROES[0];
      const box = ATLAS.frames['av_' + sprKey(h)];
      if (box) {
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(SPR_SHEET, box[0], box[1], box[2], box[3], 0, 0, av.width, av.height);
      }
    }
  }
  const lvEl = document.getElementById('acctLv');
  if (lvEl) lvEl.textContent = 'Lv ' + PROFILE.lv;
  const fill = document.getElementById('expFill');
  if (fill) fill.style.width = Math.min(100, Math.round(PROFILE.exp / expNeed(PROFILE.lv) * 100)) + '%';
  const c = document.getElementById('coinTxt');
  if (c) c.textContent = '金币 ' + PROFILE.coins;
  const gem = document.getElementById('gemTxt');
  if (gem) gem.textContent = '钻石 ' + PROFILE.gems;
  const chip = document.getElementById('modeChip');
  if (chip) chip.textContent = MODES[curMode].name + ' · ' + Math.round(MODES[curMode].time / 60) + ' 分钟';
}
function applyModeUI() {
  document.querySelectorAll('.modeCard').forEach(el => {
    el.classList.toggle('on', el.dataset.m === curMode);
  });
  renderAccount();
}


// ---------- 数据：武器（数值对齐桌面版的手感区间） ----------
const WEAPONS = {
  bow:     { name: '长弓', dmg: 24, cd: 0.46, speed: 860, range: 660, kind: 'proj', color: '#5a4632' },
  shotgun: { name: '散弹', dmg: 9,  cd: 0.86, speed: 650, range: 400, kind: 'proj', pellets: 6, spread: 0.50, life: 0.55, color: '#c8a253' },
  fireball:{ name: '火球', dmg: 24, cd: 0.82, speed: 490, range: 540, kind: 'proj', aoe: 108, color: '#ff8a2b' },
  laser:   { name: '激光', dmg: 15, cd: 0.34, speed: 0,   range: 620, kind: 'hitscan', color: '#ff5252' },
  blade:   { name: '短刀', dmg: 17, cd: 0.36, speed: 0,   range: 118, kind: 'melee', color: '#c94f45' },
  frost:   { name: '冰锥', dmg: 16, cd: 0.52, speed: 640, range: 600, kind: 'proj', aoe: 58, color: '#96d2f0' },
  poison:  { name: '毒镖', dmg: 11, cd: 0.44, speed: 580, range: 560, kind: 'proj', aoe: 52, color: '#a8c450' },
  grenade: { name: '手雷', dmg: 26, cd: 1.10, speed: 430, range: 520, kind: 'proj', aoe: 112, life: 0.85, color: '#8d8f96' },
  shuriken:{ name: '飞镖', dmg: 13, cd: 0.38, speed: 720, range: 620, kind: 'proj', color: '#9aa3b2' },
  mine:    { name: '地雷', dmg: 28, cd: 0.95, speed: 380, range: 420, kind: 'proj', aoe: 104, life: 0.45, color: '#c8965a' },
  staff:   { name: '金箍棒', dmg: 22, cd: 0.52, speed: 0, range: 152, kind: 'melee', color: '#f0ba50' },
  chain:   { name: '链电', dmg: 13, cd: 0.62, speed: 0,   range: 600, kind: 'hitscan', color: '#7ed6d6' },
  scythe:  { name: '镰刀', dmg: 20, cd: 0.45, speed: 0,   range: 136, kind: 'melee', color: '#b49ae0' },
  axe:     { name: '巨斧', dmg: 28, cd: 0.85, speed: 0,   range: 150, kind: 'melee', color: '#b8b6c0' },
  sermon:  { name: '圣言', dmg: 15, cd: 0.58, speed: 600, range: 580, kind: 'proj', aoe: 70, color: '#cedeff' },
};

// ---------- 数据：英雄（17 名，与桌面版同一套数值） ----------
const HEROES = [
  { id:'ninja',  name:'黑衣忍者', tag:'初始', color:'#35c98a', hearts:5, weapon:'bow',      spd:1.03, dashRed:0.55, dashCost:12, skill:'senbon',      skillCd:8.0,  skillName:'忍法·千本', cost:0,    desc:'标准五心，移速略快，攻守均衡', passive:'忍者步法 · 翻滚减伤 55%、耗体力 12' },
  { id:'scout',  name:'游侠斥候', tag:'金币', color:'#cea870', hearts:4, weapon:'bow',      spd:1.08, dashPow:1.15, dashRed:0.40, dashCost:9,  skill:'blink',       skillCd:5.0,  skillName:'疾影',     cost:380,  desc:'最便宜的机动位，跑得快、滚得勤，全靠走位躲弹', passive:'轻装 · 翻滚耗体力 9、翻滚距离 +15%、翻滚减伤 40%' },
  { id:'green',  name:'青鸾',     tag:'金币', color:'#48a89e', hearts:4, weapon:'bow',      spd:1.04, boom:true, dashRed:0.30, dashCost:15, skill:'rain',        skillCd:9.5,  skillName:'青羽箭雨', cost:650,  desc:'女弓手 · 触爆箭，走位轻盈，箭尖开花', passive:'触爆箭 · 命中溅射，翻滚后 1.5 秒提速 12%' },
  { id:'wizard', name:'蓝袍巫师', tag:'金币', color:'#5c80e0', hearts:4, weapon:'fireball', spd:1.00, dashRed:0.30, dashCost:15, skill:'nova',        skillCd:6.5,  skillName:'霜环',     cost:1100, desc:'初始火球，命中即炸，群伤强', passive:'法盾 · 起步 1 层护身盾', kitShield:1 },
  { id:'laser',  name:'镭射眼',   tag:'金币', color:'#e25858', hearts:5, weapon:'laser',    spd:1.00, dashRed:0.30, dashCost:15, skill:'fan',         skillCd:10.0, skillName:'三棱光',   cost:1800, pierceWall:true, desc:'初始激光，瞬发命中，可穿墙', passive:'初始激光 · 可穿墙' },
  { id:'gunner', name:'机炮手',   tag:'金币', color:'#bc985c', hearts:5, weapon:'shotgun',  spd:1.00, dashRed:0.30, dashCost:15, skill:'burst',       skillCd:8.0,  skillName:'火力压制', cost:2400, desc:'贴脸霰弹，一喷一片，靠站桩压人', passive:'霰弹体质 · 五心站桩' },
  { id:'knife',  name:'赤面刀客', tag:'金币', color:'#c64a4a', hearts:4, weapon:'blade',    spd:1.00, dashRed:0.30, dashCost:15, skill:'slash',       skillCd:9.0,  skillName:'居合',     cost:3200, desc:'近战短刀，贴脸横斩，一刀可斩多人', passive:'刀客 · 近战挥砍范围 +10%', meleeArc:0.10 },
  { id:'snow',   name:'雪女',     tag:'金币', color:'#96d2f0', hearts:4, weapon:'frost',    spd:1.00, dashRed:0.30, dashCost:15, skill:'blizzard',    skillCd:9.0,  skillName:'极寒领域', cost:4600, desc:'冰锥减速流，用控制换生存', passive:'冰霜护体 · 受伤 -12%，身边常驻冰圈减速', dmgReduce:0.12, slowAura:true },
  { id:'pyro',   name:'炼金毒师', tag:'金币', color:'#a8c450', hearts:4, weapon:'poison',   spd:1.00, dashRed:0.30, dashCost:15, skill:'gascloud',    skillCd:10.0, skillName:'毒雾',     cost:6000, desc:'毒镖叠伤，靠持续的毒把血磨干', passive:'毒雾体质 · 毒镖溅射范围 +20%', poisonAoe:0.20 },
  { id:'jugg',   name:'重装炮台', tag:'金币', color:'#a8b0be', hearts:7, weapon:'grenade',  spd:0.93, dashRed:0.30, dashCost:15, skill:'grenade5',    skillCd:15.0, skillName:'弹幕轰炸', cost:8400, desc:'七心重甲，手雷洗地，走得慢但扛得住', passive:'重甲 · 受伤 -11%', dmgReduce:0.11 },
  { id:'bat',    name:'老爷',     tag:'钻石', color:'#565c6e', hearts:5, weapon:'shuriken', spd:1.00, dashRed:0.30, dashCost:15, skill:'smoke',       skillCd:12.0, skillName:'烟雾弹',   cost:40,   desc:'五心均衡，自带飞镖，正面硬刚', passive:'均衡五心 · 飞镖穿透', gem:true },
  { id:'gears',  name:'机械师',   tag:'钻石', color:'#c8965a', hearts:5, weapon:'mine',     spd:1.00, dashRed:0.30, dashCost:15, skill:'minefield',   skillCd:8.5,  skillName:'布雷',     cost:70,   desc:'地雷流，靠预判与走位收人头', passive:'工兵直觉 · 拾取范围 +120', magnet:120, gem:true },
  { id:'wukong', name:'孙悟空',   tag:'钻石', color:'#f0ba50', hearts:5, weapon:'staff',    spd:1.00, dashPow:1.18, dashRed:0.30, dashCost:15, skill:'sweep',       skillCd:10.0, skillName:'如意金箍', cost:96,   desc:'金箍棒横扫成片，一棍扫开一条路', passive:'筋斗云 · 翻滚距离 +18%', gem:true },
  { id:'chrono', name:'时之沙漏', tag:'钻石', color:'#7ed6d6', hearts:5, weapon:'chain',    spd:1.00, dashRed:0.30, dashCost:15, skill:'slowtime',    skillCd:14.0, skillName:'时间凝滞', cost:160,  desc:'链电锁人，靠减速把对手拖进自己的节奏', passive:'时感 · 技能冷却 -10%', skillCdCut:0.10, gem:true },
  { id:'reaper', name:'死神',     tag:'钻石', color:'#7e64b0', hearts:4, weapon:'scythe',   spd:1.00, dashRed:0.30, dashCost:15, skill:'harvest',     skillCd:10.0, skillName:'收割',     cost:200,  desc:'四心近战，可穿墙移动，镰刀大扇形横扫', passive:'穿墙移动 · 镰刀命中回血 8%', phase:true, lifesteal:0.08, gem:true },
  { id:'titan',  name:'远古石像', tag:'钻石', color:'#96949c', hearts:7, weapon:'axe',      spd:0.93, dashRed:0.30, dashCost:15, skill:'quakestomp',  skillCd:10.5, skillName:'碎地',     cost:240,  desc:'七心巨斧，砸地就把人震开，慢但压得住场', passive:'石肤 · 受伤 -14%', dmgReduce:0.14, gem:true },
  { id:'seraph', name:'星辉圣女', tag:'典藏', color:'#cedeff', hearts:5, weapon:'sermon',   spd:0.98, dashRed:0.30, dashCost:15, skill:'halo',        skillCd:15.0, skillName:'月华领域', cost:999,  desc:'五心典藏法仪，月华领域净化四周', passive:'星辉庇护 · 受伤 -12%，施放月华后自身提速 18%', dmgReduce:0.12, gem:true },
];

// ---------- 角色帧图（与桌面版同一套三维渲染帧，8 帧行走 + 4~6 帧出手） ----------
const SPR = { walk: {}, atk: {}, count: 0, ready: false };
const ATLAS = {"w":1600,"h":1086,"frames":{"w_bat_0":[0,0,86,84],"w_bat_1":[88,0,86,84],"w_bat_2":[176,0,86,84],"w_bat_3":[264,0,86,84],"w_bat_4":[352,0,86,84],"w_bat_5":[440,0,86,84],"w_bat_6":[528,0,86,84],"w_bat_7":[616,0,86,84],"w_chrono_0":[704,0,61,84],"w_chrono_1":[767,0,61,84],"w_chrono_2":[830,0,61,84],"w_chrono_3":[893,0,61,84],"w_chrono_4":[956,0,61,84],"w_chrono_5":[1019,0,61,84],"w_chrono_6":[1082,0,61,84],"w_chrono_7":[1145,0,61,84],"w_gears_0":[1208,0,61,84],"w_gears_1":[1271,0,61,84],"w_gears_2":[1334,0,61,84],"w_gears_3":[1397,0,61,84],"w_gears_4":[1460,0,61,84],"w_gears_5":[1523,0,61,84],"w_gears_6":[0,86,61,84],"w_gears_7":[63,86,61,84],"w_green_0":[126,86,67,84],"w_green_1":[195,86,67,84],"w_green_2":[264,86,67,84],"w_green_3":[333,86,67,84],"w_green_4":[402,86,67,84],"w_green_5":[471,86,67,84],"w_green_6":[540,86,67,84],"w_green_7":[609,86,67,84],"w_gunner_0":[678,86,79,84],"w_gunner_1":[759,86,79,84],"w_gunner_2":[840,86,79,84],"w_gunner_3":[921,86,79,84],"w_gunner_4":[1002,86,79,84],"w_gunner_5":[1083,86,79,84],"w_gunner_6":[1164,86,79,84],"w_gunner_7":[1245,86,79,84],"w_jugg_0":[1326,86,61,84],"w_jugg_1":[1389,86,61,84],"w_jugg_2":[1452,86,61,84],"w_jugg_3":[1515,86,61,84],"w_jugg_4":[0,172,61,84],"w_jugg_5":[63,172,61,84],"w_jugg_6":[126,172,61,84],"w_jugg_7":[189,172,61,84],"w_knife_0":[252,172,84,84],"w_knife_1":[338,172,84,84],"w_knife_2":[424,172,66,84],"w_knife_3":[492,172,66,84],"w_knife_4":[560,172,66,84],"w_knife_5":[628,172,66,84],"w_knife_6":[696,172,66,84],"w_knife_7":[764,172,66,84],"w_laser_0":[832,172,70,84],"w_laser_1":[904,172,70,84],"w_laser_2":[976,172,70,84],"w_laser_3":[1048,172,70,84],"w_laser_4":[1120,172,70,84],"w_laser_5":[1192,172,70,84],"w_laser_6":[1264,172,70,84],"w_laser_7":[1336,172,70,84],"w_ninja_0":[1408,172,61,84],"w_ninja_1":[1471,172,61,84],"w_ninja_2":[1534,172,61,84],"w_ninja_3":[0,258,61,84],"w_ninja_4":[63,258,61,84],"w_ninja_5":[126,258,61,84],"w_ninja_6":[189,258,61,84],"w_ninja_7":[252,258,61,84],"w_pyro_0":[315,258,65,84],"w_pyro_1":[382,258,65,84],"w_pyro_2":[449,258,65,84],"w_pyro_3":[516,258,65,84],"w_pyro_4":[583,258,65,84],"w_pyro_5":[650,258,65,84],"w_pyro_6":[717,258,65,84],"w_pyro_7":[784,258,65,84],"w_reaper_0":[851,258,91,84],"w_reaper_1":[944,258,91,84],"w_reaper_2":[1037,258,91,84],"w_reaper_3":[1130,258,91,84],"w_reaper_4":[1223,258,91,84],"w_reaper_5":[1316,258,91,84],"w_reaper_6":[1409,258,91,84],"w_reaper_7":[1502,258,91,84],"w_scout_0":[0,344,68,84],"w_scout_1":[70,344,68,84],"w_scout_2":[140,344,68,84],"w_scout_3":[210,344,68,84],"w_scout_4":[280,344,68,84],"w_scout_5":[350,344,68,84],"w_scout_6":[420,344,68,84],"w_scout_7":[490,344,68,84],"w_snow_0":[560,344,60,84],"w_snow_1":[622,344,60,84],"w_snow_2":[684,344,60,84],"w_snow_3":[746,344,60,84],"w_snow_4":[808,344,60,84],"w_snow_5":[870,344,60,84],"w_snow_6":[932,344,60,84],"w_snow_7":[994,344,60,84],"w_titan_0":[1056,344,93,84],"w_titan_1":[1151,344,93,84],"w_titan_2":[1246,344,93,84],"w_titan_3":[1341,344,93,84],"w_titan_4":[1436,344,93,84],"w_titan_5":[0,430,93,84],"w_titan_6":[95,430,93,84],"w_titan_7":[190,430,93,84],"w_wizard_0":[285,430,68,84],"w_wizard_1":[355,430,68,84],"w_wizard_2":[425,430,68,84],"w_wizard_3":[495,430,68,84],"w_wizard_4":[565,430,68,84],"w_wizard_5":[635,430,68,84],"w_wizard_6":[705,430,68,84],"w_wizard_7":[775,430,68,84],"w_wukong_0":[845,430,84,84],"w_wukong_1":[931,430,84,84],"w_wukong_2":[1017,430,84,84],"w_wukong_3":[1103,430,84,84],"w_wukong_4":[1189,430,84,84],"w_wukong_5":[1275,430,84,84],"w_wukong_6":[1361,430,84,84],"w_wukong_7":[1447,430,84,84],"wa_bat_0":[0,516,91,84],"wa_bat_1":[93,516,91,84],"wa_bat_2":[186,516,91,84],"wa_bat_3":[279,516,91,84],"wa_chrono_0":[372,516,91,84],"wa_chrono_1":[465,516,91,84],"wa_chrono_2":[558,516,91,84],"wa_chrono_3":[651,516,91,84],"wa_gears_0":[744,516,77,84],"wa_gears_1":[823,516,77,84],"wa_gears_2":[902,516,77,84],"wa_gears_3":[981,516,77,84],"wa_green_0":[1060,516,93,84],"wa_green_1":[1155,516,93,84],"wa_green_2":[1250,516,93,84],"wa_green_3":[1345,516,93,84],"wa_gunner_0":[1440,516,88,84],"wa_gunner_1":[0,602,88,84],"wa_gunner_2":[90,602,88,84],"wa_gunner_3":[180,602,88,84],"wa_jugg_0":[270,602,89,84],"wa_jugg_1":[361,602,89,84],"wa_jugg_2":[452,602,89,84],"wa_jugg_3":[543,602,89,84],"wa_knife_0":[634,602,101,84],"wa_knife_1":[737,602,101,84],"wa_knife_2":[840,602,101,84],"wa_knife_3":[943,602,101,84],"wa_knife_4":[1046,602,101,84],"wa_knife_5":[1149,602,101,84],"wa_laser_0":[1252,602,89,84],"wa_laser_1":[1343,602,89,84],"wa_laser_2":[1434,602,89,84],"wa_laser_3":[0,688,89,84],"wa_ninja_0":[91,688,84,84],"wa_ninja_1":[177,688,84,84],"wa_ninja_2":[263,688,84,84],"wa_ninja_3":[349,688,84,84],"wa_pyro_0":[435,688,95,84],"wa_pyro_1":[532,688,95,84],"wa_pyro_2":[629,688,95,84],"wa_pyro_3":[726,688,95,84],"wa_reaper_0":[823,688,95,84],"wa_reaper_1":[920,688,95,84],"wa_reaper_2":[1017,688,95,84],"wa_reaper_3":[1114,688,95,84],"wa_reaper_4":[1211,688,95,84],"wa_scout_0":[1308,688,89,84],"wa_scout_1":[1399,688,89,84],"wa_scout_2":[1490,688,89,84],"wa_scout_3":[0,774,89,84],"wa_snow_0":[91,774,94,84],"wa_snow_1":[187,774,94,84],"wa_snow_2":[283,774,94,84],"wa_snow_3":[379,774,94,84],"wa_titan_0":[475,774,91,84],"wa_titan_1":[568,774,91,84],"wa_titan_2":[661,774,91,84],"wa_titan_3":[754,774,91,84],"wa_titan_5":[847,774,91,84],"wa_wizard_0":[940,774,84,84],"wa_wizard_1":[1026,774,84,84],"wa_wizard_2":[1112,774,84,84],"wa_wizard_3":[1198,774,84,84],"wa_wukong_0":[1284,774,93,84],"wa_wukong_1":[1379,774,93,84],"wa_wukong_2":[1474,774,93,84],"wa_wukong_3":[0,860,93,84],"wa_wukong_4":[95,860,93,84],"av_bat":[190,860,112,112],"av_chrono":[304,860,112,112],"av_gears":[418,860,112,112],"av_green":[532,860,112,112],"av_gunner":[646,860,112,112],"av_jugg":[760,860,112,112],"av_knife":[874,860,112,112],"av_laser":[988,860,112,112],"av_ninja":[1102,860,112,112],"av_pyro":[1216,860,112,112],"av_reaper":[1330,860,112,112],"av_scout":[1444,860,112,112],"av_seraph":[0,974,112,112],"av_snow":[114,974,112,112],"av_titan":[228,974,112,112],"av_wizard":[342,974,112,112],"av_wukong":[456,974,112,112]}};

const SPR_ALIAS = { blade: 'knife' };
const ATK_FRAMES = { knife: 6, reaper: 5, titan: 5, wukong: 5 };
function sprKey(hero) { return SPR_ALIAS[hero.id] || hero.id; }
// ---------- 高清局内帧：18 英雄×8 帧合成一张图集，只发一个请求、只解码一次 ----------
const FR_META={
  bat:[[14,0,195,192,0],[238,0,195,192,0],[462,0,195,192,4],[686,0,195,192,1],[910,0,195,192,5],[1134,0,195,192,5],[1358,0,195,192,2],[1582,0,195,192,5]],
  chrono:[[42,192,139,192,3],[266,192,139,192,8],[490,192,139,192,6],[714,192,139,192,3],[938,192,139,192,5],[1162,192,139,192,4],[1386,192,139,192,2],[1610,192,139,192,0]],
  gears:[[41,384,141,192,7],[265,384,141,192,1],[489,384,141,192,0],[713,384,141,192,3],[937,384,141,192,7],[1161,384,141,192,0],[1385,384,141,192,0],[1609,384,141,192,3]],
  green:[[35,576,154,192,2],[259,576,154,192,2],[483,576,154,192,0],[707,576,154,192,4],[931,576,154,192,4],[1155,576,154,192,2],[1379,576,154,192,7],[1603,576,154,192,3]],
  gunner:[[22,768,180,192,0],[246,768,180,192,0],[470,768,180,192,1],[694,768,180,192,2],[918,768,180,192,2],[1142,768,180,192,5],[1366,768,180,192,12],[1590,768,180,192,2]],
  jugg:[[41,960,141,192,0],[265,960,141,192,0],[489,960,141,192,8],[713,960,141,192,0],[937,960,141,192,3],[1161,960,141,192,0],[1385,960,141,192,0],[1609,960,141,192,3]],
  knife:[[16,1152,192,192,1],[240,1152,192,192,1],[485,1152,150,192,0],[709,1152,150,192,1],[933,1152,150,192,3],[1157,1152,150,192,3],[1381,1152,150,192,2],[1605,1152,150,192,6]],
  laser:[[32,1344,160,192,2],[256,1344,160,192,7],[480,1344,160,192,0],[704,1344,160,192,0],[928,1344,160,192,7],[1152,1344,160,192,11],[1376,1344,160,192,15],[1600,1344,160,192,5]],
  ninja:[[41,1536,141,192,0],[265,1536,141,192,0],[489,1536,141,192,0],[713,1536,141,192,4],[937,1536,141,192,9],[1161,1536,141,192,3],[1385,1536,141,192,8],[1609,1536,141,192,3]],
  pyro:[[38,1728,148,192,3],[262,1728,148,192,5],[486,1728,148,192,1],[710,1728,148,192,3],[934,1728,148,192,2],[1158,1728,148,192,0],[1382,1728,148,192,0],[1606,1728,148,192,0]],
  reaper:[[8,1920,207,192,0],[232,1920,207,192,0],[456,1920,207,192,0],[680,1920,207,192,0],[904,1920,207,192,5],[1128,1920,207,192,4],[1352,1920,207,192,5],[1576,1920,207,192,5]],
  scout:[[34,2112,156,192,1],[258,2112,156,192,5],[482,2112,156,192,0],[706,2112,156,192,0],[930,2112,156,192,0],[1154,2112,156,192,5],[1378,2112,156,192,0],[1602,2112,156,192,0]],
  seraph:[[39,2304,145,192,4],[263,2304,145,192,4],[487,2304,145,192,4],[711,2304,145,192,4],[935,2304,145,192,4],[1159,2304,145,192,4],[1383,2304,145,192,4],[1607,2304,145,192,4]],
  snow:[[43,2496,137,192,1],[267,2496,137,192,1],[491,2496,137,192,1],[715,2496,137,192,1],[939,2496,137,192,1],[1163,2496,137,192,0],[1387,2496,137,192,0],[1611,2496,137,192,0]],
  titan:[[5,2688,213,192,0],[229,2688,213,192,1],[453,2688,213,192,0],[677,2688,213,192,0],[901,2688,213,192,0],[1125,2688,213,192,0],[1349,2688,213,192,0],[1573,2688,213,192,0]],
  wizard:[[34,2880,156,192,3],[258,2880,156,192,1],[482,2880,156,192,0],[706,2880,156,192,0],[930,2880,156,192,1],[1154,2880,156,192,1],[1378,2880,156,192,1],[1602,2880,156,192,2]],
  wukong:[[15,3072,193,192,1],[239,3072,193,192,0],[463,3072,193,192,0],[687,3072,193,192,9],[911,3072,193,192,7],[1135,3072,193,192,4],[1359,3072,193,192,1],[1583,3072,193,192,1]],
  blade:[[16,3264,192,192,1],[240,3264,192,192,1],[485,3264,150,192,0],[709,3264,150,192,1],[933,3264,150,192,3],[1157,3264,150,192,3],[1381,3264,150,192,2],[1605,3264,150,192,6]]
};
const FR_IDLE=[0,3456,145,192,4];
const HIFRM = {};
function assetURL(n) { return (window.__ASSET_BASE__ || '') + n; }
// ---------- 载入遮罩：大图集解码前先别让玩家看到半成品白屏 ----------
let BOOT_TOTAL = 0, BOOT_DONE = 0;
(function makeVeil() {
  if (document.getElementById('bootVeil')) return;
  const el = document.createElement('div');
  el.id = 'bootVeil';
  el.style.cssText = 'position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;'
    + 'flex-direction:column;gap:10px;background:#141015 url(splash.webp) center/cover no-repeat;'
    + 'color:#ffe9c8;font-family:"Microsoft YaHei",sans-serif;transition:opacity .3s ease;';
  el.innerHTML = '<style>@keyframes dhspin{to{transform:rotate(360deg)}}</style>'
    + '<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 62%,rgba(20,14,10,.35),rgba(12,9,7,.86));"></div>'
    + '<div style="position:relative;font-size:34px;font-weight:800;letter-spacing:.22em;text-shadow:0 3px 18px rgba(255,160,80,.45);">斗英雄</div>'
    + '<div style="position:relative;width:34px;height:34px;margin-top:6px;border-radius:50%;border:3px solid rgba(255,225,190,.22);border-top-color:#ffb15c;'
    + 'animation:dhspin .9s linear infinite;"></div>'
    + '<div style="position:relative;font-size:12px;letter-spacing:.16em;opacity:.82;">载入战场…</div>';
  const put = () => { if (!document.getElementById('bootVeil')) { document.body.appendChild(el); window.__veilMade = 1; } };
  if (document.body) put(); else document.addEventListener('DOMContentLoaded', put, { once: true });
})();
function hideVeil() {
  const v = document.getElementById('bootVeil');
  if (!v || v.__off) return;
  v.__off = 1;
  window.__veilHidden = (window.__veilHidden || 0) + 1;
  v.style.opacity = '0';
  setTimeout(() => { if (v.parentNode) v.parentNode.removeChild(v); }, 320);
}
function bootCount(img) {
  BOOT_TOTAL++;
  const once = () => {
    if (img.__cnt) return;
    img.__cnt = 1;
    BOOT_DONE++;
    // 提前解码，避免第一次画的时候在主线程上卡一下
    try { if (img.decode) img.decode().catch(() => { }); } catch (e) { /* 忽略 */ }
  };
  if (img.complete) { setTimeout(once, 0); return; }
  img.addEventListener('load', once, { once: true });
  img.addEventListener('error', once, { once: true });
}
function bootWatch() {
  let ticks = 0;
  const t = setInterval(() => {
    ticks++;
    if (BOOT_DONE >= BOOT_TOTAL || ticks > 16) { clearInterval(t); hideVeil(); }
  }, 300);
}

const FR_IMG = new Image();
// 竞技场底图：画在世界缓存里，进场直接是一块有光有影的场地
const ARENA_IMG = new Image();
ARENA_IMG.onload = () => { window.__floorDirty = 1; };
ARENA_IMG.src = assetURL('arena.webp');
(function initHiFrames() {
  const base = window.__ASSET_BASE__ || '';
  FR_IMG.onload = () => {
    HEROES.forEach(h => { const rec = HIFRM[sprKey(h)]; if (rec) rec.ready = true; });
  };
  FR_IMG.onerror = () => { HEROES.forEach(h => { const rec = HIFRM[sprKey(h)]; if (rec) rec.ready = false; }); };
  if (base) FR_IMG.crossOrigin = 'anonymous';
  bootCount(FR_IMG);
  FR_IMG.src = assetURL('frames.webp');
  HEROES.forEach(h => {
    const k = sprKey(h);
    const rows = FR_META[k] || [];
    const rec = { ready: false, f: rows, w: rows.length ? rows[0][2] : 140, h: rows.length ? rows[0][3] : 192, idle: null };
    if (k === 'seraph') rec.idle = FR_IDLE;
    HIFRM[k] = rec;
  });
})();

const SPR_SHEET = new Image();
const AV_CACHE = {};
function loadSprites() {
  // 全部帧图与头像合成在一张 atlas.webp 里，只发一个请求
  SPR_SHEET.onload = () => {
    SPR.ready = true; SPR.count = 999;
    try { refreshHeroAvatars(); } catch (e) { /* boot 之前调用时忽略 */ }
  };
  SPR_SHEET.onerror = () => { SPR.ready = false; };
  const base = window.__ASSET_BASE__ || '';
  // 走 CDN 时必须声明跨域，否则切头像的 canvas 会被标记为污染，toDataURL 直接抛错
  if (base) SPR_SHEET.crossOrigin = 'anonymous';
  bootCount(SPR_SHEET);
  SPR_SHEET.src = base + 'atlas.webp';
  HEROES.forEach(h => {
    const k = sprKey(h);
    SPR.walk[k] = []; SPR.atk[k] = [];
    for (let i = 0; i < 8; i++) SPR.walk[k][i] = ATLAS.frames['w_' + k + '_' + i] ? ('w_' + k + '_' + i) : null;
    const na = ATK_FRAMES[k] || 4;
    for (let i = 0; i < na; i++) SPR.atk[k][i] = ATLAS.frames['wa_' + k + '_' + i] ? ('wa_' + k + '_' + i) : null;
  });
}
function avatarURL(h) {
  const k = sprKey(h);
  if (AV_CACHE[k]) return AV_CACHE[k];
  const box = ATLAS.frames['av_' + k];
  if (!box || !SPR.ready) return '';
  const c = document.createElement('canvas');
  c.width = 112; c.height = 112;
  try {
    c.getContext('2d').drawImage(SPR_SHEET, box[0], box[1], box[2], box[3], 0, 0, 112, 112);
    AV_CACHE[k] = c.toDataURL('image/png');
  } catch (e) { return ''; }
  return AV_CACHE[k];
}
function refreshHeroAvatars() {
  document.querySelectorAll('.hero').forEach(b => {
    const h = HEROES.find(x => x.id === b.dataset.id);
    if (!h) return;
    const url = avatarURL(h);
    if (!url) return;
    const slot = b.querySelector('.av');
    if (!slot) return;
    if (slot.tagName === 'IMG') { if (slot.src !== url) slot.src = url; }
    else { const img = document.createElement('img'); img.className = 'av'; img.src = url; slot.replaceWith(img); }
  });
}
loadSprites();

// ---------- 升级卡池 ----------
const CARDS = [
  { id:'dmg',    name:'锋芒',     desc:'所有伤害 +15%',            apply: f => f.mods.dmg += 0.15 },
  { id:'rate',   name:'快机',     desc:'攻击速度 +12%',            apply: f => f.mods.rate += 0.12 },
  { id:'move',   name:'轻身',     desc:'移动速度 +8%',             apply: f => f.mods.move += 0.08 },
  { id:'hp',     name:'厚血',     desc:'生命上限 +30，并回满',      apply: f => { f.maxHp += 30; f.hp = f.maxHp; } },
  { id:'crit',   name:'锐眼',     desc:'暴击率 +12%（2 倍伤害）',   apply: f => f.mods.crit += 0.12 },
  { id:'vamp',   name:'吸血',     desc:'造成伤害的 6% 回血',        apply: f => f.mods.vamp += 0.06 },
  { id:'bspd',   name:'疾矢',     desc:'弹道速度 +20%，射程 +10%',  apply: f => { f.mods.bspd += 0.2; f.mods.range += 0.1; } },
  { id:'dash',   name:'不息',     desc:'体力上限 +15，翻滚耗体 -3', apply: f => { f.staminaMax += 15; f.mods.dashCut += 3; } },
  { id:'shield', name:'护盾',     desc:'获得 1 层护盾（挡一次伤害）', apply: f => { f.shield += 1; } },
  { id:'aoe',    name:'扩散',     desc:'爆炸与溅射范围 +25%',       apply: f => f.mods.aoe += 0.25 },
  { id:'regen',  name:'再生',     desc:'每秒回复 1.2 点生命',       apply: f => f.mods.regen += 1.2 },
  { id:'killhp', name:'饮血',     desc:'每次击杀回复 12 点生命',    apply: f => f.mods.killHp += 12 },
  { id:'skill',  name:'心法',     desc:'技能冷却 -20%（最多叠到 -60%）', apply: f => { f.mods.skillCd = Math.min(0.6, f.mods.skillCd + 0.2); } },
  { id:'reach',  name:'远见',     desc:'拾取范围 +60',              apply: f => f.mods.pickup += 60 },
];

// ---------- 段位（本地存档，与桌面版同一套六档口径） ----------
const RANKS = [
  { name: '呆萌青铜', need: 1, color: '#b07a4a' },
  { name: '上进白银', need: 3, color: '#96a0ac' },
  { name: '技术黄金', need: 5, color: '#d3a233' },
  { name: '稳健铂金', need: 7, color: '#5fa79c' },
  { name: '巅峰钻石', need: 9, color: '#5b9bd5' },
  { name: '传奇王者', need: 11, color: '#c06fd0' },
];
const RANK_KEY = 'douhero_rank_dm_v1';

function loadRank() {
  try {
    const raw = localStorage.getItem(RANK_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o.tier === 'number') return { tier: clamp(o.tier, 0, RANKS.length - 1), pts: Math.max(0, o.pts | 0) };
    }
  } catch (e) { /* 隐私模式或禁用存储时忽略 */ }
  return { tier: 0, pts: 0 };
}
function saveRank(r) {
  try { localStorage.setItem(RANK_KEY, JSON.stringify(r)); } catch (e) { /* 忽略 */ }
}
let RANK = loadRank();

function rankText() {
  const r = RANKS[RANK.tier];
  return r.name + ' · ' + RANK.pts + '/' + r.need;
}

// 段位越高，人机越准、反应越快
function aiSkill() {
  return RANK.tier / (RANKS.length - 1);   // 0 ~ 1
}

// ---------- 音效（WebAudio 合成，无外部文件） ----------
const Sound = (() => {
  let ac = null, muted = false, master = null;
  const _noiseBuf = {};
  const _lastAt = {};
  function gate(key, ms) {
    const t = performance.now();
    if (_lastAt[key] && t - _lastAt[key] < ms) return false;
    _lastAt[key] = t; return true;
  }
  function init() {
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.35;
    master.connect(ac.destination);
  }
  function env(node, t0, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }
  function tone(freq, dur, type, vol, slide) {
    if (!ac || muted) return;
    if (!gate('tn', 9)) return;
    const t0 = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
    env(g, t0, 0.006, dur, vol == null ? 0.25 : vol);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, hp, lp) {
    if (!ac || muted) return;
    if (!gate('nz', 14)) return;
    const t0 = ac.currentTime;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const bk = Math.round(dur * 1000);
    let buf = _noiseBuf[bk];
    if (!buf) {
      // 白噪声一次生成多次复用：原来每发一颗子弹都要跑几千次 Math.random，这在手机上是实打实的卡顿源
      buf = ac.createBuffer(1, len, ac.sampleRate);
      const data = buf.getChannelData(0);
      let sd = 987654321;
      for (let i = 0; i < len; i++) {
        sd = (sd * 1664525 + 1013904223) >>> 0;
        data[i] = ((sd / 4294967296) * 2 - 1) * (1 - i / len);
      }
      _noiseBuf[bk] = buf;
    }
    const src = ac.createBufferSource(); src.buffer = buf;
    const g = ac.createGain(); env(g, t0, 0.004, dur, vol);
    let node = src;
    if (hp) { const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f; }
    if (lp) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; node.connect(f2); node = f2; }
    node.connect(g); g.connect(master);
    src.start(t0);
  }
  const api = {
    init,
    // 手机浏览器（尤其 iOS）首次创建 AudioContext 时是 suspended，必须在用户手势里恢复
    resume() {
      init();
      if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) { /* 忽略 */ } }
    },
    get ready() { return !!ac && ac.state === 'running'; },
    toggle() { muted = !muted; return muted; },
    get muted() { return muted; },
    shoot(kind) {
      if (kind === 'laser') { tone(880, 0.09, 'sawtooth', 0.16, 320); noise(0.05, 0.06, 1800, 6000); }
      else if (kind === 'blade') { noise(0.09, 0.13, 900, 4200); }
      else if (kind === 'shotgun') { noise(0.12, 0.2, 500, 3000); tone(150, 0.08, 'square', 0.1, 80); }
      else if (kind === 'fireball') { tone(240, 0.14, 'sine', 0.14, 120); noise(0.08, 0.08, 300, 2200); }
      else { noise(0.06, 0.11, 1200, 5200); tone(520, 0.05, 'triangle', 0.07, 300); }
    },
    hit() { noise(0.04, 0.09, 900, 4000); },
    hurt() { tone(180, 0.12, 'square', 0.12, 90); },
    die() { tone(300, 0.3, 'sawtooth', 0.16, 70); },
    pick() { tone(720, 0.06, 'sine', 0.09, 980); },
    level() { tone(520, 0.09, 'triangle', 0.13, 660); setTimeout(() => tone(780, 0.1, 'triangle', 0.12, 900), 80); },
    card() { tone(640, 0.07, 'sine', 0.11, 860); },
    count() { tone(440, 0.07, 'square', 0.06, 440); },
  };
  return api;
})();

// ---------- 工具 ----------
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const rand = (a, b) => a + Math.random() * (b - a);
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const norm = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ---------- 画布 ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingQuality = 'medium';
let viewScale = 1, viewX = 0, viewY = 0;
let baseDpr = 1;          // 由屏幕物理宽度决定的理想像素比
let RENDER_SCALE = 1;
// 低端机（少核 / 小内存）开局直接降一档分辨率，别等它卡了才降
try {
  var _hc = navigator.hardwareConcurrency || 4, _dm = navigator.deviceMemory || 4;
  if (_hc <= 4 || _dm <= 3) RENDER_SCALE = 0.82;
} catch (e) { }     // 运行时自适应系数，卡了就往下压
let LOWQ = false;         // 低画质档：粒子、视野光、特效上限全部收掉
function applyCanvasSize() {
  const dpr = Math.max(0.75, baseDpr * RENDER_SCALE);
  canvas.width = Math.max(2, Math.round(VW * dpr));
  canvas.height = Math.max(2, Math.round(VH * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function fitCanvas() {
  const stage = document.getElementById('stage');
  const sw = Math.max(320, (stage && stage.clientWidth) || window.innerWidth || 1280);
  const sh = Math.max(220, (stage && stage.clientHeight) || window.innerHeight || 720);
  // 逻辑宽度跟随屏幕比例，铺满不留黑边（限制在 4:3 ~ 20:9 之间）
  const aspect = Math.max(1.34, Math.min(2.3, sw / sh));
  VW = Math.round(VH * aspect);
  // 内部分辨率贴近物理像素，既清晰又不过度渲染
  const physW = sw * (window.devicePixelRatio || 1);
  // 真机 2800 宽按物理像素铺满就是每帧三百多万像素，填充率直接把帧率压死。
  // 上限收到 2.0，再叠一层运行时自适应继续压，卡顿和模糊之间取平衡。
  baseDpr = Math.max(1, Math.min(2.0, physW / VW));
  // 调试：?rd=2.2 强制像素比，用来在桌面浏览器模拟手机的填充率压力
  const _rd = parseFloat((/[?&]rd=([0-9.]+)/.exec(location.search) || [])[1]);
  if (_rd > 0) baseDpr = _rd;
  RENDER_SCALE = /[?&]safe=1/.test(location.search) ? 0.75 : 1;
  applyCanvasSize();
  let s = sw / VW;
  if (MAXW) s = Math.min(s, MAXW / VW);
  if (MAXH) s = Math.min(s, MAXH / VH);
  if (!isFinite(s) || s <= 0) s = 1;
  const w = Math.max(1, Math.round(VW * s)), h = Math.max(1, Math.round(VH * s));
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const wrap = document.getElementById('wrap');
  if (wrap) {
    wrap.style.width = w + 'px';
    wrap.style.height = h + 'px';
    // 画面很小时切成紧凑排版，免得菜单被裁
    wrap.classList.toggle('compact', w < 900 || h < 520);
    wrap.classList.toggle('tiny', h < 430);
  }
  viewScale = s;
  const r = canvas.getBoundingClientRect();
  viewX = r.left; viewY = r.top;
}
window.addEventListener('resize', () => { fitCanvas(); });
window.addEventListener('orientationchange', () => { setTimeout(fitCanvas, 120); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { fitCanvas(); });

// ---------- 世界 ----------
const G = {
  state: 'menu',              // menu | play | pause | over
  time: 0, timeLeft: MATCH_TIME, matchTime: MATCH_TIME,
  fighters: [], bullets: [], pickups: [], fx: [], obstacles: [], towers: [], tutTier: -1,
  minions: [], waveT: 6,      // 推塔小兵与出兵计时（v2.23）
  player: null,
  cam: { x: 0, y: 0 },
  mouse: { x: VW / 2, y: VH / 2 },
  mouseDown: false,
  hurtFlash: 0, hitStop: 0, trauma: 0, zoomP: 0, slowT: 0, chipHp: 1,
  shake: 0,
  keys: {},
  joy: { x: 0, y: 0 },
  fireDown: false,
  rollReq: false,
  autoAim: true,
  paused: false,
  choosing: false,           // 选卡中
  cardOptions: [],
  frozen: false,
  killFeed: [],
  startCountdown: 3.2,
  graceT: 0,                 // 开局礼貌期：AI 先跑位不开火
  overT: 0,
  floats: [],
  combo: 0,
  comboT: 0,
  comboBest: 0,
};

function buildObstacles() {
  // 与桌面版风格一致：矩形掩体，分布在中场
  const list = [
    [400, 240, 250, 110], [690, 520, 190, 190], [1010, 190, 280, 110],
    [1300, 430, 170, 250], [1580, 250, 220, 130], [250, 640, 190, 210],
    [590, 820, 240, 110], [950, 620, 150, 150], [1200, 830, 270, 110],
    [1520, 740, 200, 180], [820, 1060, 220, 110], [1300, 1080, 230, 110],
    [340, 1100, 190, 180], [1640, 980, 150, 220], [900, 360, 130, 130],
    [1080, 890, 120, 120], [540, 450, 110, 110], [1430, 1160, 130, 120],
  ];
  G.obstacles = list.map(([x, y, w, h]) => ({ x, y, w, h, hue: (x + y) % 3 }));

  // 地面装饰：确定性伪随机，随机种子固定，保证每次一样
  let seed = 20261218;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  G.deco = [];
  for (let i = 0; i < 360; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    if (blockedAt(x, y, 26)) continue;
    const t = rnd();
    G.deco.push({
      x, y,
      kind: t < 0.42 ? 'grass' : (t < 0.72 ? 'stone' : (t < 0.9 ? 'sand' : 'flower')),
      s: 0.6 + rnd() * 0.9,
      rot: rnd() * 6.28,
    });
  }
}

function circleRectResolve(e, r) {
  const cx = clamp(e.x, r.x, r.x + r.w), cy = clamp(e.y, r.y, r.y + r.h);
  let dx = e.x - cx, dy = e.y - cy;
  let d2 = dx * dx + dy * dy;
  if (d2 > e.r * e.r) return false;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    const push = e.r - d;
    e.x += (dx / d) * push; e.y += (dy / d) * push;
  } else {
    // 圆心在矩形内部：往最近的边推
    const left = e.x - r.x, right = r.x + r.w - e.x, top = e.y - r.y, bottom = r.y + r.h - e.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) e.x = r.x - e.r;
    else if (m === right) e.x = r.x + r.w + e.r;
    else if (m === top) e.y = r.y - e.r;
    else e.y = r.y + r.h + e.r;
  }
  return true;
}

function blockedAt(x, y, rad) {
  for (const o of G.obstacles) {
    const cx = clamp(x, o.x, o.x + o.w), cy = clamp(y, o.y, o.y + o.h);
    if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) return true;
  }
  return false;
}

function randomFreeSpot(rad) {
  for (let i = 0; i < 200; i++) {
    const x = rand(rad + 60, WORLD_W - rad - 60), y = rand(rad + 60, WORLD_H - rad - 60);
    if (!blockedAt(x, y, rad + 8)) return { x, y };
  }
  return { x: WORLD_W / 2, y: WORLD_H / 2 };
}

// ---------- 角色 ----------
// 玩家出生点必须靠近地图中心：原来全图随机，抽到角落时开局视野一半是墙外，
// 右上角还会被排名面板糊住，看起来像卡住了。
function nearCenterSpot(maxR) {
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  // 先按“四周 95 像素空旷”找，保证开局不会一睁眼就贴着一只大木箱
  for (let r = 150; r <= maxR; r += 40) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.2832 + 0.23;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.85;
      if (x < 130 || y < 130 || x > WORLD_W - 130 || y > WORLD_H - 130) continue;
      if (!blockedAt(x, y, 95)) return { x, y };
    }
  }
  // 兜底：放宽到只要求不卡墙
  for (let r = 100; r <= maxR + 120; r += 40) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * 6.2832;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.85;
      if (x < 90 || y < 90 || x > WORLD_W - 90 || y > WORLD_H - 90) continue;
      if (!blockedAt(x, y, 34)) return { x, y };
    }
  }
  return { x: cx, y: cy };
}

function makeFighter(hero, isPlayer, name) {
  const spot = isPlayer
    ? { x: WORLD_W / 2, y: WORLD_H / 2 }
    : randomFreeSpot(20);
  const baseHp = hero.hearts * 30;
  return {
    hero, isPlayer, name: name || hero.name, team: 0,
    x: spot.x, y: spot.y, r: 17,
    hp: baseHp * (isPlayer ? 1 : modeK().botHpK), maxHp: baseHp * (isPlayer ? 1 : modeK().botHpK),
    speed: 200 * hero.spd * modeK().spdK,   // v2.13：手机屏小、视野窄，原来 120 走起来像慢放
    weapon: WEAPONS[hero.weapon],
    aim: 0, atkCd: 0, skillCd: 0,
    stamina: 50, staminaMax: 50, staminaRegen: 0,
    dashT: 0, dashDir: 0, invuln: 0,
    level: 1, exp: 0, expNeed: 28,
    kills: 0, score: 0, deaths: 0,
    alive: true, respawnT: 0,
    shield: (hero.kitShield || 0), regenAcc: 0,
    mods: { dmg: 0, rate: 0, move: 0, crit: 0, vamp: 0, bspd: 0, range: 0, aoe: 0, regen: 0, killHp: 0, skillCd: 0, pickup: 0, dashCut: 0 },
    hitFlash: 0, walkT: 0, face: 1,
    ai: { state: 'roam', timer: 0, strafe: 1, target: null, want: 0, react: 0, skill: isPlayer ? 0 : aiSkill() },
    muzzle: 0, kick: 0, stepAcc: 0,
  };
}

function spawnFighters(playerHeroId) {
  G.fighters = [];
  const hero = HEROES.find(h => h.id === playerHeroId) || HEROES[0];
  const p = makeFighter(hero, true, '你');
  G.player = p;
  G.fighters.push(p);
  const others = HEROES.filter(h => h.id !== hero.id);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = others[i]; others[i] = others[j]; others[j] = t; }
  const botN = botCount();
  while (others.length < botN) others.push(HEROES[Math.floor(Math.random() * HEROES.length)]);
  const names = ['阿岚', '青柠', '老K', '冬瓜茶', '十七', '夜半三点', 'Milo', 'Eric', '白露', '半糖', '周一', '小满'];
  const teamOn = !!(MODES[curMode] && MODES[curMode].team);
  for (let i = 0; i < botN; i++) {
    const h = others[i % others.length];
    const f = makeFighter(h, false, names[i % names.length]);
    if (teamOn) f.team = (i < 2) ? 0 : 1;   // 3v3：两个队友，三个对手
    G.fighters.push(f);
  }
  G.bullets = []; G.pickups = []; G.fx = []; G.killFeed = [];
  for (let i = 0; i < 34; i++) { const s = randomFreeSpot(12); G.pickups.push({ kind: 'exp', x: s.x, y: s.y, r: 11, ph: rand(0, 6.28) }); }
  for (let i = 0; i < 6; i++) { const s = randomFreeSpot(12); G.pickups.push({ kind: 'heart', x: s.x, y: s.y, r: 13, ph: rand(0, 6.28) }); }
  const pStart = nearCenterSpot(330);
  G.player.x = pStart.x; G.player.y = pStart.y;
  // 出生点按圆周均分，避免开局挤成一团
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  let idx = 0;
  for (const f of G.fighters) {
    if (f.isPlayer) continue;
    const a = (idx / Math.max(1, botN)) * Math.PI * 2 + 0.35;
    idx++;
    for (let r = 820; r > 420; r -= 50) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.78;
      if (!blockedAt(x, y, 30)) { f.x = clamp(x, 60, WORLD_W - 60); f.y = clamp(y, 60, WORLD_H - 60); break; }
    }
    // 谁要是落在玩家脸前，沿径向推到 400 以外，开局不该是贴脸乱斗
    const dp = Math.hypot(f.x - G.player.x, f.y - G.player.y);
    if (dp < 400) {
      const a2 = Math.atan2(f.y - G.player.y, f.x - G.player.x) || rand(0, 6.28);
      f.x = clamp(G.player.x + Math.cos(a2) * 400, 60, WORLD_W - 60);
      f.y = clamp(G.player.y + Math.sin(a2) * 400, 60, WORLD_H - 60);
    }
  }
  if (teamOn) {
    // 推塔局：蓝队靠左、红队靠右，纵向依次排开，开局就在自家塔前
    let ln = 0, rn = 0;
    for (const f of G.fighters) {
      if (f.isPlayer) continue;
      const k = (f.team === 0) ? ln++ : rn++;
      f.x = (f.team === 0) ? 250 : WORLD_W - 250;
      f.y = WORLD_H / 2 + (f.team === 0 ? (k - 0.5) : (k - 1)) * 200;
      f.y = clamp(f.y, 120, WORLD_H - 120);
    }
    G.player.x = 420; G.player.y = WORLD_H / 2 + 140;
  }
  // 出生点相互推开
  for (let i = 0; i < G.fighters.length; i++) {
    for (let j = i + 1; j < G.fighters.length; j++) {
      const a = G.fighters[i], b = G.fighters[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 90) { const ang = Math.atan2(b.y - a.y, b.x - a.x) || rand(0, 6.28); b.x = a.x + Math.cos(ang) * 90; b.y = a.y + Math.sin(ang) * 90; }
    }
  }
}

// ---------- 伤害 ----------
// ---------- 打击反馈：创伤震屏 + 火花 ----------
function addTrauma(v) { G.trauma = Math.min(1, (G.trauma || 0) + v); }
function spawnSparks(x, y, ang, n, color, spd) {
  var ps = [];
  for (var i = 0; i < n; i++) {
    var a = ang + rand(-1.0, 1.0);
    var v = (spd || 300) * rand(0.4, 1.15);
    ps.push({ x: 0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(1.3, 2.9) });
  }
  addFx({ type: 'sparks', x: x, y: y, life: 0.22, max: 0.22, color: color || '#ffe7b0', ps: ps });
}

function damage(target, amount, from) {
  if (!target.alive || target.invuln > 0) return;
  if (target.shield > 0) {
    target.shield -= 1;
    addFx({ type: 'ring', x: target.x, y: target.y, r: 26, life: 0.3, color: '#8fd3ff' });
    pushFloat(target, '挡', false);
    return;
  }
  // 英雄被动：受伤减免与翻滚减伤在这里统一结算，文案上写多少就是减多少
  let amt = amount;
  if (from && !from.isPlayer && MODES[curMode] && MODES[curMode].hard) amt *= 1.3;
  // 新手引导：第一分钟对手只打六成，第二分钟八成，第三分钟全力
  if (target.isPlayer && MODES[curMode] && MODES[curMode].tut) {
    const passed = (MODES[curMode].time - Math.max(0, G.timeLeft)) / 60;
    const soft = passed < 1 ? 0.6 : (passed < 2 ? 0.8 : 1);
    amt *= soft;
  }
  const hr = (target.hero && target.hero.dmgReduce) || 0;
  if (hr > 0) amt *= (1 - hr);
  if (target.dashT > 0 && target.hero && target.hero.dashRed) amt *= (1 - target.hero.dashRed);
  if (amt < 1) amt = 1;
  target.hp -= amt;
  target.hitFlash = 0.12;
  const crit = amt >= target.maxHp * 0.12;
  pushFloat(target, String(Math.max(1, Math.round(amt))), crit, amt);
  // 击退：朝受力方向弹开一点，位移比任何特效都更能传"力度"
  let hitAng = 0;
  if (from && from !== target) {
    const ddx = target.x - from.x, ddy = target.y - from.y;
    const dl = Math.hypot(ddx, ddy) || 1;
    hitAng = Math.atan2(ddy, ddx);
    const kb = Math.min(22, 5 + amt * 0.45) * (target.isPlayer ? 0.5 : 1);
    target.x += (ddx / dl) * kb;
    target.y += (ddy / dl) * kb;
    spawnSparks(target.x - (ddx / dl) * 12, target.y - 18 - (ddy / dl) * 8, hitAng + Math.PI, crit ? 12 : 7,
      crit ? '#fff0b8' : '#ffe0a8', crit ? 380 : 300);
  }
  // 打击感：命中定格一瞬 + 冲击环，打人比自己挨打短
  if (target.isPlayer) {
    G.hurtFlash = Math.min(0.5, G.hurtFlash + 0.25);
    G.shake = Math.max(G.shake, 4.2);
    addTrauma(0.3);
    G.hitStop = Math.max(G.hitStop, 0.05);
    Sound.hurt();
  } else if (from === G.player) {
    G.hitStop = Math.max(G.hitStop, crit ? 0.06 : 0.045);
    G.shake = Math.max(G.shake, 2.4);
    addTrauma(crit ? 0.28 : 0.16);
  }
  addFx({ type: 'ring', x: target.x, y: target.y - 6, r: 15, life: 0.18, color: amt >= target.maxHp * 0.12 ? '#fff3c8' : 'rgba(255,246,214,0.85)' });
  if (from && from.mods && from.mods.vamp > 0) from.hp = Math.min(from.maxHp, from.hp + amt * from.mods.vamp);
  if (target.hp <= 0) killFighter(target, from);
}

function pushFloat(target, txt, crit, amt) {
  if (G.floats.length > 26) G.floats.shift();
  G.floats.push({
    x: target.x + rand(-10, 10), y: target.y - 34, vy: -44,
    t: crit ? 0.85 : 0.7, max: crit ? 0.85 : 0.7,
    txt: txt, crit: !!crit, amt: amt || 0,
  });
}

function killFighter(f, by) {
  f.alive = false; f.hp = 0; f.deaths++;
  f.respawnT = (f.isPlayer ? 3.2 : 4.2) * modeK().respawnK;
  f.lastKiller = (by && by !== f) ? by.name : null;
  G.shake = Math.max(G.shake, 8);
  G.hitStop = Math.max(G.hitStop, 0.11);
  addTrauma(0.5);
  addFx({ type: 'burst', x: f.x, y: f.y, life: 0.5, color: f.hero.color });
  spawnSparks(f.x, f.y - 20, rand(0, 6.28), 20, '#ffe3a6', 420);
  if (by === G.player) G.zoomP = Math.max(G.zoomP, 0.05);   // 击杀瞬间轻推一下镜头
  Sound.die();
  if (by && by !== f) {
    by.kills++;
    by.score += 2 + (by === G.player ? 1 : 0);
    by.hp = Math.min(by.maxHp, by.hp + (by.mods.killHp || 0));
    addExp(by, 14);
    if (by === G.player) {
      G.combo += 1;
      G.comboT = 3.2;
      if (G.combo > G.comboBest) G.comboBest = G.combo;
      // 连杀才给慢镜，单杀不拖节奏
      if (G.combo >= 2) G.slowT = Math.max(G.slowT || 0, 0.10);
    }
    addFeed(`${by.name} 击败了 ${f.name}`);
  } else {
    addFeed(`${f.name} 倒下了`);
  }
}

function addFeed(text) {
  G.killFeed.unshift({ text, t: 3.2 });
  if (G.killFeed.length > 5) G.killFeed.pop();
}

function addFx(o) {
  o.max = o.life;
  // 技能连发时特效会堆到几百个，既不壮观也拖帧，留最新的
  const _cap = LOWQ ? 70 : 220;
  if (G.fx.length > _cap) G.fx.splice(0, G.fx.length - _cap);
  G.fx.push(o);
}

// ---------- 射击 ----------
function fireWeapon(f, angle, isSkill) {
  if (f.isPlayer && G.coach && !G.coach.done) G.coach.shots++;
  const w = f.weapon;
  f.atkAnim = 0.3;
  f.kick = 1;
  f.muzzle = Math.max(f.muzzle || 0, 0.09);
  addFx({ type: 'flash', x: f.x + Math.cos(angle) * 24, y: f.y + Math.sin(angle) * 24 - 4, life: 0.09, color: w.color });
  if (f.isPlayer) { G.shake = Math.max(G.shake, w.kind === 'melee' ? 2.6 : 1.3); addTrauma(w.kind === 'melee' ? 0.12 : 0.06); }
  const dmgBase = w.dmg * (1 + f.mods.dmg) * (isSkill ? 1 : 1) * (f.isPlayer ? 1 : 0.72);
  const crit = Math.random() < f.mods.crit ? 2 : 1;
  const bspd = 1 + f.mods.bspd;
  const range = w.range * (1 + f.mods.range);

  if (w.kind === 'hitscan') {
    // 激光：立即命中射线上的第一个敌人
    const hit = raycastEnemy(f, angle, range);
    spawnBeam(f.x, f.y, angle, range, w.color, !!(f.hero && f.hero.pierceWall));
    if (hit) damage(hit, dmgBase * crit, f);
    Sound.shoot('laser');
    return;
  }
  if (w.kind === 'melee') {
    const arc = Math.PI * 0.55 * (1 + (f.hero.meleeArc || 0));
    for (const e of G.fighters) {
      if (e === f || !e.alive) continue;
      const dx = e.x - f.x, dy = e.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.r) continue;
      if (Math.abs(norm(Math.atan2(dy, dx) - angle)) < arc / 2) {
        const dm = dmgBase * crit;
        damage(e, dm, f);
        // 死神：镰刀命中回血 8%
        if (f.hero.lifesteal) f.hp = Math.min(f.maxHp, f.hp + dm * f.hero.lifesteal);
      }
    }
    addFx({ type: 'slash', x: f.x, y: f.y, a: angle, life: 0.18, color: w.color });
    Sound.shoot('blade');
    return;
  }
  // 投射物
  const pellets = w.pellets || 1;
  for (let i = 0; i < pellets; i++) {
    const spread = w.spread ? (i / Math.max(1, pellets - 1) - 0.5) * w.spread : 0;
    const a = angle + spread + rand(-0.015, 0.015);
    G.bullets.push({
      x: f.x + Math.cos(a) * 20, y: f.y + Math.sin(a) * 20,
      vx: Math.cos(a) * w.speed * bspd, vy: Math.sin(a) * w.speed * bspd,
      r: w.name === '火球' ? 9 : 5,
      dmg: dmgBase * crit, owner: f, life: w.life || range / (w.speed * bspd),
      aoe: (w.aoe ? w.aoe * (1 + f.mods.aoe + (f.hero.poisonAoe || 0)) : 0),
      pierce: (f.hero.pierce || 0), boom: (f.hero.boom ? 1 : 0),
      color: w.color, kind: 'proj',
    });
  }
  Sound.shoot(w.name === '火球' ? 'fireball' : (w.name === '散弹' ? 'shotgun' : 'bow'));
}

function raycastEnemy(f, angle, range) {
  let best = null, bestT = Infinity;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (const e of G.fighters) {
    if (e === f || !e.alive) continue;
    const ex = e.x - f.x, ey = e.y - f.y;
    const t = ex * dx + ey * dy;
    if (t < 0 || t > range) continue;
    const perp = Math.abs(ex * dy - ey * dx);
    if (perp > e.r + 6) continue;
    // 障碍遮挡（激光类英雄的射线无视墙体）
    if (!(f.hero && f.hero.pierceWall)) {
      let blocked = false;
      for (let s = 12; s < t; s += 14) {
        if (blockedAt(f.x + dx * s, f.y + dy * s, 2)) { blocked = true; break; }
      }
      if (blocked) continue;
    }
    if (t < bestT) { bestT = t; best = e; }
  }
  return best;
}

function spawnBeam(x, y, angle, range, color, noWall) {
  let len = range;
  if (!noWall) {
    for (let s = 10; s < range; s += 10) {
      if (blockedAt(x + Math.cos(angle) * s, y + Math.sin(angle) * s, 2)) { len = s; break; }
    }
  }
  addFx({ type: 'beam', x, y, a: angle, len, life: 0.12, color });
}

// ---------- 技能 ----------
function useSkill(f, angle) {
  if (f.isPlayer && G.coach && !G.coach.done) G.coach.skilled = true;
  if (f.skillCd > 0) return;
  const cd = f.hero.skillCd * (1 - Math.min(0.6, f.mods.skillCd + (f.hero.skillCdCut || 0)));
  f.skillCd = cd;
  switch (f.hero.skill) {
    case 'senbon': {
      for (let i = 0; i < 12; i++) {
        const a = angle + (i - 5.5) * 0.09 + rand(-0.05, 0.05);
        G.bullets.push({ x: f.x, y: f.y, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, r: 4, dmg: 14 * (1 + f.mods.dmg), owner: f, life: 0.85, aoe: 0, color: '#8fe8c6', kind: 'proj' });
      }
      Sound.shoot('bow');
      break;
    }
    case 'blink': {
      const d = 250;
      let tx = f.x + Math.cos(angle) * d, ty = f.y + Math.sin(angle) * d;
      tx = clamp(tx, 30, WORLD_W - 30); ty = clamp(ty, 30, WORLD_H - 30);
      if (!blockedAt(tx, ty, f.r)) { f.x = tx; f.y = ty; }
      addFx({ type: 'ring', x: f.x, y: f.y, r: 30, life: 0.3, color: '#ffe1a8' });
      // 落地甩一发强化
      const saved = f.mods.dmg; f.mods.dmg += 0.5;
      fireWeapon(f, angle, false);
      f.mods.dmg = saved;
      break;
    }
    case 'nova': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 210, life: 0.45, color: '#9fd0ff' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 210 * 210) { damage(e, 22 * (1 + f.mods.dmg), f); e.slowT = 2.2; }
      }
      Sound.shoot('fireball');
      break;
    }
    case 'fan': {
      for (let i = -1; i <= 1; i++) {
        const a = angle + i * 0.16;
        const hit = raycastEnemy(f, a, 560);
        spawnBeam(f.x, f.y, a, 560, '#ff8080');
        if (hit) damage(hit, 18 * (1 + f.mods.dmg), f);
      }
      Sound.shoot('laser');
      break;
    }
    case 'burst': {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => { if (f.alive && G.state === 'play') fireWeapon(f, f.aim, false); }, i * 90);
      }
      break;
    }
    case 'slash': {
      addFx({ type: 'slash', x: f.x, y: f.y, a: angle, life: 0.28, color: '#ffb3a7' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        const d = Math.hypot(e.x - f.x, e.y - f.y);
        if (d < 160 && Math.abs(norm(Math.atan2(e.y - f.y, e.x - f.x) - angle)) < 1.1) damage(e, 34 * (1 + f.mods.dmg), f);
      }
      Sound.shoot('blade');
      break;
    }
    case 'rain': {
      for (let i = 0; i < 7; i++) {
        setTimeout(() => {
          if (!f.alive || G.state !== 'play') return;
          const off = rand(0, 6.28), d = rand(0, 56);
          const tx = clamp(f.x + Math.cos(angle) * 190 + Math.cos(off) * d, 20, WORLD_W - 20);
          const ty = clamp(f.y + Math.sin(angle) * 190 + Math.sin(off) * d, 20, WORLD_H - 20);
          addFx({ type: 'ring', x: tx, y: ty, r: 64, life: 0.35, color: '#8fe8c6' });
          for (const e of G.fighters) {
            if (e === f || !e.alive) continue;
            if (dist2(e.x, e.y, tx, ty) < 64 * 64) damage(e, 13 * (1 + f.mods.dmg), f);
          }
        }, i * 110);
      }
      Sound.shoot('bow');
      break;
    }
    case 'blizzard': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 330, life: 0.65, color: '#bfe9ff' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 330 * 330) {
          damage(e, 26 * (1 + f.mods.dmg), f);
          e.slowT = 3.8; e.slowMul = 0.28;
          e.dotT = 3; e.dotDps = 14; e.dotFrom = f;
        }
      }
      f.buffT = 2.2; f.buffMul = 1.3;
      f.hp = Math.min(f.maxHp, f.hp + 20);
      Sound.shoot('fireball');
      break;
    }
    case 'gascloud': {
      const tx = clamp(f.x + Math.cos(angle) * 200, 20, WORLD_W - 20);
      const ty = clamp(f.y + Math.sin(angle) * 200, 20, WORLD_H - 20);
      addFx({ type: 'ring', x: tx, y: ty, r: 250, life: 1.3, color: '#bfe07a' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, tx, ty) < 250 * 250) {
          damage(e, 11 * (1 + f.mods.dmg), f);
          e.dotT = 4.2; e.dotDps = 12; e.dotFrom = f;
          e.slowT = 2; e.slowMul = 0.72;
        }
      }
      break;
    }
    case 'grenade5': {
      for (let i = 0; i < 3; i++) {
        setTimeout(() => {
          if (!f.alive || G.state !== 'play') return;
          const a = angle + rand(-0.33, 0.33);
          G.bullets.push({ x: f.x, y: f.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 6, dmg: 20 * (1 + f.mods.dmg), owner: f, life: 0.85, aoe: 112, color: '#8d8f96', kind: 'proj' });
        }, i * 140);
      }
      break;
    }
    case 'smoke': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 130, life: 0.7, color: '#9aa3b2' });
      f.invuln = Math.max(f.invuln, 1.4);
      f.buffT = 2.4; f.buffMul = 1.45;
      break;
    }
    case 'minefield': {
      [74, 112, 150].forEach(d => {
        G.bullets.push({ x: f.x + Math.cos(angle) * d, y: f.y + Math.sin(angle) * d, vx: Math.cos(angle) * 60, vy: Math.sin(angle) * 60, r: 5, dmg: 32 * (1 + f.mods.dmg), owner: f, life: 0.55, aoe: 104, color: '#c8965a', kind: 'proj' });
      });
      break;
    }
    case 'sweep': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 214, life: 0.4, color: '#f0ba50' });
      addFx({ type: 'slash', x: f.x, y: f.y, a: angle, life: 0.3, color: '#f0ba50' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 214 * 214) {
          damage(e, 34 * (1 + f.mods.dmg), f);
          const a = Math.atan2(e.y - f.y, e.x - f.x);
          e.x = clamp(e.x + Math.cos(a) * 90, 30, WORLD_W - 30);
          e.y = clamp(e.y + Math.sin(a) * 90, 30, WORLD_H - 30);
          e.slowT = 1.2; e.slowMul = 0.55;
        }
      }
      f.buffT = 1.2; f.buffMul = 1.25;
      Sound.shoot('blade');
      break;
    }
    case 'slowtime': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 900, life: 0.9, color: '#7ed6d6' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        e.slowT = 2.6; e.slowMul = 0.3;
        damage(e, 12 * (1 + f.mods.dmg), f);
      }
      f.buffT = 2.6; f.buffMul = 1.35;
      break;
    }
    case 'harvest': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 196, life: 0.4, color: '#b49ae0' });
      let hits = 0;
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 196 * 196) { damage(e, 22 * (1 + f.mods.dmg), f); hits++; }
      }
      f.hp = Math.min(f.maxHp, f.hp + hits * 8);
      Sound.shoot('blade');
      break;
    }
    case 'quakestomp': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 320, life: 0.55, color: '#c8c6d0' });
      G.shake = Math.max(G.shake, 10);
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 320 * 320) {
          damage(e, 36 * (1 + f.mods.dmg), f);
          const a = Math.atan2(e.y - f.y, e.x - f.x);
          e.x = clamp(e.x + Math.cos(a) * 120, 30, WORLD_W - 30);
          e.y = clamp(e.y + Math.sin(a) * 120, 30, WORLD_H - 30);
          e.slowT = 2; e.slowMul = 0.48;
        }
      }
      f.buffT = 1.2; f.buffMul = 1.25;
      break;
    }
    case 'halo': {
      addFx({ type: 'ring', x: f.x, y: f.y, r: 210, life: 0.95, color: '#e8f0ff' });
      for (const e of G.fighters) {
        if (e === f || !e.alive) continue;
        if (dist2(e.x, e.y, f.x, f.y) < 210 * 210) {
          damage(e, 16 * (1 + f.mods.dmg), f);
          e.slowT = 2.4; e.slowMul = 0.58;
          e.dotT = 2.8; e.dotDps = 8; e.dotFrom = f;
        }
      }
      f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.1);
      f.buffT = 2.8; f.buffMul = 1.18;
      break;
    }
  }
}

// ---------- 输入 ----------
window.addEventListener('keydown', e => {
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') { const m = Sound.toggle(); document.getElementById('muteHint').style.display = m ? 'block' : 'none'; }
  if (e.code === 'Space' && !e.repeat && G.state === 'play' && !G.choosing) G.rollReq = true;
  if (e.code === 'KeyE' && G.state === 'play' && !G.choosing) useSkill(G.player, G.player.aim);
  if (G.choosing) {
    if (e.code === 'Digit1') pickCard(0);
    if (e.code === 'Digit2') pickCard(1);
    if (e.code === 'Digit3') pickCard(2);
  }
});
window.addEventListener('keyup', e => { G.keys[e.code] = false; });

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) / r.width * VW;
  G.mouse.y = (e.clientY - r.top) / r.height * VH;
});
canvas.addEventListener('mousedown', e => {
  // v2.23：电脑上按住左键就要开火，原来只置 mouseDown，实际开火判据读的是 fireDown
  if (e.button === 0) { G.mouseDown = true; G.fireDown = true; }
  if (e.button === 2) { if (G.state === 'play' && !G.choosing) useSkill(G.player, G.player.aim); }
});
window.addEventListener('mouseup', () => { G.mouseDown = false; G.fireDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 手机版触屏控件 ----------
const MOBILE = true;
const UI_KEY = 'dh_mobile_ui_v4';
const UI_DEFAULT = {
  stick: { x: 0.155, y: 0.74, r: 132 },
  atk:   { x: 0.875, y: 0.745, r: 106 },
  skill: { x: 0.735, y: 0.605, r: 70 },
  roll:  { x: 0.735, y: 0.865, r: 66 },
  pause: { x: 0.910, y: 0.112, r: 76 },
};
let UI_LAYOUT = loadLayout();
let UI_EDITING = false;
let wrapCls = null;

function loadLayout() {
  const out = {};
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); } catch (e) { saved = null; }
  Object.keys(UI_DEFAULT).forEach(k => {
    out[k] = Object.assign({}, UI_DEFAULT[k], (saved && saved[k]) || {});
  });
  // 越界修正：控件中心加半径必须留在屏内。老存档把暂停键存到 94.8% 时，
  // 半个圆在屏幕外，手指点上去是空的 —— 这就是"暂停键摁不动"的一半原因。
  Object.keys(out).forEach(k => {
    const o = out[k], hw = o.r / 2 + 4;
    const minX = hw / 1280, maxX = 1 - minX;
    const minY = hw / 720, maxY = 1 - minY;
    o.x = Math.max(minX, Math.min(maxX, o.x));
    o.y = Math.max(minY, Math.min(maxY, o.y));
  });
  return out;
}
function saveLayout() {
  try { localStorage.setItem(UI_KEY, JSON.stringify(UI_LAYOUT)); } catch (e) { /* 忽略 */ }
}
function applyLayout() {
  Object.keys(UI_LAYOUT).forEach(k => {
    const el = document.querySelector('#touchUI [data-k="' + k + '"]');
    if (!el) return;
    const o = UI_LAYOUT[k];
    el.style.left = (o.x * 100) + '%';
    el.style.top = (o.y * 100) + '%';
    el.style.width = o.r + 'px';
    el.style.height = o.r + 'px';
  });
}

function nearestEnemy(f) {
  const teamOn = !!(MODES[curMode] && MODES[curMode].team);
  let best = null, bd = 1e9;
  for (const o of G.fighters) {
    if (o === f || !o.alive) continue;
    if (teamOn && o.team === f.team) continue;
    const d = Math.hypot(o.x - f.x, o.y - f.y);
    if (d < bd) { bd = d; best = o; }
  }
  // 推塔局：附近没人就锁定敌方塔，不然自动瞄准会一直空着
  if (!best && teamOn) best = nearestTower(f, true);
  return best;
}
function atkRange(f) {
  var w = f.weapon || {};
  return (w.range || 0) * (1 + (f.mods && f.mods.range ? f.mods.range : 0));
}
// 自动攻击的有效边界：武器射程与"看得见的范围"取小，屏幕外的敌人不自动开火
function autoRange(f) {
  var vis = (VW / VIEW_ZOOM) * 0.46;
  return Math.min(atkRange(f), vis);
}
// 目标是否在攻击边界内（扣掉目标半径，贴边也算够得着）
function inAtkRange(f, t) {
  if (!t) return false;
  var d = Math.hypot(t.x - f.x, t.y - f.y) - (t.r || 0);
  return d <= autoRange(f);
}
function autoAimPoint(f) {
  const t = nearestEnemy(f);
  if (!t) return null;
  const dist = Math.hypot(t.x - f.x, t.y - f.y);
  const spd = (f.weapon && (f.weapon.bspd || f.weapon.bulletSpeed || f.weapon.speed)) || 680;
  const lead = dist / Math.max(200, spd);
  return { x: t.x + (t.vx || 0) * lead * 0.9, y: t.y + (t.vy || 0) * lead * 0.9, target: t };
}

function setupTouchUI() {
  const wrapEl = document.getElementById('wrap');
  const stick = document.getElementById('stickBase');
  const knob = document.getElementById('stickKnob');
  const atk = document.getElementById('btnAtk');
  const roll = document.getElementById('btnRoll');
  const skill = document.getElementById('btnSkill2');
  const pause = document.getElementById('btnPause');
  const bar = document.getElementById('layoutBar');
  const slider = document.getElementById('laySize');
  applyLayout();

  let selKey = 'atk';
  function setSel(k) {
    selKey = k;
    document.querySelectorAll('#touchUI .tc').forEach(el => { el.style.borderColor = ''; });
    const el = document.querySelector('#touchUI [data-k="' + k + '"]');
    if (el) el.style.borderColor = '#e2673f';
    slider.value = UI_LAYOUT[k].r;
  }

  // 摇杆
  let sid = null, sx = 0, sy = 0;
  stick.addEventListener('pointerdown', e => {
    if (UI_EDITING || G.state !== 'play') return;
    e.preventDefault();
    try { stick.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    sid = e.pointerId; sx = e.clientX; sy = e.clientY;
    stick.classList.add('on');
  });
  stick.addEventListener('pointermove', e => {
    if (sid !== e.pointerId) return;
    e.preventDefault();
    const max = UI_LAYOUT.stick.r * 0.42;
    let dx = e.clientX - sx, dy = e.clientY - sy;
    const d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    knob.style.transform = 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
    const n = Math.hypot(dx, dy) / max;
    if (n > 0.16) { G.joy.x = dx / max; G.joy.y = dy / max; }
    else { G.joy.x = 0; G.joy.y = 0; }
  });
  function endStick(e) {
    if (sid === null) return;
    if (e && e.pointerId !== undefined && e.pointerId !== sid) return;
    sid = null; G.joy.x = 0; G.joy.y = 0;
    knob.style.transform = 'translate(-50%, -50%)';
    stick.classList.remove('on');
  }
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);
  stick.addEventListener('pointerleave', endStick);

  // 攻击键：按住连发
  function hold(el, downFn, upFn) {
    el.addEventListener('pointerdown', e => {
      if (UI_EDITING || G.state !== 'play') return;
      e.preventDefault();
      el.classList.add('on');
      downFn();
    });
    const up = () => { el.classList.remove('on'); if (upFn) upFn(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  hold(atk, () => { G.fireDown = true; }, () => { G.fireDown = false; });
  hold(roll, () => { G.rollReq = true; }, () => { G.rollReq = false; });
  hold(skill, () => {
    if (G.state === 'play' && G.player && G.player.alive && !G.choosing) useSkill(G.player, G.player.aim);
  }, null);

  // 暂停键：按下就切、暂停中再点能恢复；老 WebView 偶尔没有 PointerEvent，
  // 再补一条 touchstart/click 的路，用 120ms 去抖避免重复触发。
  let pauseLock = 0;
  function pauseTap() {
    if (UI_EDITING) return;
    const now = performance.now();
    if (now - pauseLock < 120) return;
    pauseLock = now;
    if (G.state === 'play' || G.state === 'pause') togglePause();
  }
  pause.addEventListener('pointerdown', e => {
    if (UI_EDITING) return;
    e.preventDefault();
    e.stopPropagation();
    try { pause.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    pauseTap();
  });
  pause.addEventListener('touchstart', e => { e.preventDefault(); pauseTap(); }, { passive: false });
  pause.addEventListener('click', e => { e.preventDefault(); pauseTap(); });

  // 布局编辑：拖动改位置，滑块改大小（监听放 window，手指拖出圆外也能跟手）
  document.querySelectorAll('#touchUI .tc').forEach(el => {
    let ox = 0, oy = 0;
    const isDrag = () => el.dataset.drag === '1';
    el.addEventListener('pointerdown', e => {
      if (!UI_EDITING) return;
      e.preventDefault();
      e.stopPropagation();
      const k = el.dataset.k;
      setSel(k);
      const r = wrapEl.getBoundingClientRect();
      ox = (e.clientX - r.left) / r.width - UI_LAYOUT[k].x;
      oy = (e.clientY - r.top) / r.height - UI_LAYOUT[k].y;
      el.dataset.drag = '1';
    });
    window.addEventListener('pointermove', e => {
      if (!UI_EDITING || !isDrag()) return;
      const k = el.dataset.k;
      const r = wrapEl.getBoundingClientRect();
      let nx = (e.clientX - r.left) / r.width - ox;
      let ny = (e.clientY - r.top) / r.height - oy;
      nx = Math.min(0.96, Math.max(0.04, nx));
      ny = Math.min(0.95, Math.max(0.05, ny));
      UI_LAYOUT[k].x = nx; UI_LAYOUT[k].y = ny;
      applyLayout();
    });
    const stop = () => { if (isDrag()) { el.dataset.drag = ''; saveLayout(); } };
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  });

  slider.addEventListener('input', () => {
    UI_LAYOUT[selKey].r = +slider.value;
    applyLayout(); saveLayout();
  });

  const layoutBtn = document.getElementById('layoutBtn');
  if (layoutBtn) layoutBtn.onclick = () => {
    UI_EDITING = true;
    document.getElementById('touchUI').classList.add('editing');
    bar.classList.add('on');
    document.getElementById('pause').style.display = 'none';
    setSel('atk');
  };
  document.getElementById('layDone').onclick = () => {
    UI_EDITING = false;
    document.getElementById('touchUI').classList.remove('editing');
    bar.classList.remove('on');
    document.getElementById('pause').style.display = 'flex';
  };
  document.getElementById('layReset').onclick = () => {
    UI_LAYOUT = JSON.parse(JSON.stringify(UI_DEFAULT));
    saveLayout(); applyLayout(); setSel(selKey);
  };
}

// 内嵌在 itch / 4399 的 iframe 里时，键盘要画布拿到焦点才生效
canvas.tabIndex = 0;
canvas.addEventListener('pointerdown', () => { try { canvas.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } });

// 第一次用户手势时把音频解锁（移动端自动播放策略）
let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  try { Sound.resume(); } catch (e) { /* 忽略 */ }
}
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
window.addEventListener('keydown', unlockAudio, { once: true });
document.addEventListener('visibilitychange', () => {
  // 切后台回来时，部分浏览器会把 AudioContext 挂起，恢复一下
  if (!document.hidden) { try { Sound.resume(); } catch (e) { /* 忽略 */ } }
});

// ---------- 更新 ----------
function update(dt) {
  if (G.state !== 'play') return;
  if (G.startCountdown > 0) {
    const before = Math.ceil(G.startCountdown);
    G.startCountdown -= dt;
    const after = Math.ceil(G.startCountdown);
    if (before !== after && after > 0) Sound.count();
    return;
  }
  if (G.choosing) return;

  if (G.graceT > 0) G.graceT = Math.max(0, G.graceT - dt);
  G.timeLeft -= dt;
  if (G.timeLeft <= 0) { G.timeLeft = 0; endMatch(); return; }

  if (G.coach && !G.coach.done) updateCoach(dt);
  if (MODES[curMode] && MODES[curMode].tut) {
    const md = MODES[curMode];
    const tier = Math.min(2, Math.max(0, Math.floor((md.time - G.timeLeft) / 60)));
    if (tier !== G.tutTier) {
      G.tutTier = tier;
      G.killFeed.push({ text: ['第 1 档 · 走位与开火', '第 2 档 · 翻滚躲技能', '第 3 档 · 真刀真枪'][tier], t: 3.4, w: 0 });
    }
    for (const f of G.fighters) {
      if (!f.isPlayer) f.ai.skill = 0.10 + tier * 0.32;
    }
  }
  for (const f of G.fighters) updateFighter(f, dt);
  separateFighters();
  if (modeTeam()) {
    G.waveT = (G.waveT || 0) - dt;
    if (G.waveT <= 0) spawnWave();
  }
  updateMinions(dt);
  updateTowers(dt);
  updateBullets(dt);
  updatePickups(dt);
  updateFx(dt);
  for (let i = G.killFeed.length - 1; i >= 0; i--) { G.killFeed[i].t -= dt; if (G.killFeed[i].t <= 0) G.killFeed.splice(i, 1); }
  for (let i = G.floats.length - 1; i >= 0; i--) {
    const f = G.floats[i];
    f.t -= dt; f.y += f.vy * dt; f.vy += 52 * dt;
    if (f.t <= 0) G.floats.splice(i, 1);
  }
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  G.hurtFlash = Math.max(0, G.hurtFlash - dt * 1.6);
  G.shake = Math.max(0, G.shake - dt * 22);
  updateCamera(dt);
}

function updateFighter(f, dt) {
  const _sp = Math.hypot(f.vx || 0, f.vy || 0);
  if (f.alive && _sp > 45) {
    f.stepAcc = (f.stepAcc || 0) + dt * _sp;
    if (f.stepAcc > 52 * (f.hero && (f.hero.id === 'titan' || f.hero.id === 'jugg') ? 1.25 : 1)) {
      f.stepAcc = 0;
      addFx({ type: 'ring', x: f.x + rand(-4, 4), y: f.y + 27, r: 8, life: 0.26, color: 'rgba(214,196,166,0.55)' });
    }
  }
  f.atkCd = Math.max(0, f.atkCd - dt);
  f.skillCd = Math.max(0, f.skillCd - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.hitFlash = Math.max(0, f.hitFlash - dt);
  // 掉血条：白条延迟回落，让玩家看清这一下掉了多少
  if (f.chipHp === undefined) f.chipHp = f.hp;
  if (f.chipHp > f.hp) f.chipHp = Math.max(f.hp, f.chipHp - dt * f.maxHp * 0.9);
  else f.chipHp = f.hp;
  f.muzzle = Math.max(0, f.muzzle - dt);
  if (f.kick) f.kick = Math.max(0, f.kick - dt * 6.5);
  if (f.slowT) f.slowT = Math.max(0, f.slowT - dt);
  if (f.atkAnim) f.atkAnim = Math.max(0, f.atkAnim - dt);
  if (f.buffT) f.buffT = Math.max(0, f.buffT - dt);
  if (f.dotT && f.dotT > 0) {
    f.dotT -= dt;
    f.hp -= (f.dotDps || 0) * dt;
    if (f.hp <= 0) killFighter(f, f.dotFrom || null);
  }

  if (!f.alive) {
    f.respawnT -= dt;
    if (f.respawnT <= 0) respawn(f);
    return;
  }

  // 恢复
  if (f.mods.regen > 0) f.hp = Math.min(f.maxHp, f.hp + f.mods.regen * dt);
  if (f.staminaRegen > 0) f.staminaRegen -= dt;
  else f.stamina = Math.min(f.staminaMax, f.stamina + 5 * dt);

  if (f.isPlayer) updatePlayer(f, dt);
  else updateAI(f, dt);

  // 边界与障碍（死神可穿墙移动）
  f.x = clamp(f.x, f.r, WORLD_W - f.r);
  f.y = clamp(f.y, f.r, WORLD_H - f.r);
  if (!f.hero.phase) {
    for (const o of G.obstacles) circleRectResolve(f, o);
  }
  // 雪女：身边常驻冰圈，贴身的人被拖慢
  if (f.hero.slowAura) {
    for (const e of G.fighters) {
      if (e === f || !e.alive) continue;
      if (dist2(e.x, e.y, f.x, f.y) < 110 * 110) { e.slowT = 0.4; e.slowMul = 0.72; }
    }
  }

  f.walkT += dt * (Math.hypot(f.vx || 0, f.vy || 0) > 10 ? 8 : 2.2);
}

// 角色之间软性推开，避免叠在一起
function separateFighters() {
  const F = G.fighters;
  for (let i = 0; i < F.length; i++) {
    const a = F[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < F.length; j++) {
      const b = F[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const minD = (a.r + b.r) * 1.45;   // 贴脸时两个立绘会叠成一团，留出视觉间距
      const d2 = dx * dx + dy * dy;
      if (d2 > minD * minD || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const push = (minD - d) / 2;
      const nx = dx / d, ny = dy / d;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
}

function updatePlayer(f, dt) {
  let mx = G.joy.x, my = G.joy.y;

  // 外接键盘照样能玩
  if (G.keys['KeyA'] || G.keys['ArrowLeft']) mx -= 1;
  if (G.keys['KeyD'] || G.keys['ArrowRight']) mx += 1;
  if (G.keys['KeyW'] || G.keys['ArrowUp']) my -= 1;
  if (G.keys['KeyS'] || G.keys['ArrowDown']) my += 1;

  // 自动瞄准：锁定最近的活着的对手，带一点提前量
  if (G.autoAim) {
    const pt = autoAimPoint(f);
    if (pt) f.aim = Math.atan2(pt.y - f.y, pt.x - f.x);
    else if (Math.hypot(mx, my) > 0.25) f.aim = Math.atan2(my, mx);
  } else if (!IS_TOUCH) {
    // v2.23：手动瞄准 —— 鼠标指哪打哪（屏幕坐标反解回世界坐标）
    const wx = G.mouse.x / VIEW_ZOOM + G.cam.x;
    const wy = G.mouse.y / VIEW_ZOOM + G.cam.y;
    if (isFinite(wx) && isFinite(wy)) f.aim = Math.atan2(wy - f.y, wx - f.x);
    else if (Math.hypot(mx, my) > 0.25) f.aim = Math.atan2(my, mx);
  } else if (Math.hypot(mx, my) > 0.25) {
    f.aim = Math.atan2(my, mx);
  }

  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }

  // 翻滚
  let speedMul = 1 + f.mods.move;
  if (f.slowT) speedMul *= (f.slowMul || 0.55);
  if (f.buffT > 0) speedMul *= (f.buffMul || 1.3);
  if (f.dashT > 0) {
    f.dashT -= dt;
    f.x += Math.cos(f.dashDir) * 800 * dt;
    f.y += Math.sin(f.dashDir) * 800 * dt;
    addFx({ type: 'trail', x: f.x, y: f.y, life: 0.25, color: f.hero.color });
  } else {
    f.vx = mx * f.speed * speedMul;
    f.vy = my * f.speed * speedMul;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
  }

  if (G.rollReq && f.dashT <= 0) {
    const ang = (mx || my) ? Math.atan2(my, mx) : f.aim;
    tryDash(f, ang);
    G.rollReq = false;
  }

  // 开火：自动瞄准时以射程为攻击边界，目标在边界外一律不开火，免得对着空气放箭
  const firing = G.fireDown;
  f.inRange = true;
  if (firing && G.autoAim) {
    const tg = nearestEnemy(f);
    f.inRange = tg ? inAtkRange(f, tg) : true;
  }
  f.firing = firing;
  if (firing && f.inRange && f.atkCd <= 0) {
    fireWeapon(f, f.aim, false);
    f.atkCd = f.weapon.cd / (1 + f.mods.rate) * modeK().rateK;
    f.muzzle = 0.08;
  }

  // 拾取范围（玩家自己走过去）
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    const grab = 26 + (f.hero.magnet || 0) + f.mods.pickup;
    if (d < grab) applyPickup(f, p, i);
  }
}

function tryDash(f, angle, mx, my) {
  if (!isFinite(angle)) angle = f.aim;
  const cost = Math.max(4, f.hero.dashCost - (f.mods.dashCut || 0));
  if (f.stamina < cost) return;
  f.stamina -= cost;
  f.staminaRegen = 0.5;
  f.dashT = 0.16 * (f.hero.dashPow || 1);
  f.dashDir = angle;
  // 青鸾：翻滚后 1.5 秒提速 12%
  if (f.hero.id === 'green') { f.buffT = 1.5; f.buffMul = 1.12; }
  f.invuln = Math.max(f.invuln, 0.10);
  if (f.isPlayer && G.coach && !G.coach.done) G.coach.rolled = true;
  Sound.pick();
}

function respawn(f) {
  const s = randomFreeSpot(f.r + 10);
  f.x = s.x; f.y = s.y; f.alive = true; f.hp = f.maxHp;
  f.invuln = 1.2; f.dashT = 0; f.stamina = f.staminaMax;
  f.lastKiller = null;
  addFx({ type: 'ring', x: f.x, y: f.y, r: 34, life: 0.4, color: '#bfe6d2' });
}

// ---------- AI ----------
function updateAI(f, dt) {
  const ai = f.ai;
  ai.timer -= dt;

  // 选目标：最近的活着的敌人
  const teamOn = !!(MODES[curMode] && MODES[curMode].team);
  let best = null, bestD = Infinity;
  for (const e of G.fighters) {
    if (e === f || !e.alive) continue;
    if (teamOn && e.team === f.team) continue;
    const d = dist2(e.x, e.y, f.x, f.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  // 推塔局：附近没有敌人时改打最近的敌塔
  if (!best && teamOn) { best = nearestTower(f, true); bestD = best ? dist2(best.x, best.y, f.x, f.y) : Infinity; }
  ai.target = best;
  if (best !== ai.lastTarget) { ai.react = rand(0.2, 0.45) * (1.4 - ai.skill * 0.7); ai.lastTarget = best; }
  ai.react = Math.max(0, ai.react - dt);
  const lowHp = f.hp < f.maxHp * 0.38;

  let mx = 0, my = 0;
  let aimAt = f.aim;

  if (best) {
    const d = Math.sqrt(bestD);
    const ang = Math.atan2(best.y - f.y, best.x - f.x);
    aimAt = ang;
    const ideal = f.weapon.range * 0.62;
    let dir = 1;
    if (d > ideal * 1.1) dir = 1;
    else if (d < ideal * 0.62) dir = -1;
    else dir = 0;
    // 侧移
    if (ai.timer <= 0) { ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.timer = rand(0.8, 1.8); }
    mx = Math.cos(ang) * dir + Math.cos(ang + Math.PI / 2) * ai.strafe * 0.85;
    my = Math.sin(ang) * dir + Math.sin(ang + Math.PI / 2) * ai.strafe * 0.85;

    // 残血先跑
    if (lowHp) {
      mx = -Math.cos(ang) * 1.1 + Math.cos(ang + Math.PI / 2) * ai.strafe * 0.6;
      my = -Math.sin(ang) * 1.1 + Math.sin(ang + Math.PI / 2) * ai.strafe * 0.6;
    }

    // 开火：先转枪口，对准了才打，带距离相关的误差
    if (f.atkCd <= 0 && d < autoRange(f) * 1.05 && ai.react <= 0 && G.graceT <= 0) {
      const t = d / (f.weapon.speed || 600);
      const px = best.x + (best.vx || 0) * t * 0.3, py = best.y + (best.vy || 0) * t * 0.3;
      const err = (0.075 + d * 0.00026) * (1.7 - ai.skill * 0.9);
      const aimAng = Math.atan2(py - f.y, px - f.x) + rand(-err, err);
      aimAt = aimAng;
      if (Math.abs(norm(f.aim - aimAng)) < 0.17) {
        if (!(G.coach && !G.coach.done && G.coach.i < 2)) fireWeapon(f, f.aim, false);
        f.atkCd = f.weapon.cd / (1 + f.mods.rate) * (f.isPlayer ? 1 : 1.18) * modeK().rateK;
        f.muzzle = 0.08;
      }
    }
    // 技能
    if (f.skillCd <= 0) {
      const wantSkill = (f.hero.skill === 'nova' && d < 190) ||
                        (f.hero.skill === 'slash' && d < 150) ||
                        (f.hero.skill === 'fan' && d < 520) ||
                        (f.hero.skill === 'senbon' && d < 420) ||
                        (f.hero.skill === 'burst' && d < 330) ||
                        (f.hero.skill === 'blink' && d < 240);
      if (wantSkill) useSkill(f, ang);
    }
  } else {
    // 没目标就游走
    if (ai.timer <= 0) { ai.want = rand(0, Math.PI * 2); ai.timer = rand(1.2, 2.4); }
    mx = Math.cos(ai.want); my = Math.sin(ai.want);
    aimAt = ai.want;
  }

  // 捡东西
  let near = null, nd = Infinity;
  for (const p of G.pickups) {
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    const w = p.kind === 'heart' && f.hp < f.maxHp * 0.7 ? 0.5 : 1;
    if (d * w < nd && d < 420) { nd = d * w; near = p; }
  }
  if (near && (lowHp || !best || nd < 150 || (f.exp > f.expNeed * 0.6 && nd < 320))) {
    const ang = Math.atan2(near.y - f.y, near.x - f.x);
    mx = Math.cos(ang); my = Math.sin(ang);
  }

  // 撞墙就换方向
  const probe = 26;
  if (blockedAt(f.x + mx * probe, f.y + my * probe, f.r * 0.8)) {
    ai.want = rand(0, Math.PI * 2);
    ai.timer = 1.0;
    mx = Math.cos(ai.want); my = Math.sin(ai.want);
  }

  // 远离世界边界，避免贴边打转
  const m = 140;
  if (f.x < m) mx += (1 - f.x / m) * 1.6;
  if (f.x > WORLD_W - m) mx -= (1 - (WORLD_W - f.x) / m) * 1.6;
  if (f.y < m) my += (1 - f.y / m) * 1.6;
  if (f.y > WORLD_H - m) my -= (1 - (WORLD_H - f.y) / m) * 1.6;

  const l = Math.hypot(mx, my) || 1;
  mx /= l; my /= l;
  const speedMul = (1 + f.mods.move) * (f.slowT ? (f.slowMul || 0.55) : 1) * (f.buffT > 0 ? (f.buffMul || 1.3) : 1);
  if (f.dashT > 0) {
    f.dashT -= dt;
    f.x += Math.cos(f.dashDir) * 520 * dt;
    f.y += Math.sin(f.dashDir) * 520 * dt;
  } else {
    f.vx = mx * f.speed * speedMul; f.vy = my * f.speed * speedMul;
    f.x += f.vx * dt; f.y += f.vy * dt;
  }

  // 偶尔翻滚赶路/躲弹
  if (f.dashT <= 0 && f.stamina > 22 && Math.random() < dt * 0.35 && best) {
    const ang = Math.atan2(best.y - f.y, best.x - f.x);
    tryDash(f, ang + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1), 0, 0);
  }

  f.aim = f.aim + norm(aimAt - f.aim) * Math.min(1, dt * 16);

  // 拾取
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    if (Math.hypot(p.x - f.x, p.y - f.y) < 24 + f.mods.pickup) applyPickup(f, p, i);
  }
}

// ---------- 拾取 ----------
function applyPickup(f, p, idx) {
  G.pickups.splice(idx, 1);
  if (p.kind === 'exp') {
    if (f.isPlayer) Sound.pick();
    addFx({ type: 'ring', x: p.x, y: p.y, r: 14, life: 0.25, color: '#9ad7ff' });
    addExp(f, 8);
    respawnPickupLater();
  } else {
    f.hp = Math.min(f.maxHp, f.hp + 18);
    addFx({ type: 'ring', x: p.x, y: p.y, r: 18, life: 0.3, color: '#ff9db1' });
    if (f.isPlayer) Sound.pick();
    respawnPickupLater();
  }
}

function addExp(f, n) {
  f.exp += n * modeK().expK;
  while (f.exp >= f.expNeed) {
    f.exp -= f.expNeed;
    f.level++;
    f.expNeed = Math.round(f.expNeed * 1.45 + 10);
    f.maxHp += 4;
    f.hp = Math.min(f.maxHp, f.hp + 4);
    if (f.isPlayer) {
      Sound.level();
      // 教学前四步先攒着，别一上来就弹卡把讲解盖掉；讲完最后一步再一起给
      if (G.coach && !G.coach.done && G.coach.i < 4) G.coach.pendingCard = (G.coach.pendingCard || 0) + 1;
      else openCardChoice();
    }
    else autoPickCard(f);
  }
}

function respawnPickupLater() {
  if (G.pickups.length > 46) return;
  setTimeout(() => {
    if (G.state !== 'play') return;
    const s = randomFreeSpot(12);
    G.pickups.push({ kind: Math.random() < 0.16 ? 'heart' : 'exp', x: s.x, y: s.y, r: 11, ph: rand(0, 6.28) });
  }, 900);
}

// ---------- 选卡 ----------
function openCardChoice() {
  const pool = CARDS.slice();
  const picks = [];
  while (picks.length < 3 && pool.length) {
    picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  G.cardOptions = picks;
  G.choosing = true;
  renderCards();
  document.getElementById('cardLayer').style.display = 'flex';
}

function autoPickCard(f) {
  const c = CARDS[Math.floor(Math.random() * CARDS.length)];
  c.apply(f);
}

function pickCard(i) {
  if (!G.choosing) return;
  const c = G.cardOptions[i];
  if (!c) return;
  c.apply(G.player);
  if (!G.player.taken) G.player.taken = [];
  if (c.name && G.player.taken.indexOf(c.name) < 0) G.player.taken.push(c.name);
  G.choosing = false;
  document.getElementById('cardLayer').style.display = 'none';
  Sound.card();
}

function renderCards() {
  const box = document.getElementById('cardList');
  box.innerHTML = '';
  G.cardOptions.forEach((c, i) => {
    const el = document.createElement('button');
    el.className = 'card';
    el.innerHTML = `<span class="k">${i + 1}</span><span class="nm">${c.name}</span><span class="ds">${c.desc}</span>`;
    el.onclick = () => pickCard(i);
    box.appendChild(el);
  });
}

// ---------- 子弹 ----------
function updateBullets(dt) {
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt;

    if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_W || b.y > WORLD_H) {
      if (b.aoe) explode(b);
      G.bullets.splice(i, 1); continue;
    }
    // 撞墙
    let hitWall = false;
    for (const o of G.obstacles) {
      if (b.x > o.x && b.x < o.x + o.w && b.y > o.y && b.y < o.y + o.h) { hitWall = true; break; }
    }
    if (hitWall) {
      if (b.aoe) explode(b); else addFx({ type: 'spark', x: b.x, y: b.y, life: 0.2, color: b.color });
      G.bullets.splice(i, 1); continue;
    }
    // 撞小兵：路上的小兵先吃子弹，塔还轮不到
    if (G.minions.length) {
      let hm = null;
      const teamOnM = !!(MODES[curMode] && MODES[curMode].team);
      for (const m of G.minions) {
        if (!m.alive) continue;
        if (teamOnM && b.owner && b.owner.team !== undefined && m.team === b.owner.team) continue;
        if (dist2(m.x, m.y - 4, b.x, b.y) < (m.r + b.r) ** 2) { hm = m; break; }
      }
      if (hm) {
        if (b.aoe) { explode(b); G.bullets.splice(i, 1); }
        else {
          hitMinion(hm, b.dmg, b.owner);
          Sound.hit();
          G.bullets.splice(i, 1);
        }
        continue;
      }
    }
    // 撞塔：只有敌方塔能被打
    if (G.towers.length) {
      let tt = null;
      for (const t of G.towers) {
        if (!t.alive) continue;
        if (b.owner && b.owner.team !== undefined && t.team === b.owner.team) continue;
        if (dist2(t.x, t.y - 40, b.x, b.y) < (t.r + b.r + 8) ** 2) { tt = t; break; }
      }
      if (tt) {
        const md = MODES[curMode] || {};
        damageTower(tt, b.dmg * (md.fun ? 1.6 : 1), b.owner);
        if (b.aoe) explode(b);
        G.bullets.splice(i, 1);
        continue;
      }
    }
    // 撞人（同队不误伤）
    let hit = null;
    const teamOn2 = !!(MODES[curMode] && MODES[curMode].team);
    for (const f of G.fighters) {
      if (f === b.owner || !f.alive) continue;
      if (teamOn2 && b.owner && b.owner.team !== undefined && f.team === b.owner.team) continue;
      if (dist2(f.x, f.y, b.x, b.y) < (f.r + b.r) ** 2) { hit = f; break; }
    }
    if (hit) {
      if (b.aoe) { explode(b); G.bullets.splice(i, 1); }
      else {
        damage(hit, b.dmg, b.owner);
        Sound.hit();
        addFx({ type: 'spark', x: b.x, y: b.y, life: 0.18, color: b.color });
        // 青鸾触爆箭：命中小范围溅射，溅射按一半伤害算
        if (b.boom) {
          const br = 46;
          addFx({ type: 'boom', x: b.x, y: b.y, r: br, life: 0.26, color: '#bfe8d8' });
          for (const e2 of G.fighters) {
            if (e2 === b.owner || e2 === hit || !e2.alive) continue;
            if (dist2(e2.x, e2.y, b.x, b.y) < (br + e2.r) ** 2) damage(e2, b.dmg * 0.5, b.owner);
          }
        }
        // 老爷：飞镖命中后还能穿透 1 人
        if (b.pierce > 0) { b.pierce -= 1; continue; }
        G.bullets.splice(i, 1);
      }
    }
  }
}

function explode(b) {
  const radius = b.aoe;
  addFx({ type: 'boom', x: b.x, y: b.y, r: radius, life: 0.32, color: b.color });
  const teamOn3 = !!(MODES[curMode] && MODES[curMode].team);
  for (const f of G.fighters) {
    if (f === b.owner || !f.alive) continue;
    if (teamOn3 && b.owner && b.owner.team !== undefined && f.team === b.owner.team) continue;
    const d = Math.hypot(f.x - b.x, f.y - b.y);
    if (d < radius + f.r) {
      const k = 1 - Math.min(1, d / (radius + f.r)) * 0.5;
      damage(f, b.dmg * k, b.owner);
    }
  }
  for (const t of G.towers) {
    if (!t.alive) continue;
    if (b.owner && b.owner.team !== undefined && t.team === b.owner.team) continue;
    const d = Math.hypot(t.x - b.x, t.y - 40 - b.y);
    if (d < radius + t.r) damageTower(t, b.dmg * 0.75, b.owner);
  }
  Sound.hit();
}

function updatePickups(dt) {
  for (const p of G.pickups) p.ph += dt * 2.2;
}

function updateFx(dt) {
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i];
    f.life -= dt;
    if (f.life <= 0) G.fx.splice(i, 1);
  }
}

function updateCamera(dt) {
  const p = G.player;
  const vw = VW / VIEW_ZOOM, vh = VH / VIEW_ZOOM;
  // 镜头朝移动方向预瞄一点：跑起来视野更往前，斜向走的时候也不会觉得人在屏幕边上
  const sp = Math.hypot(p.vx || 0, p.vy || 0);
  const lead = sp > 6 ? Math.min(72, sp * 0.42) : 0;
  const lx = lead ? (p.vx / (sp || 1)) * lead : 0;
  const ly = lead ? (p.vy / (sp || 1)) * lead : 0;
  const tx = clamp(p.x + lx - vw / 2, 0, Math.max(0, WORLD_W - vw));
  const ty = clamp(p.y + ly - vh / 2, 0, Math.max(0, WORLD_H - vh));
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 12.5);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 12.5);
}

// ---------- 渲染 ----------
function draw() {
  ctx.clearRect(0, 0, VW, VH);
  // 高清帧缩小绘制时必须平滑采样，否则会出现硬边像素块（“低像素感”的根源）
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  if (G.state === 'menu') { drawMenuBg(); return; }

  ctx.save();
  const tr = isFinite(G.trauma) ? (G.trauma || 0) : (G.trauma = 0);
  const sh = tr > 0 ? tr * tr * 15 : 0;
  const shx = sh > 0 ? rand(-sh, sh) : 0, shy = sh > 0 ? rand(-sh, sh) : 0;
  if (!isFinite(G.zoomP)) G.zoomP = 0;
  const zp = 1 + (G.zoomP || 0);
  if (zp !== 1) {
    ctx.translate(VW / 2, VH / 2);
    ctx.scale(zp, zp);
    ctx.translate(-VW / 2, -VH / 2);
  }
  ctx.scale(VIEW_ZOOM, VIEW_ZOOM);
  ctx.translate(-Math.round(G.cam.x) + shx, -Math.round(G.cam.y) + shy);

  drawFloor();
  drawVisionLight();
  drawAtkBoundary();
  drawMotes();
  drawTowers();
  drawMinions();
  drawPickups();
  drawBullets();
  drawFx();
  // 障碍与角色按脚底 y 混排，站在台子后面的角色会被台子挡住下半身
  const _lim = fillSortPool();
  for (let i = 0; i < _lim; i++) {
    const it = _sortPool[i];
    if (it.o) drawOneObstacle(it.o);
    else drawFighter(it.f);
  }

  // 玩家被台子挡住时，补一个淡剪影，避免“人不见了”
  const pl = G.player;
  if (pl && pl.alive) {
    let covered = false;
    for (const o of G.obstacles) {
      if (pl.x > o.x - 6 && pl.x < o.x + o.w + 6 && pl.y + 20 > o.y && pl.y + 20 < o.y + o.h) { covered = true; break; }
    }
    if (covered) {
      const fr = pickSpriteFrame(pl);
      ctx.save();
      const hqPl = HIFRM[sprKey(pl.hero)];
      const canSil = !!(fr || (hqPl && hqPl.ready && hqPl.f && hqPl.f.length));
      if (canSil) {
        // pickSpriteFrame 返回的是图集帧名（字符串），不是图像对象；
        // 必须交给 drawSpriteFrame 用九参 drawImage 从图集里裁，绝不能直接 drawImage(名字)
        ctx.globalAlpha = 0.42;
        ctx.translate(pl.x, pl.y);
        ctx.scale(1.24, 1.24);
        drawSpriteFrame(pl, fr);
      } else {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 4, 20, 30, 0, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#e8694f';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 28, 20, 7.5, 0, 0, 6.28); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  drawFloats();
  drawVignette();
  drawOffscreen();
  drawHUD();
  drawCoach();
  drawCombo();
  if (G.hurtFlash > 0.01) drawHurtFlash();
  if (G.state === 'play' && !G.player.alive) drawDeath();
  if (G.startCountdown > 0 && G.state === 'play') drawCountdown();
}

let HURT_CACHE = null;
function drawHurtFlash() {
  if (!HURT_CACHE) {
    const s = 0.3;
    const w = Math.max(4, Math.round(VW * s)), h = Math.max(4, Math.round(VH * s));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(w / 2, h / 2, h * 0.34, w / 2, h / 2, h * 0.8);
    rg.addColorStop(0, 'rgba(198,52,38,0)');
    rg.addColorStop(1, 'rgba(198,52,38,1)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    HURT_CACHE = c;
  }
  ctx.save();
  ctx.globalAlpha = clamp(G.hurtFlash * 0.75, 0, 1);
  ctx.drawImage(HURT_CACHE, 0, 0, VW, VH);
  ctx.restore();
}

function drawDeath() {
  const p = G.player;
  ctx.save();
  ctx.fillStyle = 'rgba(46,34,24,0.32)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,248,236,0.95)';
  ctx.font = '600 22px "Microsoft YaHei", sans-serif';
  ctx.fillText(p.lastKiller ? ('被 ' + p.lastKiller + ' 击败') : '你倒下了', VW / 2, VH / 2 - 6);
  ctx.font = '15px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,244,228,0.7)';
  ctx.fillText('复活 ' + Math.max(0, p.respawnT).toFixed(1) + ' 秒', VW / 2, VH / 2 + 26);
  ctx.restore();
}

let FLOOR_CACHE = null;
function buildFloorCache() {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const g = c.getContext('2d');
  const arenaReady = !!(ARENA_IMG.complete && ARENA_IMG.naturalWidth);
  if (arenaReady) {
    // 半尺寸镜像平铺：石材尺度回到正常地砖大小，接缝也不会露出来
    const TW = 820, TH = Math.round(820 * 1400 / 1900);
    for (let ty = 0; ty < WORLD_H; ty += TH) {
      for (let tx = 0; tx < WORLD_W; tx += TW) {
        const flipX = ((tx / TW) % 2) === 1, flipY = ((ty / TH) % 2) === 1;
        g.save();
        g.translate(tx + (flipX ? TW : 0), ty + (flipY ? TH : 0));
        g.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        g.drawImage(ARENA_IMG, 0, 0, TW, TH);
        g.restore();
      }
    }
    // 压一层暖白，让石头纹理沉下去、角色跳出来
    g.fillStyle = 'rgba(236,236,232,0.02)';
    g.fillRect(0, 0, WORLD_W, WORLD_H);
  } else {
    g.fillStyle = '#f3e7d1';
    g.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  // 大块色斑：远处偏冷、近处偏暖，做出深浅层次
  const blobs = [
    [0, 0, 760, 540, 'rgba(228,208,172,0.34)'],
    [880, 80, 820, 620, 'rgba(246,232,202,0.52)'],
    [1480, 880, 940, 820, 'rgba(226,208,174,0.30)'],
    [180, 1180, 720, 620, 'rgba(244,230,200,0.42)'],
    [1880, 180, 540, 520, 'rgba(222,202,168,0.26)'],
    [520, 620, 460, 380, 'rgba(250,240,214,0.34)'],
  ];
  for (const b of blobs) {
    const rg = g.createRadialGradient(b[0] + b[2] / 2, b[1] + b[3] / 2, 20, b[0] + b[2] / 2, b[1] + b[3] / 2, b[2] / 1.6);
    rg.addColorStop(0, b[4]);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(b[0], b[1], b[2], b[3]);
  }

  // 砂砾纹理：细密点阵，远看是颗粒感，不再是一块死板底色
  let seed = 90210;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const gritCount = arenaReady ? 600 : 2600;
  for (let i = 0; i < gritCount; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H, r = 0.7 + rnd() * 1.5;
    g.fillStyle = rnd() < 0.5 ? 'rgba(206,184,148,0.30)' : 'rgba(255,250,238,0.42)';
    g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
  }

  // 地砖缝：只在没有真实地面图时兜底，否则会叠成方格纸
  if (!arenaReady) {
    g.strokeStyle = 'rgba(198,172,134,0.20)';
    g.lineWidth = 1.4;
    for (let x = 0; x <= WORLD_W; x += 160) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_H); g.stroke(); }
    for (let y = 0; y <= WORLD_H; y += 160) { g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_W, y); g.stroke(); }
  }

  // 装饰物
  for (const d of G.deco) {
    g.save();
    g.translate(d.x, d.y);
    g.rotate(d.rot);
    g.scale(d.s, d.s);
    if (d.kind === 'grass') {
      g.strokeStyle = 'rgba(150,170,120,0.55)';
      g.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        g.beginPath();
        g.moveTo(i * 5, 2);
        g.quadraticCurveTo(i * 6, -6, i * 8 + 2, -11);
        g.stroke();
      }
    } else if (d.kind === 'stone') {
      g.fillStyle = 'rgba(190,175,150,0.55)';
      g.beginPath(); g.ellipse(0, 0, 7, 5, 0, 0, 6.28); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.ellipse(-1.6, -1.4, 3, 2, 0, 0, 6.28); g.fill();
    } else if (d.kind === 'sand') {
      g.fillStyle = 'rgba(214,196,164,0.5)';
      g.beginPath(); g.ellipse(0, 0, 12, 6, 0, 0, 6.28); g.fill();
    } else {
      g.fillStyle = 'rgba(226,160,150,0.55)';
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.arc(Math.cos(i * 2.1) * 4, Math.sin(i * 2.1) * 4, 2.4, 0, 6.28);
        g.fill();
      }
      g.fillStyle = 'rgba(240,220,150,0.7)';
      g.beginPath(); g.arc(0, 0, 1.8, 0, 6.28); g.fill();
    }
    g.restore();
  }

  // 四边压暗，像光线聚在中间
  const edge = g.createLinearGradient(0, 0, 0, WORLD_H);
  edge.addColorStop(0, 'rgba(150,120,84,0.10)');
  edge.addColorStop(0.12, 'rgba(150,120,84,0)');
  edge.addColorStop(0.88, 'rgba(150,120,84,0)');
  edge.addColorStop(1, 'rgba(150,120,84,0.10)');
  g.fillStyle = edge;
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  // 世界边界矮墙
  g.strokeStyle = 'rgba(186,162,124,0.55)';
  g.lineWidth = 8;
  g.strokeRect(4, 4, WORLD_W - 8, WORLD_H - 8);
  g.strokeStyle = 'rgba(255,250,238,0.35)';
  g.lineWidth = 2;
  g.strokeRect(10, 10, WORLD_W - 20, WORLD_H - 20);

  // 地皮整体压一档并偏冷：让技能特效、角色从背景里跳出来（原来暖米色和橙黄特效撞色）
  g.fillStyle = 'rgba(38,42,56,0.21)';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  FLOOR_CACHE = c;
}

// 场地浮尘：世界坐标里缓慢漂移的亮点，静止时画面也在"呼吸"
function drawMotes() {
  if (LOWQ) return;
  var t = G.motesT || 0;
  ctx.save();
  for (var i = 0; i < 26; i++) {
    var px = (i * 163.7 + t * (7 + (i % 5) * 4) + Math.sin(t * 0.6 + i) * 18) % WORLD_W;
    var py = (i * 271.3 + t * (4 + (i % 3) * 3) - t * 0) % WORLD_H;
    var a = 0.10 + 0.10 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.3));
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff3d6';
    var r = 1.2 + (i % 3) * 0.6;
    ctx.fillRect(px, py, r, r);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// 按住攻击键时，把"射程=攻击边界"画成一圈虚线，边界外不开火看得见
function drawAtkBoundary() {
  var p = G.player;
  if (!p || !p.alive || G.state !== 'play' || !p.firing || !G.autoAim) return;
  var r = autoRange(p);
  if (!(r > 0)) return;
  ctx.save();
  // 边界超出屏幕就不画圈（画了也看不见），只留超界提示
  if (r < (VW / VIEW_ZOOM) * 0.48) {
    ctx.beginPath();
    ctx.arc(p.x, p.y + 8, r, 0, Math.PI * 2);
    ctx.setLineDash([10, 9]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = p.inRange ? 'rgba(255,214,140,0.40)' : 'rgba(255,138,110,0.62)';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (!p.inRange) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ffb27a';
    ctx.font = '600 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('超出射程', p.x, p.y - 74);
  }
  ctx.restore();
}

function drawFloor() {
  if (!FLOOR_CACHE || window.__floorDirty) { window.__floorDirty = 0; buildFloorCache(); }
  const vw = VW / VIEW_ZOOM, vh = VH / VIEW_ZOOM;
  const sx = Math.max(0, Math.floor(G.cam.x) - 4), sy = Math.max(0, Math.floor(G.cam.y) - 4);
  const ex = Math.min(WORLD_W, Math.ceil(G.cam.x + vw) + 4), ey = Math.min(WORLD_H, Math.ceil(G.cam.y + vh) + 4);
  if (ex <= sx || ey <= sy) return;
  ctx.drawImage(FLOOR_CACHE, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
}
// ---------- 道具渲染（v2.12：真立体，不再是半透明玻璃板） ----------
// 每种道具按尺寸缓存成离屏画布，1.5 倍超采样，缩放后依然锐利
const PROP_CACHE = new Map();
const PROP_SS = 1.5;

function propCanvas(kind, w, h) {
  const W = Math.round(w * PROP_SS), H = Math.round(h * PROP_SS);
  if (W < 8 || H < 8) return null;
  const key = kind + '|' + W + '|' + H;
  let c = PROP_CACHE.get(key);
  if (c) return c;
  if (PROP_CACHE.size > 120) PROP_CACHE.clear();
  c = document.createElement('canvas');
  c.width = W; c.height = H;
  const q = c.getContext('2d');
  q.scale(PROP_SS, PROP_SS);
  paintProp(q, kind, w, h);
  PROP_CACHE.set(key, c);
  return c;
}

function rrPath(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

function seeded(n) { let s = n | 0 || 7; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; }

// 投影：柔边椭圆，越靠外越虚
function propShadow(g, w, h) {
  // 方向性投影：光源在左上，影子朝右下
  g.save();
  g.fillStyle = 'rgba(48,34,18,0.20)';
  g.beginPath();
  g.ellipse(w * 0.53, h * 0.84, w * 0.50, h * 0.17, 0, 0, 6.2832);
  g.fill();
  g.fillStyle = 'rgba(48,34,18,0.14)';
  g.beginPath();
  g.ellipse(w * 0.58, h * 0.90, w * 0.42, h * 0.11, 0, 0, 6.2832);
  g.fill();
  g.restore();

  const cx = w / 2, cy = h * 0.80, rx = w * 0.50, ry = h * 0.24;
  const rg = g.createRadialGradient(cx, cy, 1, cx, cy, Math.max(rx, ry));
  rg.addColorStop(0, 'rgba(58,40,24,0.34)');
  rg.addColorStop(0.55, 'rgba(58,40,24,0.18)');
  rg.addColorStop(1, 'rgba(58,40,24,0)');
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  g.translate(-cx, -cy);
  g.fillStyle = rg;
  g.beginPath(); g.arc(cx, cy, rx, 0, 6.2832); g.fill();
  g.restore();
}

function paintProp(g, kind, w, h) {
  if (kind === 1) paintCrate(g, w, h);
  else if (kind === 2) paintHay(g, w, h);
  else paintPillar(g, w, h);
}

// ---------- 木箱：正视略带俯角的箱体 ----------
function paintCrate(g, w, h) {
  propShadow(g, w, h);
  const lidH = h * 0.46, frontY = h * 0.44, frontH = h * 0.52;
  const pad = 2, rad = Math.min(9, w * 0.09);

  // 前面板（暗面）
  const fg = g.createLinearGradient(0, frontY, 0, frontY + frontH);
  fg.addColorStop(0, '#8d6038');
  fg.addColorStop(0.45, '#7a5029');
  fg.addColorStop(1, '#5d3a1d');
  g.fillStyle = fg;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.fill();

  // 前面板竖木条
  const cols = Math.max(3, Math.round(w / 34));
  g.lineWidth = 1.2;
  for (let i = 1; i < cols; i++) {
    const x = pad + (w - pad * 2) * i / cols;
    g.strokeStyle = 'rgba(48,28,12,0.42)';
    g.beginPath(); g.moveTo(x, frontY + 4); g.lineTo(x, frontY + frontH - 4); g.stroke();
    g.strokeStyle = 'rgba(255,214,160,0.13)';
    g.beginPath(); g.moveTo(x + 1.4, frontY + 5); g.lineTo(x + 1.4, frontY + frontH - 6); g.stroke();
  }
  // 前面板两条铁箍
  g.fillStyle = 'rgba(74,58,44,0.85)';
  g.fillRect(pad, frontY + frontH * 0.16, w - pad * 2, Math.max(2.6, h * 0.028));
  g.fillRect(pad, frontY + frontH * 0.70, w - pad * 2, Math.max(2.6, h * 0.028));
  g.fillStyle = 'rgba(214,196,168,0.28)';
  g.fillRect(pad, frontY + frontH * 0.16, w - pad * 2, 1);

  // 顶面（亮面），比正面窄一点，形成俯视厚度
  const lx = pad + w * 0.035, lw = w - pad * 2 - w * 0.07;
  const lg = g.createLinearGradient(0, 0, w * 0.4, lidH + frontY);
  lg.addColorStop(0, '#e0b177');
  lg.addColorStop(0.5, '#c9965c');
  lg.addColorStop(1, '#ab7a44');
  g.fillStyle = lg;
  rrPath(g, lx, pad, lw, lidH + 4, rad); g.fill();

  // 顶面板缝（横）
  const rows = Math.max(2, Math.round((lidH + 4) / 26));
  for (let i = 1; i < rows; i++) {
    const y = pad + (lidH + 4) * i / rows;
    g.strokeStyle = 'rgba(92,58,30,0.42)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(lx + 4, y); g.lineTo(lx + lw - 4, y); g.stroke();
    g.strokeStyle = 'rgba(255,226,186,0.22)';
    g.beginPath(); g.moveTo(lx + 4, y + 1.3); g.lineTo(lx + lw - 4, y + 1.3); g.stroke();
  }
  // 顶面木纹
  const rnd = seeded(Math.round(w * 13 + h * 7));
  g.strokeStyle = 'rgba(108,70,38,0.20)';
  g.lineWidth = 0.9;
  const grains = Math.min(22, Math.round(lw * lidH / 900));
  for (let i = 0; i < grains; i++) {
    const gx = lx + 5 + rnd() * (lw - 10), gy = pad + 5 + rnd() * (lidH - 10);
    g.beginPath(); g.moveTo(gx, gy);
    g.quadraticCurveTo(gx + 7, gy + (rnd() - 0.5) * 2.4, gx + 14 + rnd() * 8, gy);
    g.stroke();
  }
  // 顶面对角撑木
  g.strokeStyle = 'rgba(96,60,30,0.30)';
  g.lineWidth = Math.max(2.2, w * 0.028);
  g.beginPath();
  g.moveTo(lx + 6, pad + 6); g.lineTo(lx + lw - 6, pad + lidH - 2);
  g.moveTo(lx + lw - 6, pad + 6); g.lineTo(lx + 6, pad + lidH - 2);
  g.stroke();

  // 顶面外框（厚木边）
  g.strokeStyle = 'rgba(112,72,36,0.90)'; g.lineWidth = Math.max(2.4, w * 0.026);
  rrPath(g, lx, pad, lw, lidH + 4, rad); g.stroke();
  g.strokeStyle = 'rgba(255,232,192,0.34)'; g.lineWidth = 1.1;
  rrPath(g, lx + 1.6, pad + 1.6, lw - 3.2, lidH + 0.8, rad * 0.85); g.stroke();

  // 四角铁片
  const cs = Math.min(15, w * 0.17, lidH * 0.34);
  const corners = [[lx, pad, 1, 1], [lx + lw, pad, -1, 1], [lx, pad + lidH + 4, 1, -1], [lx + lw, pad + lidH + 4, -1, -1]];
  for (const [cx, cy, sx, sy] of corners) {
    g.save();
    g.translate(cx, cy);
    g.scale(sx, sy);
    g.fillStyle = 'rgba(96,82,64,0.92)';
    rrPath(g, 0, 0, cs, cs * 0.9, 2.4); g.fill();
    g.fillStyle = 'rgba(206,192,166,0.34)';
    rrPath(g, 1.5, 1.5, cs - 3, cs * 0.9 - 3, 2); g.fill();
    g.fillStyle = 'rgba(52,42,30,0.7)';
    g.beginPath(); g.arc(cs * 0.34, cs * 0.30, 1.5, 0, 6.28); g.fill();
    g.beginPath(); g.arc(cs * 0.76, cs * 0.62, 1.5, 0, 6.28); g.fill();
    g.restore();
  }

  // 顶部受光 + 底部环境阴影
  const gloss = g.createLinearGradient(0, 0, 0, h * 0.30);
  gloss.addColorStop(0, 'rgba(255,248,226,0.34)');
  gloss.addColorStop(1, 'rgba(255,248,226,0)');
  g.fillStyle = gloss;
  rrPath(g, lx + 2, pad + 1, lw - 4, lidH * 0.55, rad); g.fill();

  const ao = g.createLinearGradient(0, frontY + frontH * 0.55, 0, frontY + frontH);
  ao.addColorStop(0, 'rgba(28,16,6,0)');
  ao.addColorStop(1, 'rgba(28,16,6,0.34)');
  g.fillStyle = ao;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.fill();

  // 整体描边，把箱子从地面里拔出来
  g.strokeStyle = 'rgba(58,34,16,0.72)';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(pad, frontY);
  g.lineTo(pad, frontY + frontH - rad * 0.7);
  g.quadraticCurveTo(pad, frontY + frontH, pad + rad * 0.7, frontY + frontH);
  g.lineTo(w - pad - rad * 0.7, frontY + frontH);
  g.quadraticCurveTo(w - pad, frontY + frontH, w - pad, frontY + frontH - rad * 0.7);
  g.lineTo(w - pad, frontY);
  g.stroke();
}

// ---------- 草垛：方形草捆，短草秆 + 捆绳 + 侧壁 ----------
function paintHay(g, w, h) {
  propShadow(g, w, h);
  const pad = 3, rad = Math.min(8, w * 0.08, h * 0.10);
  const frontY = h * 0.50, frontH = h - frontY - pad;

  // 正面（草秆断面，暗）
  const fg = g.createLinearGradient(0, frontY, 0, frontY + frontH);
  fg.addColorStop(0, '#8d7a44');
  fg.addColorStop(0.55, '#756331');
  fg.addColorStop(1, '#584a22');
  g.fillStyle = fg;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.fill();

  // 正面草秆：竖向短刺
  const rnd = seeded(Math.round(w * 7 + h * 11));
  for (let i = 0; i < Math.round(w / 3.2); i++) {
    const x = pad + 3 + rnd() * (w - pad * 2 - 6);
    const y0 = frontY + 2 + rnd() * frontH * 0.5;
    g.strokeStyle = rnd() < 0.5 ? 'rgba(226,200,130,0.55)' : 'rgba(74,54,20,0.45)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y0); g.lineTo(x + (rnd() - 0.5) * 2, y0 + 5 + rnd() * 9); g.stroke();
  }

  // 顶面（草秆铺层）
  const tg = g.createLinearGradient(0, pad, w * 0.6, frontY);
  tg.addColorStop(0, '#e0cf98');
  tg.addColorStop(0.55, '#c0ab72');
  tg.addColorStop(1, '#9c8a52');
  g.fillStyle = tg;
  rrPath(g, pad, pad, w - pad * 2, h * 0.52, rad); g.fill();

  // 顶面草秆：短弧线，方向一致（从左下往右上）
  for (let i = 0; i < Math.round((w * h) / 165); i++) {
    const x = pad + 4 + rnd() * (w - pad * 2 - 8);
    const y = pad + 4 + rnd() * (h * 0.52 - 8);
    const len = 3 + rnd() * 7;
    g.strokeStyle = rnd() < 0.55 ? 'rgba(255,246,206,0.72)' : 'rgba(112,86,30,0.55)';
    g.lineWidth = rnd() < 0.3 ? 1.4 : 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + len * 0.5, y - len * 0.25, x + len, y - len * 0.1);
    g.stroke();
  }

  // 两道捆绳（压在顶面 + 绕到正面）
  for (const t of [0.30, 0.70]) {
    const x = pad + (w - pad * 2) * t;
    g.fillStyle = 'rgba(84,60,26,0.62)';
    g.fillRect(x - 2.4, pad + 2, 4.8, h * 0.50);
    g.fillStyle = 'rgba(84,60,26,0.42)';
    g.fillRect(x - 2.4, frontY, 4.8, frontH);
    g.fillStyle = 'rgba(255,240,200,0.22)';
    g.fillRect(x - 2.4, pad + 2, 1.4, h * 0.50);
  }

  // 顶边探出的散草，破掉“硬矩形”
  for (let i = 0; i < Math.round(w / 9); i++) {
    const x = pad + 3 + rnd() * (w - pad * 2 - 6);
    g.strokeStyle = 'rgba(226,208,142,0.75)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, pad + 2);
    g.lineTo(x + (rnd() - 0.5) * 5, pad - 1 - rnd() * 3);
    g.stroke();
  }

  // 顶面外框 + 受光边
  g.strokeStyle = 'rgba(84,62,24,0.80)'; g.lineWidth = 2;
  rrPath(g, pad, pad, w - pad * 2, h * 0.52, rad); g.stroke();
  g.strokeStyle = 'rgba(255,248,214,0.55)'; g.lineWidth = 1.4;
  rrPath(g, pad + 1.4, pad + 1.4, w - pad * 2 - 2.8, h * 0.52 - 3, rad * 0.8); g.stroke();

  // 正面底部压暗
  const ao = g.createLinearGradient(0, frontY + frontH * 0.4, 0, frontY + frontH);
  ao.addColorStop(0, 'rgba(40,26,6,0)');
  ao.addColorStop(1, 'rgba(40,26,6,0.40)');
  g.fillStyle = ao;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.fill();

  // 整体收边
  g.strokeStyle = 'rgba(62,44,14,0.78)'; g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(pad, frontY);
  g.lineTo(pad, frontY + frontH - rad * 0.7);
  g.quadraticCurveTo(pad, frontY + frontH, pad + rad * 0.7, frontY + frontH);
  g.lineTo(w - pad - rad * 0.7, frontY + frontH);
  g.quadraticCurveTo(w - pad, frontY + frontH, w - pad, frontY + frontH - rad * 0.7);
  g.lineTo(w - pad, frontY);
  g.stroke();
}

// ---------- 石台：立起来的石块，正面 + 顶面 ----------
function paintPillar(g, w, h) {
  propShadow(g, w, h);
  const pad = 2, topY = pad, topH = h * 0.44, frontY = topY + topH - 2, frontH = h - frontY - pad;
  const rad = Math.min(8, w * 0.08);

  // 正面
  const fg = g.createLinearGradient(0, frontY, 0, frontY + frontH);
  fg.addColorStop(0, '#7d7059');
  fg.addColorStop(1, '#5e5340');
  g.fillStyle = fg;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.fill();
  // 正面石缝
  const cols = Math.max(2, Math.round(w / 46));
  g.strokeStyle = 'rgba(62,52,38,0.5)'; g.lineWidth = 1.3;
  for (let i = 1; i < cols; i++) {
    const x = pad + (w - pad * 2) * i / cols;
    g.beginPath(); g.moveTo(x, frontY + 3); g.lineTo(x, frontY + frontH - 3); g.stroke();
  }
  g.strokeStyle = 'rgba(74,62,44,0.4)';
  g.beginPath(); g.moveTo(pad + 3, frontY + frontH * 0.5); g.lineTo(w - pad - 3, frontY + frontH * 0.5); g.stroke();

  // 顶面
  const tg = g.createLinearGradient(0, topY, w * 0.5, topY + topH);
  tg.addColorStop(0, '#b3a58a');
  tg.addColorStop(1, '#8d7f66');
  g.fillStyle = tg;
  rrPath(g, pad + w * 0.02, topY, w - pad * 2 - w * 0.04, topH, rad); g.fill();

  // 顶面砖纹
  const rnd = seeded(Math.round(w * 31 + h * 17));
  g.strokeStyle = 'rgba(96,82,60,0.40)'; g.lineWidth = 1.1;
  const gy = Math.max(1, Math.round(topH / 34));
  for (let i = 1; i < gy; i++) {
    const y = topY + topH * i / gy;
    g.beginPath(); g.moveTo(pad + 6, y); g.lineTo(w - pad - 6, y); g.stroke();
  }
  // 裂纹与苔点
  for (let i = 0; i < 4; i++) {
    const sx = pad + 8 + rnd() * (w - 24), sy = topY + 5 + rnd() * (topH - 10);
    g.strokeStyle = 'rgba(72,62,46,0.42)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(sx, sy);
    g.lineTo(sx + (rnd() - 0.5) * 16, sy + 6 + rnd() * 8);
    g.lineTo(sx + (rnd() - 0.5) * 20, sy + 12 + rnd() * 8);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    g.fillStyle = 'rgba(120,140,86,0.30)';
    g.beginPath();
    g.ellipse(pad + 6 + rnd() * (w - 16), topY + 4 + rnd() * (topH - 8), 3 + rnd() * 4, 2 + rnd() * 2.5, 0, 0, 6.28);
    g.fill();
  }
  // 凿痕：短斜线，别让顶面像塑料板
  for (let i = 0; i < Math.round(w * h / 2200); i++) {
    const sx = pad + 8 + rnd() * (w - 28), sy = topY + 6 + rnd() * (topH - 14);
    g.strokeStyle = rnd() < 0.5 ? 'rgba(255,250,236,0.34)' : 'rgba(88,74,54,0.32)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 4 + rnd() * 7, sy + 2 + rnd() * 4); g.stroke();
  }

  // 顶面受光边
  g.strokeStyle = 'rgba(255,250,232,0.50)'; g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(pad + 5, topY + 2); g.lineTo(w - pad - 5, topY + 2);
  g.stroke();
  // 正面顶部阴影（石块厚度）
  g.fillStyle = 'rgba(58,46,30,0.30)';
  g.fillRect(pad, frontY, w - pad * 2, Math.max(2.5, h * 0.02));
  // 描边
  g.strokeStyle = 'rgba(72,58,38,0.66)'; g.lineWidth = 2;
  rrPath(g, pad + w * 0.02, topY, w - pad * 2 - w * 0.04, topH, rad); g.stroke();
  g.strokeStyle = 'rgba(64,50,32,0.62)'; g.lineWidth = 2;
  rrPath(g, pad, frontY, w - pad * 2, frontH, rad * 0.7); g.stroke();
}

function drawOneObstacle(o) {
  if (o.x > G.cam.x + VW + 60 || o.y > G.cam.y + VH + 60 || o.x + o.w < G.cam.x - 60 || o.y + o.h < G.cam.y - 60) return;
  const kind = o.hue % 3;
  // 视觉上收 6%，碰撞箱不变
  const ix = o.x + o.w * 0.09, iy = o.y + o.h * 0.09;
  const iw = o.w * 0.82, ih = o.h * 0.82;
  const img = propCanvas(kind, iw, ih);
  if (img) {
    ctx.drawImage(img, ix, iy, iw, ih);
  }
}

function drawPickups() {
  for (const p of G.pickups) {
    if (p.x < G.cam.x - 20 || p.x > G.cam.x + VW + 20 || p.y < G.cam.y - 20 || p.y > G.cam.y + VH + 20) continue;
    const bob = Math.sin(p.ph) * 3;
    if (p.kind === 'exp') {
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7ec8ff'; ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.fillStyle = '#ff8fa3';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.bezierCurveTo(-12, -3, -6, -11, 0, -4);
      ctx.bezierCurveTo(6, -11, 12, -3, 0, 6);
      ctx.fill();
      ctx.restore();
    }
  }
}


// ---------- 预渲染精灵 ----------
// 子弹、爆炸、枪口火光原来每帧都用 createRadialGradient / createLinearGradient 现建对象，
// shadowBlur 更是每颗子弹一次。这两样在移动端 WebView 上是最贵的指令，子弹一多就掉帧。
// 这里把它们烤成小位图，运行时只剩 drawImage。
const _sprBullet = {};
function bulletSprite(color, aoe) {
  const key = color + (aoe ? '|a' : '|s');
  let c = _sprBullet[key];
  if (c) return c;
  const S = 64, cx = 46, cy = 32;
  c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  if (aoe) {
    const rg = g.createRadialGradient(cx, cy, 1, cx, cy, 15);
    rg.addColorStop(0, 'rgba(255,248,224,0.98)');
    rg.addColorStop(0.45, color);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cy, 15, 0, 6.2832); g.fill();
  } else {
    const lg = g.createLinearGradient(4, cy, cx, cy);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.75, color);
    lg.addColorStop(1, color);
    g.strokeStyle = lg; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(6, cy); g.lineTo(cx - 2, cy); g.stroke();
    const rg = g.createRadialGradient(cx, cy, 1, cx, cy, 12);
    rg.addColorStop(0, color); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cy, 12, 0, 6.2832); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.ellipse(cx, cy, 8, 3.8, 0, 0, 6.2832); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(cx + 1.5, cy, 3.6, 1.7, 0, 0, 6.2832); g.fill();
  }
  _sprBullet[key] = c;
  return c;
}
let _glow = null;
function glowSprite() {
  if (_glow) return _glow;
  const S = 128, c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 1, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,252,236,1)');
  rg.addColorStop(0.42, 'rgba(255,176,88,0.72)');
  rg.addColorStop(1, 'rgba(255,120,60,0)');
  g.fillStyle = rg;
  g.beginPath(); g.arc(64, 64, 64, 0, 6.2832); g.fill();
  _glow = c;
  return c;
}
function warmSprites() { bulletSprite('#ffd27a', false); bulletSprite('#8fd4ff', false); bulletSprite('#ff9ad2', false); bulletSprite('#c9f07a', false); glowSprite(); }

// 障碍与角色混排：固定池 + 插入排序，每帧零分配
const _sortPool = [];
function fillSortPool() {
  const camX = G.cam.x, camY = G.cam.y;
  const padX = VW / VIEW_ZOOM + 140, padY = VH / VIEW_ZOOM + 160;
  let n = 0;
  const ob = G.obstacles;
  for (let i = 0; i < ob.length; i++) {
    const o = ob[i];
    if (o.x > camX + padX || o.y > camY + padY || o.x + o.w < camX - 120 || o.y + o.h < camY - 120) continue;
    let it = _sortPool[n];
    if (!it) it = _sortPool[n] = { y: 0, o: null, f: null };
    it.y = o.y + o.h; it.o = o; it.f = null; n++;
  }
  const fs = G.fighters;
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i];
    if (f.x > camX + padX || f.y > camY + padY || f.x < camX - 140 || f.y < camY - 160) continue;
    let it = _sortPool[n];
    if (!it) it = _sortPool[n] = { y: 0, o: null, f: null };
    it.y = f.y + 26; it.o = null; it.f = f; n++;
  }
  for (let i = 1; i < n; i++) {
    const cur = _sortPool[i];
    let j = i - 1;
    while (j >= 0 && _sortPool[j].y > cur.y) { _sortPool[j + 1] = _sortPool[j]; j--; }
    _sortPool[j + 1] = cur;
  }
  return n;
}

function drawBullets() {
  const camX = G.cam.x, camY = G.cam.y;
  const px = VW / VIEW_ZOOM + 90, py = VH / VIEW_ZOOM + 90;
  for (let i = 0; i < G.bullets.length; i++) {
    const b = G.bullets[i];
    if (b.x < camX - 60 || b.y < camY - 60 || b.x > camX + px || b.y > camY + py) continue;
    const spr = bulletSprite(b.color, b.aoe > 0);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.drawImage(spr, -46, -32);
    ctx.restore();
  }
}

function drawFx() {
  for (const f of G.fx) {
    const k = Math.max(0, f.life / (f.max || f.life || 1));
    if (f.type === 'flash') {
      const g2 = glowSprite();
      const sz = 44 * (1.25 - k * 0.35);
      ctx.globalAlpha = Math.min(1, k * 1.3);
      ctx.drawImage(g2, f.x - sz / 2, f.y - sz / 2, sz, sz);
      ctx.globalAlpha = 1;
    } else if (f.type === 'ring') {
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 2.5 + k * 2;
      const rx = f.r * (1.18 - k * 0.22);
      ctx.beginPath(); ctx.ellipse(f.x, f.y + 12, rx, rx * 0.42, 0, 0, 6.28); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.type === 'boom') {
      // 爆炸：中心亮斑 + 冲击环
      const rr = Math.max(6, f.r * (1 - k * 0.55));
      ctx.globalAlpha = Math.min(1, k * 1.05);
      ctx.drawImage(glowSprite(), f.x - rr, f.y - rr, rr * 2, rr * 2);
      ctx.globalAlpha = Math.min(0.55, k * 0.9);
      ctx.strokeStyle = '#ffd9a0';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.05 - k * 0.35), 0, 6.28); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.type === 'beam') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + Math.cos(f.a) * f.len, f.y + Math.sin(f.a) * f.len);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (f.type === 'slash') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.a);
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 74, -0.7, 0.7);
      ctx.stroke();
      // 白芯：斩击在暖色地皮上也能一眼看清
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 74, -0.7, 0.7);
      ctx.stroke();
      ctx.restore();
    } else if (f.type === 'sparks') {
      const el = (1 - k) * (f.max || 0.22);
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.strokeStyle = f.color;
      ctx.lineCap = 'round';
      for (const p of f.ps) {
        const px = f.x + p.vx * el, py = f.y + p.vy * el + 260 * el * el;
        ctx.lineWidth = p.r;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - p.vx * 0.018, py - p.vy * 0.018);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (f.type === 'spark') {
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, 5 * k + 2, 0, 6.28); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (f.type === 'burst') {
      ctx.globalAlpha = Math.min(1, k * 1.4);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * 6.28;
        const r = (1 - k) * 46;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 5 * k, 0, 6.28); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (f.type === 'trail') {
      ctx.globalAlpha = Math.min(0.35, k * 0.5);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, 16, 0, 6.28); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function pickSpriteFrame(f) {
  if (!SPR.ready) return null;
  const key = sprKey(f.hero);
  const atk = SPR.atk[key], walk = SPR.walk[key];
  if ((f.atkAnim || 0) > 0 && atk && atk.length) {
    const na = atk.length;
    let idx = clamp(Math.floor((1 - f.atkAnim / 0.3) * na), 0, na - 1);
    if (atk[idx]) return atk[idx];
    for (let i = idx; i >= 0; i--) if (atk[i]) return atk[i];
  }
  if (!walk || !walk.length) return null;
  const moving = Math.hypot(f.vx || 0, f.vy || 0) > 12;
  const idx = moving ? (Math.floor(f.walkT * 0.95) % 8) : 0;
  if (walk[idx]) return walk[idx];
  for (let i = 0; i < 8; i++) if (walk[i]) return walk[i];
  return null;
}

function drawSpriteFrame(f, name) {
  const key = sprKey(f.hero);
  const hq = HIFRM[key];
  if (hq && hq.ready && hq.f.length) {
    const big = (f.hero.id === 'titan' || f.hero.id === 'jugg');
    const H = big ? 138 : 120;
    const W = H * hq.w / Math.max(1, hq.h);
    const atkT = f.atkAnim || 0;
    let idx = 0;
    if (atkT > 0) {
      const p = 1 - atkT / 0.3;
      idx = p < 0.34 ? 3 : (p < 0.68 ? 4 : 5);
    } else {
      const mv = Math.hypot(f.vx || 0, f.vy || 0) > 12;
      idx = mv ? (Math.floor(f.walkT * 0.95) % 8) : 0;
    }
    if (idx >= hq.f.length) idx = 0;
    const sp = hq.f[idx];
    const _mvFlip = Math.hypot(f.vx || 0, f.vy || 0) > 12;
    const faceX = _mvFlip ? f.vx : Math.cos(f.aim);
    // 图集立绘默认朝左：目标朝右时才水平翻转（与素材朝向匹配，勿改成 < -0.04）
    const flip = faceX > 0.04;
    const moving = _mvFlip;
    const breath = (atkT <= 0 && !moving) ? 1 + Math.sin(f.walkT * 1.7) * 0.022 : 1;
    // 出手：先压后弹。原来是一路线性推出去，看起来像被人拽着走
    const pAtk = atkT > 0 ? (1 - atkT / 0.3) : 0;
    const push = pAtk > 0 ? Math.sin(pAtk * Math.PI) * 5.4 : 0;
    const squash = pAtk > 0 ? 1 - Math.sin(pAtk * Math.PI) * 0.045 : 1;
    // 走路：左右脚交替时整体轻微压扁，落地更实
    const strideSq = moving ? 1 - Math.abs(Math.sin(f.walkT * 0.8)) * 0.022 : 1;
    ctx.save();
    if (flip) ctx.scale(-1, 1);
    if (f.hitFlash > 0) ctx.globalAlpha = 0.62;
    const hh = H * breath * squash * strideSq;
    // 星辉圣女没有连续动作帧：站着时换用专门的待机立绘，避免"迈步僵在那"
    if (atkT <= 0 && !moving && hq.idle) {
      const ir = hq.idle;
      const ww = hh * ir[2] / Math.max(1, ir[3]);
      const ip = (ir[4] || 0) * hh / Math.max(1, ir[3]);
      ctx.drawImage(FR_IMG, ir[0], ir[1], ir[2], ir[3], -ww / 2, 29 - hh + ip, ww, hh);
      ctx.restore();
      return;
    }
    const padPx = (sp[4] || 0) * hh / Math.max(1, sp[3]);
    ctx.drawImage(FR_IMG, sp[0], sp[1], sp[2], sp[3], -W / 2 + push, 29 - hh + padPx, W, hh);
    ctx.restore();
    return;
  }
  const box = ATLAS.frames[name];
  if (!box) return;
  const big = (f.hero.id === 'titan' || f.hero.id === 'jugg');
  const H = big ? 96 : 87;
  const W = H * box[2] / box[3];
  const _mv2 = Math.hypot(f.vx || 0, f.vy || 0) > 12;
  const faceX2 = _mv2 ? f.vx : Math.cos(f.aim);
  const flip = faceX2 > 0.04;
  ctx.save();
  if (flip) ctx.scale(-1, 1);
  if (f.hitFlash > 0) ctx.globalAlpha = 0.55;
  ctx.drawImage(SPR_SHEET, box[0], box[1], box[2], box[3], -W / 2, 28 - H, W, H);
  ctx.restore();
}

function drawFighter(f) {
  if (!f.alive) {
    // 复活进度
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#9c8f7d';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, 18, 0, 6.28); ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  const S = 1.24;
  // v2.23 动作重做：走路按一个循环两步来算起伏与重心，
  // 待机换成慢呼吸，不再让“站着”和“走路”共用同一个正弦，避免木板感。
  const _spd = Math.hypot(f.vx || 0, f.vy || 0);
  const _moving = _spd > 12;
  const _ph = f.walkT;
  const bob = _moving ? Math.sin(_ph * 1.6) * 1.2 : Math.sin(_ph * 0.9) * 0.7;
  const sway = _moving ? Math.sin(_ph * 0.8) * 0.6 : 0;
  const y = f.y + bob;

  // 接地：贴图底边落在 f.y + 29*S 这条线上，影子和光环必须画在同一条线上
  const groundY = f.y + 29 * S;
  ctx.fillStyle = 'rgba(58,44,30,0.30)';
  ctx.beginPath(); ctx.ellipse(f.x, groundY + 1, 23, 8, 0, 0, 6.28); ctx.fill();
  ctx.fillStyle = 'rgba(38,28,18,0.22)';
  ctx.beginPath(); ctx.ellipse(f.x, groundY + 0.6, 12, 4.2, 0, 0, 6.28); ctx.fill();

  // 玩家脚下光环
  if (f.isPlayer) {
    ctx.strokeStyle = 'rgba(232,105,74,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(f.x, groundY + 1, 26, 9.6, 0, 0, 6.28); ctx.stroke();
  }

  ctx.save();
  const kk = (f.kick || 0) * 4.5;
  // 受击时轻微抖动，让“被打到”这件事在身体上也有反应
  const _shk = f.hitFlash > 0 ? Math.sin(f.hitFlash * 90) * 1.4 : 0;
  ctx.translate(f.x + sway + _shk - Math.cos(f.aim) * kk, y - Math.sin(f.aim) * kk * 0.7);
  ctx.scale(S, S);
  // 跑动时身体向移动方向压一点，停下回正，动作才不是“平移的立牌”
  if (_moving) ctx.rotate(Math.min(0.045, _spd * 0.00022) * (Math.cos(f.aim) >= 0 ? 1 : -1));

  const sprFrame = pickSpriteFrame(f);
  const hqRec = HIFRM[sprKey(f.hero)];
  if (sprFrame || (hqRec && hqRec.ready)) {
    drawSpriteFrame(f, sprFrame);
  } else {
  const dark = 'rgba(58,46,36,0.55)';
  ctx.lineJoin = 'round';
  const walking = Math.hypot(f.vx || 0, f.vy || 0) > 12;
  const stride = walking ? Math.sin(f.walkT) * 3 : 0;

  // 腿
  ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : 'rgba(86,70,56,0.9)';
  roundRect(-8, 16 + stride * 0.2, 6, 12, 3); ctx.fill();
  roundRect(2, 16 - stride * 0.2, 6, 12, 3); ctx.fill();

  // 身体
  ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : f.hero.color;
  roundRect(-11, -8, 22, 26, 9); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 1.2; ctx.stroke();
  // 衣摆与领口
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  roundRect(-11, 6, 22, 5, 2.5); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  roundRect(-5, -8, 10, 4, 2); ctx.fill();

  // 手和武器（朝 aim 方向）
  const hx = Math.cos(f.aim) * 20, hy = Math.sin(f.aim) * 20 - 1;
  ctx.strokeStyle = f.hitFlash > 0 ? '#ffffff' : '#f0d2b2';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(f.aim - 1.4) * 8, Math.sin(f.aim - 1.4) * 8 - 3);
  ctx.lineTo(hx * 0.62, hy * 0.62 - 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(hx * 0.72, hy * 0.72);
  ctx.rotate(f.aim);
  const W2 = f.weapon.name;
  if (W2 === '长弓') {
    ctx.strokeStyle = '#6f4f31'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(6, 0, 13, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(11.4, -12); ctx.lineTo(11.4, 12); ctx.stroke();
    if (f.muzzle > 0) {
      ctx.fillStyle = 'rgba(255,240,200,0.9)';
      ctx.beginPath(); ctx.arc(17, 0, 5, 0, 6.28); ctx.fill();
    }
  } else if (W2 === '散弹') {
    ctx.fillStyle = '#4f473e'; ctx.fillRect(2, -3.2, 20, 6.4);
    ctx.fillStyle = '#8d8272'; ctx.fillRect(14, -4.4, 9, 8.8);
    if (f.muzzle > 0) {
      ctx.fillStyle = 'rgba(255,226,150,0.9)';
      ctx.beginPath(); ctx.arc(24, 0, 7, 0, 6.28); ctx.fill();
    }
  } else if (W2 === '火球') {
    ctx.fillStyle = '#7a5c3e'; ctx.fillRect(0, -2.2, 18, 4.4);
    const gr = 8 + (f.muzzle > 0 ? 3 : 0);
    ctx.drawImage(glowSprite(), 21 - gr, -gr, gr * 2, gr * 2);
  } else if (W2 === '激光') {
    ctx.fillStyle = '#494440'; ctx.fillRect(2, -3.2, 18, 6.4);
    ctx.fillStyle = '#ff6a6a'; ctx.fillRect(18, -2.2, 4, 4.4);
    if (f.muzzle > 0) {
      ctx.fillStyle = 'rgba(255,110,110,0.9)';
      ctx.beginPath(); ctx.arc(23, 0, 6, 0, 6.28); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#e6e0d4'; ctx.fillRect(2, -2, 18, 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.strokeRect(2, -2, 18, 4);
    ctx.fillStyle = '#7a6a58'; ctx.fillRect(0, -4, 5, 8);
  }
  ctx.restore();

  // 握持的手（盖住武器，避免悬空感）
  ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : '#f0d2b2';
  ctx.beginPath(); ctx.arc(hx * 0.72, hy * 0.72, 3.6, 0, 6.28); ctx.fill();

  // 头
  ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : '#f7e2c9';
  ctx.beginPath(); ctx.arc(0, -16, 11, 0, 6.28); ctx.fill();
  ctx.strokeStyle = dark; ctx.lineWidth = 1.2; ctx.stroke();

  // 各英雄的头部特征（用剪影区分，避免全是一个模子）
  const hid = f.hero.id;
  if (hid === 'ninja') {
    ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : f.hero.color;
    ctx.beginPath(); ctx.arc(0, -18, 11.2, Math.PI * 1.0, Math.PI * 2.0); ctx.fill();
    ctx.fillRect(-11, -19.5, 22, 3.6);
    // 面罩
    ctx.fillStyle = 'rgba(40,60,52,0.85)';
    ctx.fillRect(-9, -14, 18, 5.4);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(-6.5, -12.6, 4, 1.6);
    ctx.fillRect(2.5, -12.6, 4, 1.6);
    // 头巾飘带
    ctx.strokeStyle = f.hero.color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-13, -18); ctx.quadraticCurveTo(-22, -14, -19, -6); ctx.stroke();
  } else if (hid === 'scout') {
    // 宽檐帽
    ctx.fillStyle = '#a98455';
    ctx.beginPath(); ctx.ellipse(0, -22, 15, 5, 0, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -25, 9, 7, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#c19a63';
    ctx.beginPath(); ctx.ellipse(0, -25, 9, 7, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5f3c';
    ctx.fillRect(-9, -22.5, 18, 2.4);
  } else if (hid === 'wizard') {
    // 尖顶帽
    ctx.fillStyle = '#4a6bd0';
    ctx.beginPath();
    ctx.moveTo(-12, -24); ctx.lineTo(12, -24); ctx.lineTo(1, -44);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3c56ab';
    ctx.beginPath(); ctx.ellipse(0, -24, 14, 4.4, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#ffd88a';
    ctx.beginPath(); ctx.arc(1, -36, 2, 0, 6.28); ctx.fill();
  } else if (hid === 'laser') {
    // 护目镜
    ctx.fillStyle = 'rgba(60,40,38,0.9)';
    roundRect(-10, -17, 20, 6, 3); ctx.fill();
    ctx.fillStyle = '#ff6a5c';
    roundRect(-7.5, -15.6, 6.6, 3.4, 1.5); ctx.fill();
    roundRect(0.9, -15.6, 6.6, 3.4, 1.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,190,0.9)';
    ctx.fillRect(-6, -15, 2, 1.4);
    ctx.fillRect(2.4, -15, 2, 1.4);
    // 头带
    ctx.strokeStyle = f.hero.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-11, -21); ctx.lineTo(11, -21); ctx.stroke();
  } else if (hid === 'gunner') {
    // 钢盔
    ctx.fillStyle = '#8f8a76';
    ctx.beginPath(); ctx.arc(0, -18, 11.4, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-11.4, -18, 22.8, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(-3, -23, 3, 0, 6.28); ctx.fill();
    // 护目
    ctx.fillStyle = 'rgba(70,64,54,0.85)';
    roundRect(-9, -14.5, 18, 4.4, 2); ctx.fill();
  } else {
    // 赤面刀客：红头巾 + 面具
    ctx.fillStyle = '#b8433a';
    ctx.beginPath(); ctx.arc(0, -18, 11.2, Math.PI * 1.0, Math.PI * 2.0); ctx.fill();
    ctx.fillRect(-11, -19, 22, 3.2);
    ctx.strokeStyle = '#b8433a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-11, -20); ctx.quadraticCurveTo(-20, -16, -17, -8); ctx.stroke();
    ctx.fillStyle = 'rgba(250,240,230,0.92)';
    ctx.fillRect(-8, -14, 16, 5);
    ctx.fillStyle = '#8d2f28';
    ctx.fillRect(-5.5, -12.6, 3, 2.2);
    ctx.fillRect(2.5, -12.6, 3, 2.2);
  }

  // 眼睛（除忍者被面罩/护目遮住的，画在装饰上面更醒目）
  const ex = Math.cos(f.aim) * 2.4, ey = Math.sin(f.aim) * 1.6;
  if (hid !== 'ninja' && hid !== 'laser' && hid !== 'blade') {
    ctx.fillStyle = '#2c2620';
    ctx.beginPath(); ctx.arc(-3.6 + ex, -15 + ey, 1.4, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.arc(3.6 + ex, -15 + ey, 1.4, 0, 6.28); ctx.fill();
  }
  }

  ctx.restore();

  // 名字：加一层胶囊底，抬到头顶上方，不再贴着脑袋
  ctx.font = '700 12px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const nmTxt = f.name;
  const nmW = ctx.measureText(nmTxt).width;
  const nmY = f.y - 98;
  ctx.fillStyle = f.isPlayer ? 'rgba(206,86,50,0.92)' : 'rgba(50,42,34,0.74)';
  roundRect(f.x - nmW / 2 - 7, nmY - 13, nmW + 14, 17.5, 8.75); ctx.fill();
  ctx.fillStyle = '#fff6e8';
  ctx.fillText(nmTxt, f.x, nmY);

  // 血条
  const w = 46, h = 5.5;
  const bx = f.x - w / 2, by = f.y - 90;
  ctx.fillStyle = 'rgba(60,50,40,0.2)';
  roundRect(bx, by, w, h, 3); ctx.fill();
  const ratio = clamp(f.hp / f.maxHp, 0, 1);
  const chip = clamp((f.chipHp === undefined ? f.hp : f.chipHp) / f.maxHp, 0, 1);
  if (chip > ratio + 0.001) {
    ctx.fillStyle = 'rgba(255,240,214,0.85)';
    roundRect(bx, by, w * chip, h, 3); ctx.fill();
  }
  ctx.fillStyle = f.isPlayer ? '#4fbd81' : '#e0655a';
  roundRect(bx, by, w * ratio, h, 3); ctx.fill();
  // 分段刻度
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  const hearts = Math.max(1, Math.round(f.maxHp / 20));
  for (let i = 1; i < hearts; i++) ctx.fillRect(bx + (w / hearts) * i - 0.5, by, 1, h);
  // 玩家头顶血条中间标生命数值
  if (f.isPlayer) {
    const hpTxt = Math.ceil(Math.max(0, f.hp)) + '/' + Math.round(f.maxHp);
    ctx.save();
    ctx.font = '700 9px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(58,38,22,0.62)';
    ctx.strokeText(hpTxt, f.x, by + h / 2 + 0.5);
    ctx.fillStyle = '#fff'; ctx.fillText(hpTxt, f.x, by + h / 2 + 0.5);
    ctx.restore();
  }

  if (f.shield > 0) {
    ctx.strokeStyle = 'rgba(120,196,242,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 16, 32, 13, 0, 0, 6.28); ctx.stroke();
  }
}

let VIG = null, vigW = 0, vigH = 0;
function drawFloats() {
  if (!G.floats.length) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of G.floats) {
    const p = 1 - f.t / f.max;
    const a = f.t > f.max * 0.65 ? 0.35 + 0.65 * ((f.max - f.t) / (f.max * 0.35)) : Math.min(1, f.t / (f.max * 0.5));
    ctx.globalAlpha = clamp(a, 0, 1);
    const sc = 1 + 0.42 * Math.min(1, p * 3.2);
    const big = 1 + Math.min(0.75, (f.amt || 0) / 70);
    const size = Math.round((f.crit ? 26 : 20) * sc * big);
    ctx.font = '900 ' + size + 'px "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(58,38,22,0.55)';
    ctx.strokeText(f.txt, f.x, f.y);
    ctx.fillStyle = f.crit ? '#ffd34d' : '#fff8ea';
    ctx.fillText(f.txt, f.x, f.y);
  }
  ctx.restore();
}

function drawCombo() {
  if (G.comboT <= 0 || G.combo < 2) return;
  const p = 1 - Math.max(0, G.comboT - 2.4) / 0.8;
  const sc = 1 + 0.25 * Math.max(0, 1 - p * 3);
  const NAME = ['', '', '双杀', '三杀', '四杀', '五杀', '超凡'];
  const txt = G.combo >= 6 ? '超凡' : (NAME[G.combo] || (G.combo + ' 连'));
  const alpha = clamp(G.comboT / 0.6, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = VW / 2, cy = VH * 0.30;
  ctx.font = '900 ' + Math.round(46 * sc) + 'px "Microsoft YaHei", sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(90,40,20,0.55)';
  ctx.strokeText(txt, cx, cy);
  const grd = ctx.createLinearGradient(0, cy - 30, 0, cy + 30);
  grd.addColorStop(0, '#ffe9a8');
  grd.addColorStop(1, '#e8694f');
  ctx.fillStyle = grd;
  ctx.fillText(txt, cx, cy);
  if (G.combo >= 3) {
    ctx.font = '700 14px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(255,246,228,0.9)';
    ctx.fillText('连杀 ' + G.combo, cx, cy + 40);
  }
  ctx.restore();
}

// 玩家周围一圈暖光：画面中心亮、边缘暗，视线自然被拉到角色身上
let VL = null, vlW = 0;
function drawVisionLight() {
  if (LOWQ) return;
  const p = G.player;
  if (!p || !p.alive) return;
  const R = 300;
  if (!VL) {
    const cc = document.createElement('canvas');
    cc.width = cc.height = 256;
    const g2 = cc.getContext('2d');
    const rg = g2.createRadialGradient(128, 128, 6, 128, 128, 128);
    rg.addColorStop(0, 'rgba(255,214,158,0.55)');
    rg.addColorStop(0.42, 'rgba(255,186,120,0.22)');
    rg.addColorStop(1, 'rgba(255,170,100,0)');
    g2.fillStyle = rg;
    g2.fillRect(0, 0, 256, 256);
    VL = cc;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.30;
  ctx.drawImage(VL, p.x - R, p.y - R * 0.86, R * 2, R * 1.72);
  ctx.restore();
}

function drawVignette() {
  if (!VIG || vigW !== VW || vigH !== VH) {
    const s = 0.3;
    const w = Math.max(4, Math.round(VW * s)), h = Math.max(4, Math.round(VH * s));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(w / 2, h / 2, h * 0.34, w / 2, h / 2, h * 1.02);
    rg.addColorStop(0, 'rgba(16,11,7,0)');
    rg.addColorStop(0.62, 'rgba(16,11,7,0.20)');
    rg.addColorStop(1, 'rgba(12,8,5,0.62)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
    // 上下轻微压暗，收出一点电影画幅感
    const lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, 'rgba(10,7,4,0.34)');
    lg.addColorStop(0.22, 'rgba(10,7,4,0)');
    lg.addColorStop(0.80, 'rgba(10,7,4,0)');
    lg.addColorStop(1, 'rgba(10,7,4,0.30)');
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    VIG = c; vigW = VW; vigH = VH;
  }
  ctx.drawImage(VIG, 0, 0, VW, VH);
}

// HUD 在小窗口里会被一起缩小，字会糊。这里按缩放比反向补偿，
// 让 800×450、手机横屏这类小画面上的血条、排名、提示仍然看得清。
function hudK() {
  if (!viewScale || viewScale >= 0.92) return 1;
  return clamp(1 / viewScale, 1, 1.55);
}

let _rankCache = [], _rankFrame = -99;
function rankBoard() {
  // 排名不需要每帧重排：8 帧一次，省掉每帧一次 slice+sort 的分配
  if (frameNo - _rankFrame >= 8 || _rankCache.length !== G.fighters.length) {
    _rankFrame = frameNo;
    _rankCache = G.fighters.slice().sort((a, b) => b.score - a.score || b.kills - a.kills);
  }
  return _rankCache;
}

// HUD 面板预烘焙：三段阴影 + 圆角底只画一次，之后每帧只 drawImage
const _panelCache = new Map();
const PANEL_SS = 2;
function drawPanelCached(key, x, y, w, h, r, fill, stroke, shadowColor, blur, dy, topStrip) {
  let c = _panelCache.get(key);
  if (!c) {
    const PAD = Math.ceil(blur + Math.abs(dy) + 10);
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((w + PAD * 2) * PANEL_SS);
    cv.height = Math.ceil((h + PAD * 2) * PANEL_SS);
    const g = cv.getContext('2d');
    g.scale(PANEL_SS, PANEL_SS);
    g.save();
    g.shadowColor = shadowColor; g.shadowBlur = blur; g.shadowOffsetY = dy;
    g.fillStyle = fill;
    rrPath(g, PAD, PAD, w, h, r); g.fill();
    g.restore();
    if (topStrip) {
      g.save();
      rrPath(g, PAD + 1, PAD + 1, w - 2, h - 2, Math.max(1, r - 1)); g.clip();
      g.fillStyle = 'rgba(240,178,90,0.16)';
      g.fillRect(PAD, PAD, w, 16);
      g.restore();
    }
    g.strokeStyle = stroke; g.lineWidth = 1.2;
    rrPath(g, PAD, PAD, w, h, r); g.stroke();
    c = { cv: cv, pad: PAD };
    _panelCache.set(key, c);
  }
  ctx.drawImage(c.cv, x - c.pad, y - c.pad, w + c.pad * 2, h + c.pad * 2);
}

let _hpGrads = null;
function hpGrad(which) {
  if (!_hpGrads) _hpGrads = [null, null, null];
  if (_hpGrads[which]) return _hpGrads[which];
  const bx = 14 + 76, y0 = 13 + 27, y1 = y0 + 13;
  const g = ctx.createLinearGradient(bx, y0, bx, y1);
  if (which === 0) { g.addColorStop(0, '#6fdca0'); g.addColorStop(1, '#2f9c62'); }
  else if (which === 1) { g.addColorStop(0, '#f6c46a'); g.addColorStop(1, '#dd8a2c'); }
  else { g.addColorStop(0, '#f4876e'); g.addColorStop(1, '#c53826'); }
  _hpGrads[which] = g;
  return g;
}

// 视野外的敌人：贴边三角提示，避免"人从背后冒出"的无力感
function drawOffscreen() {
  if (G.state !== 'play' || !G.player || !G.player.alive) return;
  const m = 26;
  const z = VIEW_ZOOM;
  for (const f of G.fighters) {
    if (f === G.player || !f.alive) continue;
    const sx = (f.x - Math.round(G.cam.x)) * z;
    const sy = (f.y - 40 - Math.round(G.cam.y)) * z;
    if (sx > m && sx < VW - m && sy > m && sy < VH - m) continue;
    const cx = VW / 2, cy = VH / 2;
    const ang = Math.atan2(sy - cy, sx - cx);
    const ex = clamp(cx + Math.cos(ang) * (VW / 2 - m), m, VW - m);
    const ey = clamp(cy + Math.sin(ang) * (VH / 2 - m), m, VH - m);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = f.hero.color || '#e0655a';
    ctx.beginPath();
    ctx.moveTo(9, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// ---------- 新手引导：局内分步教学 ----------
const COACH_STEPS_TOUCH = [
  { t: '① 先跑起来', d: '左手拖住左下角摇杆，黑衣忍者就会跟着你走。' },
  { t: '② 靠近就会自动打', d: '走进射程后自动瞄准、自动开火；想手动就按住右下角攻击键。' },
  { t: '③ 翻滚能保命', d: '点翻滚键朝移动方向闪一段，翻滚那一下不会被打中。' },
  { t: '④ 技能是翻盘手段', d: '点技能键放大招，冷却结束就能再用一次。' },
  { t: '⑤ 打倒升级选卡', d: '对手倒下会掉经验，踩上去升级，弹三张卡挑一张强化。' },
];
const COACH_STEPS_DESK = [
  { t: '① 先跑起来', d: 'WASD 或方向键走动，黑衣忍者就会跟着你走。' },
  { t: '② 靠近就会自动打', d: '走进射程后自动瞄准、自动开火；想手动就按住鼠标左键。' },
  { t: '③ 翻滚能保命', d: '按空格朝移动方向闪一段，翻滚那一下不会被打中。' },
  { t: '④ 技能是翻盘手段', d: '按 E 或鼠标右键放大招，冷却结束就能再用一次。' },
  { t: '⑤ 打倒升级选卡', d: '对手倒下会掉经验，踩上去升级，弹三张卡挑一张强化。' },
];
const COACH_STEPS = IS_TOUCH ? COACH_STEPS_TOUCH : COACH_STEPS_DESK;

function updateCoach(dt) {
  const c = G.coach, p = G.player;
  if (!c || c.done || !p || !p.alive) return;
  c.t += dt;
  if (c.i === 0) {
    if (Math.hypot(G.joy.x || 0, G.joy.y || 0) > 0.28
      || Math.hypot(p.vx || 0, p.vy || 0) > 24) c.moveT += dt;
    if (c.moveT >= 1.0) c.i++;
  } else if (c.i === 1) {
    if (c.shots >= 6) c.i++;
  } else if (c.i === 2) {
    if (c.rolled) c.i++;
  } else if (c.i === 3) {
    if (c.skilled) c.i++;
  } else if (c.i === 4) {
    if (c.t >= 7) c.i++;
  }
  if (c.i > 0) c.t = 0;
  if (c.i >= COACH_STEPS.length) {
    c.done = true;
    G.killFeed.push({ text: '教学结束 · 去真打一局', t: 3.2, w: 0 });
    if (c.pendingCard > 0) { c.pendingCard = 0; openCardChoice(); }
  }
}

function drawCoach() {
  const c = G.coach;
  if (!c || c.done || c.i >= COACH_STEPS.length) return;
  if (G.state !== 'play' || G.choosing || G.startCountdown > 0) return;
  const st = COACH_STEPS[c.i];
  const k = hudK();
  const HW = VW / k, HH = VH / k;
  ctx.save();
  if (k > 1.005) ctx.scale(k, k);
  const w = Math.min(600, HW * 0.74), h = 94;
  const x = (HW - w) / 2, y = HH * 0.135;
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = 'rgba(20,14,10,0.90)';
  roundRect(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,90,0.55)'; ctx.lineWidth = 1.6;
  roundRect(x, y, w, h, 16); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ff8a3d';
  roundRect(x + 10, y + 15, 4, h - 30, 2); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd7a4';
  ctx.font = '700 17px "Microsoft YaHei", sans-serif';
  ctx.fillText(st.t, x + 26, y + 35);
  ctx.fillStyle = 'rgba(250,240,226,0.86)';
  ctx.font = '13px "Microsoft YaHei", sans-serif';
  ctx.fillText(st.d, x + 26, y + 62);
  ctx.fillStyle = 'rgba(255,225,190,0.45)';
  ctx.font = '11px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText((c.i + 1) + ' / ' + COACH_STEPS.length, x + w - 20, y + h - 14);
  for (let i = 0; i < COACH_STEPS.length; i++) {
    ctx.fillStyle = i <= c.i ? '#ff9a4d' : 'rgba(255,225,190,0.22)';
    ctx.beginPath();
    ctx.arc(x + w - 78 - (COACH_STEPS.length - 1 - i) * 13, y + h - 18, 3.2, 0, 6.28);
    ctx.fill();
  }
  ctx.restore();
}

function drawHUD() {
  const k = hudK();
  const HW = VW / k, HH = VH / k;
  ctx.save();
  if (k > 1.005) ctx.scale(k, k);
  const p = G.player;
  if (!p) { ctx.restore(); return; }

  // ============ 左上：角色面板 ============
  const PX = 14, PY = 13, PW = 272, PH = 92;   // v2.23：加高，技能行不再贴着血条
  drawPanelCached('card', PX, PY, PW, PH, 18, 'rgba(26,20,15,0.82)', 'rgba(255,206,142,0.26)', 'rgba(0,0,0,0.34)', 16, 5, true);

  // 头像：用高清局内帧的脸部裁出来
  const ax = PX + 40, ay = PY + 46;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, 26, 0, 6.2832); ctx.clip();
  ctx.fillStyle = '#2a2018'; ctx.fillRect(ax - 26, ay - 26, 52, 52);
  const hq0 = HIFRM[sprKey(p.hero)];
  if (hq0 && hq0.ready && hq0.f[0]) {
    const r0 = hq0.f[0];
    const iw0 = r0[2], ih0 = r0[3];
    const sh2 = ih0 * 0.60, sw2 = Math.min(iw0, sh2);
    ctx.drawImage(FR_IMG, r0[0] + (iw0 - sw2) / 2, r0[1], sw2, sh2, ax - 27, ay - 30, 54, 58);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,186,110,0.82)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(ax, ay, 26, 0, 6.2832); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,226,180,0.30)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ax, ay, 29.5, 0, 6.2832); ctx.stroke();
  // 等级徽章
  ctx.fillStyle = '#e2673f';
  ctx.beginPath(); ctx.arc(ax - 18, ay + 19, 11, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#fff7ea'; ctx.textAlign = 'center';
  ctx.font = '700 11px "Microsoft YaHei", sans-serif';
  ctx.fillText(String(p.level), ax - 18, ay + 23);

  // 名字 + 血条
  const bx = PX + 76, bw = 182;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffeed3';
  ctx.font = '700 14px "Microsoft YaHei", sans-serif';
  ctx.fillText(p.hero.name, bx, PY + 24);
  const hpR = clamp(p.hp / p.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(255,246,228,0.14)';
  roundRect(bx, PY + 29, bw, 13, 6.5); ctx.fill();
  ctx.fillStyle = hpGrad(hpR > 0.6 ? 0 : (hpR > 0.3 ? 1 : 2));
  roundRect(bx, PY + 29, Math.max(4, bw * hpR), 13, 6.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = '700 9.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(Math.ceil(Math.max(0, p.hp)) + ' / ' + Math.round(p.maxHp), bx + bw / 2, PY + 29 + 6.5);

  // 技能与冷却
  const cd = Math.max(0, p.skillCd || 0);
  ctx.textAlign = 'left';
  ctx.font = '600 12px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = cd > 0 ? 'rgba(255,232,200,0.55)' : '#ffb473';
  ctx.fillText('E · ' + p.hero.skillName + (cd > 0 ? '  ' + cd.toFixed(1) + 's' : '  就绪'), bx, PY + 60);
  const cw = bw, cdR = cd > 0 ? (1 - cd / Math.max(0.01, p.hero.skillCd)) : 1;
  ctx.fillStyle = 'rgba(255,246,228,0.12)';
  roundRect(bx, PY + 65, cw, 5, 2.5); ctx.fill();
  ctx.fillStyle = cd > 0 ? 'rgba(255,236,208,0.42)' : '#ffa04f';
  roundRect(bx, PY + 65, Math.max(2, cw * cdR), 5, 2.5); ctx.fill();

  // 体力
  ctx.fillStyle = 'rgba(255,246,228,0.12)';
  roundRect(bx, PY + 77, cw, 4, 2); ctx.fill();
  ctx.fillStyle = '#5cc9e0';
  roundRect(bx, PY + 77, Math.max(2, cw * clamp(p.stamina / p.staminaMax, 0, 1)), 4, 2); ctx.fill();

  // 本局特性：卡片下方一排小胶囊（宽度到卡片右缘为止，放不下的折成 +N）
  if (p.taken && p.taken.length) {
    let tx = PX;
    let shown = 0;
    ctx.font = '10.5px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    const maxN = Math.min(5, p.taken.length);
    const right = PX + PW;
    for (let i = 0; i < maxN; i++) {
      const full = String(p.taken[i]);
      const nm = full.length > 4 ? full.slice(0, 4) : full;
      const tw = ctx.measureText(nm).width + 16;
      if (tx + tw > right) break;
      ctx.fillStyle = 'rgba(26,20,15,0.78)';
      roundRect(tx, PY + PH + 6, tw, 19, 9.5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,206,142,0.28)'; ctx.lineWidth = 1;
      roundRect(tx, PY + PH + 6, tw, 19, 9.5); ctx.stroke();
      ctx.fillStyle = '#f0d5a8';
      ctx.fillText(nm, tx + 8, PY + PH + 19);
      tx += tw + 5;
      shown++;
    }
    if (shown < maxN) {
      const rest = '+' + (maxN - shown);
      const rw = ctx.measureText(rest).width + 14;
      if (tx + rw > right) tx = right - rw;
      ctx.fillStyle = 'rgba(26,20,15,0.72)';
      roundRect(tx, PY + PH + 6, rw, 19, 9.5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,206,142,0.22)'; ctx.lineWidth = 1;
      roundRect(tx, PY + PH + 6, rw, 19, 9.5); ctx.stroke();
      ctx.fillStyle = 'rgba(240,213,168,0.72)';
      ctx.fillText(rest, tx + 7, PY + PH + 19);
    }
  }

  // ============ 顶部中央：计时胶囊 ============
  const cdW = 152, cdH = 48, cdx = HW / 2 - cdW / 2, cdy = 11;
  drawPanelCached('timer', cdx, cdy, cdW, cdH, 24, 'rgba(48,38,30,0.80)', 'rgba(255,236,206,0.22)', 'rgba(50,36,24,0.26)', 14, 4, false);
  const mm = Math.floor(Math.max(0, G.timeLeft) / 60), ss = Math.floor(Math.max(0, G.timeLeft) % 60);
  ctx.textAlign = 'center';
  ctx.fillStyle = G.timeLeft < 20 ? '#ffb08a' : '#fff4df';
  ctx.font = '800 23px "Microsoft YaHei", sans-serif';
  ctx.fillText(mm + ':' + (ss < 10 ? '0' + ss : ss), HW / 2, cdy + 27);
  ctx.fillStyle = 'rgba(255,232,200,0.68)';
  ctx.font = '11px "Microsoft YaHei", sans-serif';
  ctx.fillText(MODES[curMode].team ? ('蓝塔 ' + towerCount(0) + ' : 红塔 ' + towerCount(1)) : MODES[curMode].name, HW / 2, cdy + 40);

  // ============ 右上：半透明排名（在暂停键下方） ============
  const rank = rankBoard();
  const boxW = 202, rowH = 22.6;
  const boxH = 44 + Math.max(0, rank.length - 1) * rowH + 22;
  const boxX = HW - boxW - 14, boxY = 124;
  drawPanelCached('rank' + Math.round(boxH), boxX, boxY, boxW, boxH, 15, 'rgba(22,17,13,0.74)', 'rgba(255,214,158,0.22)', 'rgba(0,0,0,0.30)', 12, 3, false);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,238,210,0.62)';
  ctx.font = '11px "Microsoft YaHei", sans-serif';
  ctx.fillText(modeTeam() ? ('3v3 · ' + rank.length + ' 人 · 蓝队为圆点左列') : ('本局排名 · ' + rank.length + ' 人 · 按得分'), boxX + 12, boxY + 21);
  for (let i = 0; i < rank.length; i++) {
    const f = rank[i];
    const yy = boxY + 40 + i * rowH;
    if (f.isPlayer) {
      ctx.fillStyle = 'rgba(226,103,63,0.30)';
      roundRect(boxX + 6, yy - 14.5, boxW - 12, 21, 7); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = f.isPlayer ? '#ffd9c0' : 'rgba(255,246,232,0.86)';
    ctx.font = (f.isPlayer ? '700 ' : '') + '11.5px "Microsoft YaHei", sans-serif';
    let nx = boxX + 13;
    if (modeTeam()) {
      ctx.fillStyle = f.team ? '#ff8f70' : '#7cc0f0';
      ctx.beginPath(); ctx.arc(boxX + 17, yy - 3.5, 3, 0, 6.28); ctx.fill();
      nx += 10;
      ctx.fillStyle = f.isPlayer ? '#ffd9c0' : 'rgba(255,246,232,0.86)';
    }
    ctx.fillText((i + 1) + '  ' + f.name, nx, yy + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = f.isPlayer ? '#ffcdb0' : 'rgba(255,240,218,0.62)';
    ctx.fillText(f.kills + ' 杀 · ' + f.score, boxX + boxW - 13, yy + 1);
  }

  // ============ 顶部形势条：领先 / 落后，一眼看出来 ============
  {
    const me = rank.find(function (f) { return f.isPlayer; });
    let txt = '', tone = 'rgba(255,238,210,0.72)', dot = 'rgba(255,214,158,0.85)';
    if (me) {
      const top = rank[0];
      if (me === top) {
        const gap = rank.length > 1 ? (me.score - rank[1].score) : 0;
        txt = gap > 0 ? ('领跑 · 领先 ' + gap + ' 分') : '领跑';
        tone = '#ffd9a8'; dot = '#ffb15c';
      } else {
        const gap = Math.max(0, top.score - me.score);
        txt = '落后 ' + gap + ' 分 · 第 ' + (rank.indexOf(me) + 1);
        tone = 'rgba(255,220,214,0.9)'; dot = '#ff8a72';
      }
    }
    if (txt) {
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      const tw2 = ctx.measureText(txt).width + 30;
      const sy2 = cdy + cdH + 7;
      ctx.fillStyle = 'rgba(20,15,11,0.62)';
      roundRect(HW / 2 - tw2 / 2, sy2, tw2, 20, 10); ctx.fill();
      ctx.fillStyle = dot;
      ctx.beginPath(); ctx.arc(HW / 2 - tw2 / 2 + 12, sy2 + 10, 3, 0, 6.28); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = tone;
      ctx.fillText(txt, HW / 2 - tw2 / 2 + 20, sy2 + 14);
      ctx.textAlign = 'center';
    }
  }

  // ============ 击杀播报 ============
  ctx.textAlign = 'left';
  for (let i = 0; i < G.killFeed.length; i++) {
    const k2 = G.killFeed[i];
    const a = Math.min(1, k2.t);
    if (!k2.w) { ctx.font = '11.5px "Microsoft YaHei", sans-serif'; k2.w = ctx.measureText(k2.text).width; }
    const slide = (1 - Math.min(1, a * 1.6)) * 18;
    const yy = PY + PH + 34 + i * 24;
    ctx.globalAlpha = a;
    ctx.save();
    ctx.translate(-slide, 0);
    ctx.fillStyle = 'rgba(20,15,11,0.80)';
    roundRect(PX, yy, k2.w + 30, 21, 10); ctx.fill();
    ctx.fillStyle = k2.mine ? '#ff9a5a' : 'rgba(255,206,142,0.85)';
    roundRect(PX + 6, yy + 5, 3, 11, 1.5); ctx.fill();
    ctx.fillStyle = k2.mine ? '#ffe2c2' : 'rgba(255,242,224,0.9)';
    ctx.font = '11.5px "Microsoft YaHei", sans-serif';
    ctx.fillText(k2.text, PX + 15, yy + 15);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // 手动瞄准时画个准星：鼠标指哪儿，箭就往哪儿飞
  if (!IS_TOUCH && !G.autoAim && G.state === 'play' && !G.choosing
      && G.player && G.player.alive && G.mouse.x > 0 && G.mouse.y > 0) {
    const mx = G.mouse.x, my = G.mouse.y;
    if (isFinite(mx) && isFinite(my)) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.strokeStyle = 'rgba(255,214,150,0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.moveTo(mx - 16, my); ctx.lineTo(mx - 6, my);
      ctx.moveTo(mx + 6, my); ctx.lineTo(mx + 16, my);
      ctx.moveTo(mx, my - 16); ctx.lineTo(mx, my - 6);
      ctx.moveTo(mx, my + 6); ctx.lineTo(mx, my + 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,214,150,0.95)';
      ctx.arc(mx, my, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ============ 底部操作提示：开局 8 秒后淡出 ============
  const hintFade = clamp((G.timeLeft - (G.matchTime - 8)) / 2, 0, 1);
  if (hintFade > 0.02) {
    ctx.textAlign = 'center';
    const hintTxt = IS_TOUCH
      ? '左下摇杆移动 · 右下按住攻击 · 翻滚 / 技能 · 右上暂停'
      : 'WASD 移动 · 鼠标瞄准 · 按住左键开火 · 空格翻滚 · E 技能';
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    const hintW = ctx.measureText(hintTxt).width;
    ctx.globalAlpha = hintFade * 0.8;
    ctx.fillStyle = 'rgba(20,15,11,0.70)';
    roundRect(HW / 2 - hintW / 2 - 14, HH - 30, hintW + 28, 22, 11); ctx.fill();
    ctx.globalAlpha = hintFade * 0.94;
    ctx.fillStyle = '#ffe9cf';
    ctx.fillText(hintTxt, HW / 2, HH - 15);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 准星属于世界层，不跟随 HUD 缩放
  if (G.state === 'play' && !G.choosing) {
    const p2 = G.player;
    const pt = (p2 && G.autoAim) ? autoAimPoint(p2) : null;
    if (pt) {
      let sx = (pt.target.x - G.cam.x) * VIEW_ZOOM, sy = (pt.target.y - G.cam.y - 6) * VIEW_ZOOM;
      const m = 34;
      const off = (sx < m || sx > VW - m || sy < m || sy > VH - m);
      sx = Math.min(VW - m, Math.max(m, sx));
      sy = Math.min(VH - m, Math.max(m, sy));
      ctx.save();
      ctx.strokeStyle = off ? 'rgba(226,103,63,0.42)' : 'rgba(226,103,63,0.92)';
      ctx.lineWidth = off ? 2 : 2.4;
      ctx.beginPath(); ctx.arc(sx, sy, off ? 15 : 22, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = 'rgba(226,103,63,0.9)';
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }
}

function drawCountdown() {
  const n = Math.ceil(G.startCountdown);
  const cy = VH * 0.40;
  ctx.save();
  // 只做很轻的压暗，别把战场糊成一片灰
  ctx.fillStyle = 'rgba(30,20,12,0.07)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '16px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,246,228,0.90)';
  ctx.fillText(MODES[curMode].desc, VW / 2, cy - VH * 0.115);
  const num = n > 0 ? String(n) : '开始';
  ctx.font = '900 ' + Math.round(VH * 0.085) + 'px "Microsoft YaHei", sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(58,32,16,0.5)';
  ctx.strokeText(num, VW / 2, cy);
  const grd = ctx.createLinearGradient(0, cy - 30, 0, cy + 30);
  grd.addColorStop(0, '#fff7e2');
  grd.addColorStop(1, '#ffbf6a');
  ctx.fillStyle = grd;
  ctx.fillText(num, VW / 2, cy);
  ctx.restore();
}

function drawMenuBg() {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#fbf6ec');
  g.addColorStop(1, '#f2e8d8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
}

function roundRect(x, y, w, h, r) {
  if (w < 0) w = 0;
  if (h < 0) h = 0;
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- 流程 ----------
function startMatch(heroId) {
  var _mq = (/[?&]m=([a-z]+)/.exec(location.search) || [])[1];
  if (_mq && MODES[_mq]) curMode = _mq;
  // v2.23 二局修复：把上一局留下的覆盖层全部收干净。
  // 上一局如果在“升级选卡”里结束，卡牌层还是 display:flex，而 endMatch 又不会关它，
  // 新一局就会被一层透明卡牌盖住——画面在动、点哪儿都没反应，也就是“第二把玩不了”。
  ['cardLayer', 'pause', 'over', 'menu'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  var _wr = document.getElementById('wrap');
  if (_wr) _wr.classList.remove('paused');
  G.choosing = false;
  G.cardOptions = [];
  G.hitStop = 0; G.slowT = 0; G.trauma = 0; G.zoomP = 0; G.shake = 0;
  G.tutTier = -1;
  G.camLockT = 0;
  G.minions.length = 0;
  G.waveT = 6;
  // 上一局的子弹、特效、飘字、红闪不清掉会带进新局，看起来像 bug
  G.bullets.length = 0;
  G.fx.length = 0;
  G.floats.length = 0;
  G.killFeed = [];
  G.hurtFlash = 0; G.shake = 0;
  G.combo = 0; G.comboT = 0; G.comboBest = 0;
  G.overT = 0;
  G.fireDown = false; G.joy.x = 0; G.joy.y = 0; G.rollReq = false;
  accT = 0;
  warmSprites();
  buildObstacles();
  buildTowers();
  spawnFighters(heroId);
  G.state = 'play';
  G.matchTime = MODES[curMode].time;
  G.timeLeft = G.matchTime;
  G.startCountdown = 3.2;
  G.graceT = 2.2;
  // 新手引导局：开局挂上分步教学状态
  G.coach = (curMode === 'tutorial') ? { i: 0, t: 0, moveT: 0, shots: 0, rolled: false, skilled: false, done: false } : null;
  G.choosing = false;
  G.killFeed = [];
  const _vw = VW / VIEW_ZOOM, _vh = VH / VIEW_ZOOM;
  G.cam.x = clamp(G.player.x - _vw / 2, 0, Math.max(0, WORLD_W - _vw));
  G.cam.y = clamp(G.player.y - _vh / 2, 0, Math.max(0, WORLD_H - _vh));
  document.getElementById('menu').style.display = 'none';
  document.getElementById('over').style.display = 'none';
}

function togglePause() {
  if (G.state === 'play') {
    G.state = 'pause';
    G.fireDown = false; G.joy.x = 0; G.joy.y = 0; G.rollReq = false;
    // 选卡时也能暂停：先收起选卡层，回来再放出来
    if (G.choosing) document.getElementById('cardLayer').style.display = 'none';
    document.getElementById('pause').style.display = 'flex';
    document.getElementById('wrap').classList.add('paused');
  } else if (G.state === 'pause') {
    G.state = 'play';
    document.getElementById('pause').style.display = 'none';
    document.getElementById('wrap').classList.remove('paused');
    if (G.choosing) document.getElementById('cardLayer').style.display = 'flex';
  }
}

function endMatch() {
  G.state = 'over';
  // v2.23：结算时把选卡层一起收掉，否则它会一直盖在结算面板和下一局上面
  G.choosing = false;
  const _cl = document.getElementById('cardLayer');
  if (_cl) _cl.style.display = 'none';
  // 结算后世界层还定格在背景里，残留的飘字、子弹会从面板下面漏出来，看着像 bug
  G.bullets.length = 0;
  G.fx.length = 0;
  G.floats.length = 0;
  G.hurtFlash = 0;
  G.combo = 0;
  // 推塔局按队伍判胜负：先看谁拆得多，塔数相同再比总击杀
  const isTeam = !!(MODES[curMode] && MODES[curMode].team);
  let winTeam = -1;
  if (isTeam) {
    const tb = towerCount(0), tr = towerCount(1);
    if (tb !== tr) winTeam = tb > tr ? 0 : 1;
    else {
      let kb = 0, kr = 0;
      for (const f of G.fighters) { if (f.team === 0) kb += f.kills; else kr += f.kills; }
      winTeam = kb >= kr ? 0 : 1;
    }
  }
  const rank = G.fighters.slice().sort((a, b) => {
    if (isTeam && a.team !== b.team) {
      const wa = a.team === winTeam ? 0 : 1, wb = b.team === winTeam ? 0 : 1;
      if (wa !== wb) return wa - wb;
      return a.team - b.team;
    }
    return b.score - a.score || b.kills - a.kills;
  });
  const me = rank.indexOf(G.player) + 1;

  // 金币与经验：每局都给，名次越高越多
  const coinGain = 20 + G.player.kills * 14 + Math.max(0, 6 - me) * 6;
  const expGain = 18 + G.player.kills * 6;
  PROFILE.coins += coinGain;
  PROFILE.games += 1;
  addProfileExp(expGain);

  // 段位结算：第 1 加两分，第 2 不变，第 3 名及以后扣一分；扣到底就掉段
  let delta = 0, upTier = false, downTier = false, floorHit = false;
  const rankOn = !!MODES[curMode].rank;
  if (rankOn) {
    if (me === 1) { RANK.pts += 2; delta = 1; }
    else if (me >= 3) {
      if (RANK.pts > 0) { RANK.pts -= 1; delta = -1; }
      else if (RANK.tier > 0) {
        RANK.tier -= 1; RANK.pts = Math.max(0, RANKS[RANK.tier].need - 1);
        delta = -1; downTier = true;
      } else { floorHit = true; }
    }
    while (RANK.tier < RANKS.length - 1 && RANK.pts >= RANKS[RANK.tier].need) {
      RANK.pts -= RANKS[RANK.tier].need;
      RANK.tier++;
      upTier = true;
    }
    saveRank(RANK);
  }

  const box = document.getElementById('over');
  box.style.display = 'flex';
  const myWin = isTeam && G.player.team === winTeam;
  document.getElementById('overTitle').textContent = isTeam
    ? ((winTeam === 0 ? '蓝队' : '红队') + '胜利 · ' + (myWin ? '你在胜方' : '你在败方'))
    : (me === 1 ? '第 1 名 · 胜' : '第 ' + me + ' 名');
  const rows = rank.map((f, i) => `<div class="row ${f.isPlayer ? 'me' : ''}">
      <span class="rk">${i + 1}</span>
      <span class="nm">${f.name}</span>
      <span class="lv">Lv${f.level}</span>
      <span class="kl">${f.kills} 杀</span>
      <span class="sc">${f.score} 分</span>
    </div>`).join('');
  document.getElementById('overList').innerHTML = rows;

  let rankMsg = '段位 ' + RANKS[RANK.tier].name + ' · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  if (!MODES[curMode].rank) rankMsg = '练习场 · 不计段位　+' + coinGain + ' 金币';
  if (upTier) rankMsg = '晋升 → ' + RANKS[RANK.tier].name;
  else if (downTier) rankMsg = '掉段 → ' + RANKS[RANK.tier].name;
  else if (delta > 0) rankMsg = '段位 +2 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (delta < 0) rankMsg = '段位 -1 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (floorHit) rankMsg = '已是最低段位 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;

  document.getElementById('overInfo').textContent = isTeam
    ? `蓝塔 ${towerCount(0)} : ${towerCount(1)} 红塔　本局 ${G.player.kills} 杀 · 得分 ${G.player.score}　+${coinGain} 金币`
    : `本局 ${G.player.kills} 杀 · 得分 ${G.player.score} · 等级 ${G.player.level}　+${coinGain} 金币`;
  const rl = document.getElementById('rankResult');
  if (rl) { rl.textContent = rankMsg; rl.style.color = RANKS[RANK.tier].color; }
  updateRankBadge();
  renderAccount();
}

function updateRankBadge() {
  const el = document.getElementById('rankBadge');
  if (!el) return;
  el.textContent = rankText();
  el.style.color = RANKS[RANK.tier].color;
  el.style.borderColor = RANKS[RANK.tier].color + '55';
}

// ---------- 主循环 ----------
let last = performance.now();
let frameNo = 0;
let timerMode = false;
const STEP = 1 / 60;       // 逻辑固定步长
let accT = 0;              // 时间累加器
let ftSum = 0, ftN = 0;    // 帧时长采样
let slowStreak = 0, fastStreak = 0;
let pauseSkip = 0;
let dms = 0, ums = 0;

// 帧时长偏长就降一档渲染分辨率，稳了再慢慢升回来。手机型号千差万别，
// 固定一个分辨率必然两头不讨好，让它自己找平衡点。
function adaptResolution(ms) {
  ftSum += ms; ftN++;
  if (ftN < 34) return;
  const avg = ftSum / ftN;
  ftSum = 0; ftN = 0;
  if (avg > 22.0) {
    slowStreak++; fastStreak = 0;
    if (slowStreak >= 2 && RENDER_SCALE > 0.62) {
      RENDER_SCALE = Math.max(0.62, RENDER_SCALE * 0.88);
      applyCanvasSize();
      slowStreak = 0;
    }
  } else if (avg < 12.0) {
    fastStreak++; slowStreak = 0;
    if (fastStreak >= 3 && RENDER_SCALE < 1) {
      RENDER_SCALE = Math.min(1, RENDER_SCALE / 0.92);
      applyCanvasSize();
      fastStreak = 0;
    }
  } else { slowStreak = 0; fastStreak = 0; }
  // 掉到 0.8 以下就进低画质档：省下的填充率比少画几颗浮尘值钱得多
  LOWQ = RENDER_SCALE <= 0.8 || /[?&]safe=1/.test(location.search);
}

function loop(now) {
  let raw = (now - last) / 1000;
  last = now;
  if (!(raw > 0)) raw = 0.016;
  if (raw > 0.5) raw = 0.5;
  if (document.hidden) {            // 切到后台不跑逻辑也不重绘
    if (!timerMode) requestAnimationFrame(loop);
    return;
  }

  // 打击反馈的衰减按真实帧时间走，不受顿帧影响
  if (G.trauma > 0) G.trauma = Math.max(0, G.trauma - raw * 2.4);
  if (G.zoomP > 0) G.zoomP = Math.max(0, G.zoomP - raw * 0.55);
  G.motesT = (G.motesT || 0) + raw;

  // 逻辑走固定步长：120Hz 屏不会跑快、掉帧也不会一下跳很远，手感才一致
  if (G.state === 'play' && G.hitStop > 0) {
    // 顿帧：逻辑停住，画面继续画，命中才有“砸实”的手感
    G.hitStop = Math.max(0, G.hitStop - raw);
    accT = Math.min(accT, STEP);
  } else if (G.state === 'play') {
    const u0 = performance.now();
    let ts = 1;
    if (G.slowT > 0) { G.slowT = Math.max(0, G.slowT - raw); ts = 0.45; }  // 连杀慢镜
    accT += Math.min(raw * ts, 0.1);
    let steps = 0;
    while (accT >= STEP && steps < 5 && G.state === 'play') {
      try { update(STEP); } catch (e) { window.__updErr = e && e.message; }
      accT -= STEP;
      steps++;
    }
    if (steps >= 5) accT = 0;
    ums = performance.now() - u0;
  } else if (G.state !== 'pause') accT = 0;

  const inGame = (G.state === 'play' || G.state === 'pause');
  if (wrapCls !== inGame) {
    wrapCls = inGame;
    const wel = document.getElementById('wrap');
    if (wel) wel.classList.toggle('playing', inGame);
  }

  if (G.state === 'pause') {
    // 暂停时画面完全静止，没必要 60fps 重画，省电也省得手机发烫
    if ((pauseSkip++ & 3) === 0) { const d0 = performance.now(); draw(); dms = performance.now() - d0; }
  } else if (G.state === 'play' || G.state === 'over') {
    const d0 = performance.now();
    try { draw(); } catch (e) {
      window.__drawErr = (e && e.message) + ' @' + (e && e.stack ? e.stack.split('\n')[1] : '');
      var dz = document.getElementById('__dz'); if (!dz) { dz = document.createElement('div'); dz.id='__dz'; dz.style.cssText='position:fixed;left:6px;top:6px;z-index:99996;background:#7a1010;color:#fff;font:12px/1.5 monospace;padding:6px 8px;max-width:90vw;white-space:pre-wrap'; document.body.appendChild(dz); } dz.textContent = window.__drawErr;
    }
    dms = performance.now() - d0;
  } else { ctx.clearRect(0, 0, VW, VH); drawMenuBg(); }

  if (frameNo > 60) adaptResolution(raw * 1000);
  frameNo++;
  if (DEBUG && frameNo % 10 === 0) {
    const p = G.player;
    document.title = 'F' + frameNo + ' ' + G.state + ' hp' + (p ? Math.round(p.hp) : '-') +
      ' b' + G.bullets.length + ' rs' + RENDER_SCALE.toFixed(2) +
      ' d' + dms.toFixed(1) + ' u' + ums.toFixed(1);
  }
  if (!timerMode) requestAnimationFrame(loop);
}

// 某些环境（隐藏窗口 / 受限 WebView）会暂停 requestAnimationFrame，用定时器兜底
function startLoop() {
  requestAnimationFrame(loop);
  setTimeout(() => {
    if (frameNo > 0) return;
    timerMode = true;
    setInterval(() => { if (!document.hidden) loop(performance.now()); }, 16);
  }, 900);
}

// ---------- 菜单绑定 ----------
const TIPS_DESK = '<b>移动</b> WASD ／ 方向键　　<b>瞄准</b> 鼠标　　<b>射击</b> 按住左键<br>'
  + '<b>翻滚</b> 空格（耗体力，翻滚瞬间减伤）　　<b>技能</b> E 或 鼠标右键<br>'
  + '3 分钟内杀得最多的人赢。升级会抽三张强化卡，选一张带走。';
const TIPS_TOUCH = '<b>移动</b> 左下摇杆　　<b>攻击</b> 按住攻击键（自动瞄准）<br>'
  + '<b>翻滚</b> 翻滚键（耗体力，翻滚瞬间减伤）　　<b>技能</b> 技能键　　<b>暂停</b> 右上<br>'
  + '3 分钟内杀得最多的人赢。升级会抽三张强化卡，选一张带走。';

function applyControlUI() {
  const el = document.getElementById('touchUI');
  if (el) el.classList.toggle('show', IS_TOUCH);
  const tips = document.getElementById('tipsBox');
  if (tips) tips.innerHTML = IS_TOUCH ? TIPS_TOUCH : TIPS_DESK;
  const btn = document.getElementById('ctlBtn');
  if (btn) btn.textContent = '自动瞄准：' + (G.autoAim ? '开' : '关');
}

// ---------- 主菜单：立绘 + 详情 ----------
const HERO_ORDER = HEROES.map(h => h.id);
let pickedHero = HERO_ORDER[0];

function heroDots(n) {
  let s = '';
  for (let i = 0; i < 5; i++) s += '<i class="' + (i < n ? 'on' : '') + '"></i>';
  return s;
}

const HERO_ART = {};
function loadHeroArt() {
  for (const h of HEROES) {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      HERO_ART[h.id] = im;
      if (h.id === pickedHero) { try { drawHeroArt(h); renderAccount(); } catch (e) { } }
    };
    bootCount(im);
    im.src = 'art_' + h.id + '.webp';
  }
}

function drawHeroArt(h) {
  const cv = document.getElementById('heroArt');
  if (!cv) return;
  const cw = cv.clientWidth || 340, ch = cv.clientHeight || 400;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
    cv.width = Math.round(cw * dpr);
    cv.height = Math.round(ch * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, cw, ch);

  const hd = HERO_ART[h.id];
  if (hd && hd.complete && hd.naturalWidth) {
    const maxW = cw * 0.98, maxH = ch * 0.98;
    const s = Math.min(maxW / hd.naturalWidth, maxH / hd.naturalHeight);
    const w = hd.naturalWidth * s, hh = hd.naturalHeight * s;
    g.save();
    g.globalAlpha = 0.22;
    g.fillStyle = '#5b4326';
    g.beginPath();
    g.ellipse(cw / 2, ch * 0.965, w * 0.34, Math.max(5, ch * 0.024), 0, 0, 6.28);
    g.fill();
    g.restore();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(hd, (cw - w) / 2, ch * 0.96 - hh, w, hh);
    return;
  }

  if (!SPR.ready) return;
  const k = sprKey(h);
  const key = (SPR.walk[k] && SPR.walk[k][2]) || ('av_' + k);
  const box = ATLAS.frames[key];
  if (!box) return;
  let s = Math.min(cw * 0.94 / box[2], ch * 0.96 / box[3]);
  s = Math.min(s, 2.4);
  const w = box[2] * s, hh = box[3] * s;
  g.imageSmoothingEnabled = false;
  g.save();
  g.globalAlpha = 0.18;
  g.fillStyle = '#6b5a44';
  g.beginPath();
  g.ellipse(cw / 2, ch * 0.97, w * 0.30, Math.max(4, ch * 0.022), 0, 0, 6.28);
  g.fill();
  g.restore();
  g.drawImage(SPR_SHEET, box[0], box[1], box[2], box[3], (cw - w) / 2, Math.max(0, ch * 0.94 - hh), w, hh);
}

function renderHeroPanel() {
  const h = HEROES.find(x => x.id === pickedHero) || HEROES[0];
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('heroName', h.name);
  set('heroTag', h.tag || '初始');
  set('heroDesc', h.desc || '');
  set('heroSkillName', 'E · ' + (h.skillName || '技能') + '　冷却 ' + (h.skillCd || 0) + ' 秒');
  set('heroSkillDesc', h.passive || '');
  const hpN = Math.max(1, Math.min(5, h.hearts || 3));
  const spdN = h.spd >= 1.05 ? 5 : (h.spd >= 1.02 ? 4 : 3);
  const atkN = (h.weapon === 'shotgun' || h.weapon === 'grenade' || h.weapon === 'axe') ? 5 : 4;
  const b1 = document.getElementById('barAtk'); if (b1) b1.innerHTML = heroDots(atkN);
  const b2 = document.getElementById('barHp'); if (b2) b2.innerHTML = heroDots(hpN);
  const b3 = document.getElementById('barSpd'); if (b3) b3.innerHTML = heroDots(spdN);
  drawHeroArt(h);
}

function stepHero(d) {
  const i = HERO_ORDER.indexOf(pickedHero);
  pickedHero = HERO_ORDER[(i + d + HERO_ORDER.length) % HERO_ORDER.length];
  Sound.init();
  renderHeroPanel();
  renderAccount();
}

function boot() {
  bootWatch();
  fitCanvas();
  loadHeroArt();
  updateRankBadge();
  drawMenuBg();
  const heroBox = document.getElementById('heroPick');
  if (heroBox) {
    HEROES.forEach((h, i) => {
      const b = document.createElement('button');
      b.className = 'hero' + (i === 0 ? ' on' : '');
      b.dataset.id = h.id;
      const avUrl = avatarURL(h);
      b.innerHTML = (avUrl
        ? `<img class="av" src="${avUrl}" alt="">`
        : `<img class="av" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" style="background:${h.color}22">`)
        + `<span class="hn">${h.name}</span><span class="hw">${WEAPONS[h.weapon].name}</span>`;
      b.onclick = () => {
        document.querySelectorAll('.hero').forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        pickedHero = h.id;
        Sound.init();
      };
      heroBox.appendChild(b);
    });
  }
  const prevBtn = document.getElementById('heroPrev');
  if (prevBtn) prevBtn.onclick = () => stepHero(-1);
  const nextBtn = document.getElementById('heroNext');
  if (nextBtn) nextBtn.onclick = () => stepHero(1);
  renderHeroPanel();
  applyModeUI();
  // v2.23：六个模式一口气铺在侧栏里太挤，主推四个，娱乐与极速收进“更多玩法”
  const moreBtn = document.getElementById('moreModeBtn');
  const moreBox = document.getElementById('moreModes');
  function syncMoreModes() {
    if (!moreBtn || !moreBox) return;
    const inMore = (curMode === 'fun' || curMode === 'rush');
    if (inMore) {
      moreBox.style.display = 'grid';
      moreBtn.textContent = '收起更多玩法 ▴';
    } else if (moreBox.style.display !== 'none') {
      moreBox.style.display = 'none';
      moreBtn.textContent = '更多玩法（娱乐 / 极速）▾';
    }
  }
  if (moreBtn && moreBox) {
    moreBtn.onclick = function () {
      const open = moreBox.style.display === 'none';
      moreBox.style.display = open ? 'grid' : 'none';
      moreBtn.textContent = open ? '收起更多玩法 ▴' : '更多玩法（娱乐 / 极速）▾';
    };
    syncMoreModes();
  }
  document.querySelectorAll('.modeCard').forEach(el => {
    el.onclick = () => {
      curMode = el.dataset.m;
      try { localStorage.setItem(MODE_KEY, curMode); } catch (e) { /* 忽略 */ }
      applyModeUI();
      syncMoreModes();
      Sound.init();
    };
  });
  setTimeout(() => { try { renderHeroPanel(); renderAccount(); } catch (e) { } }, 700);
  setTimeout(() => { try { renderHeroPanel(); } catch (e) { } }, 1600);
  document.getElementById('startBtn').onclick = () => {
    Sound.init();
    startMatch(pickedHero);
  };
  document.getElementById('againBtn').onclick = () => {
    startMatch(pickedHero);
  };
  document.getElementById('homeBtn').onclick = () => {
    G.state = 'menu';
    document.getElementById('over').style.display = 'none';
    document.getElementById('menu').style.display = 'flex';
  };
  document.getElementById('resumeBtn').onclick = togglePause;
  document.getElementById('quitBtn').onclick = () => {
    G.state = 'menu';
    document.getElementById('pause').style.display = 'none';
    document.getElementById('menu').style.display = 'flex';
  };

  // 触屏 / 键鼠：自动判断 + 玩家可手动锁定
  applyControlUI();
  setupChangelog();
  setupAvatar();
  setupHowTo();
  applyAvatar();
  const ctlBtn = document.getElementById('ctlBtn');
  if (ctlBtn) {
    ctlBtn.onclick = () => {
      G.autoAim = !G.autoAim;
      try { localStorage.setItem('dh_autoaim', G.autoAim ? '1' : '0'); } catch (e) { /* 忽略 */ }
      applyControlUI();
    };
  }

// 怎么玩：新手第一次进来自动弹，之后点左下角「怎么玩」再看
function setupHowTo() {
  if (document.getElementById('howLayer')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const row = menu.querySelector('.miniRow');
  const btn = document.createElement('button');
  btn.id = 'howBtn';
  btn.className = 'mini';
  btn.textContent = '怎么玩';
  if (row) row.insertBefore(btn, row.firstChild);

  // v2.23：引导文案跟着操作方式走，电脑上不再教人按摇杆
  const items = IS_TOUCH ? [
    ['1', '左手走位，右手开火', '左下摇杆拖动就是移动；右下攻击键按住不放，会自动瞄最近的对手。'],
    ['2', '翻滚躲伤害', '翻滚键往移动方向闪一段，那一下不吃伤害，但会耗体力，别乱滚。'],
    ['3', '技能决定胜负', '技能键是每个英雄的专属大招，冷却好了就用，团战先手很占便宜。'],
    ['4', '升级选卡变强', '打倒对手掉经验，踩上去升级，三张卡里挑一张，越打越离谱。'],
    ['5', '目标是活到最后', '血空了就出局。撑到时间结束，或者把人全清掉。'],
  ] : [
    ['1', 'WASD 走位，鼠标开火', 'WASD 或方向键移动；鼠标指哪打哪，按住左键连射，准星跟着鼠标走。'],
    ['2', '空格翻滚躲伤害', '往移动方向闪一段，那一下不吃伤害，但要耗体力，别乱滚。'],
    ['3', 'E 或右键放技能', '每个英雄的专属大招，冷却好了就用，团战先手很占便宜。'],
    ['4', '升级选卡变强', '打倒对手掉经验，踩上去升级，三张卡里挑一张，越打越离谱。'],
    ['5', '目标是活到最后', '血空了就出局。撑到时间结束，或者把人全清掉。'],
  ];
  const rows = items.map(function (it) {
    return '<div style="display:flex;gap:11px;align-items:flex-start;padding:9px 11px;border-radius:12px;'
      + 'background:rgba(255,255,255,.045);border:1px solid rgba(255,190,120,.13);">'
      + '<span style="flex:0 0 auto;width:22px;height:22px;line-height:22px;text-align:center;border-radius:7px;'
      + 'font-size:11px;font-weight:800;color:#1b120a;background:linear-gradient(180deg,#ffd79a,#ff9a4d);">' + it[0] + '</span>'
      + '<span style="min-width:0;"><b style="display:block;font-size:13.5px;color:#ffd9a8;font-weight:700;">' + it[1] + '</b>'
      + '<span style="display:block;margin-top:2px;font-size:12px;line-height:1.6;color:rgba(244,231,212,.72);">' + it[2] + '</span></span></div>';
  }).join('');

  const layer = document.createElement('div');
  layer.id = 'howLayer';
  layer.style.cssText = 'position:absolute;inset:0;z-index:9;display:none;align-items:center;justify-content:center;'
    + 'background:radial-gradient(ellipse at 50% 38%, rgba(34,22,15,.74), rgba(8,6,4,.93));padding:16px;';
  layer.innerHTML = '<div style="width:min(680px,96%);max-height:94%;overflow:auto;border-radius:20px;padding:20px 22px 16px;'
    + 'background:linear-gradient(180deg, rgba(54,39,28,.97), rgba(22,16,11,.98));'
    + 'border:1px solid rgba(255,190,120,.28);box-shadow:0 24px 56px rgba(0,0,0,.6);color:#f4e7d4;'
    + 'font-family:"Microsoft YaHei",sans-serif;">'
    + '<div style="font-size:11px;letter-spacing:.2em;color:#ffb870;">HOW TO PLAY</div>'
    + '<div style="font-size:22px;font-weight:800;letter-spacing:.04em;color:#ffd8a6;margin-top:4px;">30 秒看懂怎么打</div>'
    + '<div style="margin-top:13px;display:grid;gap:8px;">' + rows + '</div>'
    + '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">'
    + '<button id="howStart" style="flex:1 1 230px;height:48px;border:0;border-radius:12px;font-size:15px;font-weight:700;'
    + 'letter-spacing:.12em;color:#fff7e8;cursor:pointer;font-family:inherit;'
    + 'background:linear-gradient(180deg,#ff9a4d,#e2501f);box-shadow:0 10px 22px rgba(226,80,31,.34);">跟着打一局（推荐）</button>'
    + '<button id="howSkip" style="flex:1 1 150px;height:48px;border:1px solid rgba(255,190,120,.28);border-radius:12px;'
    + 'font-size:14px;color:#f0dfc8;cursor:pointer;font-family:inherit;background:rgba(255,255,255,.06);">我已会玩</button>'
    + '</div>'
    + '<div style="margin-top:9px;font-size:11px;color:rgba(244,231,212,.45);">以后想再看，点大厅左下角的「怎么玩」。</div>'
    + '</div>';
  menu.appendChild(layer);

  const close = function () {
    layer.style.display = 'none';
    try { localStorage.setItem('dh_howto', '1'); } catch (e) { /* 忽略 */ }
  };
  layer.querySelector('#howStart').onclick = function () {
    close();
    curMode = 'tutorial';
    try { localStorage.setItem(MODE_KEY, curMode); } catch (e) { /* 忽略 */ }
    applyModeUI();
    startMatch(pickedHero);
  };
  layer.querySelector('#howSkip').onclick = close;
  btn.onclick = function () { layer.style.display = 'flex'; };

  let seen = false;
  try { seen = !!localStorage.getItem('dh_howto'); } catch (e) { /* 忽略 */ }
  if (/[?&]nointro=1/.test(location.search)) seen = true;
  if (!seen) {
    curMode = 'tutorial';
    applyModeUI();
    setTimeout(function () { layer.style.display = 'flex'; }, 800);
  }
}

// 更新记录：手机上也能看到每版改了什么
function setupChangelog() {
  if (document.getElementById('logBtn')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const ctl = document.getElementById('ctlBtn');
  const btn = document.createElement('button');
  btn.id = 'logBtn';
  btn.textContent = '更新记录';
  btn.className = 'mini';
  if (ctl && ctl.parentNode) ctl.parentNode.insertBefore(btn, ctl.nextSibling);
  else menu.appendChild(btn);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;'
    + 'background:rgba(36,28,22,.55);z-index:73;padding:16px;';
  const box = document.createElement('div');
  box.style.cssText = 'width:100%;max-width:420px;max-height:80vh;overflow:auto;background:#fff8ef;border-radius:18px;'
    + 'padding:18px;box-shadow:0 18px 50px rgba(60,40,20,.35);font-family:"Microsoft YaHei",sans-serif;';

  const items = [
    ['v2.27', '平衡梯度 · 段位提速', [
      '人机三档落差拉大：见习更好上手，宗师反应/走位/索敌更贴近真人',
      '段位升级提速：胜场加分提高，爬升更快；全局强度梯度复测平衡',
    ]],
    ['v2.26', '血条数值与边缘柔化', [
      '玩家头顶血条与左上角色卡血条中间显示当前/最大生命数值',
      '角色外缘描边压淡收窄，浅色角色不再顶一圈发黑的轮廓',
    ]],
    ['v2.25', '角色朝向修正', [
      '修复往左走人物却显示朝右的问题：左右翻转按各英雄素材原生朝向逐张匹配',
      '走位时身体跟随移动方向，不再出现脸与脚步方向相反的反向站立',
    ]],
    ['v2.24', '走位与取景调校', [
      '走位时身体朝行进方向转，不再脸朝敌人、脚往后滑的倒退感',
      '镜头取景上移，人物不再压在屏幕最下方',
      '走路起伏和左右侧摆幅度收一档，不再晃得厉害',
      '属性面板生命血条对齐到数值行，排版不再错位',
    ]],
    ['v2.23', '电脑上也能好好打', [
      '网页版和手机版合并成同一套引擎：电脑打开就是键鼠操作，WASD 走位、鼠标瞄准、按住左键开火、空格翻滚、E 放技能',
      '关掉自动瞄准后画面上有准星，指哪打哪；手机默认自动瞄准，电脑默认自己瞄',
      '桌面端不再顶着一圈摇杆和攻击键，引导与提示文案也跟着换成键盘版',
      '左上角色卡重新排版：技能单独一行，冷却条与体力条不再压在文字上',
    ]],
    ['v2.21', '修掉站位遮挡时的报错', [
      '站在台子、木箱后面时原来会弹红色报错、人不显示，现在正常显示半透明剪影',
      '人物脚底不再浮空：影子和光环都贴在地面那条线上，走路不再一顿一顿',
    ]],
    ['v2.10', '加了更新记录', [
      '主页多一个"更新记录"按钮，点开就是这几版改了什么',
      '局内暂停键热区重新对齐，手指按中间就能暂停',
      '排名面板与左上属性行距放宽、字号上调，局内数据一眼能看清',
      '手机端补上"换头像"：选图后拖动位置、拉滑块缩放，圆框即最终效果，存进档案后主界面同步',
    ]],
    ['v2.9', '画面更清楚', [
      '137 张散图合成一张帧图集，加载更快、内存更省',
      '画布像素比上限 2.0→2.2，降档下限 0.86→0.92，卡一下不会一路糊下去',
    ]],
    ['v2.7', '推塔与教学', [
      '每边三塔、塔自动射击、拆塔即胜，3v3 六人名单按队伍着色',
      '教学三档，每档 1 分钟，从移动射击到隐藏规则',
    ]],
    ['v2.5', '六个模式', [
      '新手引导、限时死斗、3v3 推塔、娱乐模式、狂潮混战、极速乱斗',
      '首页改成三列两行六张卡，和电脑版一个排法',
    ]],
  ];
  let html = '<div style="font-size:17px;font-weight:bold;color:#4a3728;margin-bottom:10px;">更新记录</div>';
  items.forEach(function (it) {
    html += '<div style="margin-bottom:14px;"><div style="font-size:14px;color:#b4741f;">'
      + it[0] + ' · ' + it[1] + '</div>';
    it[2].forEach(function (line) {
      html += '<div style="font-size:13px;color:#6b5644;line-height:1.7;padding-left:2px;">· ' + line + '</div>';
    });
    html += '</div>';
  });
  html += '<button id="logClose" style="width:100%;height:42px;border:0;border-radius:10px;background:#e8a33c;'
    + 'color:#fff;font-size:15px;cursor:pointer;">知道了</button>';
  box.innerHTML = html;
  layer.appendChild(box);
  document.body.appendChild(layer);

  box.querySelector('#logClose').onclick = function () { layer.style.display = 'none'; };
  btn.onclick = function () { layer.style.display = 'flex'; };
}

  const sndBtns = [document.getElementById('sndBtn'), document.getElementById('sndBtn2')].filter(Boolean);
  const refreshSnd = () => {
    const m = Sound.muted;
    sndBtns.forEach(b => { b.textContent = m ? '声音：关' : '声音：开'; });
  };
  sndBtns.forEach(b => {
    b.onclick = () => {
      const m = Sound.toggle();
      refreshSnd();
      const hint = document.getElementById('muteHint');
      if (hint) hint.style.display = m ? 'block' : 'none';
    };
  });
  refreshSnd();
  const bindHold = (el, fn) => {
    if (!el) return;
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); fn(); }, { passive: false });
    el.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); fn(); });
  };
  try {
    const savedAim = localStorage.getItem('dh_autoaim');
    if (savedAim !== null) G.autoAim = savedAim === '1';
    else G.autoAim = IS_TOUCH;   // v2.23：手机默认自动瞄准，电脑默认自己瞄
  } catch (e) { /* 忽略 */ }
  setupTouchUI();
  applyControlUI();

  startLoop();

  if (DEBUG) {
    window.__dv = {
      G, startMatch, update, draw, endMatch, openCardChoice, pickCard,
      step(n, dt) {
        for (let i = 0; i < (n || 60); i++) { if (G.state === 'play') update(dt || 1 / 60); }
        draw();
        return { state: G.state, hp: G.player && Math.round(G.player.hp), bullets: G.bullets.length, fighters: G.fighters.length };
      },
      info() {
        return {
          state: G.state, timeLeft: Math.round(G.timeLeft * 10) / 10,
          cam: [Math.round(G.cam.x), Math.round(G.cam.y)],
          fighters: G.fighters.map(f => ({ n: f.name, x: Math.round(f.x), y: Math.round(f.y), hp: Math.round(f.hp), alive: f.alive, k: f.kills, lv: f.level })),
        };
      },
    };
  }
}

// ---------- 推塔：双方各三座塔 ----------
function modeTeam() { return !!(MODES[curMode] && MODES[curMode].team); }
function buildTowers() {
  G.towers = [];
  const md = MODES[curMode] || {};
  if (!md.team) return;
  const n = md.towers || 3;
  const hp = md.towerHp || 320;
  for (let i = 0; i < n; i++) {
    const yy = WORLD_H / 2 + (i - (n - 1) / 2) * 280;
    G.towers.push({ team: 0, name: '蓝塔', x: 300, y: yy, r: 30, hp: hp, maxHp: hp, alive: true, cd: 1.4 + i * 0.1, flash: 0, isTower: true, vx: 0, vy: 0, mods: { vamp: 0 }, score: 0 });
    G.towers.push({ team: 1, name: '红塔', x: WORLD_W - 300, y: yy, r: 30, hp: hp, maxHp: hp, alive: true, cd: 1.4 + i * 0.1, flash: 0, isTower: true, vx: 0, vy: 0, mods: { vamp: 0 }, score: 0 });
  }
}
function towerCount(team) {
  let n = 0;
  for (const t of G.towers) if (t.alive && t.team === team) n++;
  return n;
}

// ---------- 推塔小兵（v2.23 新增） ----------
// 之前推塔只有六个人对拆三座塔，塔孤零零挂在两侧，谁都不管兵线，
// 打起来更像“六人乱斗 + 三个靶子”。加了小兵之后有兵线推进、塔会先打兵，
// 玩家得护着兵线走，推塔才成立。
function laneY(i) { return WORLD_H / 2 + (i - 1) * 280; }
function makeMinion(team, lane, k) {
  const grown = Math.max(0, (MODES[curMode] || {}).time - G.timeLeft) / 60; // 分钟数
  const hp = 40 + grown * 16;
  return {
    team: team, lane: lane, r: 11, isMinion: true,
    x: team === 0 ? 380 + k * 44 : WORLD_W - 380 - k * 44,
    y: laneY(lane) + (k ? 20 : -20),
    hp: hp, maxHp: hp, spd: 74 + Math.random() * 12,
    dmg: 7 + grown * 1.2, atkCd: Math.random() * 0.6,
    walkT: Math.random() * 6.28, hitFlash: 0, alive: true, vx: 0, vy: 0,
  };
}
function spawnWave() {
  if (!modeTeam()) return;
  if (G.minions.length > 20) { G.waveT = 10; return; }
  for (let lane = 0; lane < 3; lane++) {
    for (const team of [0, 1]) G.minions.push(makeMinion(team, lane, 0));
  }
  if (G.timeLeft > 20) G.killFeed.push({ text: '兵线出发 · 三路小兵已上线', t: 2.4, w: 0 });
  G.waveT = 14;
}
function hitMinion(m, amt, from) {
  if (!m.alive) return;
  m.hp -= amt;
  m.hitFlash = 0.12;
  addFx({ type: 'spark', x: m.x, y: m.y - 5, life: 0.16, color: m.team === 0 ? '#bfe0ff' : '#ffc9bd' });
  if (m.hp > 0) return;
  m.hp = 0; m.alive = false;
  addFx({ type: 'boom', x: m.x, y: m.y - 4, r: 17, life: 0.26, color: '#ffe2b4' });
  if (from && from.score !== undefined && !from.isMinion) from.score += 2;
  // 小兵阵亡掉一颗小经验，推塔局也要能升级
  G.pickups.push({ kind: 'exp', x: m.x, y: m.y, r: 8, ph: Math.random() * 6.28 });
}
function updateMinions(dt) {
  if (!G.minions.length) return;
  for (let i = G.minions.length - 1; i >= 0; i--) {
    const m = G.minions[i];
    if (!m.alive) { G.minions.splice(i, 1); continue; }
    m.hitFlash = Math.max(0, m.hitFlash - dt);
    m.atkCd = Math.max(0, m.atkCd - dt);
    const dir = m.team === 0 ? 1 : -1;

    // 最近的敌方小兵（同一路优先）
    let mt = null, md = 1e9;
    for (const o of G.minions) {
      if (o === m || !o.alive || o.team === m.team) continue;
      const d = Math.hypot(o.x - m.x, o.y - m.y);
      const laneBias = (o.lane === m.lane) ? 0 : 90;
      if (d + laneBias < 300 && d + laneBias < md + laneBias) { md = d; mt = o; }
    }
    // 贴脸的敌方英雄
    let hf = null, hd = 1e9;
    for (const f of G.fighters) {
      if (!f.alive || f.team === m.team) continue;
      const d = Math.hypot(f.x - m.x, f.y - m.y);
      if (d < 120 && d < hd) { hd = d; hf = f; }
    }
    // 本路敌方塔
    let tw = null;
    for (const t of G.towers) {
      if (!t.alive || t.team === m.team) continue;
      if (Math.abs(t.y - laneY(m.lane)) > 160) continue;
      if (Math.abs(t.x - m.x) < 150) { tw = t; break; }
    }
    const stopX = tw ? (m.team === 0 ? tw.x - 46 : tw.x + 46) : null;
    const blocked = (mt && md < 44) || (hf && hd < 30) || (stopX !== null && Math.abs(m.x - stopX) < 8);

    if (!blocked) {
      m.x += dir * m.spd * dt;
      m.y += Math.sin(m.x * 0.012) * 0.12;
      m.walkT += dt * (m.spd / 26);
      for (const o of G.obstacles) circleRectResolve(m, o);
      // 别挤成一坨：同队小兵互相推开
      for (const o of G.minions) {
        if (o === m || !o.alive || o.team !== m.team) continue;
        const dx = m.x - o.x, dy = m.y - o.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 20) { m.x += (dx / d) * (20 - d) * 0.5; m.y += (dy / d) * (20 - d) * 0.5; }
      }
    } else if (m.atkCd <= 0) {
      m.atkCd = 1.0;
      if (mt && md < 44) hitMinion(mt, m.dmg + 5, m);
      else if (hf && hd < 30) damage(hf, m.dmg * 0.8, m);
      else if (tw) damageTower(tw, m.dmg + 3, m);
    }
    if (m.x < 30 || m.x > WORLD_W - 30) m.alive = false;
  }
}

function nearestTower(f, enemyOnly) {
  let best = null, bd = 1e9;
  for (const t of G.towers) {
    if (!t.alive) continue;
    if (enemyOnly && t.team === f.team) continue;
    const d = Math.hypot(t.x - f.x, t.y - f.y);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
function updateTowers(dt) {
  if (!G.towers.length) return;
  const md = MODES[curMode] || {};
  for (const t of G.towers) {
    if (!t.alive) continue;
    t.flash = Math.max(0, t.flash - dt);
    t.cd -= dt;
    if (t.cd > 0) continue;
    let best = null, bd = 230;
    // 塔优先打兵：兵线才是推塔的主角，人只在没有兵的时候才被塔瞄
    for (const m of G.minions) {
      if (!m.alive || m.team === t.team) continue;
      const d = Math.hypot(m.x - t.x, m.y - t.y);
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) {
      for (const f of G.fighters) {
        if (!f.alive || f.team === t.team) continue;
        const d = Math.hypot(f.x - t.x, f.y - t.y);
        if (d < bd) { bd = d; best = f; }
      }
    }
    if (!best) { t.cd = 0.35; continue; }
    const ang = Math.atan2(best.y - t.y, best.x - t.x);
    G.bullets.push({
      x: t.x + Math.cos(ang) * 24, y: t.y - 46 + Math.sin(ang) * 12,
      vx: Math.cos(ang) * 560, vy: Math.sin(ang) * 560, r: 6,
      dmg: md.fun ? 22 : 13, life: 1.0, r0: 0, bsp: 1,
      color: t.team ? '#ff9a7a' : '#9fe0ff', owner: t, aoe: 0,
    });
    addFx({ type: 'ring', x: t.x + Math.cos(ang) * 24, y: t.y - 44, r: 16, life: 0.22, color: t.team ? '#ff9a7a' : '#9fe0ff' });
    t.cd = md.fun ? 0.9 : 1.2;
  }
}
function damageTower(t, amount, from) {
  if (!t.alive || !amount) return;
  t.hp -= amount;
  t.flash = 0.14;
  addFx({ type: 'spark', x: t.x + rand(-10, 10), y: t.y - 44 + rand(-16, 16), life: 0.16, color: '#ffe1b0' });
  if (t.hp > 0) return;
  t.hp = 0; t.alive = false;
  addFx({ type: 'boom', x: t.x, y: t.y - 40, r: 86, life: 0.5, color: '#ffb066' });
  addFx({ type: 'ring', x: t.x, y: t.y + 6, r: 92, life: 0.5, color: '#ffd0a0' });
  G.shake = Math.max(G.shake, 6);
  if (from && from.score !== undefined) from.score += 10;
  G.killFeed.push({ text: (t.team ? '红塔' : '蓝塔') + '被拆 · 还剩 ' + towerCount(t.team) + ' 座', t: 2.8, w: 0 });
  if (towerCount(t.team) <= 0) {
    // 拆光对面：本队每人加一大笔分，结算按分数自然排前面
    for (const f of G.fighters) if (f.alive || !f.alive) f.score += (f.team === t.team ? 6 : 34);
    endMatch();
  }
}
function drawMinions() {
  if (!G.minions.length) return;
  for (const m of G.minions) {
    if (!m.alive) continue;
    if (m.x < G.cam.x - 90 || m.x > G.cam.x + VW + 90 || m.y < G.cam.y - 140 || m.y > G.cam.y + VH + 140) continue;
    const bob = Math.sin(m.walkT * 2.2) * 1.2;
    const blue = m.team === 0;
    // 影子
    ctx.fillStyle = 'rgba(58,44,30,0.22)';
    ctx.beginPath(); ctx.ellipse(m.x, m.y + 7, 10, 3.6, 0, 0, 6.28); ctx.fill();
    ctx.save();
    ctx.translate(m.x, m.y + bob);
    // 身体：小圆身 + 头盔，和英雄明显区分，但同一套配色逻辑
    ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : (blue ? '#7ea8e2' : '#e08a7c');
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7.4, 6.4); ctx.lineTo(-7.4, 6.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(46,34,24,0.45)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = m.hitFlash > 0 ? '#ffffff' : (blue ? '#a8c8f0' : '#f0ab9e');
    ctx.beginPath(); ctx.arc(0, -11.5, 4.4, 0, 6.28); ctx.fill();
    // 小盾牌朝向推进方向
    const dir = blue ? 1 : -1;
    ctx.fillStyle = blue ? 'rgba(220,236,255,0.9)' : 'rgba(255,226,218,0.9)';
    ctx.fillRect(dir > 0 ? 4.6 : -7.4, -5.5, 2.8, 8);
    // 血条
    const hp = Math.max(0, m.hp / m.maxHp);
    ctx.fillStyle = 'rgba(28,20,14,0.5)';
    ctx.fillRect(-10, -21, 20, 2.8);
    ctx.fillStyle = blue ? '#8fd3ff' : '#ff9a86';
    ctx.fillRect(-10, -21, 20 * hp, 2.8);
    ctx.restore();
  }
}
function drawTowers() {
  if (!G.towers.length) return;
  for (const t of G.towers) {
    if (t.x < G.cam.x - 160 || t.x > G.cam.x + VW + 160 || t.y < G.cam.y - 240 || t.y > G.cam.y + VH + 200) continue;
    const blue = t.team === 0;
    const c1 = blue ? 'rgba(126,168,226,0.96)' : 'rgba(226,124,104,0.96)';
    const c2 = blue ? 'rgba(104,144,206,0.96)' : 'rgba(206,104,88,0.96)';
    const c3 = blue ? 'rgba(84,120,178,0.96)' : 'rgba(184,86,74,0.96)';
    const c4 = blue ? 'rgba(66,96,150,0.96)' : 'rgba(160,70,62,0.96)';

    // 落影 + 石台
    ctx.fillStyle = 'rgba(96,78,56,0.16)';
    ctx.beginPath(); ctx.ellipse(t.x + 6, t.y + 12, 46, 16, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(226,212,186,0.92)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 4, 38, 13, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(198,182,156,0.95)';
    ctx.beginPath(); ctx.ellipse(t.x, t.y - 1, 33, 11, 0, 0, 6.28); ctx.fill();

    if (!t.alive) {
      ctx.fillStyle = 'rgba(150,132,112,0.5)';
      for (let i = 0; i < 6; i++) ctx.fillRect(t.x - 28 + i * 10, t.y - 2 - (i % 2) * 10, 8, 10 + (i % 3) * 5);
      ctx.fillStyle = 'rgba(96,84,72,0.45)';
      ctx.fillRect(t.x - 34, t.y - 26, 14, 26);
      continue;
    }

    const h = 94;
    // 塔身：四段收分
    const segs = [
      { w: 46, c: c4 }, { w: 44, c: c3 }, { w: 41, c: c2 }, { w: 37, c: c1 },
    ];
    let baseY = t.y;
    for (let i = 0; i < segs.length; i++) {
      const sw = segs[i].w, sh = h / 4;
      const yTop = baseY - sh;
      ctx.fillStyle = segs[i].c;
      ctx.beginPath();
      ctx.moveTo(t.x - sw / 2, baseY);
      ctx.lineTo(t.x - sw / 2 - 1.5, yTop + 1);
      ctx.lineTo(t.x + sw / 2 + 1.5, yTop + 1);
      ctx.lineTo(t.x + sw / 2, baseY);
      ctx.closePath(); ctx.fill();
      // 砖缝
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(t.x - sw / 2, yTop + 1);
      ctx.lineTo(t.x + sw / 2, yTop + 1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(40,50,70,0.12)';
      ctx.beginPath();
      ctx.moveTo(t.x - sw / 2 + sw / 3, yTop + 1);
      ctx.lineTo(t.x - sw / 2 + sw / 3, baseY);
      ctx.stroke();
      baseY = yTop;
    }

    // 顶部台座 + 晶体
    const topY = baseY;
    ctx.fillStyle = blue ? 'rgba(74,106,164,0.96)' : 'rgba(172,78,68,0.96)';
    roundRect(t.x - 22, topY - 7, 44, 11, 4); ctx.fill();
    // 光晕
    const pulse = 0.72 + 0.28 * Math.sin(G.matchTime * 2.2 + t.x * 0.01);
    ctx.fillStyle = blue ? 'rgba(150,208,255,' + (0.18 * pulse) + ')' : 'rgba(255,170,140,' + (0.18 * pulse) + ')';
    ctx.beginPath(); ctx.arc(t.x, topY - 22, 26, 0, 6.28); ctx.fill();
    // 晶体
    ctx.fillStyle = blue ? 'rgba(214,236,255,0.98)' : 'rgba(255,226,214,0.98)';
    ctx.beginPath();
    ctx.moveTo(t.x, topY - 44);
    ctx.lineTo(t.x + 13, topY - 22);
    ctx.lineTo(t.x, topY - 8);
    ctx.lineTo(t.x - 13, topY - 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = blue ? 'rgba(126,190,255,0.95)' : 'rgba(255,146,112,0.95)';
    ctx.beginPath();
    ctx.moveTo(t.x, topY - 36);
    ctx.lineTo(t.x + 7, topY - 22);
    ctx.lineTo(t.x, topY - 12);
    ctx.lineTo(t.x - 7, topY - 22);
    ctx.closePath(); ctx.fill();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.3 * pulse) + ')';
    ctx.beginPath(); ctx.ellipse(t.x - 4, topY - 28, 3, 6, -0.3, 0, 6.28); ctx.fill();

    // 受击白闪
    if (t.flash > 0) {
      ctx.globalAlpha = Math.min(1, t.flash / 0.14) * 0.55;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(t.x - 26, t.y);
      ctx.lineTo(t.x - 24, topY);
      ctx.lineTo(t.x + 24, topY);
      ctx.lineTo(t.x + 26, t.y);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 血条
    const bw = 60;
    ctx.fillStyle = 'rgba(60,50,40,0.30)';
    roundRect(t.x - bw / 2, topY - 62, bw, 7, 3); ctx.fill();
    ctx.fillStyle = blue ? '#5fb0e8' : '#e0685a';
    roundRect(t.x - bw / 2, topY - 62, bw * clamp(t.hp / t.maxHp, 0, 1), 7, 3); ctx.fill();
  }
}

// 兜底：脚本异常不要变成"静默卡死"，直接把错误摊在屏幕上并给一个重载按钮
window.addEventListener('error', function (ev) {
  try {
    if (document.getElementById('__crash')) return;
    var d = document.createElement('div');
    d.id = '__crash';
    d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;background:rgba(12,8,6,.96);' +
      'color:#ffb3a0;font:13px/1.6 monospace;padding:14px 16px;white-space:pre-wrap;max-height:60vh;overflow:auto';
    var msg = (ev && ev.message) || 'unknown';
    var loc = (ev && ev.filename ? ev.filename.split('/').pop() : '') + ':' + ((ev && ev.lineno) || 0);
    d.textContent = '游戏出错了（不是你的错）\n' + msg + '\n' + loc + '\n\n点下面的按钮重开一局';
    var b = document.createElement('button');
    b.textContent = '重新载入';
    b.style.cssText = 'margin-top:10px;padding:8px 18px;border:0;border-radius:10px;background:#e2673f;color:#fff;font:600 14px sans-serif';
    b.onclick = function () { location.reload(); };
    d.appendChild(document.createElement('br'));
    d.appendChild(b);
    document.body.appendChild(d);
  } catch (e) { }
}, true);

// 看门狗：主线程被卡住超过 3 秒就把卡住的现场留下来，别让玩家对着一块死屏
var _wdLast = performance.now();
setInterval(function () {
  var now = performance.now();
  var gap = now - _wdLast;
  _wdLast = now;
  if (gap > 3000 && G.state === 'play' && !document.getElementById('__stall')) {
    var s2 = document.createElement('div');
    s2.id = '__stall';
    s2.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:99998;' +
      'background:rgba(14,10,7,.94);border:1px solid rgba(255,180,120,.35);border-radius:14px;' +
      'padding:16px 20px;color:#ffe0c0;font:13px/1.7 sans-serif;text-align:center;max-width:80vw';
    s2.innerHTML = '画面卡了一下（' + Math.round(gap) + ' 毫秒）<br>' +
      '已经自动降到低画质继续跑。<br><br>';
    var b2 = document.createElement('button');
    b2.textContent = '重载';
    b2.style.cssText = 'padding:7px 16px;border:0;border-radius:9px;background:#e2673f;color:#fff;font:600 13px sans-serif';
    b2.onclick = function () { location.reload(); };
    s2.appendChild(b2);
    document.body.appendChild(s2);
    setTimeout(function () { var e2 = document.getElementById('__stall'); if (e2) e2.remove(); }, 2600);
  }
}, 1000);


// 内存看门狗：手机 WebView 跑久了堆会涨，涨到一定程度就是"玩一会突然卡死/闪退"
var _memT = 0;
setInterval(function () {
  try {
    var m = performance.memory;
    if (!m) return;
    var mb = m.usedJSHeapSize / 1048576;
    _memT++;
    if (mb > 190) {
      G.fx.length = 0;
      G.floats.length = 0;
      try { PROP_CACHE.clear(); } catch (e) { }
      if (typeof hideKillFeed === 'function') { try { hideKillFeed(); } catch (e) { } }
    }
  } catch (e) { }
}, 12000);

window.addEventListener('load', boot);
// 调试：?shot=1 直接开一局，方便无交互截图
(function () {
  var mm = /[?&]m=([a-z]+)/.exec(location.search);
  if (mm && MODES[mm[1]]) { curMode = mm[1]; document.querySelectorAll('.modeCard').forEach(function (el) { el.classList.toggle('on', el.dataset.m === curMode); }); }
})();
if (/[?&]shot=1/.test(location.search)) {
  setTimeout(function () {
    try { if (/[?&]tut=1/.test(location.search)) curMode = 'tutorial'; startMatch('ninja'); G.startCountdown = 0.01; G.graceT = 0; } catch (e) { }
  }, 500);
}


// 调试：?bench=1 跑 120 帧统计平均绘制耗时
if (/[?&]bench=1/.test(location.search)) {
  setTimeout(function () {
    try {
      startMatch('ninja'); G.startCountdown = 0.01; G.graceT = 0;
      for (var i = 0; i < 20; i++) { update(1 / 60); draw(); }
      var N = 120, t0 = performance.now();
      for (var j = 0; j < N; j++) { update(1 / 60); draw(); }
      var ms = (performance.now() - t0) / N;
      var el = document.createElement('div');
      el.id = 'bench';
      el.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#000;color:#0f0;font:14px monospace;padding:4px';
      el.textContent = 'BENCH ' + ms.toFixed(2) + ' ms  canvas ' + canvas.width + 'x' + canvas.height;
      document.body.appendChild(el);
      document.title = 'BENCH ' + ms.toFixed(2);
    } catch (e) { document.title = 'BENCHERR ' + e.message; }
  }, 500);
}

// 调试：?auto=1 自动走位开火，用来在无头浏览器里截"打起来"的画面
if (/[?&]auto=1/.test(location.search)) {
  setTimeout(function () {
    try { startMatch('ninja'); G.startCountdown = 0.01; G.graceT = 0; } catch (e) { }
  }, 500);
  var _ph = 0;
  setInterval(function () {
    try {
      if (!G.player || !G.player.alive) return;
      _ph += 0.05;
      var best = null, bd = 1e9;
      for (var i = 0; i < G.fighters.length; i++) {
        var f = G.fighters[i];
        if (f === G.player || !f.alive) continue;
        var d = Math.hypot(f.x - G.player.x, f.y - G.player.y);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) {
        var ang = Math.atan2(best.y - G.player.y, best.x - G.player.x);
        G.joy.x = Math.cos(ang) * 0.85 + Math.cos(_ph) * 0.35;
        G.joy.y = Math.sin(ang) * 0.85 + Math.sin(_ph * 1.7) * 0.35;
        G.fireDown = bd < 520;
      }
    } catch (e) { }
  }, 16);
}

// 调试：?sim=秒数 —— 同步推进 N 秒（自动走位+开火）后绘制一帧，用于无头截图核查战斗画面
if (/[?&]sim=/.test(location.search)) {
  var _secs = parseFloat((/[?&]sim=([0-9.]+)/.exec(location.search) || [])[1]) || 6;
  setTimeout(function () {
    try {
      if (/[?&]tut=1/.test(location.search)) curMode = 'tutorial';
      startMatch('ninja'); G.startCountdown = 0; G.graceT = 0;
      var steps = Math.round(_secs * 60), ph = 0;
      for (var k = 0; k < steps; k++) {
        ph += 1 / 60;
        var best = null, bd = 1e9;
        for (var i = 0; i < G.fighters.length; i++) {
          var f = G.fighters[i];
          if (f === G.player || !f.alive) continue;
          var d = Math.hypot(f.x - G.player.x, f.y - G.player.y);
          if (d < bd) { bd = d; best = f; }
        }
        if (best) {
          var ang = Math.atan2(best.y - G.player.y, best.x - G.player.x);
          G.joy.x = Math.cos(ang) * 0.9 + Math.cos(ph * 2.1) * 0.3;
          G.joy.y = Math.sin(ang) * 0.9 + Math.sin(ph * 1.7) * 0.3;
          G.fireDown = true;
        }
        update(1 / 60);
      }
      G.fireDown = true;
      update(1/60); update(1/60);
      draw();
      document.title = 'SIM kills=' + G.player.kills + ' hp=' + Math.round(G.player.hp * 10) / 10 + ' alive=' + G.fighters.filter(function (f) { return f !== G.player && f.alive; }).length + ' t=' + Math.round(G.timeLeft);
      var _m = 'SIM ' + _secs.toFixed(0) + 's  杀=' + G.player.kills + '  血=' + Math.round(G.player.hp) + '  存活敌=' + G.fighters.filter(function (f) { return f !== G.player && f.alive; }).length + '  剩时=' + Math.round(G.timeLeft);
      ctx.save();
      ctx.fillStyle = '#000c'; ctx.fillRect(12, VH - 46, 460, 34);
      ctx.fillStyle = '#7dffa0'; ctx.font = '600 18px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(_m, 24, VH - 29);
      ctx.restore();
    } catch (e) { document.title = 'SIMERR ' + e.message; try { ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.fillStyle='#000'; ctx.fillRect(0,0,VW,VH); ctx.fillStyle='#ff6b6b'; ctx.font='15px monospace'; ctx.fillText('ERR: ' + e.message, 20, 40); ctx.fillText(String(e.stack).slice(0, 600), 20, 70); ctx.restore(); } catch (e2) { } }
  }, 400);
}
