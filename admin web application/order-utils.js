(function (root) {
  "use strict";

  const feeReporting = root.QuickBiteDeliveryFeeReporting ||
    (typeof module !== "undefined" && module.exports ? require("./delivery-fee-reporting") : null);
  if (!feeReporting) throw new Error("The delivery-fee reporting helper must be loaded first.");

  const ORDER_STATUSES = [
    "Pending", "Confirmed", "Ready", "Assigned", "Accepted", "Picked Up",
    "On the Way", "Delivered", "Rejected", "Cancelled"
  ];
  const currencyFormatter = new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function formatCurrency(value) {
    const parts = currencyFormatter.formatToParts(value ?? 0);
    const sign = parts
      .filter((part) => part.type === "minusSign" || part.type === "plusSign")
      .map((part) => part.value)
      .join("");
    const amount = parts
      .filter((part) => !["currency", "literal", "minusSign", "plusSign"].includes(part.type))
      .map((part) => part.value)
      .join("");
    return `${sign}Rs. ${amount}`;
  }

  function adminStatusOptions(status) {
    const transitions = {
      Pending: ["Pending", "Confirmed", "Cancelled"],
      Confirmed: ["Confirmed", "Ready", "Cancelled"],
      Ready: ["Ready", "Cancelled"],
      Assigned: ["Assigned", "Cancelled", "Rejected"]
    };
    return transitions[status] || [status];
  }

  function localDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function mapOrder(order) {
    if (!order || typeof order.id !== "string" || !ORDER_STATUSES.includes(order.status)) {
      throw new Error("The QuickBite API returned an invalid order.");
    }
    if (!Array.isArray(order.items) || !Number.isFinite(Number(order.total)) || Number(order.total) < 0) {
      throw new Error("The QuickBite API returned an invalid order.");
    }
    const createdAt = order.createdAt || order.updatedAt;
    const createdDate = createdAt ? new Date(createdAt) : null;
    const items = order.items.map((item) => {
      const quantity = Number(item?.quantity);
      const price = Number(item?.unitPrice);
      const lineTotal = Number(item?.lineTotal);
      if (!item || typeof item.name !== "string" || !Number.isInteger(quantity) || quantity < 1 ||
          !Number.isFinite(price) || price <= 0 || !Number.isFinite(lineTotal) || lineTotal < 0) {
        throw new Error("The QuickBite API returned an invalid order.");
      }
      return {
        menuItemId: item.menuItemId || "",
        name: item.name,
        quantity,
        price,
        lineTotal
      };
    });
    const { subtotal, deliveryFee, total } = feeReporting.mapOrderAmounts(
      order,
      items.reduce((sum, item) => sum + item.lineTotal, 0)
    );
    return {
      id: order.id,
      customerId: order.customerId || "",
      customer: order.customerName || "Customer",
      customerPhone: order.customerPhone || "",
      deliveryAddress: order.deliveryAddress || "",
      items,
      subtotal,
      deliveryFee,
      total,
      status: order.status,
      riderId: order.riderId || "",
      date: createdAt ? localDate(createdAt) : "",
      time: createdDate && !Number.isNaN(createdDate.getTime())
        ? createdDate.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "",
      payment: order.paymentMethod || "",
      createdAt: createdAt || "",
      statusHistory: Array.isArray(order.statusHistory) ? order.statusHistory : []
    };
  }

  function mapRider(rider) {
    if (!rider || typeof rider.id !== "string") {
      throw new Error("The QuickBite API returned an invalid rider.");
    }
    const { password, passwordHash, password_hash, ...safeRider } = rider;
    return {
      ...safeRider,
      status: rider.status || (rider.active ? "Active" : "Inactive"),
      availability: rider.availability || "Off duty"
    };
  }

  function removeDemoOrderNotifications(notifications) {
    return notifications.filter((notification) => notification.id !== "NTF-04");
  }

  const utilities = {
    ORDER_STATUSES,
    adminStatusOptions,
    formatCurrency,
    getOrderAmounts: feeReporting.getOrderAmounts,
    mapOrder,
    mapRider,
    removeDemoOrderNotifications,
    salesReportRows: feeReporting.salesReportRows,
    summarizeOrders: feeReporting.summarizeOrders
  };
  if (typeof module !== "undefined" && module.exports) module.exports = utilities;
  root.QuickBiteAdminOrders = utilities;
})(typeof globalThis !== "undefined" ? globalThis : this);
