# 月渡 · Moon Ferry

一座以江南月夜为背景的互动皮影戏台。玩家可操纵渡女阿遥与白鹤，也可观看两者在渡口相遇的三幕短剧。

## 参考帖拆解

- 帖子文案把 Live2D、Image2Game 等工具名放在开头，截图则直接展示成品。悟空与奥特曼同台，把玩梗和传统皮影视觉放进同一张图里。
- 截图左侧是大幅背光幕布，角色、亭台和云纹都强调平面的镂刻质感。右侧的选角、姿态参数和灯光选项让画面看起来像一个可以操作的舞台。静态截图只能确认界面上的线索，无法确认具体绑定方式。
- 《月渡》沿用「布景、可操纵影偶、灯光」三个要素，换成更安静的月夜渡口和相遇故事。渡女转头与白鹤曲颈由分层贴图绕关节旋转完成，前景水纹、漂浮微光和环境音独立运行。

## 游玩

在仓库根目录运行 `npm run dev`，访问 `/moon-ferry/`，也可从主展厅进入。舞台支持鼠标和触控拖拽。按 `1` 或 `2` 选择并聚焦影偶，再用方向键移动。按空格可以播放或暂停演出。

舞台底部的七枚杆柄从左到右分属阿遥和白鹤。拖动杆身或杆柄即可接手演出，松手后影偶保持当前姿势。聚焦杆柄后也可用方向键微调。

- 阿遥的「身」杆负责走位，「头」杆左右转头。「臂」杆牵引袖口，肩肘随之屈伸。「腕」杆上下翻掌。
- 白鹤的「颈」杆左右摆颈，「身」杆带动整只白鹤，「翼」杆上提展翅、下压收翅。
- 操偶台可单独调整每处关节。关闭「操纵杆」可收起舞台上的杆件。

## 录制表演

点击舞台下方的「录制表演」，拖动杆柄、切换姿势或调整灯光。需要展示操杆过程时，在录制前勾选「录入操纵杆」。点击「停止录制」或舞台左上角的计时按钮结束。页面切到后台时会自动停止录制。

录完后等到「已自动保存到本地作品库」出现，就可以刷新或关闭页面。下次用同一浏览器打开相同地址，点击「本地作品库」即可按时间从新到旧查看作品。点击封面或「回放」可播放、暂停和拖动进度条。舞台下方也能通过下拉框快速选择作品。

「重命名」会更新作品标题和导出文件名。「导出视频」下载原始静音视频，优先使用 MP4，也可能是 WebM。「删除」需要确认，会同时移除库内视频和封面，已下载的文件不受影响。

作品保存在当前浏览器、当前网站的 IndexedDB 中，不会上传。换设备、浏览器、域名或端口无法共享，清除网站数据、关闭隐私窗口或浏览器回收存储空间都可能导致作品丢失。请导出重要作品备份。若本地保存失败，标有「未保存」的作品只能在本页回放，请在刷新或关闭前导出。

## 技术栈

Vite · CSS · Canvas 2D · Web Audio

## 图像资产

通过内置 ImageGen 生成江面布景和透明影偶，再裁切、分层。各层保存在 `assets/`，展厅的封面保存在 `public/moon-ferry-cover.webp`。

<details>
<summary>新增关节贴图与提示词</summary>

阿遥的上袖、下袖和手掌分别使用 `assets/sleeve-upper.png`、`assets/sleeve-lower.png`、`assets/hand.png`。

> Produce one transparent sprite sheet of detachable shadow puppet parts for the woman shown as style reference. Use ONLY her exact materials and palette, intricate traditional Chinese cut translucent oxhide leather, translucent russet red and cream embroidered robe, red plum flowers, fine warm golden contours and carved dots. Pure flat side elevation. On a wide 3:2 transparent canvas, exactly THREE unconnected items, all horizontal in THREE CLEARLY SEPARATED ROWS from top to bottom with big transparent gutters, no overlapping. In the TOP THIRD, one short tubular upper sleeve oriented perfectly horizontally, round pivot at left shoulder to round elbow at right, mainly dark cinnabar flowers with gold trim, round teardrop vent cutouts, silhouette a slightly tapered capsule 3.4 times as wide as high, no hand. In the MIDDLE THIRD, a long flowing cream and russet forearm sleeve, elbow at left, a narrower open red cuff facing RIGHT, a beautiful folded damask lower hem hanging down in a curve in the middle, red plum flower on cream center, white pierced cutouts in gold trim, no hand. In BOTTOM THIRD in isolation one graceful feminine golden cutout puppet hand and short wrist alone, bare wrist on LEFT fingers outstretched RIGHT in a serene opera gesture, fingers in side profile gently curved, no sleeve, lines and proportions like the reference. Exactly one hand. Show the whole of each piece including both ends. The three individual pieces must never touch. No complete character, no background, no writing, no items other than the THREE shapes on transparent alpha.

白鹤的近侧羽翼使用 `assets/wing.png`。

> Create a single detached, open right wing sprite for a traditional Chinese leather shadow-play crane puppet, matching the attached reference's precise appearance and intricate plumage, ivory and gold scaled feathers edged in fine dark ochre, layers of translucent pierced cream primary feathers with narrow dark teal and cinnabar carved accent feathers, high craftsmanship, luminous flat folk art. A single ornately sculpted FAN of spread feathers forms one beautiful contiguous wing. Flat two-dimensional profile. Root of wing on the far LEFT, rounded attachment at mid-height, LONGEST tips at far RIGHT, feathers fanning out to the RIGHT horizontally, top edge nearly straight, lower edge scalloped as individual feather tips sweep outwards, wing overall around twice as wide as high. Transparent background everywhere, no shadows or glow. Frame the full isolated, completely spread wing with margin to spare on all sides. No entire bird, no head, no neck, no legs, no body, no extra wing, no labels, no scenery, no rods or hardware. Landscape canvas.

</details>

<details>
<summary>布景提示词</summary>

> Use case: illustration-story. Landscape wide 3:2 high-detail scenic backdrop for an original interactive Chinese shadow-puppetry stage in the browser. Night at the mythic southern Chinese river "Moon Ferry". A huge luminous warm cream full moon with actual paper grain, centred at x=50%, y=39%, diameter about 39% of image height. Layered blue-black karst mountain silhouettes, flowing blue-green river at the bottom third with subtle sparse gold ripples, antique Jiangnan floating stilt pavilion and little amber lanterns at far left, giant willow silhouette framing the far right, a couple of low sweeping stylized Song Dynasty auspicious clouds. Near bottom corners delicate silhouettes of reeds. Stage center fair clear for separate puppets, absolutely no people, boats, actors or animals. Rich grain in layered indigo and deep Prussian blue translucent hand-cut dyed rice paper, screenprint textures, softly backlit moon, subtle teal fog. Rich but restrained fine antique gold phosphorescent outlines on select architectural rooflines and water, cinematic vertical depth, tactile handmade collectible folk art, visually legible deep saturated blue with clear foreground edges. Entire landscape to the edges. No letterboxing, borders, text, typography, frame, or UI.

</details>

<details>
<summary>影偶提示词</summary>

> Use case: stylized-concept. Genuine transparent background PNG with alpha. Make a game rigging SPRITE SHEET, landscape 3:2. Exactly two separated cutouts in two widely spaced columns with very wide transparent gap, both FULL BODY with consistent scale, from crown to toe visible and margins. Left figure only at x=26 percent: a right-facing pure profile young Chinese woman ferrier "A Yao", slim body, gold-amber face and hands, long flowing russet coral and ivory Song-era hanfu robe with scalloped gold filigree and small crimson flowers, a gracefully sweeping lower skirt, dark black decorative up-do with glowing ochre hairpins, dignified beautiful strong profile, stands slightly tilted forward. Right figure only at x=74 percent: a left-facing pure profile graceful red-crowned Chinese crane, head lifted toward left, elegantly arched long neck, slender brown and golden extended legs, large ivory folded patterned wing, translucent cream detailed plumage with understated cinnabar, teal, and gold ornamental feathers. Authentic Chinese shadow theatre screen, backlit carved translucent leather, hand-cut scallops and intricate thin gold ornamental holes, high contrast dark dark brown silhouettes at edges, old paper grain inside but polished hand cut contours on edge. Highly elaborate delicate carved folk art museum specimen, 2D flat side-on silhouette, minimal shading, clean crisp edges for game sprite extraction, both cutouts neither touch each other nor any edge. NO shadows, no stage, no floor, no platforms, no rods, no garment pieces separately, no scenery, no text, no logos, no checkerboard drawn onto image. Transparent between and around the two puppets.

</details>
