
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

const WEBSITE_URL = "https://yanstore.my.id/";
const MINI_APP_URL = "https://t.me/yanstorebackup_bot?startapp";

async function telegram(method, payload) {
  if (!BOT_TOKEN) throw new Error("Bot token is missing");

  const response = await fetch(
    `https://api.telegram.org/bot${BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }
  );

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error(`Telegram API error: ${method}`);
  }

  return data.result;
}

function menuKeyboard() {
  return {
    inline_keyboard: [
      [
        {
          text: "🛍️ BUKA KATALOG YANSTORE",
          url: MINI_APP_URL
        }
      ],
      [
        { text: "💰 Daftar Harga", callback_data: "prices" },
        { text: "📦 Cara Order", callback_data: "order" }
      ],
      [
        { text: "💬 Hubungi Admin", callback_data: "admin" }
      ]
    ]
  };
}

async function sendMenu(chatId) {
  await telegram("sendMessage", {
    chat_id: chatId,
    text:
      "👋 SELAMAT DATANG DI YANSTORE!\n\n" +
      "Temukan produk digital, aplikasi premium, " +
      "layanan sosial media, dan top up game.\n\n" +
      "Silakan pilih menu di bawah ini:",
    reply_markup: menuKeyboard(),
    disable_web_page_preview: true
  });
}

async function handleMessage(message) {
  if (!message || !message.chat) return;

  // Welcome otomatis untuk anggota baru
  if (Array.isArray(message.new_chat_members)) {
    const names = message.new_chat_members
      .filter(user => !user.is_bot)
      .map(user => user.first_name || "Teman");

    if (names.length > 0) {
      await telegram("sendMessage", {
        chat_id: message.chat.id,
        text:
          `🎉 Selamat datang, ${names.join(", ")}!\n\n` +
          "Terima kasih sudah bergabung di grup YANSTORE.\n" +
          "Silakan gunakan /menu untuk melihat layanan kami.",
        reply_markup: menuKeyboard(),
        disable_web_page_preview: true
      });
    }
    return;
  }

  // Perintah bot
  const text = message.text || "";
  const command = text.trim().split(/\s+/)[0]
    .split("@")[0].toLowerCase();

  if (["/start", "/menu", "/help"].includes(command)) {
    await sendMenu(message.chat.id);
  }
}

async function handleCallback(query) {
  await telegram("answerCallbackQuery", {
    callback_query_id: query.id
  });

  const chatId = query.message?.chat?.id;
  if (!chatId) return;

  const responses = {
    prices:
      "💰 DAFTAR HARGA YANSTORE\n\n" +
      "Silakan buka katalog untuk melihat informasi " +
      "harga dan ketersediaan produk terbaru.",

    order:
      "📦 CARA ORDER YANSTORE\n\n" +
      "1. Buka katalog produk.\n" +
      "2. Pilih produk yang kamu inginkan.\n" +
      "3. Hubungi admin melalui tombol WhatsApp.\n" +
      "4. Ikuti instruksi pemesanan dari admin.",

    admin:
      "💬 HUBUNGI ADMIN YANSTORE\n\n" +
      "Silakan buka website YANSTORE dan tekan " +
      "tombol WhatsApp untuk menghubungi admin."
  };

  const text = responses[query.data];
  if (!text) return;

  await telegram("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: {
      inline_keyboard: [
        [{ text: "🌐 Buka YANSTORE", url: WEBSITE_URL }]
      ]
    },
    disable_web_page_preview: true
  });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      service: "YANSTORE Telegram Bot"
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false });
  }

  if (
    WEBHOOK_SECRET &&
    req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
  ) {
    return res.status(401).json({ ok: false });
  }

  try {
    const update = req.body || {};

    if (update.message) {
      await handleMessage(update.message);
    }

    if (update.callback_query) {
      await handleCallback(update.callback_query);
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ ok: false });
  }
};
