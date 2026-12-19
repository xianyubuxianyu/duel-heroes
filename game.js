/* 斗英雄 · 网页版 v0.1
 * 单页 HTML5 版本，用于浏览器与 H5 平台。
 * 数值基准取自桌面版：1 心 = 20 血，基础移速 120 px/s，翻滚体力 50/每次 15。
 */

'use strict';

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
let IS_TOUCH = detectTouch();
window.addEventListener('error', ev => {
  if (DEBUG) document.title = 'ERR|' + ev.message + '|' + (ev.lineno || '');
});

const VW = 1280, VH = 720;          // 逻辑分辨率
const WORLD_W = 2400, WORLD_H = 1800;
const MATCH_TIME = 180;             // 死斗 3 分钟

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
  { id:'scout',  name:'游侠斥候', tag:'金币', color:'#cea870', hearts:4, weapon:'bow',      spd:1.08, dashRed:0.40, dashCost:9,  skill:'blink',       skillCd:5.0,  skillName:'疾影',     cost:380,  desc:'最便宜的机动位，跑得快、滚得勤，全靠走位躲弹', passive:'轻装 · 翻滚耗体力 9、距离 +15%、减伤 40%' },
  { id:'green',  name:'青鸾',     tag:'金币', color:'#48a89e', hearts:4, weapon:'bow',      spd:1.04, dashRed:0.30, dashCost:15, skill:'rain',        skillCd:9.5,  skillName:'青羽箭雨', cost:650,  desc:'女弓手 · 触爆箭，走位轻盈，箭尖开花', passive:'触爆箭 · 命中溅射，翻滚后 1.5 秒提速 12%' },
  { id:'wizard', name:'蓝袍巫师', tag:'金币', color:'#5c80e0', hearts:4, weapon:'fireball', spd:1.00, dashRed:0.30, dashCost:15, skill:'nova',        skillCd:6.5,  skillName:'霜环',     cost:1100, desc:'初始火球，命中即炸，群伤强', passive:'法盾 · 起步 1 层护身盾', kitShield:1 },
  { id:'laser',  name:'镭射眼',   tag:'金币', color:'#e25858', hearts:5, weapon:'laser',    spd:1.00, dashRed:0.30, dashCost:15, skill:'fan',         skillCd:10.0, skillName:'三棱光',   cost:1800, desc:'初始激光，瞬发命中，可穿墙', passive:'初始激光 · 可穿墙' },
  { id:'gunner', name:'机炮手',   tag:'金币', color:'#bc985c', hearts:5, weapon:'shotgun',  spd:1.00, dashRed:0.30, dashCost:15, skill:'burst',       skillCd:8.0,  skillName:'火力压制', cost:2400, desc:'贴脸霰弹，一喷一片，靠站桩压人', passive:'霰弹体质 · 五心站桩' },
  { id:'knife',  name:'赤面刀客', tag:'金币', color:'#c64a4a', hearts:4, weapon:'blade',    spd:1.00, dashRed:0.30, dashCost:15, skill:'slash',       skillCd:9.0,  skillName:'居合',     cost:3200, desc:'近战短刀，贴脸横斩，一刀可斩多人', passive:'刀客 · 起步 1 把环刃、近战挥砍范围 +10%', kitOrbit:1 },
  { id:'snow',   name:'雪女',     tag:'金币', color:'#96d2f0', hearts:4, weapon:'frost',    spd:1.00, dashRed:0.30, dashCost:15, skill:'blizzard',    skillCd:9.0,  skillName:'极寒领域', cost:4600, desc:'冰锥减速流，用控制换生存', passive:'冰霜护体 · 受伤 -12%，起步自带冰圈', dmgReduce:0.12 },
  { id:'pyro',   name:'炼金毒师', tag:'金币', color:'#a8c450', hearts:4, weapon:'poison',   spd:1.00, dashRed:0.30, dashCost:15, skill:'gascloud',    skillCd:10.0, skillName:'毒雾',     cost:6000, desc:'毒镖叠伤，靠持续的毒把血磨干', passive:'毒雾体质 · 中毒更狠' },
  { id:'jugg',   name:'重装炮台', tag:'金币', color:'#a8b0be', hearts:7, weapon:'grenade',  spd:0.93, dashRed:0.30, dashCost:15, skill:'grenade5',    skillCd:15.0, skillName:'弹幕轰炸', cost:8400, desc:'七心重甲，手雷洗地，走得慢但扛得住', passive:'重甲 · 受伤 -11%', dmgReduce:0.11 },
  { id:'bat',    name:'老爷',     tag:'钻石', color:'#565c6e', hearts:5, weapon:'shuriken', spd:1.00, dashRed:0.30, dashCost:15, skill:'smoke',       skillCd:12.0, skillName:'烟雾弹',   cost:40,   desc:'五心均衡，自带飞镖，正面硬刚', passive:'均衡五心 · 飞镖穿透', gem:true },
  { id:'gears',  name:'机械师',   tag:'钻石', color:'#c8965a', hearts:5, weapon:'mine',     spd:1.00, dashRed:0.30, dashCost:15, skill:'minefield',   skillCd:8.5,  skillName:'布雷',     cost:70,   desc:'地雷流，靠预判与走位收人头', passive:'工兵直觉 · 拾取范围 +120', magnet:212, gem:true },
  { id:'wukong', name:'孙悟空',   tag:'钻石', color:'#f0ba50', hearts:5, weapon:'staff',    spd:1.00, dashRed:0.30, dashCost:15, skill:'sweep',       skillCd:10.0, skillName:'如意金箍', cost:96,   desc:'金箍棒横扫成片，一棍扫开一条路', passive:'筋斗云 · 翻滚距离 +18%', gem:true },
  { id:'chrono', name:'时之沙漏', tag:'钻石', color:'#7ed6d6', hearts:5, weapon:'chain',    spd:1.00, dashRed:0.30, dashCost:15, skill:'slowtime',    skillCd:14.0, skillName:'时间凝滞', cost:160,  desc:'链电锁人，靠减速把对手拖进自己的节奏', passive:'时感 · 技能冷却 -10%', gem:true },
  { id:'reaper', name:'死神',     tag:'钻石', color:'#7e64b0', hearts:4, weapon:'scythe',   spd:1.00, dashRed:0.30, dashCost:15, skill:'harvest',     skillCd:10.0, skillName:'收割',     cost:200,  desc:'四心近战，可穿墙移动，镰刀大扇形横扫', passive:'穿墙移动 · 镰刀命中回血 8%', gem:true },
  { id:'titan',  name:'远古石像', tag:'钻石', color:'#96949c', hearts:7, weapon:'axe',      spd:0.93, dashRed:0.30, dashCost:15, skill:'quakestomp',  skillCd:10.5, skillName:'碎地',     cost:240,  desc:'七心巨斧，砸地就把人震开，慢但压得住场', passive:'石肤 · 受伤 -14%', dmgReduce:0.14, gem:true },
  { id:'seraph', name:'星辉圣女', tag:'典藏', color:'#cedeff', hearts:5, weapon:'sermon',   spd:0.98, dashRed:0.30, dashCost:15, skill:'halo',        skillCd:15.0, skillName:'月华领域', cost:999,  desc:'五心典藏法仪，圣言唤来两名信徒', passive:'星辉庇护 · 受伤 -12%，施放月华后自身提速', dmgReduce:0.12, gem:true },
];

// ---------- 角色帧图（与桌面版同一套三维渲染帧，8 帧行走 + 4~6 帧出手） ----------
const SPR = { walk: {}, atk: {}, count: 0, ready: false };
const ATLAS = {"w":1600,"h":1086,"frames":{"w_bat_0":[0,0,86,84],"w_bat_1":[88,0,86,84],"w_bat_2":[176,0,86,84],"w_bat_3":[264,0,86,84],"w_bat_4":[352,0,86,84],"w_bat_5":[440,0,86,84],"w_bat_6":[528,0,86,84],"w_bat_7":[616,0,86,84],"w_chrono_0":[704,0,61,84],"w_chrono_1":[767,0,61,84],"w_chrono_2":[830,0,61,84],"w_chrono_3":[893,0,61,84],"w_chrono_4":[956,0,61,84],"w_chrono_5":[1019,0,61,84],"w_chrono_6":[1082,0,61,84],"w_chrono_7":[1145,0,61,84],"w_gears_0":[1208,0,61,84],"w_gears_1":[1271,0,61,84],"w_gears_2":[1334,0,61,84],"w_gears_3":[1397,0,61,84],"w_gears_4":[1460,0,61,84],"w_gears_5":[1523,0,61,84],"w_gears_6":[0,86,61,84],"w_gears_7":[63,86,61,84],"w_green_0":[126,86,67,84],"w_green_1":[195,86,67,84],"w_green_2":[264,86,67,84],"w_green_3":[333,86,67,84],"w_green_4":[402,86,67,84],"w_green_5":[471,86,67,84],"w_green_6":[540,86,67,84],"w_green_7":[609,86,67,84],"w_gunner_0":[678,86,79,84],"w_gunner_1":[759,86,79,84],"w_gunner_2":[840,86,79,84],"w_gunner_3":[921,86,79,84],"w_gunner_4":[1002,86,79,84],"w_gunner_5":[1083,86,79,84],"w_gunner_6":[1164,86,79,84],"w_gunner_7":[1245,86,79,84],"w_jugg_0":[1326,86,61,84],"w_jugg_1":[1389,86,61,84],"w_jugg_2":[1452,86,61,84],"w_jugg_3":[1515,86,61,84],"w_jugg_4":[0,172,61,84],"w_jugg_5":[63,172,61,84],"w_jugg_6":[126,172,61,84],"w_jugg_7":[189,172,61,84],"w_knife_0":[252,172,84,84],"w_knife_1":[338,172,84,84],"w_knife_2":[424,172,66,84],"w_knife_3":[492,172,66,84],"w_knife_4":[560,172,66,84],"w_knife_5":[628,172,66,84],"w_knife_6":[696,172,66,84],"w_knife_7":[764,172,66,84],"w_laser_0":[832,172,70,84],"w_laser_1":[904,172,70,84],"w_laser_2":[976,172,70,84],"w_laser_3":[1048,172,70,84],"w_laser_4":[1120,172,70,84],"w_laser_5":[1192,172,70,84],"w_laser_6":[1264,172,70,84],"w_laser_7":[1336,172,70,84],"w_ninja_0":[1408,172,61,84],"w_ninja_1":[1471,172,61,84],"w_ninja_2":[1534,172,61,84],"w_ninja_3":[0,258,61,84],"w_ninja_4":[63,258,61,84],"w_ninja_5":[126,258,61,84],"w_ninja_6":[189,258,61,84],"w_ninja_7":[252,258,61,84],"w_pyro_0":[315,258,65,84],"w_pyro_1":[382,258,65,84],"w_pyro_2":[449,258,65,84],"w_pyro_3":[516,258,65,84],"w_pyro_4":[583,258,65,84],"w_pyro_5":[650,258,65,84],"w_pyro_6":[717,258,65,84],"w_pyro_7":[784,258,65,84],"w_reaper_0":[851,258,91,84],"w_reaper_1":[944,258,91,84],"w_reaper_2":[1037,258,91,84],"w_reaper_3":[1130,258,91,84],"w_reaper_4":[1223,258,91,84],"w_reaper_5":[1316,258,91,84],"w_reaper_6":[1409,258,91,84],"w_reaper_7":[1502,258,91,84],"w_scout_0":[0,344,68,84],"w_scout_1":[70,344,68,84],"w_scout_2":[140,344,68,84],"w_scout_3":[210,344,68,84],"w_scout_4":[280,344,68,84],"w_scout_5":[350,344,68,84],"w_scout_6":[420,344,68,84],"w_scout_7":[490,344,68,84],"w_snow_0":[560,344,60,84],"w_snow_1":[622,344,60,84],"w_snow_2":[684,344,60,84],"w_snow_3":[746,344,60,84],"w_snow_4":[808,344,60,84],"w_snow_5":[870,344,60,84],"w_snow_6":[932,344,60,84],"w_snow_7":[994,344,60,84],"w_titan_0":[1056,344,93,84],"w_titan_1":[1151,344,93,84],"w_titan_2":[1246,344,93,84],"w_titan_3":[1341,344,93,84],"w_titan_4":[1436,344,93,84],"w_titan_5":[0,430,93,84],"w_titan_6":[95,430,93,84],"w_titan_7":[190,430,93,84],"w_wizard_0":[285,430,68,84],"w_wizard_1":[355,430,68,84],"w_wizard_2":[425,430,68,84],"w_wizard_3":[495,430,68,84],"w_wizard_4":[565,430,68,84],"w_wizard_5":[635,430,68,84],"w_wizard_6":[705,430,68,84],"w_wizard_7":[775,430,68,84],"w_wukong_0":[845,430,84,84],"w_wukong_1":[931,430,84,84],"w_wukong_2":[1017,430,84,84],"w_wukong_3":[1103,430,84,84],"w_wukong_4":[1189,430,84,84],"w_wukong_5":[1275,430,84,84],"w_wukong_6":[1361,430,84,84],"w_wukong_7":[1447,430,84,84],"wa_bat_0":[0,516,91,84],"wa_bat_1":[93,516,91,84],"wa_bat_2":[186,516,91,84],"wa_bat_3":[279,516,91,84],"wa_chrono_0":[372,516,91,84],"wa_chrono_1":[465,516,91,84],"wa_chrono_2":[558,516,91,84],"wa_chrono_3":[651,516,91,84],"wa_gears_0":[744,516,77,84],"wa_gears_1":[823,516,77,84],"wa_gears_2":[902,516,77,84],"wa_gears_3":[981,516,77,84],"wa_green_0":[1060,516,93,84],"wa_green_1":[1155,516,93,84],"wa_green_2":[1250,516,93,84],"wa_green_3":[1345,516,93,84],"wa_gunner_0":[1440,516,88,84],"wa_gunner_1":[0,602,88,84],"wa_gunner_2":[90,602,88,84],"wa_gunner_3":[180,602,88,84],"wa_jugg_0":[270,602,89,84],"wa_jugg_1":[361,602,89,84],"wa_jugg_2":[452,602,89,84],"wa_jugg_3":[543,602,89,84],"wa_knife_0":[634,602,101,84],"wa_knife_1":[737,602,101,84],"wa_knife_2":[840,602,101,84],"wa_knife_3":[943,602,101,84],"wa_knife_4":[1046,602,101,84],"wa_knife_5":[1149,602,101,84],"wa_laser_0":[1252,602,89,84],"wa_laser_1":[1343,602,89,84],"wa_laser_2":[1434,602,89,84],"wa_laser_3":[0,688,89,84],"wa_ninja_0":[91,688,84,84],"wa_ninja_1":[177,688,84,84],"wa_ninja_2":[263,688,84,84],"wa_ninja_3":[349,688,84,84],"wa_pyro_0":[435,688,95,84],"wa_pyro_1":[532,688,95,84],"wa_pyro_2":[629,688,95,84],"wa_pyro_3":[726,688,95,84],"wa_reaper_0":[823,688,95,84],"wa_reaper_1":[920,688,95,84],"wa_reaper_2":[1017,688,95,84],"wa_reaper_3":[1114,688,95,84],"wa_reaper_4":[1211,688,95,84],"wa_scout_0":[1308,688,89,84],"wa_scout_1":[1399,688,89,84],"wa_scout_2":[1490,688,89,84],"wa_scout_3":[0,774,89,84],"wa_snow_0":[91,774,94,84],"wa_snow_1":[187,774,94,84],"wa_snow_2":[283,774,94,84],"wa_snow_3":[379,774,94,84],"wa_titan_0":[475,774,91,84],"wa_titan_1":[568,774,91,84],"wa_titan_2":[661,774,91,84],"wa_titan_3":[754,774,91,84],"wa_titan_5":[847,774,91,84],"wa_wizard_0":[940,774,84,84],"wa_wizard_1":[1026,774,84,84],"wa_wizard_2":[1112,774,84,84],"wa_wizard_3":[1198,774,84,84],"wa_wukong_0":[1284,774,93,84],"wa_wukong_1":[1379,774,93,84],"wa_wukong_2":[1474,774,93,84],"wa_wukong_3":[0,860,93,84],"wa_wukong_4":[95,860,93,84],"av_bat":[190,860,112,112],"av_chrono":[304,860,112,112],"av_gears":[418,860,112,112],"av_green":[532,860,112,112],"av_gunner":[646,860,112,112],"av_jugg":[760,860,112,112],"av_knife":[874,860,112,112],"av_laser":[988,860,112,112],"av_ninja":[1102,860,112,112],"av_pyro":[1216,860,112,112],"av_reaper":[1330,860,112,112],"av_scout":[1444,860,112,112],"av_seraph":[0,974,112,112],"av_snow":[114,974,112,112],"av_titan":[228,974,112,112],"av_wizard":[342,974,112,112],"av_wukong":[456,974,112,112]}};

const SPR_ALIAS = { blade: 'knife' };
const ATK_FRAMES = { knife: 6, reaper: 5, titan: 5, wukong: 5 };
function sprKey(hero) { return SPR_ALIAS[hero.id] || hero.id; }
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
  { id:'skill',  name:'心法',     desc:'技能冷却 -20%',             apply: f => f.mods.skillCd += 0.2 },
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
    const t0 = ac.currentTime;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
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
let viewScale = 1, viewX = 0, viewY = 0;

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VW * dpr);
  canvas.height = Math.round(VH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const stage = document.getElementById('stage');
  const sw = (stage && stage.clientWidth) || window.innerWidth || VW;
  const sh = (stage && stage.clientHeight) || window.innerHeight || VH;
  // 等比铺满可用空间，同时不超过平台给定的上限（4399 的 800×600）
  let s = Math.min(sw / VW, sh / VH);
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
    // 画面很小时（4399 的 800×600 容器、手机横屏）切成紧凑排版，免得菜单被裁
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
  time: 0, timeLeft: MATCH_TIME,
  fighters: [], bullets: [], pickups: [], fx: [], obstacles: [],
  player: null,
  cam: { x: 0, y: 0 },
  mouse: { x: VW / 2, y: VH / 2 },
  mouseDown: false,
  hurtFlash: 0,
  shake: 0,
  keys: {},
  paused: false,
  choosing: false,           // 选卡中
  cardOptions: [],
  frozen: false,
  killFeed: [],
  startCountdown: 3.2,
  overT: 0,
};

function buildObstacles() {
  // 与桌面版风格一致：矩形掩体，分布在中场
  const list = [
    [520, 300, 260, 110], [820, 620, 200, 200], [1180, 240, 300, 120],
    [1520, 520, 180, 280], [1880, 300, 240, 140], [300, 780, 200, 240],
    [700, 980, 260, 110], [1120, 760, 160, 160], [1420, 980, 300, 120],
    [1820, 900, 220, 200], [980, 1300, 240, 120], [1560, 1320, 260, 120],
    [420, 1350, 200, 200], [2060, 1200, 160, 240],
  ];
  G.obstacles = list.map(([x, y, w, h]) => ({ x, y, w, h, hue: (x + y) % 3 }));

  // 地面装饰：确定性伪随机，随机种子固定，保证每次一样
  let seed = 20261218;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  G.deco = [];
  for (let i = 0; i < 260; i++) {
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
function makeFighter(hero, isPlayer, name) {
  const spot = isPlayer
    ? { x: WORLD_W / 2, y: WORLD_H / 2 }
    : randomFreeSpot(20);
  const baseHp = hero.hearts * 20;
  return {
    hero, isPlayer, name: name || hero.name,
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
    shield: 0, regenAcc: 0,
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
  // 补到 6 人
  while (others.length < 5) others.push(HEROES[Math.floor(Math.random() * HEROES.length)]);
  const names = ['阿岚', '青柠', '老K', '冬瓜茶', '十七', '夜半三点', 'Milo', 'Eric'];
  for (let i = 0; i < 5; i++) {
    const h = others[i % others.length];
    G.fighters.push(makeFighter(h, false, names[i % names.length]));
  }
  G.bullets = []; G.pickups = []; G.fx = []; G.killFeed = [];
  for (let i = 0; i < 34; i++) { const s = randomFreeSpot(12); G.pickups.push({ kind: 'exp', x: s.x, y: s.y, r: 11, ph: rand(0, 6.28) }); }
  for (let i = 0; i < 6; i++) { const s = randomFreeSpot(12); G.pickups.push({ kind: 'heart', x: s.x, y: s.y, r: 13, ph: rand(0, 6.28) }); }
  const pStart = randomFreeSpot(34);
  G.player.x = pStart.x; G.player.y = pStart.y;
  // 出生点按圆周均分，避免开局挤成一团
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  let idx = 0;
  for (const f of G.fighters) {
    if (f.isPlayer) continue;
    const a = (idx / 5) * Math.PI * 2 + 0.35;
    idx++;
    for (let r = 620; r > 200; r -= 60) {
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.78;
      if (!blockedAt(x, y, 30)) { f.x = clamp(x, 60, WORLD_W - 60); f.y = clamp(y, 60, WORLD_H - 60); break; }
    }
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
    return;
  }
  target.hp -= amount;
  target.hitFlash = 0.12;
  if (target.isPlayer) { G.hurtFlash = Math.min(0.5, G.hurtFlash + 0.25); G.shake = Math.max(G.shake, 3); Sound.hurt(); }
  if (from && from.mods.vamp > 0) from.hp = Math.min(from.maxHp, from.hp + amount * from.mods.vamp);
  if (target.hp <= 0) killFighter(target, from);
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
  const cd = f.hero.skillCd * (1 - f.mods.skillCd);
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
canvas.addEventListener('mousedown', e => { if (e.button === 0) G.mouseDown = true; if (e.button === 2) { if (G.state === 'play' && !G.choosing) useSkill(G.player, G.player.aim); } });
window.addEventListener('mouseup', () => { G.mouseDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 触屏：左半屏摇杆，右半屏射击
const touch = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, firing: false, aimX: 0, aimY: 0 };
function touchStart(e) {
  for (const t of e.changedTouches) {
    const r = canvas.getBoundingClientRect();
    const px = (t.clientX - r.left) / r.width * VW, py = (t.clientY - r.top) / r.height * VH;
    if (px < VW * 0.5 && !touch.active) {
      touch.active = true; touch.id = t.identifier; touch.ox = px; touch.oy = py; touch.x = px; touch.y = py;
    } else {
      touch.firing = true; touch.aimX = px; touch.aimY = py;
    }
  }
  e.preventDefault();
}
function touchMove(e) {
  for (const t of e.changedTouches) {
    const r = canvas.getBoundingClientRect();
    const px = (t.clientX - r.left) / r.width * VW, py = (t.clientY - r.top) / r.height * VH;
    if (t.identifier === touch.id) { touch.x = px; touch.y = py; }
    else if (touch.firing) { touch.aimX = px; touch.aimY = py; }
  }
  e.preventDefault();
}
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === touch.id) { touch.active = false; touch.id = null; }
    else touch.firing = false;
  }
  e.preventDefault();
}
canvas.addEventListener('touchstart', touchStart, { passive: false });
canvas.addEventListener('touchmove', touchMove, { passive: false });
canvas.addEventListener('touchend', touchEnd, { passive: false });
canvas.addEventListener('touchcancel', touchEnd, { passive: false });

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

  G.timeLeft -= dt;
  if (G.timeLeft <= 0) { G.timeLeft = 0; endMatch(); return; }

  for (const f of G.fighters) updateFighter(f, dt);
  separateFighters();
  updateBullets(dt);
  updatePickups(dt);
  updateFx(dt);
  for (let i = G.killFeed.length - 1; i >= 0; i--) { G.killFeed[i].t -= dt; if (G.killFeed[i].t <= 0) G.killFeed.splice(i, 1); }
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
  let mx = 0, my = 0;
  if (G.keys['KeyA'] || G.keys['ArrowLeft']) mx -= 1;
  if (G.keys['KeyD'] || G.keys['ArrowRight']) mx += 1;
  if (G.keys['KeyW'] || G.keys['ArrowUp']) my -= 1;
  if (G.keys['KeyS'] || G.keys['ArrowDown']) my += 1;

  // 触屏摇杆
  if (touch.active) {
    const dx = touch.x - touch.ox, dy = touch.y - touch.oy;
    const d = Math.hypot(dx, dy);
    if (d > 8) { mx = dx / d; my = dy / d; }
  }

  // 瞄准：鼠标优先，其次触屏（触屏优先自动锁定最近的对手）
  const camX = f.x - G.cam.x, camY = f.y - G.cam.y;
  if (touch.firing) {
    let best = null, bd = 620 * 620;
    for (let i = 0; i < G.fighters.length; i++) {
      const o = G.fighters[i];
      if (o === f || !o.alive) continue;
      const dx = o.x - f.x, dy = o.y - f.y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = o; }
    }
    if (best) f.aim = Math.atan2(best.y - f.y, best.x - f.x);
    else f.aim = Math.atan2(touch.aimY - camY, touch.aimX - camX);
  } else {
    f.aim = Math.atan2(G.mouse.y - camY, G.mouse.x - camX);
  }

  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; }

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

  if (G.keys['Space'] && f.dashT <= 0) {
    const ang = (mx || my) ? Math.atan2(my, mx) : f.aim;
    tryDash(f, ang);
  }

  // 开火
  const firing = G.mouseDown || touch.firing;
  if (firing && f.atkCd <= 0) {
    fireWeapon(f, f.aim, false);
    f.atkCd = f.weapon.cd / (1 + f.mods.rate);
    f.muzzle = 0.08;
  }

  // 拾取范围（玩家自己走过去）
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const p = G.pickups[i];
    const d = Math.hypot(p.x - f.x, p.y - f.y);
    const grab = 26 + f.mods.pickup;
    if (d < grab) applyPickup(f, p, i);
  }
}

function tryDash(f, angle, mx, my) {
  if (!isFinite(angle)) angle = f.aim;
  const cost = Math.max(4, f.hero.dashCost - (f.mods.dashCut || 0));
  if (f.stamina < cost) return;
  f.stamina -= cost;
  f.staminaRegen = 0.5;
  f.dashT = 0.16;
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
  let best = null, bestD = Infinity;
  for (const e of G.fighters) {
    if (e === f || !e.alive) continue;
    const d = dist2(e.x, e.y, f.x, f.y);
    if (d < bestD) { bestD = d; best = e; }
  }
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
    if (f.atkCd <= 0 && d < f.weapon.range * 1.05 && ai.react <= 0) {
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
    // 撞人
    let hit = null;
    for (const f of G.fighters) {
      if (f === b.owner || !f.alive) continue;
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
  for (const f of G.fighters) {
    if (f === b.owner || !f.alive) continue;
    const d = Math.hypot(f.x - b.x, f.y - b.y);
    if (d < radius + f.r) {
      const k = 1 - Math.min(1, d / (radius + f.r)) * 0.5;
      damage(f, b.dmg * k, b.owner);
    }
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
  const tx = clamp(p.x - VW / 2, 0, WORLD_W - VW);
  const ty = clamp(p.y - VH / 2, 0, WORLD_H - VH);
  G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 7);
  G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 7);
}

// ---------- 渲染 ----------
function draw() {
  ctx.clearRect(0, 0, VW, VH);
  if (G.state === 'menu') { drawMenuBg(); return; }

  ctx.save();
  const sh = G.shake;
  ctx.translate(-Math.round(G.cam.x) + (sh > 0 ? rand(-sh, sh) : 0), -Math.round(G.cam.y) + (sh > 0 ? rand(-sh, sh) : 0));

  drawFloor();
  drawPickups();
  drawBullets();
  drawFx();
  // 障碍与角色按脚底 y 混排，站在台子后面的角色会被台子挡住下半身
  const items = [];
  for (const o of G.obstacles) items.push({ y: o.y + o.h, o });
  for (const f of G.fighters) items.push({ y: f.y + 26, f });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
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

  drawVignette();
  drawHUD();
  if (G.hurtFlash > 0.01) {
    const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.34, VW / 2, VH / 2, VH * 0.8);
    g.addColorStop(0, 'rgba(198,52,38,0)');
    g.addColorStop(1, 'rgba(198,52,38,' + (G.hurtFlash * 0.75).toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
  }
  if (G.state === 'play' && !G.player.alive) drawDeath();
  if (G.startCountdown > 0 && G.state === 'play') drawCountdown();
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

function drawFloor() {
  // 沙地底色 + 大块色斑
  ctx.fillStyle = '#f2e6cf';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const blobs = [
    [0, 0, 700, 500, 'rgba(226,206,170,0.35)'],
    [900, 100, 800, 600, 'rgba(240,226,196,0.5)'],
    [1500, 900, 900, 800, 'rgba(228,210,176,0.32)'],
    [200, 1200, 700, 600, 'rgba(240,228,200,0.4)'],
    [1900, 200, 500, 500, 'rgba(226,206,170,0.28)'],
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b[0] + b[2] / 2, b[1] + b[3] / 2, 20, b[0] + b[2] / 2, b[1] + b[3] / 2, b[2] / 1.6);
    g.addColorStop(0, b[4]);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b[0], b[1], b[2], b[3]);
  }

  // 装饰物（只画视口范围内的）
  for (const d of G.deco) {
    if (d.x < G.cam.x - 30 || d.x > G.cam.x + VW + 30 || d.y < G.cam.y - 30 || d.y > G.cam.y + VH + 30) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.scale(d.s, d.s);
    if (d.kind === 'grass') {
      ctx.strokeStyle = 'rgba(150,170,120,0.55)';
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 5, 2);
        ctx.quadraticCurveTo(i * 6, -6, i * 8 + 2, -11);
        ctx.stroke();
      }
    } else if (d.kind === 'stone') {
      ctx.fillStyle = 'rgba(190,175,150,0.55)';
      ctx.beginPath(); ctx.ellipse(0, 0, 7, 5, 0, 0, 6.28); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(-1.6, -1.4, 3, 2, 0, 0, 6.28); ctx.fill();
    } else if (d.kind === 'sand') {
      ctx.fillStyle = 'rgba(214,196,164,0.5)';
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 6, 0, 0, 6.28); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(226,160,150,0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(Math.cos(i * 2.1) * 4, Math.sin(i * 2.1) * 4, 2.4, 0, 6.28);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(240,220,150,0.7)';
      ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, 6.28); ctx.fill();
    }
    ctx.restore();
  }

  // 淡格线，只作空间参考
  ctx.strokeStyle = 'rgba(196,172,136,0.16)';
  ctx.lineWidth = 1;
  const step = 160;
  const x0 = Math.floor(G.cam.x / step) * step, y0 = Math.floor(G.cam.y / step) * step;
  ctx.beginPath();
  for (let x = x0; x < G.cam.x + VW + step; x += step) { ctx.moveTo(x, G.cam.y); ctx.lineTo(x, G.cam.y + VH); }
  for (let y = y0; y < G.cam.y + VH + step; y += step) { ctx.moveTo(G.cam.x, y); ctx.lineTo(G.cam.x + VW, y); }
  ctx.stroke();

  // 世界边界：矮墙
  ctx.strokeStyle = 'rgba(186,162,124,0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
}

function drawOneObstacle(o) {
  {
    if (o.x > G.cam.x + VW + 40 || o.y > G.cam.y + VH + 40 || o.x + o.w < G.cam.x - 40 || o.y + o.h < G.cam.y - 40) return;
    const kind = o.hue % 3;

    // 落地阴影
    ctx.fillStyle = 'rgba(112,92,66,0.17)';
    roundRect(o.x + 7, o.y + 13, o.w, o.h, 8); ctx.fill();

    if (kind === 1) {
      // 木箱：顶面 + 侧板 + 交叉木条
      ctx.fillStyle = '#b98f5e';
      roundRect(o.x, o.y + 9, o.w, o.h, 7); ctx.fill();
      ctx.fillStyle = '#dcb684';
      roundRect(o.x, o.y, o.w, o.h, 7); ctx.fill();
      ctx.strokeStyle = '#a97f50'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(160,116,70,0.75)'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(o.x + 8, o.y + 8); ctx.lineTo(o.x + o.w - 8, o.y + o.h - 8);
      ctx.moveTo(o.x + o.w - 8, o.y + 8); ctx.lineTo(o.x + 8, o.y + o.h - 8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,210,0.5)'; ctx.lineWidth = 2;
      ctx.strokeRect(o.x + 8, o.y + 8, o.w - 16, o.h - 16);
    } else if (kind === 2) {
      // 草垛：圆角更大，横向草纹
      ctx.fillStyle = '#b6ab7e';
      roundRect(o.x, o.y + 9, o.w, o.h, 16); ctx.fill();
      ctx.fillStyle = '#d7cfa2';
      roundRect(o.x, o.y, o.w, o.h, 16); ctx.fill();
      ctx.strokeStyle = '#a89d70'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(150,140,96,0.5)'; ctx.lineWidth = 2;
      for (let i = 1; i <= 3; i++) {
        const yy = o.y + (o.h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(o.x + 12, yy);
        ctx.lineTo(o.x + o.w - 12, yy);
        ctx.stroke();
      }
    } else {
      // 石台：厚侧面 + 顶面高光
      ctx.fillStyle = '#bda88a';
      roundRect(o.x, o.y + 10, o.w, o.h, 8); ctx.fill();
      ctx.fillStyle = '#e9dfc9';
      roundRect(o.x, o.y, o.w, o.h, 8); ctx.fill();
      ctx.strokeStyle = '#bfa987'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      roundRect(o.x + 7, o.y + 7, o.w - 14, 6, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(190,170,140,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x + o.w * 0.42, o.y + 18);
      ctx.lineTo(o.x + o.w * 0.42, o.y + o.h - 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(o.x + 14, o.y + o.h * 0.62);
      ctx.lineTo(o.x + o.w * 0.42 - 8, o.y + o.h * 0.62);
      ctx.stroke();
    }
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

function drawBullets() {
  for (const b of G.bullets) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    // 拖尾
    const sp = Math.hypot(b.vx, b.vy) || 1;
    const tl = Math.min(26, sp * 0.03);
    const grad = ctx.createLinearGradient(-tl, 0, 4, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, b.color);
    ctx.strokeStyle = grad;
    ctx.lineWidth = b.r * 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-tl, 0); ctx.lineTo(0, 0); ctx.stroke();

    if (b.aoe > 0) {
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 6.28); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,180,0.75)';
      ctx.beginPath(); ctx.arc(-1, 0, b.r * 0.5, 0, 6.28); ctx.fill();
    } else {
      // 外发光，保证子弹在米色地面上也看得清
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 2.1, 0, 6.28); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.shadowColor = 'rgba(40,30,20,0.5)'; ctx.shadowBlur = 4;
      ctx.fillStyle = b.color;
      roundRect(-8, -2.2, 16, 4.4, 2.2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      roundRect(-3.5, -1, 6, 2, 1); ctx.fill();
    }
    ctx.restore();
  }
}

function drawFx() {
  for (const f of G.fx) {
    const k = Math.max(0, f.life / (f.max || f.life || 1));
    if (f.type === 'ring') {
      ctx.beginPath();
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.lineWidth = 2.5 + k * 2;
      ctx.arc(f.x, f.y, f.r * (1.18 - k * 0.22), 0, 6.28);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.type === 'boom') {
      // 爆炸：中心亮斑 + 冲击环
      const rr = f.r * (1 - k * 0.55);
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, Math.max(6, rr));
      g.addColorStop(0, 'rgba(255,246,214,' + (k * 0.95) + ')');
      g.addColorStop(0.55, 'rgba(255,176,88,' + (k * 0.55) + ')');
      g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(6, rr), 0, 6.28); ctx.fill();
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
  if (sprFrame) {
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
    const g = ctx.createRadialGradient(21, 0, 1, 21, 0, 8);
    g.addColorStop(0, '#ffe6a8'); g.addColorStop(1, 'rgba(255,138,43,0.2)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(21, 0, 7 + (f.muzzle > 0 ? 3 : 0), 0, 6.28); ctx.fill();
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
    ctx.beginPath(); ctx.arc(f.x, f.y, 34, 0, 6.28); ctx.stroke();
  }
}

function drawVignette() {
  const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.42, VW / 2, VH / 2, VH * 0.95);
  g.addColorStop(0, 'rgba(120,96,66,0)');
  g.addColorStop(1, 'rgba(120,96,66,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
}

// HUD 在小窗口里会被一起缩小，字会糊。这里按缩放比反向补偿，
// 让 800×450、手机横屏这类小画面上的血条、排名、提示仍然看得清。
function hudK() {
  if (!viewScale || viewScale >= 0.92) return 1;
  return clamp(1 / viewScale, 1, 1.55);
}

function drawHUD() {
  const k = hudK();
  const HW = VW / k, HH = VH / k;      // 缩放后的有效逻辑尺寸
  ctx.save();
  if (k > 1.005) ctx.scale(k, k);
  ctx.textAlign = 'left';

  // 左上：等级与生命
  const p = G.player;
  ctx.fillStyle = 'rgba(255,252,246,0.92)';
  roundRect(18, 16, 250, 48, 12); ctx.fill();
  ctx.fillStyle = '#2f2a24';
  ctx.font = '700 18px "Microsoft YaHei", sans-serif';
  ctx.fillText('Lv ' + p.level, 32, 46);
  ctx.fillStyle = 'rgba(60,50,40,0.14)';
  roundRect(88, 30, 160, 12, 6); ctx.fill();
  ctx.fillStyle = '#58c98a';
  roundRect(88, 30, 160 * clamp(p.hp / p.maxHp, 0, 1), 12, 6); ctx.fill();
  ctx.fillStyle = 'rgba(60,50,40,0.5)';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.fillText(Math.max(0, Math.ceil(p.hp)) + ' / ' + p.maxHp, 88, 58);

  // 技能与体力
  ctx.fillStyle = 'rgba(255,252,246,0.92)';
  roundRect(18, 74, 250, 34, 10); ctx.fill();
  ctx.fillStyle = p.skillCd > 0 ? '#bdb3a4' : '#e8694f';
  ctx.font = '600 13px "Microsoft YaHei", sans-serif';
  ctx.fillText(p.skillCd > 0 ? (p.hero.skillName + ' ' + p.skillCd.toFixed(1) + 's') : ('E · ' + p.hero.skillName), 32, 96);
  ctx.fillStyle = 'rgba(60,50,40,0.14)';
  roundRect(150, 86, 100, 10, 5); ctx.fill();
  ctx.fillStyle = '#e0a44a';
  roundRect(150, 86, 100 * clamp(p.stamina / p.staminaMax, 0, 1), 10, 5); ctx.fill();

  // 顶部计时
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,252,246,0.95)';
  roundRect(HW / 2 - 90, 12, 180, 52, 14); ctx.fill();
  ctx.fillStyle = '#2f2a24';
  ctx.font = '700 26px "Microsoft YaHei", sans-serif';
  const mm = Math.floor(G.timeLeft / 60), ss = Math.floor(G.timeLeft % 60);
  ctx.fillText(mm + ':' + (ss < 10 ? '0' + ss : ss), HW / 2, 44);
  ctx.fillStyle = 'rgba(90,76,60,0.7)';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.fillText('六人死斗 · 击杀得分', HW / 2, 58);

  // 右上排名（触屏时整体下移，给右上暂停键让位）
  const rank = G.fighters.slice().sort((a, b) => b.score - a.score || b.kills - a.kills);
  const boxW = 210, boxH = 34 + rank.length * 22, boxY = 16 + (IS_TOUCH ? 46 : 0);
  ctx.fillStyle = 'rgba(255,252,246,0.97)';
  roundRect(HW - boxW - 18, boxY, boxW, boxH, 12); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(90,76,60,0.75)';
  ctx.font = '12px "Microsoft YaHei", sans-serif';
  ctx.fillText('战况 · 6 人 · 按得分排名', HW - boxW - 4, boxY + 20);
  ctx.font = '600 13px "Microsoft YaHei", sans-serif';
  rank.forEach((f, i) => {
    const yy = boxY + 40 + i * 22;
    ctx.fillStyle = f.isPlayer ? '#e8694f' : '#4a4139';
    ctx.fillText((i + 1) + '. ' + f.name, HW - boxW, yy);
    ctx.textAlign = 'right';
    ctx.fillText(f.kills + ' 杀 · ' + f.score + ' 分', HW - 32, yy);
    ctx.textAlign = 'left';
  });

  // 击杀播报
  ctx.textAlign = 'left';
  G.killFeed.forEach((k2, i) => {
    ctx.globalAlpha = Math.min(1, k2.t);
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(k2.text).width;
    ctx.fillStyle = 'rgba(70,58,46,0.8)';
    roundRect(300, 96 + i * 24, tw + 24, 20, 8); ctx.fill();
    ctx.fillStyle = '#fff9ef';
    ctx.fillText(k2.text, 312, 110 + i * 24);
    ctx.globalAlpha = 1;
  });

  // 底部操作提示：开局 8 秒后淡出，避免长期挡画面
  const hintFade = clamp((G.timeLeft - (MATCH_TIME - 8)) / 2, 0, 1);
  if (hintFade > 0.02) {
    ctx.textAlign = 'center';
    const hintTxt = IS_TOUCH
      ? '左半屏拖动移动 · 右半屏按住射击（自动瞄准）· 右下翻滚 / 技能 · 右上暂停'
      : 'WASD 移动 · 左键射击 · E 技能 · 空格翻滚 · Esc 暂停 · M 静音';
    ctx.font = '12.5px "Microsoft YaHei", sans-serif';
    const hintW = ctx.measureText(hintTxt).width;
    ctx.globalAlpha = hintFade * 0.72;
    ctx.fillStyle = 'rgba(250,246,238,0.92)';
    roundRect(HW / 2 - hintW / 2 - 12, HH - 27, hintW + 24, 19, 9); ctx.fill();
    ctx.globalAlpha = hintFade * 0.88;
    ctx.fillStyle = '#4a3f33';
    ctx.fillText(hintTxt, HW / 2, HH - 13);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // 准星属于世界层，不跟随 HUD 缩放；只在战斗中显示，菜单/选卡/结算不画
  if (G.state === 'play' && !G.choosing) {
    ctx.save();
    ctx.strokeStyle = 'rgba(90,76,60,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(G.mouse.x, G.mouse.y, 9, 0, 6.28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.mouse.x - 14, G.mouse.y); ctx.lineTo(G.mouse.x - 5, G.mouse.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.mouse.x + 5, G.mouse.y); ctx.lineTo(G.mouse.x + 14, G.mouse.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.mouse.x, G.mouse.y - 14); ctx.lineTo(G.mouse.x, G.mouse.y - 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(G.mouse.x, G.mouse.y + 5); ctx.lineTo(G.mouse.x, G.mouse.y + 14); ctx.stroke();
    ctx.restore();
  }
}


function drawCountdown() {
  const n = Math.ceil(G.startCountdown);
  ctx.save();
  ctx.fillStyle = 'rgba(20,16,12,0.28)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e4';
  ctx.font = '700 96px "Microsoft YaHei", sans-serif';
  ctx.fillText(n > 0 ? String(n) : '开始', VW / 2, VH / 2 + 30);
  ctx.font = '16px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255,246,228,0.8)';
  ctx.fillText('六人死斗 · 3 分钟 · 击杀得分', VW / 2, VH / 2 + 76);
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
  buildObstacles();
  spawnFighters(heroId);
  G.state = 'play';
  G.timeLeft = MATCH_TIME;
  G.startCountdown = 3.2;
  G.choosing = false;
  G.killFeed = [];
  G.cam.x = clamp(G.player.x - VW / 2, 0, WORLD_W - VW);
  G.cam.y = clamp(G.player.y - VH / 2, 0, WORLD_H - VH);
  document.getElementById('menu').style.display = 'none';
  document.getElementById('over').style.display = 'none';
}

function togglePause() {
  if (G.state === 'play') {
    if (G.choosing) return;
    G.state = 'pause';
    document.getElementById('pause').style.display = 'flex';
  } else if (G.state === 'pause') {
    G.state = 'play';
    document.getElementById('pause').style.display = 'none';
  }
}

function endMatch() {
  G.state = 'over';
  const rank = G.fighters.slice().sort((a, b) => b.score - a.score || b.kills - a.kills);
  const me = rank.indexOf(G.player) + 1;

  // 段位结算：第 1 加一分，第 2 不变，第 3 名及以后扣一分；扣到底就掉段
  let delta = 0, upTier = false, downTier = false, floorHit = false;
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
  if (upTier) rankMsg = '晋升 → ' + RANKS[RANK.tier].name;
  else if (downTier) rankMsg = '掉段 → ' + RANKS[RANK.tier].name;
  else if (delta > 0) rankMsg = '段位 +1 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (delta < 0) rankMsg = '段位 -1 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;
  else if (floorHit) rankMsg = '已是最低段位 · ' + RANK.pts + '/' + RANKS[RANK.tier].need;

  document.getElementById('overInfo').textContent =
    `本局 ${G.player.kills} 杀 · 得分 ${G.player.score} · 等级 ${G.player.level}`;
  const rl = document.getElementById('rankResult');
  if (rl) { rl.textContent = rankMsg; rl.style.color = RANKS[RANK.tier].color; }
  updateRankBadge();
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
function loop(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;         // 防掉帧穿墙
  if (document.hidden) {            // 切到后台不跑逻辑也不重绘
    if (!timerMode) requestAnimationFrame(loop);
    return;
  }
  if (G.state === 'play') update(dt);
  if (G.state === 'play' || G.state === 'pause' || G.state === 'over') draw();
  else { ctx.clearRect(0, 0, VW, VH); drawMenuBg(); }
  frameNo++;
  if (DEBUG && frameNo % 15 === 0) {
    const p = G.player;
    document.title = 'F' + frameNo + ' ' + G.state + ' hp' + (p ? Math.round(p.hp) : '-') +
      ' b' + G.bullets.length + ' cam' + Math.round(G.cam.x) + ',' + Math.round(G.cam.y);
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
const TIPS_TOUCH = '<b>移动</b> 按住左半屏拖动　　<b>瞄准射击</b> 按住右半屏<br>'
  + '<b>翻滚</b> 右下角按钮（耗体力，翻滚瞬间减伤）　　<b>技能</b> 右下角按钮<br>'
  + '3 分钟内杀得最多的人赢。升级会抽三张强化卡，选一张带走。';

function applyControlUI() {
  const el = document.getElementById('touchUI');
  if (el) el.classList.toggle('show', IS_TOUCH);
  const tips = document.getElementById('tipsBox');
  if (tips) tips.innerHTML = IS_TOUCH ? TIPS_TOUCH : TIPS_DESK;
  const btn = document.getElementById('ctlBtn');
  if (btn) btn.textContent = IS_TOUCH ? '操作：触屏' : '操作：键鼠';
}

function boot() {
  fitCanvas();
  updateRankBadge();
  drawMenuBg();
  const heroBox = document.getElementById('heroPick');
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
      Sound.init();
    };
    heroBox.appendChild(b);
  });
  document.getElementById('startBtn').onclick = () => {
    Sound.init();
    const on = document.querySelector('.hero.on');
    startMatch(on ? on.dataset.id : 'ninja');
  };
  document.getElementById('againBtn').onclick = () => {
    const on = document.querySelector('.hero.on');
    startMatch(on ? on.dataset.id : 'ninja');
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
  const ctlBtn = document.getElementById('ctlBtn');
  if (ctlBtn) {
    ctlBtn.onclick = () => {
      IS_TOUCH = !IS_TOUCH;
      try { localStorage.setItem(CTL_KEY, IS_TOUCH ? '1' : '0'); } catch (e) { /* 忽略 */ }
      applyControlUI();
    };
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
  bindHold(document.getElementById('btnDash'), () => {
    if (G.state !== 'play' || !G.player || !G.player.alive) return;
    let a = G.player.aim;
    if (touch.active) {
      const dx = touch.x - touch.ox, dy = touch.y - touch.oy;
      if (Math.hypot(dx, dy) > 10) a = Math.atan2(dy, dx);
    }
    tryDash(G.player, a);
  });
  bindHold(document.getElementById('btnSkill'), () => {
    if (G.state !== 'play' || !G.player || !G.player.alive) return;
    useSkill(G.player, G.player.aim);
  });
  const pauseBtn = document.getElementById('btnPause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      if (G.state === 'play' && !G.choosing) togglePause();
      else if (G.state === 'pause') togglePause();
    });
  }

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

window.addEventListener('load', boot);