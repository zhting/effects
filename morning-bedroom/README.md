# 晨光里的卧室 · Morning Bedroom (7:02)

一间完全由 Three.js 代码程序化构建的奶油莫兰迪女性卧室，定格在清晨 `7:02` 的柔和微光中。

交互：点击进入漫游 · WASD 移动 · 鼠标环顾 · Shift 缓步 · Ctrl/Q 蹲伏 · C 切换电影巡游 · M 静音 · Esc 释放鼠标

## 技术栈

Three.js · 全局光照烘焙 · three-mesh-bvh · 第一人称漫游 · HDR 电影管线 · 程序化建模

## 核心特性

- **纯代码程序化场景**：房间壳体、地板、地毯、带褶皱的床品与针织毛毯、双层纱帘与莫兰迪绿窗帘、书桌、圆镜、梳妆瓶罐、垂叶绿植与窗外树影均通过确定性 PRNG（`src/core/rng.js`）程序化生成。
- **离线路径追踪全局光照（GI）**：使用 `three-mesh-bvh` 在 Web Worker 中进行窗户开口下一事件估计（Portal NEE）与余弦采样 MIS 路径追踪，将辐射度与方向梯度打包为 `bake/gi.bin`，运行时注入 `MeshStandardMaterial` / `MeshPhysicalMaterial` 着色器。
- **盒投影反射探针**：`captureEnv` 捕获室内环境贴图并做两次互反射传递，让窗玻璃与化妆镜呈现真实室内倒影。
- **HDR 后处理管线**：屏幕空间接触环境光遮蔽（AO）、6 级降采样/升采样泛光（Bloom）、Uchimura Filmic 色调映射、胶片颗粒与暗角。
- **双模式体验**：进入前自动展示 6 段平滑 Catmull-Rom 电影巡游镜头；点击「点击进入漫游」开启第一人称漫步与清晨环境音/背景钢琴曲（按 `C` 可随时切换电影巡游）。

## 目录结构

```text
morning-bedroom/
├── index.html          # 独立页面入口（支持 ../ 返回展厅）
├── meta.json           # 展厅门户元数据配置
├── README.md           # 说明文档
├── CREDITS.md          # 音频与开源软件署名声明
├── audio/              # 清晨环境音与背景音乐
│   ├── ambience.m4a
│   └── music.m4a
├── bake/               # 离线路径追踪烘焙的全局光照数据
│   └── gi.bin
└── src/
    ├── main.js         # 启动入口、GI 加载、反射探针与镜头管理
    ├── core/           # 确定性 PRNG、倒角几何库、程序化纹理与 GI 着色器注入
    ├── bake/           # 离线路径追踪主控与 three-mesh-bvh Web Worker
    ├── render/         # 相机机位、奶油莫兰迪调色、电影巡游与 HDR 后处理管线
    ├── game/           # 第一人称移动碰撞、鼠标锁定与音频播放
    └── scene/          # 房间结构、天空穹顶、程序化 PBR 材质与家具部件
```

## 版权与署名（Credits）

本场景的所有视觉几何与贴图均由仓库内代码生成；音频素材使用如下授权作品（详见 [CREDITS.md](./CREDITS.md)）：

- **背景音乐**："Meditation Impromptu 02" — Kevin MacLeod (incompetech.com)，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。
- **鸟鸣录音**："Dawnchorus-uk.ogg" — Silas S. Brown（Public domain）。
- **风吹树叶**："Rustling leaves" — Gravity Sound，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。
