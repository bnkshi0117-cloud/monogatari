# モノガタリ — 設計書

日付: 2026-06-12 / 承認: 佐伯さん（コンセプト・形式・API方式を口頭承認済み）

## コンセプト

カメラで「モノ」を写すと、そのモノに魂が宿って喋り出すPWA。
Claude (Fable 5) のビジョンで物体を認識し、外見の傷・汚れ・置かれた状況から
性格・記憶・口調を即興生成。以後はそのキャラとして会話できる。
覚醒させたモノは「魂図鑑」にコレクションされる。

## 技術構成

- **形式**: PWA（バニラJS、ビルドなし）。GitHub Pagesでホスト（HTTPS必須: SW/インストールのため）
- **AI**: Claude API直叩き（`fetch` + `anthropic-dangerous-direct-browser-access: true`）
  - モデル: `claude-fable-5`（設定で opus-4-8 / sonnet-4-6 に変更可）
  - APIキーはユーザーが設定画面で入力 → `localStorage` のみに保存。サーバー無し
- **カメラ**: `<input type="file" accept="image/*" capture="environment">`（ネイティブカメラ起動。権限コード不要、全Android対応）
- **音声**: Web Speech API — TTS（speechSynthesis, ja-JP, キャラごとにpitch/rate変化）/ STT（webkitSpeechRecognition、対応端末のみ）

## 画面

1. **ホーム** — 「魂を呼び覚ます」ボタン（カメラ）、ギャラリー選択、魂図鑑、設定
2. **覚醒演出** — 撮影画像に鼓動するオーラ＋ローディング文言（API呼び出し中）
3. **会話** — アバター（撮影画像の円形クロップ）、名前・種族、チャット、TTSトグル、音声入力
4. **魂図鑑** — 覚醒済みのモノのグリッド。タップで会話再開（履歴保持）
5. **設定** — APIキー、モデル選択、TTS、全データ削除

## API設計

### 覚醒コール（画像つき・1回だけ）
- 画像はcanvasで最大896pxに縮小しJPEG化（トークン節約）
- `output_config.format` (json_schema) で以下を強制:
  ```json
  { "name", "kind", "personality", "speech_style",
    "observed_details", "voice": {"pitch", "rate"}, "first_words" }
  ```
- `observed_details` に「見えたもの」を書かせ、以後の会話に画像を含めない（コスト削減）

### 会話コール（テキストのみ）
- system = 覚醒JSONから組み立てたペルソナプロンプト（固定）
- messages = 直近30メッセージ
- max_tokens 1000

### エラー処理
- 401→キー誤り案内 / 429→時間をおいて再試行 / 529→混雑案内 / その他→メッセージ表示
- 通信中はUIロック＋覚醒演出継続

## データ（localStorage）

- `monogatari.settings` = { apiKey, model, tts }
- `monogatari.souls` = [{ id, createdAt, thumb(96px dataURL), avatar(320px dataURL), persona(覚醒JSON), history[] }]

## PWA

- manifest.webmanifest（standalone, ja, アイコン192/512+maskable）
- sw.js: アプリシェルはcache-first、api.anthropic.comは常にネットワーク
- 全パス相対（GitHub Pagesのサブパス配下で動作させるため）

## コスト目安（Fable 5: $10/$50 per 1Mtok）

- 覚醒1回 ≒ 5〜10円（画像1枚＋生成）
- 会話1往復 ≒ 1〜3円

## 実装順

1. アイコン生成（sharp） → 2. index.html/style.css/app.js → 3. manifest/sw
4. ローカルAPIテスト（Nodeからテスト画像で覚醒コール検証） → 5. previewでUI検証
6. GitHubへpush＋Pages有効化 → 7. 実機インストール手順を案内
