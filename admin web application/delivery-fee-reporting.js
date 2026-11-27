(function (root) {
  "use strict";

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

  function getOrderAmounts(order) {
    return {
      foodSales: Number(order.subtotal) || 0,
      deliveryFeeCollections: Number(order.deliveryFee) || 0,
      grossCollections: Number(order.total) || 0
    };
  }

  function summarizeOrders(orders) {
    const totals = orders.reduce((summary, order) => {
      const amounts = getOrderAmounts(order);
      return {
        foodSales: summary.foodSales + amounts.foodSales,
        deliveryFeeCollections: summary.deliveryFeeCollections + amounts.deliveryFeeCollections,
        grossCollections: summary.grossCollections + amounts.grossCollections
      };
    }, { foodSales: 0, deliveryFeeCollections: 0, grossCollections: 0 });
    return {
      ...totals,
      averageOrderValue: orders.length ? totals.grossCollections / orders.length : 0
    };
  }

  function salesReportRows(orders, formatCurrency) {
    return orders.flatMap((order) => order.items.map((item, index) => [
      order.id,
      order.date,
      order.customer,
      order.status,
      index === 0 ? formatCurrency(order.subtotal) : "",
      index === 0 ? formatCurrency(order.deliveryFee) : "",
      index === 0 ? formatCurrency(order.total) : "",
      item.name,
      item.quantity,
      formatCurrency(item.price),
      formatCurrency(Number(item.quantity) * Number(item.price))
    ]));
  }

  const reporting = { getOrderAmounts, mapOrderAmounts, salesReportRows, summarizeOrders };
  if (typeof module !== "undefined" && module.exports) module.exports = reporting;
  root.QuickBiteDeliveryFeeReporting = reporting;
})(typeof globalThis !== "undefined" ? globalThis : this);
