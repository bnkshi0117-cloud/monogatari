// アイコン生成: 藍の夜空に灯る勾玉（魂）
const sharp = require("sharp");
const path = require("path");

function iconSvg(pad) {
  // pad: 0 = 通常, 0.12 = maskable用の余白
  const s = 512, c = s / 2;
  const scale = 1 - pad * 2;
  return Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="32%" r="85%">
      <stop offset="0%" stop-color="#22315A"/>
      <stop offset="60%" stop-color="#131C30"/>
      <stop offset="100%" stop-color="#0B101C"/>
    </radialGradient>
    <radialGradient id="soul" cx="42%" cy="35%" r="75%">
      <stop offset="0%" stop-color="#F7E1A8"/>
      <stop offset="55%" stop-color="#E8B84B"/>
      <stop offset="100%" stop-color="#B8862F"/>
    </radialGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="22" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${s}" height="${s}" rx="${pad > 0 ? 0 : 110}" fill="url(#bg)"/>
  <circle cx="120" cy="100" r="3" fill="#EDE8DC" opacity=".7"/>
  <circle cx="400" cy="80" r="2.4" fill="#E8B84B" opacity=".8"/>
  <circle cx="430" cy="180" r="2" fill="#EDE8DC" opacity=".5"/>
  <circle cx="80" cy="300" r="2.4" fill="#7FD4C1" opacity=".6"/>
  <circle cx="380" cy="420" r="3" fill="#EDE8DC" opacity=".6"/>
  <g transform="translate(${c} ${c}) scale(${scale}) translate(${-c} ${-c})">
    <g filter="url(#glow)">
      <!-- 勾玉 -->
      <path fill="url(#soul)" d="
        M 256 120
        C 340 120 400 184 400 262
        C 400 350 326 408 246 400
        C 200 396 168 372 162 336
        C 156 300 182 270 218 268
        C 252 266 276 290 274 320
        C 273 340 258 354 240 352
        C 254 366 282 366 300 350
        C 330 324 332 276 300 244
        C 270 214 218 210 186 240
        C 170 254 160 274 158 296
        C 142 254 150 200 186 162
        C 206 140 230 122 256 120 Z"/>
      <!-- 目 -->
      <circle cx="232" cy="312" r="13" fill="#1A1206"/>
    </g>
  </g>
</svg>`);
}

(async () => {
  const out = path.join(__dirname, "..", "icons");
  await sharp(iconSvg(0)).resize(192, 192).png().toFile(path.join(out, "icon-192.png"));
  await sharp(iconSvg(0)).resize(512, 512).png().toFile(path.join(out, "icon-512.png"));
  await sharp(iconSvg(0.14)).resize(512, 512).png().toFile(path.join(out, "maskable-512.png"));
  console.log("icons generated");
})();
