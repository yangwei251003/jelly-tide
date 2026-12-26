# 果冻屿 · 风暴后的滩头

![游戏美术方向图](shore-concept.png)

这是用 ImageGen 从文字生成的原创概念图，供确定光色、材质与尺度使用。实际地形、角色、行走和塑形由 WebGL 实时计算。浅滩中应看得见石块、藻带和沙纹，深水里只保留水面高光。人身上只有防雨布比较明亮，胶质伙伴只到小腿。使用时以小屏能分辨操作目标为先。

生成时从原有果冻岛的质感描述中保留透光、细泡、折射和受力变形，参考[浅海沙洲](https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/)、[岩礁潮池](https://www.nps.gov/articles/tidepooling-in-cabrillo-national-monument.htm)和[海月水母](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/moon-jelly)的物理特征。按[图像提示指南](https://developers.openai.com/api/docs/guides/image-prompting)及[游戏制作案例](https://developers.openai.com/blog/building-afterlight-with-astra)分开描述相机、前后景、材料与限制。未导入第三方图片。

## 生成原文

```text
Use case: stylized-concept, original 3D game art direction reference for tide exploration on mobile.
Create a beautiful and believable 3D scene in a portrait 4:5 frame: the first coastal survival outpost on a remote storm-wracked island, after rain at daybreak. High oblique orthographic gameplay camera, looking down 47 degrees, no horizon, wide enough to see the whole crescent shore and several trails. In the middle third a full grown lone marine surveyor with normal adult proportions, salt-stained ochre waxed canvas hooded jacket, dull green trousers, dark leather boots, battered canvas pack, seams, steel hatchet, standing at a small actual ember campfire with thin smoke. At the explorer's heel is a knee-high, quite translucent sea-green natural jelly organism, weighted bell dome and a few soft scalloped feet, microbubbles and refracted light like an ocean moon jelly. No faces on objects. A weathered olive tarpaulin lean-to with ropes, a hand-built plank bench with scattered realistic tools, one broken low timber rowboat at the tide line. Frame it with sharp weathered dark stratified granite, broken conifers leaning with the wind, tufts of salt grass and an ascending ochre dirt trail into ragged mist. Foreground about 42% of frame is water. The ankle-deep shallows are glassy jade-grey, allowing pebbles, ochre rippled sand, veined rocks, ribbons of submerged dark kelp to be seen, mild directional refractive distortion and white projected caustics fading with depth into a petrol-teal channel then near-black blue water. Tiny directional capillary waves and white broken lace of foam against isolated stones, one glint of soft gold low sun on the wet stones. Cold diffused skylight, warm rim light from one side, restrained colors and moody tonal separation. Carefully composed legible grounded shapes, crisp texture and tactile real scale for a premium survival game. No text or panel or UI. Avoid tilt-shift, toys, pastels, plastic, sugar, kawaii faces, caricatures, cartoon outlines, sci-fi neon, oversaturation or huge heads. Original place, not based on a particular game.
```


## 游戏资源

物品图集与地表纹理同样用 ImageGen 从文字生成。WebP 编码的资源随游戏打包。物品图按行排列，前 34 格依次对应物品目录，最后两格为地图和罗盘。四种地表在三维场景中按高度、坡面和地貌混合。它们没有引用在线图片或第三方游戏图标。

制作工坊与物件目录先显示缩略图，高清资源解码后按同一位置切换。`npm run previews` 使用 FFmpeg 对现有物品和场景模型图集做面积缩放和 WebP 压缩，生成 [278 × 274 的物品图集](../../src/art/inventory-preview.webp)（22,664 字节）与 [384 × 432 的模型图集](../../src/art/models-preview.webp)（27,614 字节）。CSS 内嵌这两张图，单文件离线版也包含完整图集。缩略图和原图沿用相同的许可范围。

### 物品

```text
Use case: game-asset, inventory sprite sheet on TRANSPARENT background. A single SQUARE precision grid of exactly 6 columns and 6 rows = 36 isolated icons for a premium maritime wilderness-survival game for phones. Use 36 equal square invisible cells; one item centered within EACH cell. Everything fully visible, centered and fitted inside its individual cell with 12% clear margin. Rows and columns equally spaced edge to edge. No printed cells, no decorations outside objects, no UI, no border/grid lines, no text, NO letters, NO numbers. Transparent. Each object an incredibly tactile hand-painted naturalistic realistic small model, view from slightly above, diagonally arranged towards upper right. Like expertly rendered naturalist's field specimens, richly colored against a dark neutral UI to be added later. Cohesive, rugged, weathered and used. Crisp silhouette, warm rim from upper left, tiny soft frosted sea-green bounce light from below on edges. Beautiful material detail even at small size: fine twine and stitches, grain, rust and nicks. No cartoon outlines or flat simple shapes, no toy-plastic, no overly bright neons, no candy, no animals with faces. Individual brief per row LEFT TO RIGHT, follow the matrix exactly:
Row 1: short bundle of 3 pale driftwood sticks bound with a cord | one split fibrous coconut half with white flesh | one pearly ivory ribbed scallop shell | cluster of 3 rough chipped grey flints | a single silvery mackerel fish with dark striped back | small fresh green serrated mint sprig.
Row 2: medicinal herb with tiny white flowers | coil of olive jungle vine rope | one rusty orange tuber with short stem | chunky dark sawn hardwood LOG with visible growth rings | golden amber pine resin drops on bark | fresh cluster of three red wild berries.
Row 3: cluster of clear blue-green quartz points | one jagged charcoal ore chunk with silvery veins | ancient broken engraved bronze disk fragment | rugged military tin water canteen blue-grey with brown straps | a browned baked coconut cup of food with a curl of steam | dark camping bowl of root vegetable and fish stew.
Row 4: enamel mug of mint tea with green leaf | white roll of linen bandage | tiny green corked medicine bottle | three dark dried fruit leather squares | folded khaki canvas fabric with stitches | small pile of smoky grey sling stones.
Row 5: circular glass lens with brass rim | two slim rectangular cut wooden planks | brown paper ration parcel tied with cord | wood haft stone axe | iron mining pickaxe | flint tipped long hunting spear.
Row 6: curved wooden bow with cord | ochre yellow hooded survival jacket | brass oil storm lantern glowing warm | green canvas rucksack | unfurled weathered map scroll with blue lines | antique round brass magnetic compass with needle.
Remember the layout MUST BE exactly six columns by six horizontal rows. All six icons of each row on same centerline. Never omit or combine objects.
```

### 地表

```text
Use case: game-asset. Single square photographic TEXTURE ATLAS with EXACTLY four seamless repeating material samples, 2 x 2. Exactly at x=50% and y=50% the materials change with clean straight cuts. Four equally sized squares meeting DIRECTLY edge to edge, no separator lines, no frames, absolutely no border and no margins. Identical constant diffuse outdoor lighting. Photorealistic tileable PBR albedo map, NO perspective, camera perfectly vertical directly above the ground, NO vignettes, NO gradients, flat ambient light with natural micro occlusion; no extraneous content, no text. Each quadrant is an edge-to-edge overhead macro photo of roughly 3 square meters of wilderness ground at uniform scale. All four tiles have irregular organic detail and a finely resolved grain, but low contrast overall. Use slightly desaturated midtones with a comparable brightness across quadrants.
TOP LEFT quadrant: natural fine warm tan silty shallow sea bed with delicate irregular sand ripple ridges, a few tiny scattered broken shells, wet salt beach gravel and small rounded olive grey pebbles. No water or caustics.
TOP RIGHT quadrant: wild windswept grass meadow and low moss cover with fine bent blades, subtle hints of tawny dry grass interspersed with little broadleaf plants and small pockets of loam, natural muted fern and olive green.
BOTTOM LEFT quadrant: grey-blue, charcoal and ochre rugged weathered granite ground, many different small cracked facets, fine angled quartz veins, some surface lichen, stratification, pitting. Flat generic mineral rock detail suitable for cliffs, rough, no large boulders.
BOTTOM RIGHT quadrant: damp brown forest trail underfoot, warm cinnamon earth with weathered scattered pine needles, tiny wind-broken sticks, a few ochre leaves and little gravel, uneven dirt visible through the debris.
Uniform detail density to every edge. Make a professional high-end realistic 3D video game ground texture sheet without lighting effects.
```
