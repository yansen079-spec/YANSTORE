const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

const WEBSITE_URL = "https://yanstore.my.id/";
const MINI_APP_URL = "https://t.me/yanstorebackup_bot?startapp";
const WHATSAPP_URL = "https://wa.me/6285783984748";
const SUPABASE_URL = "https://ivnohbhlahevaihunmbp.supabase.co";
const SUPABASE_KEY = "sb_publishable_uyzGj6RZJfhDdGqf2rAldg_NRQTNEZH";

const CATALOG_CACHE_MS = 20000;
const KEYWORD_COOLDOWN_MS = 8000;
let catalogCache = null;
let catalogCacheAt = 0;
const recentKeywordReplies = new Map();

const PRODUCT_ALIASES = {
  "CANVA PRO": ["canva", "canva pro"],
  "CAPCUT PRO": ["capcut", "capcut pro"],
  "CHATGPT +": ["chatgpt", "chat gpt"],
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
  "PRIME": ["prime video", "amazon prime"],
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
  .trim()
  .replace(/\s+/g, " ");

function phraseMatches(text, phrase) {
  return (" " + text + " ").includes(" " + phrase + " ");
}

function parseRupiahDigits(value) {
  const compact = String(value || "").replace(/\s/g, "");
  if (!compact) return null;
  if (!/^\d+$/.test(compact) && !/^\d{1,3}(?:[.,]\d{3})+$/.test(compact)) return null;
  const digits = compact.replace(/[.,]/g, "");
  const amount = Number(digits);
  return Number.isSafeInteger(amount) ? amount : null;
}

function formatPrice(value) {
  const original = String(value || "").trim();
  if (!original) return "Tanya Admin";

  if (/^(tanya admin|cek stok|hubungi admin|gratis)$/i.test(original)) {
    return original;
  }

  const startsWithFrom = /^mulai\s+/i.test(original);
  const raw = original
    .replace(/^mulai\s+/i, "")
    .replace(/^rp\.?\s*/i, "");

  const amount = parseRupiahDigits(raw);
  if (amount === null) return "Perlu konfirmasi admin";

  const formatted = "Rp" + amount.toLocaleString("id-ID");
  return startsWithFrom ? "Mulai " + formatted : formatted;
}

function effectiveStockStatus(item) {
  const quantity = item && item.stock_quantity;
  if (quantity !== null && quantity !== undefined && quantity !== "") {
    const amount = Number(quantity);
    if (Number.isFinite(amount)) {
      if (amount <= 0) return "HABIS";
      if (amount <= 3) return "RESTOCK";
      return "READY";
    }
  }

  const status = String(item && item.stock_status || "READY").toUpperCase();
  return ["READY", "RESTOCK", "HABIS"].includes(status) ? status : "READY";
}

function stockLabel(status) {
  const value = String(status || "READY").toUpperCase();
  if (value === "HABIS") return "HABIS";
  if (value === "RESTOCK") return "RESTOCK";
  return "READY";
}

async function telegram(method, payload) {
  const response = await fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error("Telegram API error: " + method + (data.description ? " - " + data.description : ""));
  }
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
      [{ text: "💬 Hubungi Admin", url: WHATSAPP_URL }]
    ]
  };
}

async function sendMenu(chatId) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text:
      "👋 SELAMAT DATANG DI YANSTORE!\n\n" +
      "Temukan produk digital, aplikasi premium, layanan sosial media, dan top up game.\n\n" +
      "Ketik nama produk seperti Canva, CapCut, Netflix, atau Spotify untuk melihat harga terbaru.\n\n" +
      "Silakan pilih menu di bawah ini:",
    reply_markup: menuKeyboard(),
    disable_web_page_preview: true
  });
}

async function getCatalog() {
  const now = Date.now();
  if (catalogCache && now - catalogCacheAt < CATALOG_CACHE_MS) {
    return catalogCache;
  }

  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: "Bearer " + SUPABASE_KEY
  };

  const [productsResponse, variantsResponse] = await Promise.all([
    fetch(
      SUPABASE_URL + "/rest/v1/products?select=id,name,price,period,stock_status,active&active=eq.true&order=sort_order.asc",
      { headers }
    ),
    fetch(
      SUPABASE_URL + "/rest/v1/product_variants?select=id,product_id,name,price,period,stock_status,stock_quantity,active,sort_order&active=eq.true&order=sort_order.asc,id.asc",
      { headers }
    )
  ]);

  if (!productsResponse.ok || !variantsResponse.ok) {
    throw new Error("Supabase catalog request failed");
  }

  const products = await productsResponse.json();
  const variants = await variantsResponse.json();

  catalogCache = products.map(product => ({
    ...product,
    variants: variants.filter(variant => String(variant.product_id) === String(product.id))
  }));
  catalogCacheAt = now;

  return catalogCache;
}

function productAliases(product) {
  const aliases = PRODUCT_ALIASES[product.name] || [product.name];
  return Array.from(new Set([product.name, ...aliases].map(normalize).filter(Boolean)));
}

function matchProduct(message, products) {
  const text = normalize(message);
  if (!text || text.length < 3) return null;

  const candidates = [];
  for (const product of products) {
    for (const alias of productAliases(product)) {
      if (phraseMatches(text, alias)) {
        candidates.push({ product, length: alias.length });
      }
    }
  }

  candidates.sort((a, b) => b.length - a.length);
  return candidates[0] ? candidates[0].product : null;
}

function formatProduct(product) {
  const lines = [
    "🛍️ " + String(product.name || "PRODUK YANSTORE"),
    "",
    "Daftar paket & harga:"
  ];

  let needsPriceConfirmation = false;
  const variants = Array.isArray(product.variants) ? product.variants : [];

  if (variants.length > 0) {
    let shown = 0;

    for (const variant of variants) {
      if (shown >= 22) break;

      const price = formatPrice(variant.price);
      if (price === "Perlu konfirmasi admin") needsPriceConfirmation = true;

      const period = String(variant.period || "").trim();
      const status = stockLabel(effectiveStockStatus(variant));
      const line =
        "• " + String(variant.name || "Paket") + ": " +
        price + (period ? " • " + period : "") + " — " + status;

      if ((lines.join("\n") + "\n" + line).length > 3400) break;
      lines.push(line);
      shown++;
    }

    if (variants.length > shown) {
      lines.push("• +" + (variants.length - shown) + " paket lainnya tersedia di katalog.");
    }
  } else {
    const price = formatPrice(product.price);
    if (price === "Perlu konfirmasi admin") needsPriceConfirmation = true;

    lines.push(
      "• " + price +
      (product.period ? " • " + String(product.period) : "") +
      " — " + stockLabel(effectiveStockStatus(product))
    );
  }

  if (needsPriceConfirmation) {
    lines.push("", "⚠️ Beberapa harga perlu dikonfirmasi admin.");
  }

  lines.push("", "Harga dan stok mengikuti katalog YANSTORE.");
  lines.push("Untuk pemesanan, tekan tombol di bawah.");

  return lines.join("\n").slice(0, 3900);
}

function isOnCooldown(chatId, userId, productId) {
  const key = String(chatId) + ":" + String(userId) + ":" + String(productId);
  const now = Date.now();
  const previous = recentKeywordReplies.get(key) || 0;

  if (now - previous < KEYWORD_COOLDOWN_MS) return true;

  if (recentKeywordReplies.size > 500) {
    for (const [entry, timestamp] of recentKeywordReplies.entries()) {
      if (now - timestamp > 60000) recentKeywordReplies.delete(entry);
    }
  }

  return false;
}

function markKeywordReply(chatId, userId, productId) {
  const key = String(chatId) + ":" + String(userId) + ":" + String(productId);
  recentKeywordReplies.set(key, Date.now());
}

async function sendProduct(message, product) {
  const orderText = encodeURIComponent(
    "Halo YANSTORE, saya ingin tanya/order " + product.name +
    ". Mohon konfirmasi varian, harga, dan stok terbaru."
  );

  await telegram("sendMessage", {
    chat_id: message.chat.id,
    text: formatProduct(product),
    reply_to_message_id: message.message_id,
    allow_sending_without_reply: true,
    reply_markup: {
      inline_keyboard: [
        [{ text: "🛒 PESAN VIA WHATSAPP", url: WHATSAPP_URL + "?text=" + orderText }],
        [{ text: "🌐 BUKA KATALOG YANSTORE", url: MINI_APP_URL }]
      ]
    },
    disable_web_page_preview: true
  });
}

async function handleMessage(message) {
  if (!message || !message.chat || (message.from && message.from.is_bot)) return;

  if (Array.isArray(message.new_chat_members)) {
    const names = message.new_chat_members
      .filter(user => !user.is_bot)
      .map(user => user.first_name || "Teman");

    if (names.length > 0) {
      await telegram("sendMessage", {
        chat_id: message.chat.id,
        text:
          "🎉 Selamat datang, " + names.join(", ") + "!\n\n" +
          "Terima kasih sudah bergabung di grup YANSTORE.\n" +
          "Ketik /menu untuk melihat layanan atau ketik nama produk untuk cek harga.",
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

  if (!["group", "supergroup"].includes(message.chat.type)) return;
  if (!text.trim() || text.trim().startsWith("/")) return;

  const products = await getCatalog();
  const product = matchProduct(text, products);
  if (!product) return;

  const userId = message.from ? message.from.id : "unknown";
  if (isOnCooldown(message.chat.id, userId, product.id)) return;

  await sendProduct(message, product);
  markKeywordReply(message.chat.id, userId, product.id);
}

async function handleCallback(query) {
  await telegram("answerCallbackQuery", { callback_query_id: query.id });

  const chatId = query.message && query.message.chat && query.message.chat.id;
  if (!chatId) return;

  const responses = {
    prices:
      "💰 DAFTAR HARGA YANSTORE\n\n" +
      "Ketik nama produk di grup, misalnya Canva, CapCut, Netflix, atau Spotify. " +
      "Bot akan menampilkan paket, harga, dan status stok dari katalog.",
    order:
      "📦 CARA ORDER YANSTORE\n\n" +
      "1. Ketik nama produk di grup untuk melihat harga.\n" +
      "2. Pilih paket yang tersedia.\n" +
      "3. Tekan tombol Pesan via WhatsApp.\n" +
      "4. Konfirmasi stok dan pembayaran kepada admin.",
    admin:
      "💬 HUBUNGI ADMIN YANSTORE\n\n" +
      "Tekan tombol WhatsApp di bawah untuk menghubungi admin."
  };

  const text = responses[query.data];
  if (!text) return;

  await telegram("sendMessage", {
    chat_id: chatId,
    text,
    reply_markup: {
      inline_keyboard: [
        [{ text: "🌐 BUKA YANSTORE", url: WEBSITE_URL }],
        [{ text: "💬 WHATSAPP ADMIN", url: WHATSAPP_URL }]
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

  if (!BOT_TOKEN || !WEBHOOK_SECRET) {
    console.error("YANSTORE bot secrets are not configured.");
    return res.status(500).json({ ok: false });
  }

  if (req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET) {
    return res.status(401).json({ ok: false });
  }

  try {
    const update = req.body || {};
    if (update.message) await handleMessage(update.message);
    if (update.callback_query) await handleCallback(update.callback_query);

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("YANSTORE Telegram webhook error:", error.message);
    return res.status(200).json({ ok: true, error: "update_failed" });
  }
};
