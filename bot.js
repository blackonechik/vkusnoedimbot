require("dotenv").config();

const { Telegraf, Markup, session } = require("telegraf");
const menu = require("./data/menu");
const { addItem, clearCart, formatCart, getTotal } = require("./utils/cart");

const token = process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  throw new Error("Set BOT_TOKEN or TELEGRAM_BOT_TOKEN in the environment.");
}

const bot = new Telegraf(token);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const heroImage = "https://images.unsplash.com/photo-1498837167922-ddd27525d352?auto=format&fit=crop&w=1600&q=80";

function initSession() {
  return {
    city: null,
    cart: [],
    pendingCheckout: false,
    lastCategory: null,
    checkoutStep: null,
    customerPhone: null,
    customerAddress: null
  };
}

bot.use(session({ defaultSession: initSession }));

function cityEmoji(city) {
  return city === "msk" ? "📍 Москва" : "📍 Санкт-Петербург";
}

function cityName(city) {
  if (city === "msk") {
    return "Москва";
  }

  if (city === "spb") {
    return "Санкт-Петербург";
  }

  return "Не выбран";
}

function categoryLabel(category) {
  const labels = {
    pizza: "🍕 Пицца",
    burgers: "🍔 Бургеры",
    salads: "🥗 Салаты"
  };

  return labels[category] || "🍽 Каталог";
}

function categoryEmoji(category) {
  const icons = {
    pizza: "🍕",
    burgers: "🍔",
    salads: "🥗"
  };

  return icons[category] || "🍽";
}

function getItemById(id) {
  for (const [categoryName, items] of Object.entries(menu)) {
    const item = items.find((entry) => entry.id === id);
    if (item) {
      return { categoryName, item };
    }
  }

  return null;
}

function findItemById(id) {
  const result = getItemById(id);
  return result ? result.item : null;
}

function mainMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("🔥 Хиты", "feed:hot"), Markup.button.callback("🍕 Пицца", "category:pizza")],
    [Markup.button.callback("🍔 Бургеры", "category:burgers"), Markup.button.callback("🥗 Салаты", "category:salads")],
    [Markup.button.callback("🧺 Комбо", "feed:combo"), Markup.button.callback("🛒 Корзина", "cart:view")]
  ]);
}

function cityKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("📍 Москва", "city:msk")],
    [Markup.button.callback("📍 Санкт-Петербург", "city:spb")]
  ]);
}

function cartKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("💳 Оформить заказ", "checkout:open")],
    [Markup.button.callback("❌ Очистить корзину", "cart:clear")],
    [Markup.button.callback("🔙 Назад", "menu:categories")]
  ]);
}

function confirmKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("✅ Подтвердить", "checkout:confirm")],
    [Markup.button.callback("❌ Отмена", "checkout:cancel")]
  ]);
}

function phoneKeyboard() {
  return Markup.keyboard([
    [Markup.button.contactRequest("📱 Отправить номер телефона")],
    ["❌ Отмена"]
  ])
    .oneTime()
    .resize();
}

function addressKeyboard() {
  return Markup.removeKeyboard();
}

function itemKeyboard(item) {
  return Markup.inlineKeyboard([
    [Markup.button.callback("➕ Добавить в корзину", `add:${item.id}`)],
    [Markup.button.callback("🔙 Назад в каталог", "menu:categories")]
  ]);
}

function comboKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("🍕 Пицца", "category:pizza"), Markup.button.callback("🍔 Бургеры", "category:burgers")],
    [Markup.button.callback("🥗 Салаты", "category:salads"), Markup.button.callback("🛒 Корзина", "cart:view")]
  ]);
}

async function typing(ctx, ms = 1200) {
  if (ctx.replyWithChatAction) {
    await ctx.replyWithChatAction("typing");
  }
  await sleep(ms);
}

async function sendAnimatedMessage(ctx, steps, finalKeyboard) {
  const message = await ctx.reply(steps[0]);

  for (const step of steps.slice(1)) {
    await sleep(900);
    await ctx.telegram.editMessageText(
      message.chat.id,
      message.message_id,
      undefined,
      step,
      finalKeyboard
    );
  }

  return message;
}

async function showStart(ctx) {
  ctx.session.city = null;
  ctx.session.pendingCheckout = false;
  ctx.session.checkoutStep = null;
  ctx.session.customerPhone = null;
  ctx.session.customerAddress = null;
  ctx.session.cart = ctx.session.cart || [];

  await typing(ctx, 1000);
  await ctx.replyWithPhoto(heroImage, {
    caption:
      "🍔 ВкусноЕдем\n\nДоставка еды по Москве и Санкт-Петербургу.\nБыстро, вкусно и с красивой подачей.",
    ...cityKeyboard()
  });
  await typing(ctx, 600);
  await ctx.reply("📍 Выберите ваш город, и я покажу лучшие блюда рядом с вами.", cityKeyboard());
}

async function showCategories(ctx) {
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }

  ctx.session.pendingCheckout = false;
  await typing(ctx, 800);
  await ctx.reply(
    `✨ ${cityEmoji(ctx.session.city)}\n\nВыберите категорию или откройте подборки с хитами и комбо:`,
    mainMenuKeyboard()
  );
}

async function showFeatured(ctx) {
  await typing(ctx, 900);
  await ctx.reply("🔥 Самое популярное сейчас");

  const featuredIds = [2, 3, 4];
  for (const id of featuredIds) {
    const match = getItemById(id);
    if (!match) continue;

    const { categoryName, item } = match;
    await typing(ctx, 800);
    await ctx.replyWithPhoto(item.image, {
      caption: `${categoryEmoji(categoryName)} ${item.name}\n🏷 ${item.badge}\n💰 ${item.price} ₽\n\n${item.description}`,
      ...itemKeyboard(item)
    });
  }

  await typing(ctx, 600);
  await ctx.reply("🔙 Вернёмся в меню или соберём заказ из хитов:", mainMenuKeyboard());
}

async function showCombo(ctx) {
  await typing(ctx, 900);
  await ctx.reply(
    "🧺 Комбо-подборки для быстрого заказа\n\nСобираем вкусный заказ без лишних раздумий:"
  );

  await ctx.reply(
    "🍕 Пицца + напиток\n🍔 Бургер + картофель\n🥗 Салат + десерт\n\nВыберите категорию или откройте корзину:",
    comboKeyboard()
  );
}

async function showCategory(ctx, category) {
  const items = menu[category] || [];
  const title = categoryLabel(category);
  ctx.session.lastCategory = category;

  await typing(ctx, 1000);
  await ctx.reply(
    `🍽 ${title}\n\nПодобрали лучшие позиции. Добавляйте понравившиеся блюда прямо отсюда:`
  );

  for (const item of items) {
    await typing(ctx, 1200);
    const caption = `${categoryEmoji(category)} ${item.name}\n🏷 ${item.badge || "Рекомендуем"}\n💰 ${item.price} ₽\n\n${item.description || ""}`;
    await ctx.replyWithPhoto(
      item.image,
      {
        caption,
        ...itemKeyboard(item)
      }
    );
  }

  await typing(ctx, 800);
  await ctx.reply("🔙 Вернуться к категориям или открыть корзину:", mainMenuKeyboard());
}

async function showCart(ctx) {
  await typing(ctx, 1000);
  const text = formatCart(ctx.session.cart);
  await ctx.reply(text, cartKeyboard());
}

async function openCheckout(ctx) {
  const total = getTotal(ctx.session.cart);

  if (!ctx.session.cart || ctx.session.cart.length === 0) {
    await typing(ctx, 700);
    await ctx.reply("🛒 Корзина пуста. Сначала добавьте блюда.", mainMenuKeyboard());
    return;
  }

  ctx.session.pendingCheckout = true;
  ctx.session.checkoutStep = "awaiting_phone";

  await typing(ctx, 1200);
  await ctx.reply(
    `📦 Подтвердите заказ:\n\nГород: ${cityName(ctx.session.city)}\nСумма: ${total} ₽\n\nПосле подтверждения мы попросим номер телефона и адрес доставки.\nС вами свяжется менеджер для уточнения деталей.`,
    confirmKeyboard()
  );
}

bot.start(async (ctx) => {
  await showStart(ctx);
});

bot.command("menu", async (ctx) => {
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }

  await showCategories(ctx);
});

bot.action(/^city:(msk|spb)$/, async (ctx) => {
  const city = ctx.match[1];
  ctx.session.city = city;
  ctx.session.pendingCheckout = false;
  await ctx.answerCbQuery();
  await showCategories(ctx);
});

bot.action(/^category:(pizza|burgers|salads)$/, async (ctx) => {
  if (!ctx.session.city) {
    await ctx.answerCbQuery("Сначала выберите город");
    await showStart(ctx);
    return;
  }

  await ctx.answerCbQuery();
  await showCategory(ctx, ctx.match[1]);
});

bot.action("feed:hot", async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }
  await showFeatured(ctx);
});

bot.action("feed:combo", async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }
  await showCombo(ctx);
});

bot.action(/^add:(\d+)$/, async (ctx) => {
  const itemId = Number(ctx.match[1]);
  const item = findItemById(itemId);

  await ctx.answerCbQuery(item ? `Добавлено: ${item.name}` : "Товар не найден");

  if (!item) {
    return;
  }

  ctx.session.cart = addItem(ctx.session.cart, item);

  await typing(ctx, 700);
  const totalItems = ctx.session.cart.reduce((sum, entry) => sum + entry.qty, 0);
  await ctx.reply(
    `✅ ${item.name} добавлен в корзину.\n\n🛒 Сейчас в корзине ${totalItems} ${totalItems === 1 ? "позиция" : "позиций"}.\nХотите ещё что-то подобрать?`,
    mainMenuKeyboard()
  );
});

bot.action("cart:view", async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }
  await showCart(ctx);
});

bot.action("cart:clear", async (ctx) => {
  ctx.session.cart = clearCart();
  ctx.session.pendingCheckout = false;
  await ctx.answerCbQuery();
  await typing(ctx, 700);
  await ctx.reply("🗑 Корзина очищена", mainMenuKeyboard());
});

bot.action("menu:categories", async (ctx) => {
  await ctx.answerCbQuery();
  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }
  await showCategories(ctx);
});

bot.action("checkout:open", async (ctx) => {
  await ctx.answerCbQuery();
  await openCheckout(ctx);
});

bot.action("checkout:cancel", async (ctx) => {
  ctx.session.pendingCheckout = false;
  await ctx.answerCbQuery();
  await typing(ctx, 700);
  await ctx.reply("❌ Заказ отменён. Корзина сохранена.", cartKeyboard());
});

bot.action("checkout:confirm", async (ctx) => {
  if (!ctx.session.cart || ctx.session.cart.length === 0) {
    ctx.session.pendingCheckout = false;
    ctx.session.checkoutStep = null;
    await ctx.answerCbQuery("Корзина пуста");
    await ctx.reply("🛒 Корзина пуста", mainMenuKeyboard());
    return;
  }

  await ctx.answerCbQuery();
  await typing(ctx, 800);
  await ctx.reply(
    "📱 Для оформления доставки, пожалуйста, отправьте номер телефона одной кнопкой ниже.",
    phoneKeyboard()
  );
});

bot.on("contact", async (ctx) => {
  if (ctx.session.checkoutStep !== "awaiting_phone") {
    return;
  }

  ctx.session.customerPhone = ctx.message.contact.phone_number;
  ctx.session.checkoutStep = "awaiting_address";

  await ctx.reply(
    `✅ Номер телефона получен: +${ctx.session.customerPhone}\n\n🏠 Теперь отправьте адрес доставки одним сообщением.\nНапример: «Москва, Тверская 7, подъезд 2, кв. 15»`,
    addressKeyboard()
  );
});

bot.on("text", async (ctx) => {
  const text = ctx.message.text.trim();

  if (ctx.session.checkoutStep === "awaiting_address") {
    ctx.session.customerAddress = text;
    ctx.session.checkoutStep = null;
    ctx.session.pendingCheckout = false;

    const total = getTotal(ctx.session.cart);
    const progress = await sendAnimatedMessage(ctx, [
      "🧾 Оформляем заказ...",
      "👨‍🍳 Передаём на кухню...",
      "🛵 Назначаем курьера..."
    ]);

    await sleep(1200);
    ctx.session.cart = clearCart();

    await ctx.telegram.editMessageText(
      progress.chat.id,
      progress.message_id,
      undefined,
      `✅ Заказ принят!\n\n📍 Город: ${cityName(ctx.session.city)}\n💰 Сумма: ${total} ₽\n📱 Телефон: +${ctx.session.customerPhone}\n🏠 Адрес: ${ctx.session.customerAddress}\n\n🚚 Доставка: 30–40 минут\n\nС вами свяжется менеджер для подтверждения деталей.\nСпасибо за заказ ❤️`,
      mainMenuKeyboard()
    );
    return;
  }

  if (ctx.session.checkoutStep === "awaiting_phone") {
    if (text === "❌ Отмена") {
      ctx.session.checkoutStep = null;
      ctx.session.pendingCheckout = false;
      await ctx.reply("❌ Оформление отменено. Корзина сохранена.", cartKeyboard());
      return;
    }

    await ctx.reply(
      "📱 Пожалуйста, нажмите кнопку отправки телефона ниже. Это нужно только для оформления доставки."
    );
    return;
  }

  if (text === "/start" || text.startsWith("/")) {
    return;
  }

  if (!ctx.session.city) {
    await showStart(ctx);
    return;
  }

  await showCategories(ctx);
});

bot.catch((err) => {
  console.error("Bot error:", err);
});

bot.launch().then(() => {
  console.log("ВкусноЕдем Bot is running");
});

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
