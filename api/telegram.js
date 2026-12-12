const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

const WEBSITE_URL = "https://yanstore.my.id/";
const MINI_APP_URL = "https://t.me/yanstorebackup_bot?startapp";
const WHATSAPP_URL = "https://wa.me/6285783984748";
const SUPABASE_URL = "https://ivnohbhlahevaihunmbp.supabase.co";
const SUPABASE_KEY = "sb_publishable_uyzGj6RZJfhDdGqf2rAldg_NRQTNEZH";

const PRODUCT_ALIASES = {
  "CANVA PRO": ["canva", "canva pro"],
  "CAPCUT PRO": ["capcut", "capcut pro"],
  "CHATGPT +": ["chatgpt", "chat gpt", "gpt"],
  "NETFLIX": ["netflix"],
  "SPOTIFY": ["spotify"],
  "YOUTUBE PREMIUM + YOUTUBE MUSIC PREMIUM": ["youtube", "youtube premium", "yt premium"],
  "DISNEY+": ["disney", "disney+"],
  "WETV": ["wetv", "we tv"],
  "iQIYI PREMIUM": ["iqiyi", "i qiyi"],
  "VIDIO": ["vidio"],
  "VIU PREMIUM": ["viu"],
  "ALIGHT MOTION - 1 TAHUN": ["alight motion", "alight"],
  "APPLE MUSIC": ["apple music"],
  "BSTATION PREMIUM": ["bstation", "bstation premium"],
  "CATCHPLAY +": ["catchplay", "catchplay+"],
  "CLAUDE AI": ["claude", "claude ai"],
  "GEMINI PRO": ["gemini", "gemini pro"],
  "PRIME": ["prime", "prime video"],
  "HBO MAX": ["hbo", "hbo max"],
  "ZOOM PREMIUM": ["zoom", "zoom premium"],
  "DUOLINGO": ["duolingo"],
  "LIGHTROOM PREMIUM": ["lightroom"],
  "LOKLOK": ["loklok"],
  "MELOLO": ["melolo"],
  "SCRIBD": ["scribd"],
  "STRAVA PREMIUM": ["strava"],
  "VISION+": ["vision", "vision+"],
  "WIBUKU PREMIUM": ["wibuku"]
};

const normalize = value => String(value || "")
  .toLocaleLowerCase("id-ID")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9+]+/g, " ")
  .trim();

async function telegram(method, payload) {
  if (!BOT_TOKEN) throw new Error("Bot token is missing");
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(`Telegram API error: ${method}`);
  return data.result;
}

function menuKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "🛍️ BUKA KATALOG YANSTORE", url: MINI_APP_URL }],
      [
        { text: "💰 Daftar Harga", callback_data: "prices" },
        { text: "📦 Cara Order", callback_data: "order" }
      ],
      [{ text: "💬 Hubungi Admin", callback_data: "admin" }]
    ]
  };
}

async function sendMenu(chatId) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text: "👋 SELAMAT DATANG DI YANSTORE!\n\nTemukan produk digital, aplikasi premium, layanan sosial media, dan top up game.\n\nKetik nama produk seperti Canva, CapCut, Netflix, atau Spotify untuk melihat harga terbaru.\n\nSilakan pilih menu di bawah ini:",
    reply_markup: menuKeyboard(),
    disable_web_page_preview: true
  });
}

async function getCatalog() {
  const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` };
  const [productsResponse, variantsResponse] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/products?select=id,name,price,period,stock_status,active&active=eq.true&order=sort_order.asc`, { headers }),
    fetch(`${SUPABASE_URL}/rest/v1/product_variants?select=id,product_id,name,price,period,stock_status,active,sort_order&active=eq.true&order=sort_order.asc,id.asc`, { headers })
  ]);
  if (!productsResponse.ok || !variantsResponse.ok) throw new Error("Catalog unavailable");
  const products = await productsResponse.json();
  const variants = await variantsResponse.json();
  return products.map(product => ({
    ...product,
    variants: variants.filter(variant => String(variant.product_id) === String(product.id))
  }));
}

function matchProduct(message, products) {
  const text = normalize(message);
  if (!text || text.length < 3) return null;

  const candidates = [];
  for (const product of products) {
    const aliases = PRODUCT_ALIASES[product.name] || [product.name];
    for (const alias of aliases) {
      const normalizedAlias = normalize(alias);
      if (normalizedAlias && text.includes(normalizedAlias)) {
        candidates.push({ product, length: normalizedAlias.length });
      }
    }
  }
  candidates.sort((a, b) => b.length - a.length);
  return candidates[0]?.product || null;
}

function stockLabel(status) {
  const value = String(status || "READY").toUpperCase();
  if (value === "HABIS") return "HABIS";
  if (value === "RESTOCK") return "RESTOCK";
  return "READY";
}

function formatProduct(product) {
  const lines = [
    `🛍️ ${product.name}`,
    "",
    "Daftar paket & harga:"
  ];

  if (product.variants.length) {
    for (const variant of product.variants) {
      const period = variant.period ? ` • ${variant.period}` : "";
      lines.push(`• ${variant.name}: ${variant.price}${period} — ${stockLabel(variant.stock_status)}`);
    }
  } else {
    lines.push(`• ${product.price || "Tanya Admin"}${product.period ? ` • ${product.period}` : ""} — ${stockLabel(product.stock_status)}`);
  }

  lines.push("", "Harga dan stok mengikuti katalog YANSTORE dan dapat berubah.");
  lines.push("Untuk pemesanan, tekan tombol di bawah.");
  return lines.join("\n").slice(0, 3900);
}

async function sendProduct(chatId, product) {
  const message = formatProduct(product);
  const waText = encodeURIComponent(`Halo YANSTORE, saya ingin tanya/order ${product.name}. Mohon info paket dan stok terbaru.`);
  return telegram("sendMessage", {
    chat_id: chatId,
    text: message,
    reply_markup: {
      inline_keyboard: [
        [{ text: "🛒 Pesan via WhatsApp", url: `${WHATSAPP_URL}?text=${waText}` }],
        [{ text: "🌐 Buka Katalog YANSTORE", url: MINI_APP_URL }]
      ]
    },
    disable_web_page_preview: true
  });
}

async function handleMessage(message) {
  if (!message || !message.chat || message.from?.is_bot) return;

  if (Array.isArray(message.new_chat_members)) {
    const names = message.new_chat_members
      .filter(user => !user.is_bot)
      .map(user => user.first_name || "Teman");
    if (names.length) {
      await telegram("sendMessage", {
        chat_id: message.chat.id,
        text: `🎉 Selamat datang, ${names.join(", ")}!\n\nTerima kasih sudah bergabung di grup YANSTORE.\nKetik /menu untuk melihat layanan atau ketik nama produk untuk cek harga.`,
        reply_markup: menuKeyboard(),
        disable_web_page_preview: true
      });
    }
    return;
  }

  const text = message.text || message.caption || "";
  const firstToken = text.trim().split(/\s+/)[0] || "";
  const command = firstToken.split("@")[0].toLowerCase();

  if (["/start", "/menu", "/help"].includes(command)) {
    await sendMenu(message.chat.id);
    return;
  }

  // Keyword auto-reply only in groups/supergroups; private chat remains command/menu based.
  if (!["group", "supergroup"].includes(message.chat.type)) return;
  if (!text.trim() || text.trim().startsWith("/")) return;

  const products = await getCatalog();
  const product = matchProduct(text, products);
  if (product) await sendProduct(message.chat.id, product);
}

async function handleCallback(query) {
  await telegram("answerCallbackQuery", { callback_query_id: query.id });
  const chatId = query.message?.chat?.id;
  if (!chatId) return;

  const responses = {
    prices: "💰 DAFTAR HARGA YANSTORE\n\nKetik nama produk di grup, misalnya Canva, CapCut, Netflix, atau Spotify. Bot akan menampilkan paket, harga, dan status stok dari katalog.",
    order: "📦 CARA ORDER YANSTORE\n\n1. Ketik nama produk di grup untuk melihat harga.\n2. Pilih paket yang tersedia.\n3. Tekan tombol Pesan via WhatsApp.\n4. Konfirmasi stok dan pembayaran kepada admin.",
    admin: "💬 HUBUNGI ADMIN YANSTORE\n\nTekan tombol WhatsApp di bawah untuk menghubungi admin."
  };

  const text = responses[query.data];
  if (!text) return;

  await telegram("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: {
      inline_keyboard: [[{ text: "🌐 Buka YANSTORE", url: WEBSITE_URL }, { text: "💬 WhatsApp Admin", url: WHATSAPP_URL }]]
    },
    disable_web_page_preview: true
  });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    return res.status(200).json({ ok: true, service: "YANSTORE Telegram Bot" });
  }
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  if (WEBHOOK_SECRET &&
      req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET) {
    return res.status(401).json({ ok: false });
  }

  try {
    const update = req.body || {};
    if (update.message) await handleMessage(update.message);
    if (update.callback_query) await handleCallback(update.callback_query);
    return res.status(200).json({ ok: true });
  } catch (error) {
    // Acknowledge the update to prevent endless Telegram retries.
    console.error("YANSTORE bot update failed:", error.message);
    return res.status(200).json({ ok: true, error: "update_failed" });
  }
};
