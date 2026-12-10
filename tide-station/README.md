# 潮汐观测站 · Tide Station

从照片底图重建三个可交互场景，参考 [Shikhar 的图像转 3D 演示](https://x.com/xikhar/status/2130502758910574762)。

运行 `npm run dev` 后从展厅进入，或访问 `/tide-station/`。在顶部选择潮汐观测站、雨中温室或陶艺工坊。拖动转动视角，滚轮缩放。选择发光球或彩弹后点击画面投掷，也可用 G、P 键朝指针投掷。F 键切换手电。切换场景时复位视角和投掷痕迹，保留当前灯光和工具设置。

三张底图由内置 ImageGen 生成。深度和分割使用本地 Depth Anything V2 与 Mask2Former 推断，再校正地面和舷窗的碰撞表面。场景资源位于 `assets/`。每张底图对应一张分割图和一份 528 × 297 的四通道几何数据，按从下往上的像素顺序存储。前两通道保存 16 位视点深度，后两通道保存八面体编码的世界法线。

页面反投影深度图重建可碰撞表面，在深度突变处将表面断开。移动视角时用单独的渲染三角形补接细缝。可观察范围受原始视点限制。默认光照保留底图的明暗，实时灯光叠加在重建表面上。发光球碰撞后反弹并照亮附近表面，彩弹漆迹沿表面附着，墙面漆迹会向下流挂。

Three.js · WebGL 2 · TypeScript

WebGL 2 无法启动时，页面自动切换到照片模式。也可以使用「照片模式」手动切换，或在地址末尾加上 `?mode=photo`。照片模式保留三个场景、分割图、亮度和方向调节、手电、发光球和彩弹。照明和投掷由 Canvas 2D 模拟，拖动可以平移放大后的照片。如果 Canvas 2D 也不可用，仍可浏览照片并切换场景。

「浏览器设置」提供图形加速的设置地址和操作步骤。开启后重启浏览器，再点「重试 3D」。

## 底图生成提示词

### 潮汐观测站

Photorealistic-natural. A single horizontal landscape photograph of the interior of a real coastal tide monitoring station built into a North Sea breakwater. Fixed wide-angle architectural documentary photograph, camera 1.55 metres above floor looking horizontally, level verticals. A large rugged circular steel porthole centered slightly right in the far cast-concrete wall, real grey Atlantic waves and headland visible through clear glass. On the left a real compact hydrographic instrument desk, matte off-white painted metal, weathered warm grey surfaces, a modest dark data screen. On the right orange safety rail and small closed instrument cabinet. Clear open matte concrete floor in bottom third. Weathered galvanised steel, subtle salt deposits, moss or grime around window bolts, old enamel brushed handrails, slightly damp floor with soft diffuse reflection. Diffuse overcast daylight from the glass and a plausible warm work light far left, understated cool-warm color separation, gentle realistic tonal rolloff, textures sharp but natural. Distant wall about 6 metres away. Sony A7 full-frame 25mm raw editorial photo, neutral modern grading, subtle grain, believable details and deeper depth of field. The image should feel like a National Geographic reportage photograph of a functional place, straight lines and asymmetrical incidental details. No people, typography, graphic layout, UI, borders, vignetting, fantasy, game aesthetic or conspicuous 3D-render polish. Wide 16:9 horizontal composition.

### 雨中温室

Photorealistic-natural. A single wide landscape editorial architectural photograph of an old botanical greenhouse during a rain shower. A generous brick-paved central aisle visible in the bottom third running away from camera; on either side two timber-and-slate planting benches with organic layered fern foliage, terracotta pots and a few tiny pale flowers. A weathered pale sage wrought-iron pitched structure with fogged glass panes, rain droplets, soft grey-green foliage beyond. Mid-distance enclosed glass end wall. Wide but natural full-frame 25mm lens, standing eye-level camera, level verticals, documentary travel photography, crisp material details, soft overcast window light, rich natural green with muted clay, believable glass reflections, deep focus. Substantial clear floor and plant-bench surfaces for interaction. No people, labels, typography, borders, graphic layouts or surreal lighting. Wide 16:9 horizontal composition.

### 陶艺工坊

Photorealistic-natural. A single wide landscape documentary photograph of a small ceramicist's workshop in an old converted brick building late in the afternoon. Natural standing-eye-level camera 1.55m high, full frame 25mm wide lens, level verticals, relatively straight-on view into a real room. Soft overcast daylight entering from tall mullioned windows on the left, an aged cream plaster back wall with two simple raw wooden shelves and a restrained collection of stoneware vessels. A solid low wooden work table offset to the right and a small potter's wheel further back. No people. Open warm grey dusty flooring in the lower third of the image, enough clear wall and floor to visualize a raked light. Small details of finger marks on real wheel-thrown clay, linen cloth, subtle scratches and age. Restrained warm ochre and clay palette, daylight rolloff, fine natural photo grain. Architectural magazine documentary photograph with authentic clutter in a few well-contained areas. No readable typography, label, border, graphic layout, poster or game render. Wide 16:9 horizontal composition.
