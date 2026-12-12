const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const WEBHOOK_URL = "https://yanstore.my.id/api/telegram";

module.exports = async (req, res) => {
  if (req.method === "GET") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>YANSTORE Bot Setup</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#f4f6fb;color:#172033;margin:0;padding:32px 16px}
    main{max-width:480px;margin:8vh auto;background:#fff;padding:28px;border-radius:18px;box-shadow:0 12px 36px #17203318}
    h1{font-size:24px;margin:0 0 8px}p{color:#586174;line-height:1.5}
    label{display:block;font-weight:650;margin:22px 0 8px}
    input{box-sizing:border-box;width:100%;padding:13px;border:1px solid #ccd3df;border-radius:10px;font:inherit}
    button{width:100%;margin-top:14px;padding:13px;border:0;border-radius:10px;background:#1769e0;color:#fff;font:inherit;font-weight:700;cursor:pointer}
    button:disabled{opacity:.6;cursor:wait}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f6fb;padding:12px;border-radius:10px;min-height:24px}
  </style>
</head>
<body>
  <main>
    <h1>YANSTORE Bot Setup</h1>
    <p>Halaman ini memasang webhook Telegram ke server YANSTORE. Masukkan nilai <b>TELEGRAM_WEBHOOK_SECRET</b> yang kamu simpan di Vercel. Jangan masukkan Bot Token di sini.</p>
    <form id="setup-form">
      <label for="secret">Webhook Secret</label>
      <input id="secret" type="password" autocomplete="off" required>
      <button id="submit-button" type="submit">Aktifkan Webhook</button>
    </form>
    <pre id="result" aria-live="polite"></pre>
  </main>
  <script>
    const form = document.getElementById("setup-form");
    const input = document.getElementById("secret");
    const button = document.getElementById("submit-button");
    const result = document.getElementById("result");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      button.disabled = true;
      result.textContent = "Menghubungkan ke Telegram...";
      try {
        const response = await fetch("/api/setup-webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secret: input.value })
        });
        const data = await response.json();
        result.textContent = data.ok
          ? "Berhasil! Webhook Telegram YANSTORE sudah aktif. Kamu boleh menutup halaman ini."
          : "Gagal: " + (data.error || data.description || "Terjadi kesalahan.");
        if (data.ok) {
          input.value = "";
          form.reset();
        }
      } catch (error) {
        result.textContent = "Gagal menghubungi server. Coba lagi setelah memeriksa deployment.";
      } finally {
        button.disabled = false;
      }
    });
  </script>
</body>
</html>`);
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  if (!BOT_TOKEN) {
    return res.status(500).json({ ok: false, error: "TELEGRAM_BOT_TOKEN belum diatur di Vercel." });
  }

  if (!WEBHOOK_SECRET) {
    return res.status(500).json({ ok: false, error: "TELEGRAM_WEBHOOK_SECRET belum diatur di Vercel." });
  }

  const suppliedSecret = req.body && req.body.secret;
  if (typeof suppliedSecret !== "string" || suppliedSecret !== WEBHOOK_SECRET) {
    return res.status(401).json({ ok: false, error: "Webhook Secret tidak cocok." });
  }

  if (!/^[A-Za-z0-9_-]{1,256}$/.test(WEBHOOK_SECRET)) {
    return res.status(500).json({ ok: false, error: "Webhook Secret harus 1-256 karakter dan hanya memakai huruf, angka, garis bawah, atau tanda hubung." });
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: WEBHOOK_URL,
        secret_token: WEBHOOK_SECRET,
        allowed_updates: ["message", "callback_query"]
      })
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      return res.status(502).json({
        ok: false,
        error: data.description || "Telegram menolak pengaturan webhook."
      });
    }

    return res.status(200).json({ ok: true, description: data.description || "Webhook was set" });
  } catch (error) {
    return res.status(502).json({ ok: false, error: "Tidak dapat menghubungi Telegram API." });
  }
};
