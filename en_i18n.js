/* Duel Heroes - English UI layer.
   不修改 game.js 的任何逻辑，只在绘制/写 DOM 时把中文换成英文。
   只被英文版 index.html 引用。中文版不加载本文件。 */
(function () {
  'use strict';

  var MAP = {
    /* 英雄 */
    "\u9ed1\u8863\u5fcd\u8005": "Shadow Ninja",
    "\u6e38\u4fa0\u65a5\u5019": "Ranger",
    "\u84dd\u888d\u5deb\u5e08": "Arcane Mage",
    "\u956d\u5c04\u773c": "Laser Eye",
    "\u673a\u70ae\u624b": "Gunner",
    "\u8d64\u9762\u5200\u5ba2": "Crimson Blade",
    /* 武器 */
    "\u957f\u5f13": "Longbow",
    "\u6563\u5f39": "Scattergun",
    "\u706b\u7403": "Fireball",
    "\u6fc0\u5149": "Laser",
    "\u77ed\u5200": "Dagger",
    /* 技能 */
    "\u5343\u672c": "Blades",
    "\u5c45\u5408": "Iai",
    "\u75be\u77e2": "Bolt",
    "\u971c\u73af": "Frost",
    "\u706b\u529b\u538b\u5236": "Barrage",
    "\u591c\u534a\u4e09\u70b9": "Midnight",
    /* 段位 */
    "\u5446\u840c\u9752\u94dc": "Bronze",
    "\u4e0a\u8fdb\u767d\u94f6": "Silver",
    "\u6280\u672f\u9ec4\u91d1": "Gold",
    "\u7a33\u5065\u94c2\u91d1": "Platinum",
    "\u5dc5\u5cf0\u94bb\u77f3": "Diamond",
    "\u4f20\u5947\u738b\u8005": "Legend",
    /* 玩家名 */
    "\u963f\u5c9a": "A-Lan",
    "\u51ac\u74dc\u8336": "Melon Tea",
    "\u8001K": "Old K",
    "\u9752\u67e0": "Lime",
    "\u5341\u4e03": "Seventeen",
    "\u4f60": "You",
    /* 强化卡名 */
    "\u4e0d\u606f": "Endless",
    "\u950b\u8292": "Edge",
    "\u539a\u8840": "Thick Skin",
    "\u75be\u5f71": "Swift",
    "\u5feb\u673a": "Rapid Fire",
    "\u8f7b\u8eab": "Light Step",
    "\u9510\u773c": "Keen Eye",
    "\u5438\u8840": "Lifesteal",
    "\u5fc3\u6cd5": "Focus",
    "\u996e\u8840": "Bloodthirst",
    "\u8fdc\u89c1": "Foresight",
    "\u518d\u751f": "Regen",
    "\u6269\u6563": "Spread",
    "\u4e09\u675f\u9f50\u5c04": "Triple Shot",
    "\u62a4\u76fe": "Shield",
    /* 强化卡描述 */
    "\u66b4\u51fb\u7387 +12%\uff082 \u500d\u4f24\u5bb3\uff09": "Crit chance +12% (2x damage)",
    "\u7206\u70b8\u4e0e\u6e85\u5c04\u8303\u56f4 +25%": "Blast radius +25%",
    "\u5f39\u9053\u901f\u5ea6 +20%\uff0c\u5c04\u7a0b +10%": "Projectile speed +20%, range +10%",
    "\u653b\u51fb\u901f\u5ea6 +12%": "Attack speed +12%",
    "\u83b7\u5f97 1 \u5c42\u62a4\u76fe\uff08\u6321\u4e00\u6b21\u4f24\u5bb3\uff09": "Gain 1 shield (blocks one hit)",
    "\u6280\u80fd\u51b7\u5374 -20%": "Skill cooldown -20%",
    "\u6bcf\u6b21\u51fb\u6740\u56de\u590d 12 \u70b9\u751f\u547d": "Heal 12 HP per kill",
    "\u6bcf\u79d2\u56de\u590d 1.2 \u70b9\u751f\u547d": "Regen 1.2 HP/s",
    "\u751f\u547d\u4e0a\u9650 +30\uff0c\u5e76\u56de\u6ee1": "Max HP +30, heal to full",
    "\u62fe\u53d6\u8303\u56f4 +60": "Pickup range +60",
    "\u6240\u6709\u4f24\u5bb3 +15%": "All damage +15%",
    "\u4f53\u529b\u4e0a\u9650 +15\uff0c\u7ffb\u6eda\u8017\u4f53 -3": "Stamina +15, roll cost -3",
    "\u9020\u6210\u4f24\u5bb3\u7684 6% \u56de\u8840": "Heal 6% of damage dealt",
    "\u79fb\u52a8\u901f\u5ea6 +8%": "Move speed +8%",
    /* HUD 与提示 */
    "\u6218\u51b5 \u00b7 6 \u4eba \u00b7 \u6309\u5f97\u5206\u6392\u540d": "Standings - 6 players - by score",
    "\u516d\u4eba\u6b7b\u6597 \u00b7 3 \u5206\u949f \u00b7 \u51fb\u6740\u5f97\u5206": "DEATHMATCH - 3 MIN - KILLS SCORE",
    "\u516d\u4eba\u6b7b\u6597 \u00b7 \u51fb\u6740\u5f97\u5206": "DEATHMATCH - KILLS SCORE",
    "WASD \u79fb\u52a8 \u00b7 \u5de6\u952e\u5c04\u51fb \u00b7 E \u6280\u80fd \u00b7 \u7a7a\u683c\u7ffb\u6eda \u00b7 Esc \u6682\u505c \u00b7 M \u9759\u97f3": "WASD move - LMB fire - E skill - Space roll - Esc pause - M mute",
    "\u5de6\u534a\u5c4f\u62d6\u52a8\u79fb\u52a8 \u00b7 \u53f3\u534a\u5c4f\u6309\u4f4f\u5c04\u51fb \u00b7 \u53f3\u4e0b\u89d2\u7ffb\u6eda / \u6280\u80fd": "Drag left to move - hold right to fire - bottom right: roll & skill",
    "\u4f60\u5012\u4e0b\u4e86": "YOU ARE DOWN",
    "\u64cd\u4f5c\uff1a\u952e\u9f20": "Input: Keyboard",
    "\u64cd\u4f5c\uff1a\u89e6\u5c4f": "Input: Touch",
    "\u58f0\u97f3\uff1a\u5f00": "Sound: On",
    "\u58f0\u97f3\uff1a\u5173": "Sound: Off",
    "\u5f00\u59cb": "START",
    "3 \u5206\u949f\u5185\u6740\u5f97\u6700\u591a\u7684\u4eba\u8d62\u3002\u5347\u7ea7\u4f1a\u62bd\u4e09\u5f20\u5f3a\u5316\u5361\uff0c\u9009\u4e00\u5f20\u5e26\u8d70\u3002": "Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.",
    "\u5347\u7ea7 \u00b7 \u9009\u4e00\u5f20\u5e26\u8d70": "LEVEL UP - PICK ONE",
    "\u51fb\u8d25": "defeated",
    "\u79d2": "s"
  };

  var KEYS = Object.keys(MAP).sort(function (a, b) { return b.length - a.length; });

  var RULES = [
    [/^\u7b2c (\d+) \u540d \u00b7 \u80dc$/, "#$1 \u00b7 WIN"],
    [/^\u7b2c (\d+) \u540d$/, "#$1"],
    [/^(\d+) \u6740 \u00b7 (\d+) \u5206$/, "$1K \u00b7 $2P"],
    [/^\u590d\u6d3b ([\d.]+) \u79d2$/, "Respawn $1"],
    [/^\u88ab (.+) \u51fb\u8d25$/, "Killed by $1"],
    [/^\u672c\u5c40 (\d+) \u6740 \u00b7 \u5f97\u5206 (\d+) \u00b7 \u7b49\u7ea7 (\d+)$/, "Kills $1 \u00b7 Score $2 \u00b7 Level $3"],
    [/^\u6bb5\u4f4d (.+?) \u00b7 (\d+\/\d+)$/, "Rank $1 \u00b7 $2"],
    [/^\u6bb5\u4f4d \+1 \u00b7 (\d+\/\d+)$/, "Rank +1 \u00b7 $1"],
    [/^\u6bb5\u4f4d -1 \u00b7 (\d+\/\d+)$/, "Rank -1 \u00b7 $1"],
    [/^\u664b\u5347 \u2192 (.+)$/, "Promoted \u2192 $1"],
    [/^\u6389\u6bb5 \u2192 (.+)$/, "Demoted \u2192 $1"]
  ];

  var HAN = /[\u4e00-\u9fa5]/;

  function sub(s) {
    var out = s;
    for (var i = 0; i < KEYS.length; i++) {
      var k = KEYS[i];
      if (out.indexOf(k) >= 0) out = out.split(k).join(MAP[k]);
    }
    return out;
  }

  function tr(s) {
    if (typeof s !== "string" || !s) return s;
    var t = s.trim();
    if (!t) return s;
    if (Object.prototype.hasOwnProperty.call(MAP, t)) return MAP[t];
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i][0].test(t)) {
        var r = t.replace(RULES[i][0], RULES[i][1]);
        if (HAN.test(r)) r = sub(r);
        return r;
      }
    }
    if (HAN.test(t)) return sub(t);
    return s;
  }

  /* ---- canvas 文字 ---- */
  var CP = CanvasRenderingContext2D.prototype;
  var _ft = CP.fillText, _st = CP.strokeText;
  CP.fillText = function (txt, x, y, maxW) {
    var s = (typeof txt === "string") ? tr(txt) : txt;
    if (typeof s !== "string") s = String(s);
    if (arguments.length > 3) return _ft.call(this, s, x, y, maxW);
    return _ft.call(this, s, x, y);
  };
  CP.strokeText = function (txt, x, y, maxW) {
    var s = (typeof txt === "string") ? tr(txt) : txt;
    if (typeof s !== "string") s = String(s);
    if (arguments.length > 3) return _st.call(this, s, x, y, maxW);
    return _st.call(this, s, x, y);
  };

  /* ---- DOM 文字 ---- */
  function trNode(n) {
    var v = n.nodeValue;
    if (!v || !HAN.test(v)) return;
    var t = tr(v.trim());
    if (t !== v.trim()) n.nodeValue = t;
  }

  function walkNode(root) {
    if (!root) return;
    if (root.nodeType === 3) { trNode(root); return; }
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n, list = [];
    while ((n = w.nextNode())) list.push(n);
    for (var i = 0; i < list.length; i++) trNode(list[i]);
  }

  var TIPS_DESK = '<b>Move</b> WASD / Arrows　　<b>Aim</b> Mouse　　<b>Fire</b> Hold left button<br>'
    + '<b>Roll</b> Space (uses stamina, brief damage reduction)　　<b>Skill</b> E or right button<br>'
    + 'Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.';
  var TIPS_TOUCH = '<b>Move</b> Drag left half　　<b>Aim &amp; Fire</b> Hold right half<br>'
    + '<b>Roll</b> Bottom-right button (uses stamina, brief damage reduction)　　<b>Skill</b> Bottom-right button<br>'
    + 'Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.';

  function fixTips() {
    var box = document.getElementById('tipsBox');
    if (!box) return;
    var h = box.innerHTML;
    if (!HAN.test(h)) return;
    box.innerHTML = (h.indexOf('\u5de6\u534a\u5c4f') >= 0) ? TIPS_TOUCH : TIPS_DESK;
  }

  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') trNode(m.target);
      else if (m.addedNodes) {/* Duel Heroes - English UI layer.
   不修改 game.js 的任何逻辑，只在绘制/写 DOM 时把中文换成英文。
   只被英文版 index.html 引用。中文版不加载本文件。 */
(function () {
  'use strict';

  var MAP = {
    /* 英雄 */
    "\u9ed1\u8863\u5fcd\u8005": "Shadow Ninja",
    "\u6e38\u4fa0\u65a5\u5019": "Ranger",
    "\u84dd\u888d\u5deb\u5e08": "Arcane Mage",
    "\u956d\u5c04\u773c": "Laser Eye",
    "\u673a\u70ae\u624b": "Gunner",
    "\u8d64\u9762\u5200\u5ba2": "Crimson Blade",
    /* 武器 */
    "\u957f\u5f13": "Longbow",
    "\u6563\u5f39": "Scattergun",
    "\u706b\u7403": "Fireball",
    "\u6fc0\u5149": "Laser",
    "\u77ed\u5200": "Dagger",
    /* 技能 */
    "\u5343\u672c": "Blades",
    "\u5c45\u5408": "Iai",
    "\u75be\u77e2": "Bolt",
    "\u971c\u73af": "Frost",
    "\u706b\u529b\u538b\u5236": "Barrage",
    "\u591c\u534a\u4e09\u70b9": "Midnight",
    /* 段位 */
    "\u5446\u840c\u9752\u94dc": "Bronze",
    "\u4e0a\u8fdb\u767d\u94f6": "Silver",
    "\u6280\u672f\u9ec4\u91d1": "Gold",
    "\u7a33\u5065\u94c2\u91d1": "Platinum",
    "\u5dc5\u5cf0\u94bb\u77f3": "Diamond",
    "\u4f20\u5947\u738b\u8005": "Legend",
    /* 玩家名 */
    "\u963f\u5c9a": "A-Lan",
    "\u51ac\u74dc\u8336": "Melon Tea",
    "\u8001K": "Old K",
    "\u9752\u67e0": "Lime",
    "\u5341\u4e03": "Seventeen",
    "\u4f60": "You",
    /* 强化卡名 */
    "\u4e0d\u606f": "Endless",
    "\u950b\u8292": "Edge",
    "\u539a\u8840": "Thick Skin",
    "\u75be\u5f71": "Swift",
    "\u5feb\u673a": "Rapid Fire",
    "\u8f7b\u8eab": "Light Step",
    "\u9510\u773c": "Keen Eye",
    "\u5438\u8840": "Lifesteal",
    "\u5fc3\u6cd5": "Focus",
    "\u996e\u8840": "Bloodthirst",
    "\u8fdc\u89c1": "Foresight",
    "\u518d\u751f": "Regen",
    "\u6269\u6563": "Spread",
    "\u4e09\u675f\u9f50\u5c04": "Triple Shot",
    "\u62a4\u76fe": "Shield",
    /* 强化卡描述 */
    "\u66b4\u51fb\u7387 +12%\uff082 \u500d\u4f24\u5bb3\uff09": "Crit chance +12% (2x damage)",
    "\u7206\u70b8\u4e0e\u6e85\u5c04\u8303\u56f4 +25%": "Blast radius +25%",
    "\u5f39\u9053\u901f\u5ea6 +20%\uff0c\u5c04\u7a0b +10%": "Projectile speed +20%, range +10%",
    "\u653b\u51fb\u901f\u5ea6 +12%": "Attack speed +12%",
    "\u83b7\u5f97 1 \u5c42\u62a4\u76fe\uff08\u6321\u4e00\u6b21\u4f24\u5bb3\uff09": "Gain 1 shield (blocks one hit)",
    "\u6280\u80fd\u51b7\u5374 -20%": "Skill cooldown -20%",
    "\u6bcf\u6b21\u51fb\u6740\u56de\u590d 12 \u70b9\u751f\u547d": "Heal 12 HP per kill",
    "\u6bcf\u79d2\u56de\u590d 1.2 \u70b9\u751f\u547d": "Regen 1.2 HP/s",
    "\u751f\u547d\u4e0a\u9650 +30\uff0c\u5e76\u56de\u6ee1": "Max HP +30, heal to full",
    "\u62fe\u53d6\u8303\u56f4 +60": "Pickup range +60",
    "\u6240\u6709\u4f24\u5bb3 +15%": "All damage +15%",
    "\u4f53\u529b\u4e0a\u9650 +15\uff0c\u7ffb\u6eda\u8017\u4f53 -3": "Stamina +15, roll cost -3",
    "\u9020\u6210\u4f24\u5bb3\u7684 6% \u56de\u8840": "Heal 6% of damage dealt",
    "\u79fb\u52a8\u901f\u5ea6 +8%": "Move speed +8%",
    /* HUD 与提示 */
    "\u6218\u51b5 \u00b7 6 \u4eba \u00b7 \u6309\u5f97\u5206\u6392\u540d": "Standings - 6 players - by score",
    "\u516d\u4eba\u6b7b\u6597 \u00b7 3 \u5206\u949f \u00b7 \u51fb\u6740\u5f97\u5206": "DEATHMATCH - 3 MIN - KILLS SCORE",
    "\u516d\u4eba\u6b7b\u6597 \u00b7 \u51fb\u6740\u5f97\u5206": "DEATHMATCH - KILLS SCORE",
    "WASD \u79fb\u52a8 \u00b7 \u5de6\u952e\u5c04\u51fb \u00b7 E \u6280\u80fd \u00b7 \u7a7a\u683c\u7ffb\u6eda \u00b7 Esc \u6682\u505c \u00b7 M \u9759\u97f3": "WASD move - LMB fire - E skill - Space roll - Esc pause - M mute",
    "\u5de6\u534a\u5c4f\u62d6\u52a8\u79fb\u52a8 \u00b7 \u53f3\u534a\u5c4f\u6309\u4f4f\u5c04\u51fb \u00b7 \u53f3\u4e0b\u89d2\u7ffb\u6eda / \u6280\u80fd": "Drag left to move - hold right to fire - bottom right: roll & skill",
    "\u4f60\u5012\u4e0b\u4e86": "YOU ARE DOWN",
    "\u64cd\u4f5c\uff1a\u952e\u9f20": "Input: Keyboard",
    "\u64cd\u4f5c\uff1a\u89e6\u5c4f": "Input: Touch",
    "\u58f0\u97f3\uff1a\u5f00": "Sound: On",
    "\u58f0\u97f3\uff1a\u5173": "Sound: Off",
    "\u5f00\u59cb": "START",
    "3 \u5206\u949f\u5185\u6740\u5f97\u6700\u591a\u7684\u4eba\u8d62\u3002\u5347\u7ea7\u4f1a\u62bd\u4e09\u5f20\u5f3a\u5316\u5361\uff0c\u9009\u4e00\u5f20\u5e26\u8d70\u3002": "Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.",
    "\u5347\u7ea7 \u00b7 \u9009\u4e00\u5f20\u5e26\u8d70": "LEVEL UP - PICK ONE",
    "\u51fb\u8d25": "defeated",
    "\u79d2": "s"
  };

  var KEYS = Object.keys(MAP).sort(function (a, b) { return b.length - a.length; });

  var RULES = [
    [/^\u7b2c (\d+) \u540d \u00b7 \u80dc$/, "#$1 \u00b7 WIN"],
    [/^\u7b2c (\d+) \u540d$/, "#$1"],
    [/^(\d+) \u6740 \u00b7 (\d+) \u5206$/, "$1K \u00b7 $2P"],
    [/^\u590d\u6d3b ([\d.]+) \u79d2$/, "Respawn $1"],
    [/^\u88ab (.+) \u51fb\u8d25$/, "Killed by $1"],
    [/^\u672c\u5c40 (\d+) \u6740 \u00b7 \u5f97\u5206 (\d+) \u00b7 \u7b49\u7ea7 (\d+)$/, "Kills $1 \u00b7 Score $2 \u00b7 Level $3"],
    [/^\u6bb5\u4f4d (.+?) \u00b7 (\d+\/\d+)$/, "Rank $1 \u00b7 $2"],
    [/^\u6bb5\u4f4d \+1 \u00b7 (\d+\/\d+)$/, "Rank +1 \u00b7 $1"],
    [/^\u6bb5\u4f4d -1 \u00b7 (\d+\/\d+)$/, "Rank -1 \u00b7 $1"],
    [/^\u664b\u5347 \u2192 (.+)$/, "Promoted \u2192 $1"],
    [/^\u6389\u6bb5 \u2192 (.+)$/, "Demoted \u2192 $1"]
  ];

  var HAN = /[\u4e00-\u9fa5]/;

  function sub(s) {
    var out = s;
    for (var i = 0; i < KEYS.length; i++) {
      var k = KEYS[i];
      if (out.indexOf(k) >= 0) out = out.split(k).join(MAP[k]);
    }
    return out;
  }

  function tr(s) {
    if (typeof s !== "string" || !s) return s;
    var t = s.trim();
    if (!t) return s;
    if (Object.prototype.hasOwnProperty.call(MAP, t)) return MAP[t];
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i][0].test(t)) {
        var r = t.replace(RULES[i][0], RULES[i][1]);
        if (HAN.test(r)) r = sub(r);
        return r;
      }
    }
    if (HAN.test(t)) return sub(t);
    return s;
  }

  /* ---- canvas 文字 ---- */
  var CP = CanvasRenderingContext2D.prototype;
  var _ft = CP.fillText, _st = CP.strokeText;
  CP.fillText = function (txt, x, y, maxW) {
    var s = (typeof txt === "string") ? tr(txt) : txt;
    if (typeof s !== "string") s = String(s);
    if (arguments.length > 3) return _ft.call(this, s, x, y, maxW);
    return _ft.call(this, s, x, y);
  };
  CP.strokeText = function (txt, x, y, maxW) {
    var s = (typeof txt === "string") ? tr(txt) : txt;
    if (typeof s !== "string") s = String(s);
    if (arguments.length > 3) return _st.call(this, s, x, y, maxW);
    return _st.call(this, s, x, y);
  };

  /* ---- DOM 文字 ---- */
  function trNode(n) {
    var v = n.nodeValue;
    if (!v || !HAN.test(v)) return;
    var t = tr(v.trim());
    if (t !== v.trim()) n.nodeValue = t;
  }

  function walkNode(root) {
    if (!root) return;
    if (root.nodeType === 3) { trNode(root); return; }
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n, list = [];
    while ((n = w.nextNode())) list.push(n);
    for (var i = 0; i < list.length; i++) trNode(list[i]);
  }

  var TIPS_DESK = '<b>Move</b> WASD / Arrows　　<b>Aim</b> Mouse　　<b>Fire</b> Hold left button<br>'
    + '<b>Roll</b> Space (uses stamina, brief damage reduction)　　<b>Skill</b> E or right button<br>'
    + 'Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.';
  var TIPS_TOUCH = '<b>Move</b> Drag left half　　<b>Aim &amp; Fire</b> Hold right half<br>'
    + '<b>Roll</b> Bottom-right button (uses stamina, brief damage reduction)　　<b>Skill</b> Bottom-right button<br>'
    + 'Most kills in 3 minutes wins. Level up to pick 1 of 3 cards.';

  function fixTips() {
    var box = document.getElementById('tipsBox');
    if (!box) return;
    var h = box.innerHTML;
    if (!HAN.test(h)) return;
    box.innerHTML = (h.indexOf('\u5de6\u534a\u5c4f') >= 0) ? TIPS_TOUCH : TIPS_DESK;
  }

  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'characterData') trNode(m.target);
      else if (m.addedNodes) {
        for (var j = 0; j < m.addedNodes.length; j++) walkNode(m.addedNodes[j]);
      }
    }
    fixTips();
  });

  function boot() {
    walkNode(document.body);
    fixTips();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

        for (var j = 0; j < m.addedNodes.length; j++) walkNode(m.addedNodes[j]);
      }
    }
    fixTips();
  });

  function boot() {
    walkNode(document.body);
    fixTips();
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
