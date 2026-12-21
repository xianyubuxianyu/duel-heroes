# 斗英雄 · Duel Heroes

三分钟一局的俯视角竞技小游戏。纯浏览器运行，打开链接就能玩，不用下载、不用安装、不用登录。

## 在线试玩

- 电脑 / 网页版：https://xianyubuxianyu.github.io/duel-heroes/
- 手机 / 触屏版（v2.11 高清美术）：https://xianyubuxianyu.github.io/duel-heroes/m/
- 英文版：地址后面加 `/en/`

## 下载

| 版本 | 文件 | 大小 |
| --- | --- | --- |
| 安卓 v2.11 | [duel-heroes-v2.11.apk](https://github.com/xianyubuxianyu/duel-heroes/releases/download/v2.11/duel-heroes-v2.11.apk) | 11.28 MB |
| Windows v2.11 | [duel-heroes-v2.11-windows.exe](https://github.com/xianyubuxianyu/duel-heroes/releases/download/v2.11/duel-heroes-v2.11-windows.exe) | 36.82 MB |
| 网页离线包 v2.11 | [duel-heroes-v2.11-web.zip](https://github.com/xianyubuxianyu/duel-heroes/releases/download/v2.11/duel-heroes-v2.11-web.zip) | 12.5 MB |

历史版本在 [Releases](https://github.com/xianyubuxianyu/duel-heroes/releases)。

## v2.11 更新要点

- 立绘换回原生 1330×1773 高清源图，去白底、不降质
- 行走帧、头像图集按原分辨率重新编码
- 新增俯视青石竞技场地面，接成真实地砖
- 新增开场夜色对峙主视觉，用在加载幕与菜单
- 木箱 / 草垛 / 石台重画，收边与斜面到位
- 角色放大，名字改头顶胶囊、血条上移
- 倒计时挪到顶部，不再盖住角色
- 触屏按键改深色玻璃＋琥珀描边
- 全新应用图标
- 安卓包体 3.72MB → 11.28MB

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
| `game_v211.js` | 中文版游戏逻辑（v2.11） |
| `art_*_v211.webp` | 17 名英雄高清立绘 |
| `atlas_v211.webp` `frames_v211.webp` | 头像 / 行走帧图集 |
| `m/` | 手机触屏版目录（v2.11） |
| `en.html` `en_game.js` `en_i18n.js` | 英文版 |
| `.nojekyll` | 告诉 GitHub Pages 不要走 Jekyll 编译，别删 |

## 关于

个人独立制作，免费游玩。无内购、无广告、无登录，不收集任何用户数据。

作者：仙羽不咸鱼
