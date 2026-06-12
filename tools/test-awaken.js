// 覚醒API呼び出しの実地テスト（アプリと同一のプロンプト/スキーマ）
const fs = require("fs");
const path = require("path");

const env = fs.readFileSync("C:/Users/BENOKI/Desktop/saeki-ryo-company/.env", "utf8");
const apiKey = env.match(/^ANTHROPIC_API_KEY=(.+)$/m)[1].trim();

// app.jsからスキーマとプロンプトを抽出して同一性を保証
const appJs = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const schemaSrc = appJs.match(/const AWAKEN_SCHEMA = (\{[\s\S]*?\n\});/)[1];
const systemSrc = appJs.match(/const AWAKEN_SYSTEM = `([\s\S]*?)`;/)[1];
const AWAKEN_SCHEMA = eval("(" + schemaSrc + ")");

const img = fs.readFileSync(path.join(__dirname, "test-mug.jpg")).toString("base64");

(async () => {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: "claude-fable-5",
      max_tokens: 2000,
      system: systemSrc,
      output_config: { format: { type: "json_schema", schema: AWAKEN_SCHEMA } },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } },
          { type: "text", text: "この写真のモノに魂を宿らせてください。" }
        ]
      }]
    })
  });
  if (!res.ok) {
    console.error("HTTP", res.status, await res.text());
    process.exit(1);
  }
  const data = await res.json();
  const text = data.content.find(b => b.type === "text").text;
  const persona = JSON.parse(text);
  console.log("=== 覚醒成功 ===");
  console.log(JSON.stringify(persona, null, 2));
  console.log("usage:", JSON.stringify(data.usage));
})();
