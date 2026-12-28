# 斗英雄 · Duel Heroes

三分钟一局的俯视角竞技小游戏。纯浏览器运行，打开链接就能玩，不用下载、不用安装、不用登录。

## 在线试玩

- 电脑 / 网页版（v2.25）：https://xianyubuxianyu.github.io/duel-heroes/
- 手机 / 触屏版：https://xianyubuxianyu.github.io/duel-heroes/m/
- 英文版：地址后面加 `/en/`

## 下载

| 版本 | 文件 | 大小 |
| --- | --- | --- |
| 安卓 APK v2.25 | [GitHub Releases](https://github.com/xianyubuxianyu/duel-heroes/releases/download/v2.25/duel-heroes-v2.25-android.apk) | 11.26 MB |
| Windows R30 | [GitHub Releases](https://github.com/xianyubuxianyu/duel-heroes/releases/download/v2.25/duel-heroes-windows-R30.zip) | 41.36 MB |

历史版本在 [Releases](https://github.com/xianyubuxianyu/duel-heroes/releases)。

## v2.25 / R30 更新要点

- 修复角色往左走却显示朝右的左右翻转反向：按各英雄素材原生朝向逐张匹配翻转判定（电脑版 / 手机版 / 网页版同源）
- 走位时身体跟随移动方向，消除脸与脚步方向相反的反向站立

## 玩法

- 一局 3 分钟，六人死斗
- 17 名英雄可选，每人一套独立技能
- 推塔模式：拆掉对方防御塔，把兵线推过去
- 段位：赢一局加一分，输一局扣一分
- 存档存在你自己浏览器里，换设备不跟着走

## 操作

| 操作 | 键位 |
| --- | --- |
| 移动 | WASD 或方向键 |
| 瞄准 | 鼠标 / 触屏拖动 |
| 射击 | 按住鼠标左键 / 按住射击键 |
| 翻滚 | 空格 |
| 技能 | E 或 鼠标右键 |

手机和平板打开会自动切成触屏按钮。

## 文件说明

| 文件 | 作用 |
| --- | --- |
| `index.html` | 中文版页面 |
| `game_v225.js` | 中文版游戏逻辑（v2.25） |
| `art_*.webp` | 17 名英雄高清立绘 |
| `atlas.webp` `frames.webp` | 头像 / 行走帧图集 |
| `m/` | 手机触屏版目录 |
| `en.html` `en_game.js` `en_i18n.js` | 英文版 |
| `.nojekyll` | 告诉 GitHub Pages 不要走 Jekyll 编译，别删 |

## 关于

个人独立制作，免费游玩。无内购、无广告、无登录，不收集任何用户数据。

作者：仙羽不咸鱼
