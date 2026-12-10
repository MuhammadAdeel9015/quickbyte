(function (root) {
  "use strict";

  const deliveryFeeHelpers = root.QuickBiteDeliveryFee ||
    (typeof module !== "undefined" && module.exports ? require("./delivery-fee") : null);
  if (!deliveryFeeHelpers) throw new Error("The delivery-fee helper must be loaded before the Customer API.");

  const CUSTOMER_ORDER_STATUSES = [
    "Pending", "Confirmed", "Ready", "Assigned", "Accepted", "Picked Up",
    "On the Way", "Delivered", "Rejected", "Cancelled"
  ];
  const CUSTOMER_PROGRESS_STAGES = [
    "Pending", "Confirmed", "Preparing / Cooking", "Ready", "Out for Delivery", "Delivered"
  ];
  const CUSTOMER_PROGRESS_INDEX = Object.freeze({
    Pending: 0,
    Confirmed: 2,
    Ready: 3,
    Assigned: 3,
    Accepted: 3,
    "Picked Up": 4,
    "On the Way": 4,
    Delivered: 5
  });
  const CUSTOMER_PHONE_PATTERN = String.raw`\+?[0-9\s\(\)\-]{7,20}`;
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

  function mapMenuItem(item) {
    if (!item || typeof item.id !== "string" || typeof item.name !== "string" ||
        !Number.isFinite(Number(item.price)) || Number(item.price) <= 0) {
      throw new Error("The QuickBite API returned an invalid menu item.");
    }
    return {
      id: item.id,
      name: item.name,
      cat: item.category || "Menu",
      price: Number(item.price),
      desc: item.description || "",
      img: item.image || ""
    };
  }

  function markCartPricesUnverified(cart) {
    return cart.map((savedItem) => {
      const unverifiedItem = { ...savedItem, unavailable: false, priceVerified: false };
      ["price", "unitPrice", "lineTotal", "total"].forEach((field) => delete unverifiedItem[field]);
      return unverifiedItem;
    });
  }

  function reconcileCartWithMenu(cart, menuItems) {
    const menuById = new Map(menuItems.map((item) => [String(item.id), item]));
    return cart.map((savedItem) => {
      const currentItem = menuById.get(String(savedItem.id));
      if (!currentItem) {
        const unavailableItem = { ...savedItem, unavailable: true, priceVerified: false };
        ["price", "unitPrice", "lineTotal", "total"].forEach((field) => delete unavailableItem[field]);
        return unavailableItem;
      }
      return {
        ...currentItem,
        qty: savedItem.qty,
        unavailable: false,
        priceVerified: true
      };
    });
  }

  function canCheckoutCart(cart, menuLoaded) {
    return Boolean(menuLoaded && cart.length > 0 &&
      cart.every((item) => item.priceVerified && !item.unavailable));
  }

  function mapCustomerOrder(order) {
    if (!order || typeof order.id !== "string" || !CUSTOMER_ORDER_STATUSES.includes(order.status) ||
        !Array.isArray(order.items) || !Number.isFinite(Number(order.total))) {
      throw new Error("The QuickBite API returned an invalid order.");
    }
    const { subtotal, deliveryFee, total } = deliveryFeeHelpers.mapOrderAmounts(order, order.total);
    const items = order.items.map((item) => {
      if (!item || typeof item.name !== "string" ||
          !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 ||
          !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) <= 0) {
        throw new Error("The QuickBite API returned an invalid order.");
      }
      return {
        id: item.menuItemId || "",
        name: item.name,
        qty: Number(item.quantity),
        price: Number(item.unitPrice)
      };
    });
    return {
      ...order,
      date: order.createdAt || order.updatedAt || "",
      customer: {
        name: order.customerName || "Customer",
        phone: order.customerPhone || "",
        address: order.deliveryAddress || ""
      },
      items,
      subtotal,
      deliveryFee,
      total
    };
  }

  function customerProgressIndex(status) {
    return CUSTOMER_PROGRESS_INDEX[status] ?? -1;
  }

  function customerStatusLabel(status) {
    if (status === "Confirmed") return "Preparing / Cooking";
    if (status === "Ready" || status === "Assigned" || status === "Accepted") return "Ready";
    if (status === "Picked Up" || status === "On the Way") return "Out for Delivery";
    return status;
  }

  function createCustomerApi({ baseUrl, fetchImpl = root.fetch } = {}) {
    const apiBase = String(baseUrl || "").trim().replace(/\/+$/, "");

    async function request(path, { method = "GET", token, body } = {}) {
      if (!apiBase) throw new Error("The QuickBite API URL is not configured.");
      if (typeof fetchImpl !== "function") throw new Error("Fetch is not available in this browser.");
      const headers = { Accept: "application/json" };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetchImpl(`${apiBase}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      let payload = null;
      try {
        payload = await response.json();
      } catch (_) {
        // A non-JSON response still surfaces through its HTTP status below.
      }
      if (!response.ok) {
        const error = new Error(payload?.error?.message || `The QuickBite API request failed (${response.status}).`);
        error.status = response.status;
        error.code = payload?.error?.code;
        throw error;
      }
      return payload?.data;
    }

    return {
      listMenu: () => request("/menu"),
      register: (body) => request("/auth/customer/register", { method: "POST", body }),
      login: (body) => request("/auth/customer/login", { method: "POST", body }),
      me: (token) => request("/auth/me", { token }),
      createOrder: ({ token, idempotencyKey, items, deliveryAddress, paymentMethod = "Cash" }) =>
        request("/customers/orders", {
          method: "POST",
          token,
          body: {
            idempotencyKey,
            items: items.map((item) => ({ menuItemId: item.menuItemId, quantity: item.quantity })),
            deliveryAddress,
            paymentMethod
          }
        }),
      listOrders: (token) => request("/customers/orders", { token }),
      getOrder: (orderId, token) => request(`/customers/orders/${encodeURIComponent(orderId)}`, { token }),
      getTracking: (orderId, token) => request(`/customers/orders/${encodeURIComponent(orderId)}/tracking`, { token }),
      getSupportMessages: (token, after) => request(
        `/customers/support/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`,
        { token }
      ),
      sendSupportMessage: (message, token) => request("/customers/support/messages", {
        method: "POST",
        token,
        body: { message }
      })
    };
  }

  async function submitOrderAndClearCart({ api, request, mapOrder = (order) => order, clearCart }) {
    const order = mapOrder(await api.createOrder(request));
    clearCart();
    return order;
  }

  const api = {
    CUSTOMER_ORDER_STATUSES,
    CUSTOMER_PROGRESS_STAGES,
    CUSTOMER_PHONE_PATTERN,
    canCheckoutCart,
    customerProgressIndex,
    customerStatusLabel,
    createCustomerApi,
    estimateCartTotals: deliveryFeeHelpers.estimateCartTotals,
    formatCurrency,
    markCartPricesUnverified,
    mapMenuItem,
    mapCustomerOrder,
    reconcileCartWithMenu,
    submitOrderAndClearCart
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.QuickBiteCustomerApi = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
