# Radial Menu · 环形菜单

同一个环形菜单的两种材质，都能直接上手试，每一步操作都有对应的声音。

- 柔面 Soft：<https://charlo.cn/soft-radial-menu/>
- 玻璃 Glass：<https://charlo.cn/soft-radial-menu/glass.html>

## 怎么玩

- 按住中间的按钮拖向一个工具，松手即选中；继续往外拖，会展开它的三个动作。
- 也可以先点一下按钮让菜单停住，再点要选的工具。
- 键盘：空格打开和确认，左右键换工具，上下键进出外圈，Esc 取消。
- 右上角开关声音，选择会记住。手机浏览器要等第一次抬手后才允许出声，先点一下「Tap for sound」即可。

## 声音

音效全部由 `sound.js` 在网页里实时合成，不加载音频文件。八个工具沿圆盘走 D 大调五声音阶，左右声像跟着手指的位置；快速扫过时自动收小音量。

- Soft：带毛毡感的按键、按钮触底、展开时的气流声。
- Glass：敲击玻璃的泛音，外圈是更短的闷音。

## 文件

- `index.html`、`glass.html`：两个页面。
- `wheel.js`：状态、弹簧动画、输入，以及 Soft 版的绘制。
- `glass.js`：Glass 版的 WebGL 2 绘制；浏览器不支持时会转到 Soft 版。
- `sound.js`：音效合成与播放。

没有依赖，也不需要构建。本地运行：

```sh
python3 -m http.server 8000
```

GitHub Pages 从 `main` 分支根目录发布，推送后自动更新。

## 参考

交互参考 [BeUI](https://beui.dev) 的环形菜单（[@Shashankdev03](https://x.com/Shashankdev03)，经 [@saurra3h 的帖子](https://x.com/saurra3h/status/2137205125961949620)看到），Soft 版的质感参考 [Sean Galt 的播放器](https://x.com/seanaiux/status/2137654068168274025)。代码、图标和声音为重新制作。
