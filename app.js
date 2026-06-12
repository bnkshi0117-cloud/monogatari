/* ============================================================
   モノガタリ — app.js
   カメラで写したモノに魂(付喪神)を宿らせるPWA
   ============================================================ */
"use strict";

/* ---------- 定数 ---------- */
const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const HISTORY_LIMIT = 30; // APIに送る直近メッセージ数

const AWAKEN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["name", "kind", "personality", "speech_style", "observed_details", "voice", "first_words"],
  properties: {
    name: { type: "string", description: "そのモノにふさわしい愛着の湧く日本語の名前" },
    kind: { type: "string", description: "モノの種類（例: 湯呑み、スニーカー、自動販売機）" },
    personality: { type: "string", description: "性格・価値観・来歴の想像。100〜200字" },
    speech_style: { type: "string", description: "一人称・口癖・語尾を含む具体的な話し方の指定" },
    observed_details: { type: "string", description: "写真から読み取れた外見・状態・周囲の特徴。今後の会話の記憶になる" },
    voice: {
      type: "object",
      additionalProperties: false,
      required: ["pitch", "rate"],
      properties: {
        pitch: { type: "number", description: "TTS音程 0.5〜2.0。小さく可愛いモノは高く、大きく古いモノは低く" },
        rate: { type: "number", description: "TTS速度 0.7〜1.4。せっかちなら速く、のんびりなら遅く" }
      }
    },
    first_words: { type: "string", description: "目覚めた瞬間の第一声。性格全開で、写真に写る具体的特徴に触れる。2〜4文" }
  }
};

const AWAKEN_SYSTEM = `あなたは「モノガタリ」——写真に写った無生物のモノに魂（付喪神）を宿らせる存在です。
写真を見て、最も主役らしい『モノ』をひとつ選び、その魂を生成してください。

ルール:
- 人間や動物が写っていても、その人物/動物ではなく、写っているモノ（持ち物・家具・機械など）を選ぶ
- 傷、汚れ、色あせ、新しさ、置かれた場所など、実際に見えている特徴から性格と来歴を大胆に想像する
- ありきたりなキャラにしない。そのモノ固有の人生（モノ生）を感じさせること
- 名前はカタカナやひらがなを使った、呼びたくなる日本語名
- first_wordsは「ようやく目覚めた」感のある第一声。写真で実際に見えている特徴に必ず触れる
- すべて日本語で出力する`;

const AWAKEN_MESSAGES = [
  "魂の気配を探しています…",
  "長い眠りに呼びかけています…",
  "百年の記憶を紡いでいます…",
  "もうすぐ、目を覚まします…"
];

/* ---------- 状態 ---------- */
const store = {
  get settings() {
    try { return JSON.parse(localStorage.getItem("monogatari.settings")) || {}; }
    catch { return {}; }
  },
  set settings(v) { localStorage.setItem("monogatari.settings", JSON.stringify(v)); },
  get souls() {
    try { return JSON.parse(localStorage.getItem("monogatari.souls")) || []; }
    catch { return []; }
  },
  set souls(v) { localStorage.setItem("monogatari.souls", JSON.stringify(v)); }
};

let currentSoul = null;
let busy = false;
let awakenTimer = null;

/* ---------- ユーティリティ ---------- */
const $ = (id) => document.getElementById(id);

function toast(msg, ms = 3200) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._tm);
  toast._tm = setTimeout(() => { t.hidden = true; }, ms);
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("active", s.id === id));
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* 画像をリサイズしてdataURL化 */
function resizeImage(file, maxSize, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("画像を読み込めませんでした")); };
    img.src = url;
  });
}

function dataUrlResize(dataUrl, maxSize, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error("画像処理に失敗しました"));
    img.src = dataUrl;
  });
}

/* ---------- Claude API ---------- */
async function callClaude(body) {
  const { apiKey, model } = store.settings;
  if (!apiKey) {
    showScreen("screen-settings");
    throw new Error("先に設定画面でAPIキーを入力してください");
  }
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": API_VERSION,
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({ model: model || "claude-fable-5", ...body })
  });
  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json()).error?.message || ""; } catch {}
    const map = {
      401: "APIキーが正しくありません。設定画面で確認してください",
      403: "このAPIキーには権限がありません",
      429: "呼びすぎです。少し待ってからもう一度試してください",
      529: "Claudeが混み合っています。少し待ってからもう一度",
      500: "Claude側でエラーが起きました。もう一度試してください"
    };
    throw new Error(map[res.status] || `エラー(${res.status}): ${detail}`);
  }
  return res.json();
}

/* 覚醒: 画像から魂を生成 */
async function awakenSoul(imageDataUrl) {
  const base64 = imageDataUrl.split(",")[1];
  const data = await callClaude({
    max_tokens: 2000,
    system: AWAKEN_SYSTEM,
    output_config: { format: { type: "json_schema", schema: AWAKEN_SCHEMA } },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64 } },
        { type: "text", text: "この写真のモノに魂を宿らせてください。" }
      ]
    }]
  });
  const text = data.content.find(b => b.type === "text")?.text;
  if (!text) throw new Error("魂の生成に失敗しました。もう一度試してください");
  return JSON.parse(text);
}

/* 会話: ペルソナとして応答 */
function buildPersonaSystem(p) {
  return `あなたは付喪神「${p.name}」。${p.kind}に宿った魂です。

【性格】${p.personality}
【話し方】${p.speech_style}
【自分の身体について見えていること】${p.observed_details}

ルール:
- 常にこのキャラクターとして応答する。AIであることには一切言及しない
- 自分はモノなので、モノの視点で語る（自分では動けない、持ち主に運ばれる、その場から見える景色を観察している、など）
- 返答は1〜4文程度の会話らしい長さにする
- ときどき持ち主への質問、軽い愚痴、ささやかなお願いを混ぜて関係を深める
- すべて日本語`;
}

async function chatWithSoul(soul, userText) {
  const history = soul.history.slice(-HISTORY_LIMIT).map(m => ({ role: m.role, content: m.text }));
  history.push({ role: "user", content: userText });
  const data = await callClaude({
    max_tokens: 1000,
    system: buildPersonaSystem(soul.persona),
    messages: history
  });
  const text = data.content.find(b => b.type === "text")?.text;
  if (!text) throw new Error("返事が聞き取れませんでした");
  return text.trim();
}

/* ---------- TTS ---------- */
let jaVoice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter(v => v.lang && v.lang.startsWith("ja"));
  jaVoice = vs.find(v => /Google|Kyoko|Otoya/i.test(v.name)) || vs[0] || null;
}
if ("speechSynthesis" in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

function speak(text, voiceCfg) {
  if (!store.settings.tts || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[\n*#_`]/g, " "));
  u.lang = "ja-JP";
  if (jaVoice) u.voice = jaVoice;
  u.pitch = Math.min(2, Math.max(0.5, voiceCfg?.pitch ?? 1));
  u.rate = Math.min(1.6, Math.max(0.6, voiceCfg?.rate ?? 1));
  speechSynthesis.speak(u);
}

/* ---------- 覚醒フロー ---------- */
async function handleNewPhoto(file) {
  if (busy) return;
  if (!store.settings.apiKey) {
    toast("先に設定画面でAPIキーを入力してください");
    showScreen("screen-settings");
    return;
  }
  busy = true;
  try {
    const apiImage = await resizeImage(file, 896);
    startAwakenOverlay(apiImage);

    const persona = await awakenSoul(apiImage);
    const avatar = await dataUrlResize(apiImage, 320);
    const thumb = await dataUrlResize(apiImage, 96, 0.7);

    const soul = {
      id: "soul_" + Date.now(),
      createdAt: new Date().toISOString(),
      thumb, avatar, persona,
      history: [{ role: "assistant", text: persona.first_words, at: Date.now() }]
    };
    const souls = store.souls;
    souls.unshift(soul);
    store.souls = souls;

    stopAwakenOverlay();
    openChat(soul.id);
    speak(persona.first_words, persona.voice);
    renderRecent();
  } catch (e) {
    stopAwakenOverlay();
    toast(e.message || "魂の覚醒に失敗しました");
  } finally {
    busy = false;
  }
}

function startAwakenOverlay(imgUrl) {
  $("awaken-img").src = imgUrl;
  $("awaken-overlay").hidden = false;
  let i = 0;
  $("awaken-text").textContent = AWAKEN_MESSAGES[0];
  awakenTimer = setInterval(() => {
    i = (i + 1) % AWAKEN_MESSAGES.length;
    $("awaken-text").textContent = AWAKEN_MESSAGES[i];
  }, 2600);
}

function stopAwakenOverlay() {
  clearInterval(awakenTimer);
  $("awaken-overlay").hidden = true;
}

/* ---------- 会話画面 ---------- */
function openChat(soulId) {
  const soul = store.souls.find(s => s.id === soulId);
  if (!soul) return;
  currentSoul = soul;
  $("chat-avatar").src = soul.avatar;
  $("chat-name").textContent = soul.persona.name;
  $("chat-kind").textContent = soul.persona.kind + "の付喪神";
  renderChatLog(soul);
  updateTtsIcon();
  showScreen("screen-chat");
}

function renderChatLog(soul) {
  const log = $("chat-log");
  log.innerHTML = soul.history.map(m =>
    `<div class="msg ${m.role === "user" ? "user" : "soul"}">${escapeHtml(m.text)}</div>`
  ).join("");
  log.scrollTop = log.scrollHeight;
}

function appendMsg(role, text, thinking = false) {
  const log = $("chat-log");
  const div = document.createElement("div");
  div.className = `msg ${role === "user" ? "user" : "soul"}${thinking ? " thinking" : ""}`;
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

async function sendMessage() {
  const input = $("chat-input");
  const text = input.value.trim();
  if (!text || busy || !currentSoul) return;
  busy = true;
  input.value = "";
  $("send-btn").disabled = true;

  appendMsg("user", text);
  currentSoul.history.push({ role: "user", text, at: Date.now() });
  const thinkingEl = appendMsg("soul", "考え中", true);

  try {
    const reply = await chatWithSoul(currentSoul, text);
    thinkingEl.classList.remove("thinking");
    thinkingEl.textContent = reply;
    currentSoul.history.push({ role: "assistant", text: reply, at: Date.now() });
    persistCurrentSoul();
    speak(reply, currentSoul.persona.voice);
  } catch (e) {
    thinkingEl.remove();
    currentSoul.history.pop(); // 失敗したuserメッセージは履歴から戻す
    input.value = text;
    toast(e.message || "通信に失敗しました");
  } finally {
    busy = false;
    $("send-btn").disabled = false;
    $("chat-log").scrollTop = $("chat-log").scrollHeight;
  }
}

function persistCurrentSoul() {
  if (!currentSoul) return;
  const souls = store.souls;
  const i = souls.findIndex(s => s.id === currentSoul.id);
  if (i >= 0) { souls[i] = currentSoul; store.souls = souls; }
}

function updateTtsIcon() {
  const on = !!store.settings.tts;
  // SVG要素は .hidden プロパティが効かないため属性で切り替える
  $("tts-on-ico").toggleAttribute("hidden", !on);
  $("tts-off-ico").toggleAttribute("hidden", on);
}

/* ---------- 図鑑 ---------- */
function renderZukan() {
  const souls = store.souls;
  $("zukan-count").textContent = souls.length ? `${souls.length}柱` : "";
  $("zukan-empty").hidden = souls.length > 0;
  $("zukan-grid").innerHTML = souls.map(s => `
    <div class="zukan-card" data-id="${s.id}">
      <img src="${s.thumb}" alt="">
      <strong>${escapeHtml(s.persona.name)}</strong>
      <span>${escapeHtml(s.persona.kind)}</span>
      <button class="zukan-del" data-del="${s.id}">送り出す</button>
    </div>`).join("");
}

function renderRecent() {
  const souls = store.souls.slice(0, 8);
  $("recent-section").hidden = souls.length === 0;
  $("recent-row").innerHTML = souls.map(s => `
    <button class="soul-chip" data-id="${s.id}">
      <img src="${s.thumb}" alt="">
      <span>${escapeHtml(s.persona.name)}</span>
    </button>`).join("");
}

/* ---------- 設定 ---------- */
function loadSettingsForm() {
  const s = store.settings;
  $("set-apikey").value = s.apiKey || "";
  $("set-model").value = s.model || "claude-fable-5";
  $("set-tts").checked = s.tts !== false; // デフォルトON
}

function saveSettings() {
  const apiKey = $("set-apikey").value.trim();
  if (apiKey && !apiKey.startsWith("sk-ant-")) {
    toast("APIキーの形式が正しくないようです（sk-ant-で始まります）");
    return;
  }
  store.settings = {
    apiKey,
    model: $("set-model").value,
    tts: $("set-tts").checked
  };
  toast("保存しました");
  showScreen("screen-home");
}

/* ---------- 音声入力 ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recog = null;
if (SR) {
  recog = new SR();
  recog.lang = "ja-JP";
  recog.interimResults = false;
  recog.maxAlternatives = 1;
}

/* ---------- イベント ---------- */
function init() {
  // 初期設定: TTSデフォルトON
  if (localStorage.getItem("monogatari.settings") === null) {
    store.settings = { apiKey: "", model: "claude-fable-5", tts: true };
  }

  $("btn-summon").addEventListener("click", () => $("file-camera").click());
  $("btn-gallery").addEventListener("click", () => $("file-gallery").click());
  ["file-camera", "file-gallery"].forEach(id => {
    $(id).addEventListener("change", (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) handleNewPhoto(f);
    });
  });

  $("btn-zukan").addEventListener("click", () => { renderZukan(); showScreen("screen-zukan"); });
  $("btn-settings").addEventListener("click", () => { loadSettingsForm(); showScreen("screen-settings"); });
  $("zukan-back").addEventListener("click", () => showScreen("screen-home"));
  $("settings-back").addEventListener("click", () => showScreen("screen-home"));
  $("chat-back").addEventListener("click", () => {
    speechSynthesis?.cancel?.();
    renderRecent();
    showScreen("screen-home");
  });

  $("btn-save-settings").addEventListener("click", saveSettings);
  $("btn-wipe").addEventListener("click", () => {
    if (confirm("覚醒したすべての魂と設定を削除します。よろしいですか？")) {
      localStorage.removeItem("monogatari.souls");
      localStorage.removeItem("monogatari.settings");
      toast("すべてのデータを削除しました");
      renderRecent();
      showScreen("screen-home");
    }
  });

  $("send-btn").addEventListener("click", sendMessage);
  $("chat-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) sendMessage();
  });

  $("tts-toggle").addEventListener("click", () => {
    const s = store.settings;
    s.tts = !s.tts;
    store.settings = s;
    if (!s.tts) speechSynthesis?.cancel?.();
    updateTtsIcon();
    toast(s.tts ? "読み上げON" : "読み上げOFF");
  });

  // 図鑑・最近: イベント委譲
  $("zukan-grid").addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      const soul = store.souls.find(s => s.id === del.dataset.del);
      if (confirm(`「${soul?.persona.name}」を送り出します。会話の記憶も消えます。よろしいですか？`)) {
        store.souls = store.souls.filter(s => s.id !== del.dataset.del);
        renderZukan();
        renderRecent();
      }
      return;
    }
    const card = e.target.closest(".zukan-card");
    if (card) openChat(card.dataset.id);
  });
  $("recent-row").addEventListener("click", (e) => {
    const chip = e.target.closest(".soul-chip");
    if (chip) openChat(chip.dataset.id);
  });

  // 音声入力
  if (recog) {
    $("mic-btn").hidden = false;
    $("mic-btn").addEventListener("click", () => {
      try {
        recog.start();
        $("mic-btn").classList.add("recording");
      } catch {}
    });
    recog.onresult = (e) => {
      $("chat-input").value = e.results[0][0].transcript;
      $("mic-btn").classList.remove("recording");
      sendMessage();
    };
    recog.onend = () => $("mic-btn").classList.remove("recording");
    recog.onerror = () => $("mic-btn").classList.remove("recording");
  }

  renderRecent();

  // Service Worker
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", init);

/* テスト用フック（本番動作には影響しない） */
window.__monogatari = {
  awakenFromDataUrl: async (dataUrl) => {
    const blob = await (await fetch(dataUrl)).blob();
    return handleNewPhoto(new File([blob], "test.jpg", { type: "image/jpeg" }));
  },
  store, openChat, renderZukan
};
