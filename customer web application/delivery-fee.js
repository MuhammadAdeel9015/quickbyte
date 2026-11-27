(function (root) {
  "use strict";

  const DELIVERY_FEE = 500;

  function estimateCartTotals(cart) {
    const validItems = cart.filter((item) => item.priceVerified && !item.unavailable);
    const subtotal = validItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const deliveryFee = validItems.length ? DELIVERY_FEE : 0;
    return { subtotal, deliveryFee, total: subtotal + deliveryFee };
  }

  function mapOrderAmounts(order, subtotalFallback) {
    const subtotal = Number(order.subtotal ?? subtotalFallback);
    const deliveryFee = Number(order.deliveryFee ?? order.delivery_fee ?? 0);
    const total = Number(order.total);
    if (!Number.isFinite(subtotal) || subtotal < 0 ||
        !Number.isFinite(deliveryFee) || deliveryFee < 0 ||
        !Number.isFinite(total) || total < 0) {
      throw new Error("The QuickBite API returned an invalid order.");
    }
    return { subtotal, deliveryFee, total };
  }

  const api = { estimateCartTotals, mapOrderAmounts };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.QuickBiteDeliveryFee = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
