function ensureCart(cart) {
  return Array.isArray(cart) ? cart : [];
}

function addItem(cart, item) {
  const nextCart = ensureCart(cart).map((entry) => ({ ...entry }));
  const existingItem = nextCart.find((entry) => entry.id === item.id);

  if (existingItem) {
    existingItem.qty += 1;
    return nextCart;
  }

  nextCart.push({
    id: item.id,
    name: item.name,
    price: item.price,
    qty: 1
  });

  return nextCart;
}

function clearCart() {
  return [];
}

function getTotal(cart) {
  return ensureCart(cart).reduce((sum, item) => sum + item.price * item.qty, 0);
}

function formatCart(cart) {
  const items = ensureCart(cart);

  if (!items.length) {
    return "🛒 Корзина пуста\n\nПопробуйте хиты и комбо из каталога";
  }

  const lines = items.map((item) => {
    const emoji = item.id === 1 || item.id === 2 ? "🍕" : item.id === 3 ? "🍔" : "🥗";
    return `${emoji} ${item.name} x${item.qty} — ${item.price * item.qty} ₽`;
  });

  return `🛒 Ваш заказ:\n\n${lines.join("\n")}\n\nИтого: ${getTotal(items)} ₽`;
}

module.exports = {
  addItem,
  clearCart,
  formatCart,
  getTotal
};
