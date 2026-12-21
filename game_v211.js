/* 斗英雄 · 网页版 v2.9（与手机版同一套引擎/六模式/帧图集）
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
  const sw = screen.width || 9999, sh = screen.height || 9999;
  return Math.min(sw, sh) <= 820;
}
// 只有真正触屏（手指精度指针）才铺虚拟摇杆；桌面/触屏笔记本一律键鼠
let IS_TOUCH = (/[?&]touch/.test(location.search)) ? true : (window.matchMedia
  ? window.matchMedia('(pointer: coarse)').matches
  : ((('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0) && window.innerWidth < 900));

// ---------- 键位：和电脑版同一套默认，玩家可自己改 ----------
const KD_DEF = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', skill: 'KeyE', dash: 'Space' };
const KD_STORE = 'dh_keys_v1';
let KEYMAP = Object.assign({}, KD_DEF);
try {
  const raw = localStorage.getItem(KD_STORE);
  if (raw) {
    const j = JSON.parse(raw);
    Object.keys(KD_DEF).forEach(k => { if (j && typeof j[k] === 'string') KEYMAP[k] = j[k]; });
  }
} catch (e) { /* 忽略 */ }
function saveKeys() {
  try { localStorage.setItem(KD_STORE, JSON.stringify(KEYMAP)); } catch (e) { /* 忽略 */ }
}
function keyLabel(code) {
  if (!code) return '—';
  if (code.indexOf('Key') === 0) return code.slice(3);
  if (code.indexOf('Digit') === 0) return code.slice(5);
  const m = {
    Space: '空格', ArrowUp: '↑', ArrowLeft: '←', ArrowRight: '→', ArrowDown: '↓',
    ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl',
    Escape: 'Esc', Tab: 'Tab', Enter: '回车', Backspace: '退格', CapsLock: '大写锁定'
  };
  return m[code] || code.replace(/Left|Right$/, '');
}
function keyAct(a) { return !!G.keys[KEYMAP[a]]; }
window.addEventListener('error', ev => {
  if (DEBUG) document.title = 'ERR|' + ev.message + '|' + (ev.lineno || '');
});

let VW = 1280; const VH = 720;      // 逻辑分辨率（宽度随屏幕比例自适应）
const VIEW_ZOOM = 1.42;             // 镜头放大，角色更大、画面更满
const WORLD_W = 1900, WORLD_H = 1400;
const MATCH_TIME = 180;             // 默认死斗 3 分钟

// ---------- 模式（复刻桌面版的多模式入口） ----------
// 六个模式与桌面版一一对应，玩家在两端看到的入口完全一致
const MODES = {
  tutorial: { name: '新手引导', time: 180, rank: false, desc: '三档 · 每档 1 分钟', tut: true, weak: 1 },
  classic:  { name: '限时死斗', time: 180, rank: true, desc: '六人混战 · 3 分钟' },
  team:     { name: '3v3 推塔', time: 900, rank: true, desc: '攻城拆塔 · 15 分钟', team: 1, towers: 3, towerHp: 250 },
  fun:      { name: '娱乐模式', time: 600, rank: true, desc: '升级快一倍 · 塔伤 ×2', team: 1, towers: 3, towerHp: 215, fun: 1 },
  horde:    { name: '狂潮混战', time: 150, rank: true, desc: '10 人 · 全员强化 · 150 秒', bots: 9, hard: 1 },
  rush:     { name: '极速乱斗', time: 90, rank: true, desc: '90 秒 · 高节奏' },
};
// AI 数量：默认 5 人局（推塔为 2 队友 + 3 敌人），狂潮为 9 人
function botCount() { return (MODES[curMode] && MODES[curMode].bots) || 5; }
let curMode = 'classic';
const MODE_KEY = 'dh_mode_v1';
try {
  const sm = localStorage.getItem(MODE_KEY);
  if (sm && MODES[sm]) curMode = sm;
} catch (e) { /* 忽略 */ }
// ?mode=team 之类可以直接指定模式（调试与按模式截图用）
{
  const qm = /[?&]mode=([a-z0-9]+)/.exec(location.search);
  if (qm && MODES[qm[1]]) curMode = qm[1];
}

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

// ---------- 自定义头像（玩家上传，存 dataURL 进档案） ----------
const AVATAR_IMG = new Image();
let AVATAR_READY = false;
function applyAvatar() {
  if (!PROFILE.avatar) { AVATAR_READY = false; return; }
  AVATAR_IMG.onload = function () { AVATAR_READY = true; try { renderAccount(); } catch (e) { /* 忽略 */ } };
  AVATAR_IMG.onerror = function () { AVATAR_READY = false; PROFILE.avatar = ''; };
  AVATAR_IMG.src = PROFILE.avatar;
}
function expNeed(lv) { return 60 + lv * 45; }
function addProfileExp(n) {
  PROFILE.exp += n;
  let need = expNeed(PROFILE.lv);
  while (PROFILE.exp >= need) { PROFILE.exp -= need; PROFILE.lv++; need = expNeed(PROFILE.lv); }
  saveProfile(PROFILE);
}
function renderAccount() {
  const av = document.getElementById('avatarCv');
  if (av) {
    const g = av.getContext('2d');
    g.clearRect(0, 0, av.width, av.height);
    const useCustom = !!(AVATAR_READY && AVATAR_IMG.naturalWidth);
    if (useCustom) {
      g.save();
      g.beginPath(); g.arc(av.width / 2, av.height / 2, av.width / 2, 0, 6.28); g.clip();
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(AVATAR_IMG, 0, 0, av.width, av.height);
      g.restore();
    }
    const hd = useCustom ? null : HERO_ART[pickedHero];
    if (hd && hd.complete && hd.naturalWidth) {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      const sw2 = Math.min(hd.naturalWidth, hd.naturalHeight * 0.72);
      const sh2 = Math.min(hd.naturalHeight, sw2 * 1.32);
      g.save();
      g.beginPath(); g.arc(av.width / 2, av.height / 2, av.width / 2, 0, 6.28); g.clip();
      g.drawImage(hd, (hd.naturalWidth - sw2) / 2, 0, sw2, sh2, 0, 0, av.width, av.height);
      g.restore();
    } else if (!useCustom && SPR.ready) {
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
  bow:     { name: '长弓', dmg: 20, cd: 0.50, speed: 780, range: 640, kind: 'proj', color: '#5a4632' },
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
  { id:'scout',  name:'游侠斥候', tag:'金币', color:'#cea870', hearts:4, weapon:'bow',      spd:1.08, dashRed:0.40, dashPow:1.15, dashCost:9,  skill:'blink',       skillCd:5.0,  skillName:'疾影',     cost:380,  desc:'最便宜的机动位，跑得快、滚得勤，全靠走位躲弹', passive:'轻装 · 翻滚耗体力 9、翻滚距离 +15%、翻滚减伤 40%' },
  { id:'green',  name:'青鸾',     tag:'金币', color:'#48a89e', hearts:4, weapon:'bow',      spd:1.04, dashRed:0.30, dashCost:15, skill:'rain',        skillCd:9.5,  skillName:'青羽箭雨', cost:650,  desc:'女弓手 · 箭雨覆盖一片，走位轻盈', passive:'青羽箭雨 · 冷却好了优先放' },
  { id:'wizard', name:'蓝袍巫师', tag:'金币', color:'#5c80e0', hearts:4, weapon:'fireball', spd:1.00, dashRed:0.30, dashCost:15, skill:'nova',        skillCd:6.5,  skillName:'霜环',     cost:1100, desc:'初始火球，命中即炸，群伤强', passive:'法盾 · 起步 1 层护身盾', kitShield:1 },
  { id:'laser',  name:'镭射眼',   tag:'金币', color:'#e25858', hearts:5, weapon:'laser',    spd:1.00, dashRed:0.30, dashCost:15, skill:'fan',         skillCd:10.0, skillName:'三棱光',   cost:1800, desc:'初始激光，瞬发命中，打得直', passive:'初始激光 · 瞬发命中' },
  { id:'gunner', name:'机炮手',   tag:'金币', color:'#bc985c', hearts:5, weapon:'shotgun',  spd:1.00, dashRed:0.30, dashCost:15, skill:'burst',       skillCd:8.0,  skillName:'火力压制', cost:2400, desc:'贴脸霰弹，一喷一片，靠站桩压人', passive:'霰弹体质 · 五心站桩' },
  { id:'knife',  name:'赤面刀客', tag:'金币', color:'#c64a4a', hearts:4, weapon:'blade',    spd:1.00, dashRed:0.30, dashCost:15, skill:'slash',       skillCd:9.0,  skillName:'居合',     cost:3200, desc:'近战短刀，贴脸横斩，一刀可斩多人', passive:'刀客 · 近战挥砍范围 +10%' },
  { id:'snow',   name:'雪女',     tag:'金币', color:'#96d2f0', hearts:4, weapon:'frost',    spd:1.00, dashRed:0.30, dashCost:15, skill:'blizzard',    skillCd:9.0,  skillName:'极寒领域', cost:4600, desc:'冰锥减速流，用控制换生存', passive:'冰霜护体 · 受伤 -12%', dmgReduce:0.12 },
  { id:'pyro',   name:'炼金毒师', tag:'金币', color:'#a8c450', hearts:4, weapon:'poison',   spd:1.00, dashRed:0.30, dashCost:15, skill:'gascloud',    skillCd:10.0, skillName:'毒雾',     cost:6000, desc:'毒镖叠伤，靠持续的毒把血磨干', passive:'毒雾体质 · 中毒更狠' },
  { id:'jugg',   name:'重装炮台', tag:'金币', color:'#a8b0be', hearts:7, weapon:'grenade',  spd:0.93, dashRed:0.30, dashCost:15, skill:'grenade5',    skillCd:15.0, skillName:'弹幕轰炸', cost:8400, desc:'七心重甲，手雷洗地，走得慢但扛得住', passive:'重甲 · 受伤 -11%', dmgReduce:0.11 },
  { id:'bat',    name:'老爷',     tag:'钻石', color:'#565c6e', hearts:5, weapon:'shuriken', spd:1.00, dashRed:0.30, dashCost:15, skill:'smoke',       skillCd:12.0, skillName:'烟雾弹',   cost:40,   desc:'五心均衡，自带飞镖，正面硬刚', passive:'均衡五心 · 飞镖连发', gem:true },
  { id:'gears',  name:'机械师',   tag:'钻石', color:'#c8965a', hearts:5, weapon:'mine',     spd:1.00, dashRed:0.30, dashCost:15, skill:'minefield',   skillCd:8.5,  skillName:'布雷',     cost:70,   desc:'地雷流，靠预判与走位收人头', passive:'工兵直觉 · 拾取范围 +120', magnet:120, gem:true },
  { id:'wukong', name:'孙悟空',   tag:'钻石', color:'#f0ba50', hearts:5, weapon:'staff',    spd:1.00, dashRed:0.30, dashPow:1.18, dashCost:15, skill:'sweep',       skillCd:10.0, skillName:'如意金箍', cost:96,   desc:'金箍棒横扫成片，一棍扫开一条路', passive:'筋斗云 · 翻滚距离 +18%', gem:true },
  { id:'chrono', name:'时之沙漏', tag:'钻石', color:'#7ed6d6', hearts:5, weapon:'chain',    spd:1.00, dashRed:0.30, skillCdCut:0.10, dashCost:15, skill:'slowtime',    skillCd:14.0, skillName:'时间凝滞', cost:160,  desc:'链电锁人，靠减速把对手拖进自己的节奏', passive:'时感 · 技能冷却 -10%', gem:true },
  { id:'reaper', name:'死神',     tag:'钻石', color:'#7e64b0', hearts:4, weapon:'scythe',   spd:1.00, dashRed:0.30, dashCost:15, skill:'harvest',     skillCd:10.0, skillName:'收割',     cost:200,  desc:'四心近战，镰刀大扇形横扫，贴脸收割', passive:'镰刀大扇形 · 一刀可扫多人', gem:true },
  { id:'titan',  name:'远古石像', tag:'钻石', color:'#96949c', hearts:7, weapon:'axe',      spd:0.93, dashRed:0.30, dashCost:15, skill:'quakestomp',  skillCd:10.5, skillName:'碎地',     cost:240,  desc:'七心巨斧，砸地就把人震开，慢但压得住场', passive:'石肤 · 受伤 -14%', dmgReduce:0.14, gem:true },
  { id:'seraph', name:'星辉圣女', tag:'典藏', color:'#cedeff', hearts:5, weapon:'sermon',   spd:0.98, dashRed:0.30, dashCost:15, skill:'halo',        skillCd:15.0, skillName:'月华领域', cost:999,  desc:'五心典藏法仪，月华领域压场清人', passive:'星辉庇护 · 受伤 -12%，月华领域压制四周', dmgReduce:0.12, gem:true },
];

// ---------- 角色帧图（与桌面版同一套三维渲染帧，8 帧行走 + 4~6 帧出手） ----------
const SPR = { walk: {}, atk: {}, count: 0, ready: false };
const ATLAS = {"w":1600,"h":1086,"frames":{"w_bat_0":[0,0,86,84],"w_bat_1":[88,0,86,84],"w_bat_2":[176,0,86,84],"w_bat_3":[264,0,86,84],"w_bat_4":[352,0,86,84],"w_bat_5":[440,0,86,84],"w_bat_6":[528,0,86,84],"w_bat_7":[616,0,86,84],"w_chrono_0":[704,0,61,84],"w_chrono_1":[767,0,61,84],"w_chrono_2":[830,0,61,84],"w_chrono_3":[893,0,61,84],"w_chrono_4":[956,0,61,84],"w_chrono_5":[1019,0,61,84],"w_chrono_6":[1082,0,61,84],"w_chrono_7":[1145,0,61,84],"w_gears_0":[1208,0,61,84],"w_gears_1":[1271,0,61,84],"w_gears_2":[1334,0,61,84],"w_gears_3":[1397,0,61,84],"w_gears_4":[1460,0,61,84],"w_gears_5":[1523,0,61,84],"w_gears_6":[0,86,61,84],"w_gears_7":[63,86,61,84],"w_green_0":[126,86,67,84],"w_green_1":[195,86,67,84],"w_green_2":[264,86,67,84],"w_green_3":[333,86,67,84],"w_green_4":[402,86,67,84],"w_green_5":[471,86,67,84],"w_green_6":[540,86,67,84],"w_green_7":[609,86,67,84],"w_gunner_0":[678,86,79,84],"w_gunner_1":[759,86,79,84],"w_gunner_2":[840,86,79,84],"w_gunner_3":[921,86,79,84],"w_gunner_4":[1002,86,79,84],"w_gunner_5":[1083,86,79,84],"w_gunner_6":[1164,86,79,84],"w_gunner_7":[1245,86,79,84],"w_jugg_0":[1326,86,61,84],"w_jugg_1":[1389,86,61,84],"w_jugg_2":[1452,86,61,84],"w_jugg_3":[1515,86,61,84],"w_jugg_4":[0,172,61,84],"w_jugg_5":[63,172,61,84],"w_jugg_6":[126,172,61,84],"w_jugg_7":[189,172,61,84],"w_knife_0":[252,172,84,84],"w_knife_1":[338,172,84,84],"w_knife_2":[424,172,66,84],"w_knife_3":[492,172,66,84],"w_knife_4":[560,172,66,84],"w_knife_5":[628,172,66,84],"w_knife_6":[696,172,66,84],"w_knife_7":[764,172,66,84],"w_laser_0":[832,172,70,84],"w_laser_1":[904,172,70,84],"w_laser_2":[976,172,70,84],"w_laser_3":[1048,172,70,84],"w_laser_4":[1120,172,70,84],"w_laser_5":[1192,172,70,84],"w_laser_6":[1264,172,70,84],"w_laser_7":[1336,172,70,84],"w_ninja_0":[1408,172,61,84],"w_ninja_1":[1471,172,61,84],"w_ninja_2":[1534,172,61,84],"w_ninja_3":[0,258,61,84],"w_ninja_4":[63,258,61,84],"w_ninja_5":[126,258,61,84],"w_ninja_6":[189,258,61,84],"w_ninja_7":[252,258,61,84],"w_pyro_0":[315,258,65,84],"w_pyro_1":[382,258,65,84],"w_pyro_2":[449,258,65,84],"w_pyro_3":[516,258,65,84],"w_pyro_4":[583,258,65,84],"w_pyro_5":[650,258,65,84],"w_pyro_6":[717,258,65,84],"w_pyro_7":[784,258,65,84],"w_reaper_0":[851,258,91,84],"w_reaper_1":[944,258,91,84],"w_reaper_2":[1037,258,91,84],"w_reaper_3":[1130,258,91,84],"w_reaper_4":[1223,258,91,84],"w_reaper_5":[1316,258,91,84],"w_reaper_6":[1409,258,91,84],"w_reaper_7":[1502,258,91,84],"w_scout_0":[0,344,68,84],"w_scout_1":[70,344,68,84],"w_scout_2":[140,344,68,84],"w_scout_3":[210,344,68,84],"w_scout_4":[280,344,68,84],"w_scout_5":[350,344,68,84],"w_scout_6":[420,344,68,84],"w_scout_7":[490,344,68,84],"w_snow_0":[560,344,60,84],"w_snow_1":[622,344,60,84],"w_snow_2":[684,344,60,84],"w_snow_3":[746,344,60,84],"w_snow_4":[808,344,60,84],"w_snow_5":[870,344,60,84],"w_snow_6":[932,344,60,84],"w_snow_7":[994,344,60,84],"w_titan_0":[1056,344,93,84],"w_titan_1":[1151,344,93,84],"w_titan_2":[1246,344,93,84],"w_titan_3":[1341,344,93,84],"w_titan_4":[1436,344,93,84],"w_titan_5":[0,430,93,84],"w_titan_6":[95,430,93,84],"w_titan_7":[190,430,93,84],"w_wizard_0":[285,430,68,84],"w_wizard_1":[355,430,68,84],"w_wizard_2":[425,430,68,84],"w_wizard_3":[495,430,68,84],"w_wizard_4":[565,430,68,84],"w_wizard_5":[635,430,68,84],"w_wizard_6":[705,430,68,84],"w_wizard_7":[775,430,68,84],"w_wukong_0":[845,430,84,84],"w_wukong_1":[931,430,84,84],"w_wukong_2":[1017,430,84,84],"w_wukong_3":[1103,430,84,84],"w_wukong_4":[1189,430,84,84],"w_wukong_5":[1275,430,84,84],"w_wukong_6":[1361,430,84,84],"w_wukong_7":[1447,430,84,84],"wa_bat_0":[0,516,91,84],"wa_bat_1":[93,516,91,84],"wa_bat_2":[186,516,91,84],"wa_bat_3":[279,516,91,84],"wa_chrono_0":[372,516,91,84],"wa_chrono_1":[465,516,91,84],"wa_chrono_2":[558,516,91,84],"wa_chrono_3":[651,516,91,84],"wa_gears_0":[744,516,77,84],"wa_gears_1":[823,516,77,84],"wa_gears_2":[902,516,77,84],"wa_gears_3":[981,516,77,84],"wa_green_0":[1060,516,93,84],"wa_green_1":[1155,516,93,84],"wa_green_2":[1250,516,93,84],"wa_green_3":[1345,516,93,84],"wa_gunner_0":[1440,516,88,84],"wa_gunner_1":[0,602,88,84],"wa_gunner_2":[90,602,88,84],"wa_gunner_3":[180,602,88,84],"wa_jugg_0":[270,602,89,84],"wa_jugg_1":[361,602,89,84],"wa_jugg_2":[452,602,89,84],"wa_jugg_3":[543,602,89,84],"wa_knife_0":[634,602,101,84],"wa_knife_1":[737,602,101,84],"wa_knife_2":[840,602,101,84],"wa_knife_3":[943,602,101,84],"wa_knife_4":[1046,602,101,84],"wa_knife_5":[1149,602,101,84],"wa_laser_0":[1252,602,89,84],"wa_laser_1":[1343,602,89,84],"wa_laser_2":[1434,602,89,84],"wa_laser_3":[0,688,89,84],"wa_ninja_0":[91,688,84,84],"wa_ninja_1":[177,688,84,84],"wa_ninja_2":[263,688,84,84],"wa_ninja_3":[349,688,84,84],"wa_pyro_0":[435,688,95,84],"wa_pyro_1":[532,688,95,84],"wa_pyro_2":[629,688,95,84],"wa_pyro_3":[726,688,95,84],"wa_reaper_0":[823,688,95,84],"wa_reaper_1":[920,688,95,84],"wa_reaper_2":[1017,688,95,84],"wa_reaper_3":[1114,688,95,84],"wa_reaper_4":[1211,688,95,84],"wa_scout_0":[1308,688,89,84],"wa_scout_1":[1399,688,89,84],"wa_scout_2":[1490,688,89,84],"wa_scout_3":[0,774,89,84],"wa_snow_0":[91,774,94,84],"wa_snow_1":[187,774,94,84],"wa_snow_2":[283,774,94,84],"wa_snow_3":[379,774,94,84],"wa_titan_0":[475,774,91,84],"wa_titan_1":[568,774,91,84],"wa_titan_2":[661,774,91,84],"wa_titan_3":[754,774,91,84],"wa_titan_5":[847,774,91,84],"wa_wizard_0":[940,774,84,84],"wa_wizard_1":[1026,774,84,84],"wa_wizard_2":[1112,774,84,84],"wa_wizard_3":[1198,774,84,84],"wa_wukong_0":[1284,774,93,84],"wa_wukong_1":[1379,774,93,84],"wa_wukong_2":[1474,774,93,84],"wa_wukong_3":[0,860,93,84],"wa_wukong_4":[95,860,93,84],"av_bat":[190,860,112,112],"av_chrono":[304,860,112,112],"av_gears":[418,860,112,112],"av_green":[532,860,112,112],"av_gunner":[646,860,112,112],"av_jugg":[760,860,112,112],"av_knife":[874,860,112,112],"av_laser":[988,860,112,112],"av_ninja":[1102,860,112,112],"av_pyro":[1216,860,112,112],"av_reaper":[1330,860,112,112],"av_scout":[1444,860,112,112],"av_seraph":[0,974,112,112],"av_snow":[114,974,112,112],"av_titan":[228,974,112,112],"av_wizard":[342,974,112,112],"av_wukong":[456,974,112,112]}};

const SPR_ALIAS = { blade: 'knife' };
const ATK_FRAMES = { knife: 6, reaper: 5, titan: 5, wukong: 5 };
function sprKey(hero) { return SPR_ALIAS[hero.id] || hero.id; }
// ---------- 高清局内帧：18 英雄×8 帧合成一张图集，只发一个请求、只解码一次 ----------
const FR_META={
  bat:[[14,0,195,192],[238,0,195,192],[462,0,195,192],[686,0,195,192],[910,0,195,192],[1134,0,195,192],[1358,0,195,192],[1582,0,195,192]],
  chrono:[[42,192,139,192],[266,192,139,192],[490,192,139,192],[714,192,139,192],[938,192,139,192],[1162,192,139,192],[1386,192,139,192],[1610,192,139,192]],
  gears:[[41,384,141,192],[265,384,141,192],[489,384,141,192],[713,384,141,192],[937,384,141,192],[1161,384,141,192],[1385,384,141,192],[1609,384,141,192]],
  green:[[35,576,154,192],[259,576,154,192],[483,576,154,192],[707,576,154,192],[931,576,154,192],[1155,576,154,192],[1379,576,154,192],[1603,576,154,192]],
  gunner:[[22,768,180,192],[246,768,180,192],[470,768,180,192],[694,768,180,192],[918,768,180,192],[1142,768,180,192],[1366,768,180,192],[1590,768,180,192]],
  jugg:[[41,960,141,192],[265,960,141,192],[489,960,141,192],[713,960,141,192],[937,960,141,192],[1161,960,141,192],[1385,960,141,192],[1609,960,141,192]],
  knife:[[16,1152,192,192],[240,1152,192,192],[485,1152,150,192],[709,1152,150,192],[933,1152,150,192],[1157,1152,150,192],[1381,1152,150,192],[1605,1152,150,192]],
  laser:[[32,1344,160,192],[256,1344,160,192],[480,1344,160,192],[704,1344,160,192],[928,1344,160,192],[1152,1344,160,192],[1376,1344,160,192],[1600,1344,160,192]],
  ninja:[[41,1536,141,192],[265,1536,141,192],[489,1536,141,192],[713,1536,141,192],[937,1536,141,192],[1161,1536,141,192],[1385,1536,141,192],[1609,1536,141,192]],
  pyro:[[38,1728,148,192],[262,1728,148,192],[486,1728,148,192],[710,1728,148,192],[934,1728,148,192],[1158,1728,148,192],[1382,1728,148,192],[1606,1728,148,192]],
  reaper:[[8,1920,207,192],[232,1920,207,192],[456,1920,207,192],[680,1920,207,192],[904,1920,207,192],[1128,1920,207,192],[1352,1920,207,192],[1576,1920,207,192]],
  scout:[[34,2112,156,192],[258,2112,156,192],[482,2112,156,192],[706,2112,156,192],[930,2112,156,192],[1154,2112,156,192],[1378,2112,156,192],[1602,2112,156,192]],
  seraph:[[39,2304,145,192],[263,2304,145,192],[487,2304,145,192],[711,2304,145,192],[935,2304,145,192],[1159,2304,145,192],[1383,2304,145,192],[1607,2304,145,192]],
  snow:[[43,2496,137,192],[267,2496,137,192],[491,2496,137,192],[715,2496,137,192],[939,2496,137,192],[1163,2496,137,192],[1387,2496,137,192],[1611,2496,137,192]],
  titan:[[5,2688,213,192],[229,2688,213,192],[453,2688,213,192],[677,2688,213,192],[901,2688,213,192],[1125,2688,213,192],[1349,2688,213,192],[1573,2688,213,192]],
  wizard:[[34,2880,156,192],[258,2880,156,192],[482,2880,156,192],[706,2880,156,192],[930,2880,156,192],[1154,2880,156,192],[1378,2880,156,192],[1602,2880,156,192]],
  wukong:[[15,3072,193,192],[239,3072,193,192],[463,3072,193,192],[687,3072,193,192],[911,3072,193,192],[1135,3072,193,192],[1359,3072,193,192],[1583,3072,193,192]],
  blade:[[16,3264,192,192],[240,3264,192,192],[485,3264,150,192],[709,3264,150,192],[933,3264,150,192],[1157,3264,150,192],[1381,3264,150,192],[1605,3264,150,192]]
};
const FR_IDLE=[0,3456,145,192];
const HIFRM = {};
function assetURL(n) { return (window.__ASSET_BASE__ || '') + n; }
// ---------- 载入遮罩：大图集解码前先别让玩家看到半成品白屏 ----------
let BOOT_TOTAL = 0, BOOT_DONE = 0;
(function makeVeil() {
  if (document.getElementById('bootVeil')) return;
  const el = document.createElement('div');
  el.id = 'bootVeil';
  el.style.cssText = 'position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;'
    + 'flex-direction:column;gap:12px;background:#fdf8ef;color:#6b5644;font-family:"Microsoft YaHei",sans-serif;'
    + 'transition:opacity .3s ease;';
  el.innerHTML = '<style>@keyframes dhspin{to{transform:rotate(360deg)}}</style>'
    + '<div style="width:34px;height:34px;border-radius:50%;border:3px solid #f0e2cc;border-top-color:#e8a33c;'
    + 'animation:dhspin .9s linear infinite;"></div>'
    + '<div style="font-size:14px;letter-spacing:.08em;">载入中…</div>';
  const put = () => { if (!document.getElementById('bootVeil')) document.body.appendChild(el); };
  if (document.body) put(); else document.addEventListener('DOMContentLoaded', put, { once: true });
})();
function hideVeil() {
  const v = document.getElementById('bootVeil');
  if (!v || v.__off) return;
  v.__off = 1;
  v.style.opacity = '0';
  setTimeout(() => { if (v.parentNode) v.parentNode.removeChild(v); }, 320);
}
function bootCount(img) {
  BOOT_TOTAL++;
  const once = () => {
    if (img.__cnt) return;
    img.__cnt = 1;
    BOOT_DONE++;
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
(function initHiFrames() {
  const base = window.__ASSET_BASE__ || '';
  FR_IMG.onload = () => {
    HEROES.forEach(h => { const rec = HIFRM[sprKey(h)]; if (rec) rec.ready = true; });
  };
  FR_IMG.onerror = () => { HEROES.forEach(h => { const rec = HIFRM[sprKey(h)]; if (rec) rec.ready = false; }); };
  if (base) FR_IMG.crossOrigin = 'anonymous';
  bootCount(FR_IMG);
  FR_IMG.src = assetURL('frames_v211.webp');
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
  // 全部帧图与头像合成在一张 atlas_v211.webp 里，只发一个请求
  SPR_SHEET.onload = () => {
    SPR.ready = true; SPR.count = 999;
    try { refreshHeroAvatars(); } catch (e) { /* boot 之前调用时忽略 */ }
  };
  SPR_SHEET.onerror = () => { SPR.ready = false; };
  const base = window.__ASSET_BASE__ || '';
  // 走 CDN 时必须声明跨域，否则切头像的 canvas 会被标记为污染，toDataURL 直接抛错
  if (base) SPR_SHEET.crossOrigin = 'anonymous';
  bootCount(SPR_SHEET);
  SPR_SHEET.src = base + 'atlas_v211.webp';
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
  { id:'skill',  name:'心法',     desc:'技能冷却 -20%，最多叠到 -60%',             apply: f => f.mods.skillCd = Math.min(0.6, f.mods.skillCd + 0.2) },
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
const ctx = canvas.getContext('2d');
ctx.imageSmoothingQuality = 'high';
let viewScale = 1, viewX = 0, viewY = 0;
let baseDpr = 1;          // 由屏幕物理宽度决定的理想像素比
let RENDER_SCALE = 1;     // 运行时自适应系数，卡了就往下压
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
  baseDpr = Math.max(1, Math.min(2.2, physW / VW));
  RENDER_SCALE = 1;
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
  player: null,
  cam: { x: 0, y: 0 },
  mouse: { x: VW / 2, y: VH / 2 },
  mouseDown: false,
  hurtFlash: 0,
  shake: 0,
  keys: {},
  joy: { x: 0, y: 0 },
  fireDown: false,
  rollReq: false,
  autoAim: IS_TOUCH,   // 触屏默认自动瞄准，桌面端默认用鼠标自己瞄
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
  const baseHp = hero.hearts * 20;
  return {
    hero, isPlayer, name: name || hero.name, team: 0,
    x: spot.x, y: spot.y, r: 17,
    hp: baseHp, maxHp: baseHp,
    speed: 120 * hero.spd,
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
    muzzle: 0,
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
function damage(target, amount, from) {
  if (!target.alive || target.invuln > 0) return;
  if (target.shield > 0) {
    target.shield -= 1;
    addFx({ type: 'ring', x: target.x, y: target.y, r: 26, life: 0.3, color: '#8fd3ff' });
    pushFloat(target, '挡', false);
    return;
  }
  let amt = amount;
  const hr = target.hero || {};
  if (hr.dmgReduce) amt *= (1 - hr.dmgReduce);
  if (target.dashT > 0 && hr.dashRed) amt *= (1 - hr.dashRed);
  amt = Math.max(1, amt);
  target.hp -= amt;
  target.hitFlash = 0.12;
  pushFloat(target, String(Math.max(1, Math.round(amt))), amt >= target.maxHp * 0.12);
  if (target.isPlayer) { G.hurtFlash = Math.min(0.5, G.hurtFlash + 0.25); G.shake = Math.max(G.shake, 3); Sound.hurt(); }
  if (from && from.mods && from.mods.vamp > 0) from.hp = Math.min(from.maxHp, from.hp + amt * from.mods.vamp);
  if (target.hp <= 0) killFighter(target, from);
}

function pushFloat(target, txt, crit) {
  if (G.floats.length > 26) G.floats.shift();
  G.floats.push({
    x: target.x + rand(-10, 10), y: target.y - 34, vy: -44,
    t: crit ? 0.85 : 0.7, max: crit ? 0.85 : 0.7,
    txt: txt, crit: !!crit,
  });
}

function killFighter(f, by) {
  f.alive = false; f.hp = 0; f.deaths++;
  f.respawnT = f.isPlayer ? 3.2 : 4.2;
  f.lastKiller = (by && by !== f) ? by.name : null;
  G.shake = Math.max(G.shake, 6);
  Sound.die();
  addFx({ type: 'burst', x: f.x, y: f.y, life: 0.5, color: f.hero.color });
  if (by && by !== f) {
    by.kills++;
    by.score += 2 + (by === G.player ? 1 : 0);
    by.hp = Math.min(by.maxHp, by.hp + (by.mods.killHp || 0));
    addExp(by, 14);
    if (by === G.player) {
      G.combo += 1;
      G.comboT = 3.2;
      if (G.combo > G.comboBest) G.comboBest = G.combo;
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
  if (G.fx.length > 220) G.fx.splice(0, G.fx.length - 220);
  G.fx.push(o);
}

// ---------- 射击 ----------
function fireWeapon(f, angle, isSkill) {
  const w = f.weapon;
  f.atkAnim = 0.3;
  const dmgBase = w.dmg * (1 + f.mods.dmg) * (isSkill ? 1 : 1);
  const crit = Math.random() < f.mods.crit ? 2 : 1;
  const bspd = 1 + f.mods.bspd;
  const range = w.range * (1 + f.mods.range);

  if (w.kind === 'hitscan') {
    // 激光：立即命中射线上的第一个敌人
    const hit = raycastEnemy(f, angle, range);
    spawnBeam(f.x, f.y, angle, range, w.color);
    if (hit) damage(hit, dmgBase * crit, f);
    Sound.shoot('laser');
    return;
  }
  if (w.kind === 'melee') {
    const arc = Math.PI * 0.55;
    for (const e of G.fighters) {
      if (e === f || !e.alive) continue;
      const dx = e.x - f.x, dy = e.y - f.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.r) continue;
      if (Math.abs(norm(Math.atan2(dy, dx) - angle)) < arc / 2) damage(e, dmgBase * crit, f);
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
      aoe: (w.aoe ? w.aoe * (1 + f.mods.aoe) : 0), color: w.color, kind: 'proj',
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
    // 障碍遮挡
    let blocked = false;
    for (let s = 12; s < t; s += 14) {
      if (blockedAt(f.x + dx * s, f.y + dy * s, 2)) { blocked = true; break; }
    }
    if (blocked) continue;
    if (t < bestT) { bestT = t; best = e; }
  }
  return best;
}

function spawnBeam(x, y, angle, range, color) {
  let len = range;
  for (let s = 10; s < range; s += 10) {
    if (blockedAt(x + Math.cos(angle) * s, y + Math.sin(angle) * s, 2)) { len = s; break; }
  }
  addFx({ type: 'beam', x, y, a: angle, len, life: 0.12, color });
}

// ---------- 技能 ----------
function useSkill(f, angle) {
  if (f.skillCd > 0) return;
  const cd = f.hero.skillCd * Math.max(0.25, 1 - Math.min(0.6, f.mods.skillCd + (f.hero.skillCdCut || 0)));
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
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', KEYMAP.skill, KEYMAP.dash].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') { const m = Sound.toggle(); document.getElementById('muteHint').style.display = m ? 'block' : 'none'; }
  if (e.code === KEYMAP.skill && G.state === 'play' && !G.choosing) useSkill(G.player, G.player.aim);
  // 键盘翻滚：以前只接了触屏按钮，按空格其实没反应
  if (e.code === KEYMAP.dash && !e.repeat && G.state === 'play' && !G.choosing) G.rollReq = true;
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
canvas.addEventListener('mousedown', e => { if (e.button === 0) G.mouseDown = true; if (e.button === 2) { if (G.state === 'play' && !G.choosing) useSkill(G.player, G.player.aim); } });
window.addEventListener('mouseup', () => { G.mouseDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- 手机版触屏控件 ----------
// 桌面浏览器用键鼠（WASD + 鼠标瞄准 + 左键开火 + 右键/E 技能 + 空格翻滚），
// 只有真正带触屏的设备才铺虚拟摇杆，免得电脑上多出一层用不到的按钮。
const MOBILE = IS_TOUCH;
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
  f.atkCd = Math.max(0, f.atkCd - dt);
  f.skillCd = Math.max(0, f.skillCd - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.hitFlash = Math.max(0, f.hitFlash - dt);
  f.muzzle = Math.max(0, f.muzzle - dt);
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

  // 边界与障碍
  f.x = clamp(f.x, f.r, WORLD_W - f.r);
  f.y = clamp(f.y, f.r, WORLD_H - f.r);
  for (const o of G.obstacles) circleRectResolve(f, o);

  f.walkT += dt * (Math.hypot(f.vx || 0, f.vy || 0) > 10 ? 8 : 0);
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
      const minD = a.r + b.r;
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
  if (keyAct('left') || G.keys['ArrowLeft']) mx -= 1;
  if (keyAct('right') || G.keys['ArrowRight']) mx += 1;
  if (keyAct('up') || G.keys['ArrowUp']) my -= 1;
  if (keyAct('down') || G.keys['ArrowDown']) my += 1;

  // 自动瞄准：锁定最近的活着的对手，带一点提前量
  if (G.autoAim) {
    const pt = autoAimPoint(f);
    if (pt) f.aim = Math.atan2(pt.y - f.y, pt.x - f.x);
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
    f.x += Math.cos(f.dashDir) * 520 * dt;
    f.y += Math.sin(f.dashDir) * 520 * dt;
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

  // 开火
  const firing = G.fireDown;
  if (firing && f.atkCd <= 0) {
    fireWeapon(f, f.aim, false);
    f.atkCd = f.weapon.cd / (1 + f.mods.rate);
    f.muzzle = 0.08;
  }

  // 拾取范围（玩家自己走过去）
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    const grab = 26 + f.mods.pickup + (f.hero.magnet || 0);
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
  f.invuln = Math.max(f.invuln, 0.10);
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
    if (f.atkCd <= 0 && d < f.weapon.range * 1.05 && ai.react <= 0 && G.graceT <= 0) {
      const t = d / (f.weapon.speed || 600);
      const px = best.x + (best.vx || 0) * t * 0.3, py = best.y + (best.vy || 0) * t * 0.3;
      const err = (0.045 + d * 0.00013) * (1.66 - ai.skill * 0.9);
      const aimAng = Math.atan2(py - f.y, px - f.x) + rand(-err, err);
      aimAt = aimAng;
      if (Math.abs(norm(f.aim - aimAng)) < 0.17) {
        fireWeapon(f, f.aim, false);
        f.atkCd = f.weapon.cd / (1 + f.mods.rate);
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
    if (Math.hypot(p.x - f.x, p.y - f.y) < 24 + f.mods.pickup + (f.hero.magnet || 0)) applyPickup(f, p, i);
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
  f.exp += n;
  while (f.exp >= f.expNeed) {
    f.exp -= f.expNeed;
    f.level++;
    f.expNeed = Math.round(f.expNeed * 1.28 + 8);
    f.maxHp += 4;
    f.hp = Math.min(f.maxHp, f.hp + 4);
    if (f.isPlayer) { Sound.level(); openCardChoice(); }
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
      if (b.aoe) explode(b);
      else { damage(hit, b.dmg, b.owner); Sound.hit(); addFx({ type: 'spark', x: b.x, y: b.y, life: 0.18, color: b.color }); }
      G.bullets.splice(i, 1);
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
  const lead = sp > 6 ? Math.min(52, sp * 0.34) : 0;
  const lx = lead ? (p.vx / (sp || 1)) * lead : 0;
  const ly = lead ? (p.vy / (sp || 1)) * lead : 0;
  const tx = clamp(p.x + lx - vw / 2, 0, Math.max(0, WORLD_W - vw));
  const ty = clamp(p.y + ly - vh / 2, 0, Math.max(0, WORLD_H - vh));
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 9.5);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 9.5);
}

// ---------- 渲染 ----------
function draw() {
  ctx.clearRect(0, 0, VW, VH);
  // 高清帧缩小绘制时必须平滑采样，否则会出现硬边像素块（“低像素感”的根源）
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  if (G.state === 'menu') { drawMenuBg(); return; }

  ctx.save();
  const sh = G.shake;
  ctx.scale(VIEW_ZOOM, VIEW_ZOOM);
  ctx.translate(-Math.round(G.cam.x) + (sh > 0 ? rand(-sh, sh) : 0), -Math.round(G.cam.y) + (sh > 0 ? rand(-sh, sh) : 0));

  drawFloor();
  drawTowers();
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
      if (fr) {
        const big2 = (pl.hero.id === 'titan' || pl.hero.id === 'jugg');
        const H2 = big2 ? 86 : 78;
        const W2b = H2 * fr.naturalWidth / fr.naturalHeight;
        ctx.globalAlpha = 0.42;
        if (Math.cos(pl.aim) < -0.04) { ctx.translate(pl.x, 0); ctx.scale(-1, 1); ctx.translate(-pl.x, 0); }
        ctx.drawImage(fr, pl.x - W2b / 2, pl.y + 28 - H2, W2b, H2);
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
  drawHUD();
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
  g.fillStyle = '#f3e7d1';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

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
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H, r = 0.7 + rnd() * 1.5;
    g.fillStyle = rnd() < 0.5 ? 'rgba(206,184,148,0.30)' : 'rgba(255,250,238,0.42)';
    g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
  }

  // 地砖缝：淡到只作空间参考
  g.strokeStyle = 'rgba(198,172,134,0.20)';
  g.lineWidth = 1.4;
  for (let x = 0; x <= WORLD_W; x += 160) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, WORLD_H); g.stroke(); }
  for (let y = 0; y <= WORLD_H; y += 160) { g.beginPath(); g.moveTo(0, y); g.lineTo(WORLD_W, y); g.stroke(); }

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
  g.fillStyle = 'rgba(30,34,50,0.13)';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  FLOOR_CACHE = c;
}

function drawFloor() {
  if (!FLOOR_CACHE) buildFloorCache();
  const vw = VW / VIEW_ZOOM, vh = VH / VIEW_ZOOM;
  const sx = Math.max(0, Math.floor(G.cam.x) - 4), sy = Math.max(0, Math.floor(G.cam.y) - 4);
  const ex = Math.min(WORLD_W, Math.ceil(G.cam.x + vw) + 4), ey = Math.min(WORLD_H, Math.ceil(G.cam.y + vh) + 4);
  if (ex <= sx || ey <= sy) return;
  ctx.drawImage(FLOOR_CACHE, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
}
function drawOneObstacle(o) {
  if (o.x > G.cam.x + VW + 40 || o.y > G.cam.y + VH + 40 || o.x + o.w < G.cam.x - 40 || o.y + o.h < G.cam.y - 40) return;
  const kind = o.hue % 3;
  // 视觉上收 8%，碰撞箱不变：不再像一块砖堵满半屏
  const ix = o.x + o.w * 0.07, iy = o.y + o.h * 0.07;
  const iw = o.w * 0.86, ih = o.h * 0.86;
  const rr = Math.min(16, iw * 0.14, ih * 0.14);

  // 落地阴影
  ctx.fillStyle = 'rgba(104,82,56,0.18)';
  roundRect(ix + 5, iy + 11, iw, ih, rr); ctx.fill();

  if (kind === 1) {
    // ---------- 木箱 ----------
    ctx.fillStyle = '#ab8155';
    roundRect(ix, iy + 8, iw, ih, rr); ctx.fill();          // 侧面
    ctx.fillStyle = '#e4c497';
    roundRect(ix, iy, iw, ih, rr); ctx.fill();              // 顶面
    ctx.strokeStyle = '#b08356'; ctx.lineWidth = 2; ctx.stroke();
    // 横板缝
    ctx.strokeStyle = 'rgba(158,116,70,0.42)'; ctx.lineWidth = 1.6;
    const rows = Math.max(2, Math.min(4, Math.round(ih / 46)));
    for (let i = 1; i < rows; i++) {
      const yy = iy + (ih / rows) * i;
      ctx.beginPath(); ctx.moveTo(ix + 6, yy); ctx.lineTo(ix + iw - 6, yy); ctx.stroke();
    }
    // 斜撑
    ctx.strokeStyle = 'rgba(168,124,76,0.30)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ix + 8, iy + 8); ctx.lineTo(ix + iw - 8, iy + ih - 8);
    ctx.moveTo(ix + iw - 8, iy + 8); ctx.lineTo(ix + 8, iy + ih - 8);
    ctx.stroke();
    // 四角铁件
    ctx.fillStyle = 'rgba(112,98,78,0.55)';
    const cs = Math.min(16, iw * 0.16, ih * 0.16);
    roundRect(ix + 2, iy + 2, cs, cs, 3); ctx.fill();
    roundRect(ix + iw - cs - 2, iy + 2, cs, cs, 3); ctx.fill();
    roundRect(ix + 2, iy + ih - cs - 2, cs, cs, 3); ctx.fill();
    roundRect(ix + iw - cs - 2, iy + ih - cs - 2, cs, cs, 3); ctx.fill();
    // 顶部高光
    ctx.fillStyle = 'rgba(255,248,228,0.34)';
    roundRect(ix + 6, iy + 5, iw - 12, Math.max(3, ih * 0.10), 3); ctx.fill();
  } else if (kind === 2) {
    // ---------- 草垛 ----------
    ctx.fillStyle = '#b9a76c';
    roundRect(ix, iy + 8, iw, ih, rr * 1.5); ctx.fill();
    ctx.fillStyle = '#ddd29b';
    roundRect(ix, iy, iw, ih, rr * 1.5); ctx.fill();
    ctx.strokeStyle = '#b3a570'; ctx.lineWidth = 2; ctx.stroke();
    // 草纹
    ctx.strokeStyle = 'rgba(150,132,78,0.30)'; ctx.lineWidth = 1.4;
    const step = Math.max(9, ih / 7);
    for (let yy = iy + step; yy < iy + ih - 4; yy += step) {
      ctx.beginPath();
      ctx.moveTo(ix + 8, yy);
      ctx.quadraticCurveTo(ix + iw * 0.5, yy + 3, ix + iw - 8, yy);
      ctx.stroke();
    }
    // 捆绳
    ctx.strokeStyle = 'rgba(150,120,76,0.55)'; ctx.lineWidth = 2.6;
    for (const fx of [0.30, 0.70]) {
      const xx = ix + iw * fx;
      ctx.beginPath(); ctx.moveTo(xx, iy + 3); ctx.lineTo(xx, iy + ih - 3); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,250,226,0.30)';
    roundRect(ix + 7, iy + 5, iw - 14, Math.max(3, ih * 0.09), 3); ctx.fill();
  } else {
    // ---------- 石台 ----------
    ctx.fillStyle = '#b6a488';
    roundRect(ix, iy + 9, iw, ih, rr * 0.8); ctx.fill();
    ctx.fillStyle = '#e9dfc9';
    roundRect(ix, iy, iw, ih, rr * 0.8); ctx.fill();
    ctx.strokeStyle = '#bfa987'; ctx.lineWidth = 2; ctx.stroke();
    // 砖缝
    ctx.strokeStyle = 'rgba(168,146,116,0.45)'; ctx.lineWidth = 1.4;
    const gx = Math.max(1, Math.round(iw / 92)), gy = Math.max(1, Math.round(ih / 62));
    for (let i = 1; i < gx; i++) {
      const xx = ix + (iw / gx) * i;
      ctx.beginPath(); ctx.moveTo(xx, iy + 4); ctx.lineTo(xx, iy + ih - 4); ctx.stroke();
    }
    for (let i = 1; i < gy; i++) {
      const yy = iy + (ih / gy) * i;
      ctx.beginPath(); ctx.moveTo(ix + 4, yy); ctx.lineTo(ix + iw - 4, yy); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,252,238,0.42)';
    roundRect(ix + 6, iy + 4, iw - 12, Math.max(3, ih * 0.08), 2); ctx.fill();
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
    if (f.type === 'ring') {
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
  const idx = moving ? (Math.floor(f.walkT * 0.42) % 8) : 0;
  if (walk[idx]) return walk[idx];
  for (let i = 0; i < 8; i++) if (walk[i]) return walk[i];
  return null;
}

function drawSpriteFrame(f, name) {
  const key = sprKey(f.hero);
  const hq = HIFRM[key];
  if (hq && hq.ready && hq.f.length) {
    const big = (f.hero.id === 'titan' || f.hero.id === 'jugg');
    const H = big ? 122 : 104;
    const W = H * hq.w / Math.max(1, hq.h);
    const atkT = f.atkAnim || 0;
    let idx = 0;
    if (atkT > 0) {
      const p = 1 - atkT / 0.3;
      idx = p < 0.34 ? 3 : (p < 0.68 ? 4 : 5);
    } else {
      const mv = Math.hypot(f.vx || 0, f.vy || 0) > 12;
      idx = mv ? (Math.floor(f.walkT * 0.46) % 8) : 0;
    }
    if (idx >= hq.f.length) idx = 0;
    const sp = hq.f[idx];
    const flip = Math.cos(f.aim) < -0.04;
    const moving = Math.hypot(f.vx || 0, f.vy || 0) > 12;
    const breath = (atkT <= 0 && !moving) ? 1 + Math.sin(f.walkT * 1.7) * 0.013 : 1;
    const push = atkT > 0 ? (1 - atkT / 0.3) * 4.5 : 0;
    ctx.save();
    if (flip) ctx.scale(-1, 1);
    if (f.hitFlash > 0) ctx.globalAlpha = 0.62;
    const hh = H * breath;
    // 星辉圣女没有连续动作帧：站着时换用专门的待机立绘，避免"迈步僵在那"
    if (atkT <= 0 && !moving && hq.idle) {
      const ir = hq.idle;
      const ww = hh * ir[2] / Math.max(1, ir[3]);
      ctx.drawImage(FR_IMG, ir[0], ir[1], ir[2], ir[3], -ww / 2, 29 - hh, ww, hh);
      ctx.restore();
      return;
    }
    ctx.drawImage(FR_IMG, sp[0], sp[1], sp[2], sp[3], -W / 2 + push, 29 - hh, W, hh);
    ctx.restore();
    return;
  }
  const box = ATLAS.frames[name];
  if (!box) return;
  const big = (f.hero.id === 'titan' || f.hero.id === 'jugg');
  const H = big ? 86 : 78;
  const W = H * box[2] / box[3];
  const flip = Math.cos(f.aim) < -0.04;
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
  const bob = Math.sin(f.walkT * 2) * 1.8;
  const y = f.y + bob;

  // 影子
  ctx.fillStyle = 'rgba(96,78,56,0.2)';
  ctx.beginPath(); ctx.ellipse(f.x, f.y + 29, 19, 7, 0, 0, 6.28); ctx.fill();

  // 玩家脚下光环
  if (f.isPlayer) {
    ctx.strokeStyle = 'rgba(232,105,74,0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 28, 22, 8.5, 0, 0, 6.28); ctx.stroke();
  }

  ctx.save();
  ctx.translate(f.x, y);
  ctx.scale(S, S);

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

  // 名字
  ctx.font = '600 13px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = f.isPlayer ? '#c14a25' : 'rgba(70,58,46,0.82)';
  ctx.fillText(f.name, f.x, f.y - 78);

  // 血条
  const w = 46, h = 5.5;
  const bx = f.x - w / 2, by = f.y - 72;
  ctx.fillStyle = 'rgba(60,50,40,0.2)';
  roundRect(bx, by, w, h, 3); ctx.fill();
  const ratio = clamp(f.hp / f.maxHp, 0, 1);
  ctx.fillStyle = f.isPlayer ? '#4fbd81' : '#e0655a';
  roundRect(bx, by, w * ratio, h, 3); ctx.fill();
  // 分段刻度
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  const hearts = Math.max(1, Math.round(f.maxHp / 20));
  for (let i = 1; i < hearts; i++) ctx.fillRect(bx + (w / hearts) * i - 0.5, by, 1, h);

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
    const size = Math.round((f.crit ? 26 : 20) * sc);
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

function drawVignette() {
  if (!VIG || vigW !== VW || vigH !== VH) {
    const s = 0.3;
    const w = Math.max(4, Math.round(VW * s)), h = Math.max(4, Math.round(VH * s));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
    rg.addColorStop(0, 'rgba(120,96,66,0)');
    rg.addColorStop(1, 'rgba(120,96,66,0.16)');
    g.fillStyle = rg;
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

function drawHUD() {
  const k = hudK();
  const HW = VW / k, HH = VH / k;
  ctx.save();
  if (k > 1.005) ctx.scale(k, k);
  const p = G.player;
  if (!p) { ctx.restore(); return; }

  // ============ 左上：角色面板 ============
  const PX = 14, PY = 13, PW = 272, PH = 80;
  ctx.save();
  ctx.shadowColor = 'rgba(88,66,44,0.18)';
  ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.fillStyle = 'rgba(255,251,243,0.95)';
  roundRect(PX, PY, PW, PH, 18); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(206,182,148,0.6)'; ctx.lineWidth = 1.2;
  roundRect(PX, PY, PW, PH, 18); ctx.stroke();
  // 顶部暖色细条
  ctx.save();
  roundRect(PX + 1, PY + 1, PW - 2, PH - 2, 17); ctx.clip();
  ctx.fillStyle = 'rgba(240,178,90,0.16)';
  ctx.fillRect(PX, PY, PW, 16);
  ctx.restore();

  // 头像：用高清局内帧的脸部裁出来
  const ax = PX + 40, ay = PY + 42;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, 26, 0, 6.2832); ctx.clip();
  ctx.fillStyle = '#f7ebd8'; ctx.fillRect(ax - 26, ay - 26, 52, 52);
  const hq0 = HIFRM[sprKey(p.hero)];
  if (hq0 && hq0.ready && hq0.f[0]) {
    const r0 = hq0.f[0];
    const iw0 = r0[2], ih0 = r0[3];
    const sh2 = ih0 * 0.60, sw2 = Math.min(iw0, sh2);
    ctx.drawImage(FR_IMG, r0[0] + (iw0 - sw2) / 2, r0[1], sw2, sh2, ax - 27, ay - 30, 54, 58);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(226,103,63,0.62)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(ax, ay, 26, 0, 6.2832); ctx.stroke();
  // 等级徽章
  ctx.fillStyle = '#e2673f';
  ctx.beginPath(); ctx.arc(ax - 18, ay + 19, 11, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#fff7ea'; ctx.textAlign = 'center';
  ctx.font = '700 11px "Microsoft YaHei", sans-serif';
  ctx.fillText(String(p.level), ax - 18, ay + 23);

  // 名字 + 血条
  const bx = PX + 76, bw = 182;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3c332a';
  ctx.font = '700 14px "Microsoft YaHei", sans-serif';
  ctx.fillText(p.hero.name, bx, PY + 22);
  const hpR = clamp(p.hp / p.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(70,58,46,0.12)';
  roundRect(bx, PY + 27, bw, 13, 6.5); ctx.fill();
  const hg = ctx.createLinearGradient(bx, PY + 27, bx, PY + 40);
  if (hpR > 0.6) { hg.addColorStop(0, '#6fdca0'); hg.addColorStop(1, '#2f9c62'); }
  else if (hpR > 0.3) { hg.addColorStop(0, '#f6c46a'); hg.addColorStop(1, '#dd8a2c'); }
  else { hg.addColorStop(0, '#f4876e'); hg.addColorStop(1, '#c53826'); }
  ctx.fillStyle = hg;
  roundRect(bx, PY + 27, Math.max(4, bw * hpR), 13, 6.5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 9.5px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(Math.ceil(Math.max(0, p.hp)) + ' / ' + p.maxHp, bx + bw - 8, PY + 37);

  // 技能与冷却
  const cd = Math.max(0, p.skillCd || 0);
  ctx.textAlign = 'left';
  ctx.font = '600 12px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = cd > 0 ? '#a4917a' : '#c14a25';
  ctx.fillText(keyLabel(KEYMAP.skill) + ' · ' + p.hero.skillName + (cd > 0 ? '  ' + cd.toFixed(1) + 's' : '  就绪'), bx, PY + 55);
  const cw = bw, cdR = cd > 0 ? (1 - cd / Math.max(0.01, p.hero.skillCd)) : 1;
  ctx.fillStyle = 'rgba(70,58,46,0.10)';
  roundRect(bx, PY + 59, cw, 6, 3); ctx.fill();
  ctx.fillStyle = cd > 0 ? '#cbbfa9' : '#e2673f';
  roundRect(bx, PY + 59, Math.max(2, cw * cdR), 6, 3); ctx.fill();

  // 体力
  ctx.fillStyle = 'rgba(70,58,46,0.10)';
  roundRect(bx, PY + 69, cw, 5, 2.5); ctx.fill();
  ctx.fillStyle = '#e8b04e';
  roundRect(bx, PY + 69, Math.max(2, cw * clamp(p.stamina / p.staminaMax, 0, 1)), 5, 2.5); ctx.fill();

  // 本局特性：卡片下方一排小胶囊
  if (p.taken && p.taken.length) {
    let tx = PX;
    ctx.font = '10.5px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    const maxN = Math.min(5, p.taken.length);
    for (let i = 0; i < maxN; i++) {
      const full = String(p.taken[i]);
      const nm = full.length > 4 ? full.slice(0, 4) : full;
      const tw = ctx.measureText(nm).width + 16;
      ctx.fillStyle = 'rgba(255,251,243,0.92)';
      roundRect(tx, PY + PH + 6, tw, 19, 9.5); ctx.fill();
      ctx.strokeStyle = 'rgba(206,182,148,0.55)'; ctx.lineWidth = 1;
      roundRect(tx, PY + PH + 6, tw, 19, 9.5); ctx.stroke();
      ctx.fillStyle = '#8a6742';
      ctx.fillText(nm, tx + 8, PY + PH + 19);
      tx += tw + 5;
    }
  }

  // ============ 顶部中央：计时胶囊 ============
  const cdW = 152, cdH = 48, cdx = HW / 2 - cdW / 2, cdy = 11;
  ctx.save();
  ctx.shadowColor = 'rgba(50,36,24,0.26)';
  ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  ctx.fillStyle = 'rgba(48,38,30,0.80)';
  roundRect(cdx, cdy, cdW, cdH, 24); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,236,206,0.22)'; ctx.lineWidth = 1.2;
  roundRect(cdx, cdy, cdW, cdH, 24); ctx.stroke();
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
  const boxH = 34 + rank.length * rowH + 8;
  const boxX = HW - boxW - 14, boxY = 124;
  ctx.save();
  ctx.shadowColor = 'rgba(50,36,24,0.18)';
  ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
  ctx.fillStyle = 'rgba(48,38,30,0.58)';
  roundRect(boxX, boxY, boxW, boxH, 15); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,238,210,0.18)'; ctx.lineWidth = 1;
  roundRect(boxX, boxY, boxW, boxH, 15); ctx.stroke();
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

  // ============ 击杀播报 ============
  ctx.textAlign = 'left';
  for (let i = 0; i < G.killFeed.length; i++) {
    const k2 = G.killFeed[i];
    ctx.globalAlpha = Math.min(1, k2.t);
    ctx.font = '11.5px "Microsoft YaHei", sans-serif';
    if (!k2.w) k2.w = ctx.measureText(k2.text).width;
    const yy = PY + PH + 34 + i * 24;
    ctx.fillStyle = 'rgba(48,38,30,0.66)';
    roundRect(PX, yy, k2.w + 26, 21, 10); ctx.fill();
    ctx.fillStyle = '#ffe9cf';
    ctx.fillText(k2.text, PX + 13, yy + 15);
    ctx.globalAlpha = 1;
  }

  // ============ 底部操作提示：开局 8 秒后淡出 ============
  const hintFade = clamp((G.timeLeft - (G.matchTime - 8)) / 2, 0, 1);
  if (hintFade > 0.02) {
    ctx.textAlign = 'center';
    const hintTxt = MOBILE
      ? '左下摇杆移动 · 右下按住攻击 · 翻滚 / 技能 · 右上暂停'
      : (keyLabel(KEYMAP.up) + keyLabel(KEYMAP.left) + keyLabel(KEYMAP.down) + keyLabel(KEYMAP.right)
        + ' 移动 · 鼠标瞄准 · 左键开火 · 右键或 ' + keyLabel(KEYMAP.skill) + ' 技能 · '
        + keyLabel(KEYMAP.dash) + (KEYMAP.dash === 'Space' ? '' : ' ') + '翻滚 · Esc 暂停');
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    const hintW = ctx.measureText(hintTxt).width;
    ctx.globalAlpha = hintFade * 0.8;
    ctx.fillStyle = 'rgba(48,38,30,0.62)';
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
  ctx.save();
  ctx.fillStyle = 'rgba(52,34,20,0.16)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e4';
  ctx.font = '800 78px "Microsoft YaHei", sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(70,44,24,0.35)';
  ctx.strokeText(n > 0 ? String(n) : '开始', VW / 2, VH * 0.34);
  ctx.fillStyle = '#fff1d8';
  ctx.fillText(n > 0 ? String(n) : '开始', VW / 2, VH * 0.34);
  ctx.font = '16px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,246,228,0.8)';
  ctx.fillText(MODES[curMode].name + ' · ' + MODES[curMode].desc, VW / 2, VH * 0.34 + 46);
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
  // 结算后世界层还定格在背景里，残留的飘字、子弹会从面板下面漏出来，看着像 bug
  G.bullets.length = 0;
  G.fx.length = 0;
  G.floats.length = 0;
  G.hurtFlash = 0;
  G.combo = 0;
  const rank = G.fighters.slice().sort((a, b) => b.score - a.score || b.kills - a.kills);
  const me = rank.indexOf(G.player) + 1;

  // 金币与经验：每局都给，名次越高越多
  const coinGain = 20 + G.player.kills * 14 + Math.max(0, 6 - me) * 6;
  const expGain = 18 + G.player.kills * 6;
  PROFILE.coins += coinGain;
  PROFILE.games += 1;
  addProfileExp(expGain);

  // 段位结算：第 1 加一分，第 2 不变，第 3 名及以后扣一分；扣到底就掉段
  let delta = 0, upTier = false, downTier = false, floorHit = false;
  const rankOn = !!MODES[curMode].rank;
  if (rankOn) {
    if (me === 1) { RANK.pts += 1; delta = 1; }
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
  document.getElementById('overTitle').textContent = me === 1 ? '第 1 名 · 胜' : '第 ' + me + ' 名';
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
  else if (delta > 0) rankMsg = '段位 +1 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (delta < 0) rankMsg = '段位 -1 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (floorHit) rankMsg = '已是最低段位 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;

  document.getElementById('overInfo').textContent =
    `本局 ${G.player.kills} 杀 · 得分 ${G.player.score} · 等级 ${G.player.level}　+${coinGain} 金币`;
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
  if (avg > 25.0) {
    slowStreak++; fastStreak = 0;
    if (slowStreak >= 3 && RENDER_SCALE > 0.92) {
      RENDER_SCALE = Math.max(0.92, RENDER_SCALE * 0.92);
      applyCanvasSize();
      slowStreak = 0;
    }
  } else if (avg < 12.8) {
    fastStreak++; slowStreak = 0;
    if (fastStreak >= 2 && RENDER_SCALE < 1) {
      RENDER_SCALE = Math.min(1, RENDER_SCALE / 0.88);
      applyCanvasSize();
      fastStreak = 0;
    }
  } else { slowStreak = 0; fastStreak = 0; }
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

  // 逻辑走固定步长：120Hz 屏不会跑快、掉帧也不会一下跳很远，手感才一致
  if (G.state === 'play') {
    const u0 = performance.now();
    accT += Math.min(raw, 0.1);
    let steps = 0;
    while (accT >= STEP && steps < 5 && G.state === 'play') {
      update(STEP);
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
    draw();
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
    im.src = 'art_' + h.id + '_v211.webp';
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
  set('heroSkillName', keyLabel(KEYMAP.skill) + ' · ' + (h.skillName || '技能') + '　冷却 ' + (h.skillCd || 0) + ' 秒');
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
  document.querySelectorAll('.modeCard').forEach(el => {
    el.onclick = () => {
      curMode = el.dataset.m;
      try { localStorage.setItem(MODE_KEY, curMode); } catch (e) { /* 忽略 */ }
      applyModeUI();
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
  setupKeys();
  setupAvatar();
  applyAvatar();
  setupChangelog();
  // ?mode=xx 时开局直接进对应模式，省一次点选
  if (/[?&]mode=[a-z0-9]+/.test(location.search)) {
    setTimeout(() => { try { Sound.init(); startMatch(pickedHero); } catch (e) { /* 忽略 */ } }, 260);
  }
  const ctlBtn = document.getElementById('ctlBtn');
  if (ctlBtn) {
    ctlBtn.onclick = () => {
      G.autoAim = !G.autoAim;
      try { localStorage.setItem('dh_autoaim', G.autoAim ? '1' : '0'); } catch (e) { /* 忽略 */ }
      applyControlUI();
    };
  }

// 键位设置面板：菜单里点"键位设置"，逐项按键改绑
function setupKeys() {
  if (IS_TOUCH) return;                       // 触屏用摇杆，不需要改键
  if (document.getElementById('keysBtn')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const ctl = document.getElementById('ctlBtn');
  const btn = document.createElement('button');
  btn.id = 'keysBtn';
  btn.textContent = '键位设置';
  btn.style.cssText = 'margin-top:10px;height:40px;padding:0 18px;border:1px solid #e6d5bd;border-radius:12px;'
    + 'background:#fffaf2;color:#5b4630;font-size:14px;cursor:pointer;font-family:"Microsoft YaHei",sans-serif;';
  if (ctl && ctl.parentNode) ctl.parentNode.insertBefore(btn, ctl.nextSibling);
  else menu.appendChild(btn);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;'
    + 'background:rgba(36,28,22,.55);z-index:70;';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(420px,86vw);max-height:86vh;overflow:auto;background:#fff8ef;border-radius:18px;'
    + 'padding:18px 18px 14px;box-shadow:0 18px 50px rgba(60,40,20,.35);font-family:"Microsoft YaHei",sans-serif;';
  box.innerHTML = '<div style="font-size:17px;font-weight:bold;color:#4a3728;">键位设置</div>'
    + '<div style="font-size:12px;color:#8b7561;margin:4px 0 12px;">点右边按钮，再按你想用的键。按 Esc 取消这一次修改。</div>'
    + '<div id="keysRows"></div>'
    + '<div style="display:flex;gap:10px;margin-top:14px;">'
    + '<button id="keysReset" style="flex:1;height:38px;border:0;border-radius:10px;background:#efe3d2;color:#5a4632;font-size:14px;cursor:pointer;">恢复默认</button>'
    + '<button id="keysDone" style="flex:1;height:38px;border:0;border-radius:10px;background:#e8a33c;color:#fff;font-size:14px;cursor:pointer;">完成</button>'
    + '</div>';
  layer.appendChild(box);
  document.body.appendChild(layer);

  const rows = box.querySelector('#keysRows');
  const ROWDEF = [['up', '前进'], ['down', '后退'], ['left', '左移'], ['right', '右移'], ['skill', '技能'], ['dash', '翻滚']];
  let listening = null;
  function refresh() {
    rows.innerHTML = '';
    ROWDEF.forEach(function (pair) {
      const a = pair[0], name = pair[1];
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:10px;margin:8px 0;';
      const lb = document.createElement('div');
      lb.textContent = name;
      lb.style.cssText = 'flex:1;font-size:14px;color:#6b5644;';
      const kb = document.createElement('button');
      kb.textContent = (listening === a) ? '按下新按键…' : keyLabel(KEYMAP[a]);
      kb.style.cssText = 'min-width:104px;height:34px;border:1px solid #e3d3bd;border-radius:9px;background:#fff;'
        + 'color:#46342a;font-size:14px;cursor:pointer;';
      kb.onclick = function () { listening = a; refresh(); };
      row.appendChild(lb);
      row.appendChild(kb);
      rows.appendChild(row);
    });
  }
  refresh();

  // 捕获阶段先截住：改键时不要让按键同时触发技能/暂停
  window.addEventListener('keydown', function (e) {
    if (!listening) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape') { listening = null; refresh(); return; }
    const act = listening;
    listening = null;
    // 同一个键被两个动作占了时，把原来那个退回默认，避免一键两用
    Object.keys(KD_DEF).forEach(function (k) {
      if (k !== act && KEYMAP[k] === e.code) KEYMAP[k] = KD_DEF[k];
    });
    KEYMAP[act] = e.code;
    saveKeys();
    refresh();
  }, true);

  box.querySelector('#keysDone').onclick = function () { listening = null; layer.style.display = 'none'; };
  box.querySelector('#keysReset').onclick = function () {
    KEYMAP = Object.assign({}, KD_DEF);
    saveKeys();
    refresh();
  };
  btn.onclick = function () { layer.style.display = 'flex'; refresh(); };
}


// 换头像：选图 -> 拖动 + 缩放取景 -> 存进档案，主界面和局内一起换
function setupAvatar() {
  if (document.getElementById('avaBtn')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const ctl = document.getElementById('ctlBtn');
  const btn = document.createElement('button');
  btn.id = 'avaBtn';
  btn.textContent = '换头像';
  btn.style.cssText = 'margin-top:10px;height:40px;padding:0 18px;border:1px solid #e6d5bd;border-radius:12px;'
    + 'background:#fffaf2;color:#5b4630;font-size:14px;cursor:pointer;font-family:"Microsoft YaHei",sans-serif;';
  if (ctl && ctl.parentNode) ctl.parentNode.insertBefore(btn, ctl.nextSibling);
  else menu.appendChild(btn);

  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.style.display = 'none';
  document.body.appendChild(file);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;'
    + 'background:rgba(36,28,22,.55);z-index:72;';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(360px,88vw);background:#fff8ef;border-radius:18px;padding:16px 16px 14px;'
    + 'box-shadow:0 18px 50px rgba(60,40,20,.35);font-family:"Microsoft YaHei",sans-serif;text-align:center;';
  box.innerHTML = '<div style="font-size:17px;font-weight:bold;color:#4a3728;">换头像</div>'
    + '<div style="font-size:12px;color:#8b7561;margin:4px 0 10px;">拖动调整位置，拉滑块缩放，圆框里就是最终效果。</div>'
    + '<canvas id="avaCv" width="240" height="240" style="width:240px;height:240px;border-radius:50%;'
    + 'touch-action:none;cursor:grab;background:#3a2b22;"></canvas>'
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
  const SIZE = 240;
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
      g.imageSmoothingQuality = 'high';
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
    cvEl.style.cursor = 'grabbing';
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
  const drop = function () { drag = null; cvEl.style.cursor = 'grab'; };
  cvEl.addEventListener('pointerup', drop);
  cvEl.addEventListener('pointercancel', drop);

  zoom.addEventListener('input', function () {
    zoomS = parseInt(zoom.value, 10) / 100;
    // 缩放围绕圆心，避免图跑飞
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
      im.onload = function () { img = im; zoom._prev = 1; fit(); };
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

  btn.onclick = function () {
    zoom._prev = 1;
    if (!img && PROFILE.avatar) {
      const im = new Image();
      im.onload = function () { img = im; fit(); };
      im.src = PROFILE.avatar;
    } else {
      draw();
    }
    layer.style.display = 'flex';
  };
}


function setupChangelog() {
// 更新记录：和电脑版的"版本记录"面板对齐，玩家能看见每次改了什么
const LOG_ITEMS = [
  ['v2.10', '局内 HUD 排版精修', [
    '排名面板行距放宽、字号上调，六人名单一眼分清',
    '左上属性与技能行字号加大，血条、冷却、体力不再挤在一起',
    '顶部计时胶囊副标题字号上调，读起来不费劲',
  ]],
  ['v2.9', '网页版和手机版换成同一套引擎', [
    '补齐六个模式：新手引导三档、限时死斗、3v3 推塔、娱乐模式、狂潮混战、极速乱斗',
    '局内角色改用高清帧图集，一张图切所有动作，不再是一格一格的低像素贴图',
    '能自己改键位：前进后退左右、技能、翻滚都能换，改完提示条和 HUD 跟着变',
    '主页头像可以自己传图，拖动选位置、拉滑块调大小，圆形框里是什么就存什么',
    '修好键盘翻滚：以前只有触屏按钮能滚，按空格其实没反应',
    '自动瞄准按端给默认值：手机开、电脑关（用鼠标自己瞄），随时可切',
  ]],
  ['v2.8', '手机版帧图集化 + 清晰度上调', [
    '137 张散图合成一张 frames.webp，首屏加载与解码压力大幅下降',
    '画布像素比上限 2.0→2.2，降档下限 0.86→0.92，卡一下不会一路糊下去',
  ]],
  ['v2.7', '推塔与教学', [
    '每边三塔、塔自动射击、拆塔即胜，3v3 六人名单按队伍着色',
    '教学三档，每档 1 分钟，从移动射击到隐藏规则',
  ]],
];

  if (document.getElementById('logBtn')) return;
  const menu = document.getElementById('menu');
  if (!menu) return;
  const ctl = document.getElementById('ctlBtn');
  const btn = document.createElement('button');
  btn.id = 'logBtn';
  btn.textContent = '更新记录';
  btn.style.cssText = 'margin-top:10px;height:40px;padding:0 18px;border:1px solid #e6d5bd;border-radius:12px;'
    + 'background:#fffaf2;color:#5b4630;font-size:14px;cursor:pointer;font-family:"Microsoft YaHei",sans-serif;';
  if (ctl && ctl.parentNode) ctl.parentNode.insertBefore(btn, ctl.nextSibling);
  else menu.appendChild(btn);

  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;'
    + 'background:rgba(36,28,22,.55);z-index:73;';
  const box = document.createElement('div');
  box.style.cssText = 'width:min(480px,90vw);max-height:82vh;overflow:auto;background:#fff8ef;border-radius:18px;'
    + 'padding:18px;box-shadow:0 18px 50px rgba(60,40,20,.35);font-family:"Microsoft YaHei",sans-serif;';
  let html = '<div style="font-size:17px;font-weight:bold;color:#4a3728;margin-bottom:10px;">更新记录</div>';
  LOG_ITEMS.forEach(function (it) {
    html += '<div style="margin-bottom:14px;"><div style="font-size:14px;color:#b4741f;">'
      + it[0] + ' · ' + it[1] + '</div>';
    it[2].forEach(function (line) {
      html += '<div style="font-size:13px;color:#6b5644;line-height:1.7;padding-left:2px;">· ' + line + '</div>';
    });
    html += '</div>';
  });
  html += '<button id="logClose" style="width:100%;height:38px;border:0;border-radius:10px;background:#e8a33c;'
    + 'color:#fff;font-size:14px;cursor:pointer;">知道了</button>';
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
    for (const f of G.fighters) {
      if (!f.alive || f.team === t.team) continue;
      const d = Math.hypot(f.x - t.x, f.y - t.y);
      if (d < bd) { bd = d; best = f; }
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

window.addEventListener('load', boot);