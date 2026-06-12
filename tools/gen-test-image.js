// APIテスト用の画像（使い込まれたマグカップ）を生成
const sharp = require("sharp");
const path = require("path");

const svg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640">
  <rect width="640" height="640" fill="#D8CDBC"/>
  <rect y="430" width="640" height="210" fill="#8A6E4F"/>
  <ellipse cx="320" cy="448" rx="170" ry="26" fill="#6E5436" opacity=".7"/>
  <!-- マグ本体 -->
  <path d="M190 220 h240 a14 14 0 0 1 14 14 v170 a50 50 0 0 1 -50 50 h-168 a50 50 0 0 1 -50 -50 v-170 a14 14 0 0 1 14 -14 z" fill="#3E6B8A"/>
  <path d="M444 250 h26 a52 52 0 0 1 0 104 h-26 v-30 h22 a22 22 0 0 0 0 -44 h-22 z" fill="#3E6B8A"/>
  <ellipse cx="310" cy="222" rx="120" ry="20" fill="#2C4D63"/>
  <ellipse cx="310" cy="222" rx="104" ry="14" fill="#1E3344"/>
  <!-- 欠け -->
  <path d="M214 220 l16 0 l-8 18 z" fill="#D8CDBC"/>
  <!-- 傷・色落ち -->
  <path d="M230 320 q30 14 70 6" stroke="#2C4D63" stroke-width="4" fill="none" opacity=".8"/>
  <path d="M260 380 q20 8 44 2" stroke="#557F9C" stroke-width="3" fill="none" opacity=".7"/>
  <rect x="350" y="290" width="40" height="60" rx="16" fill="#557F9C" opacity=".45"/>
  <!-- コーヒー染み -->
  <ellipse cx="310" cy="468" rx="60" ry="9" fill="#4A3320" opacity=".5"/>
</svg>`);

sharp(svg).jpeg({ quality: 85 }).toFile(path.join(__dirname, "test-mug.jpg"))
  .then(() => console.log("test image generated"));
