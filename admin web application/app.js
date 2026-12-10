(() => {
  "use strict";

  const STORAGE_KEY = "quickbite-admin-demo-v1";
  const API_BASE_URL = document.querySelector('meta[name="quickbite-api-base-url"]')?.content.trim().replace(/\/+$/, "") || "";
  const { getOrderAmounts, mapOrder, ORDER_STATUSES, adminStatusOptions, removeDemoOrderNotifications, salesReportRows, summarizeOrders } = window.QuickBiteAdminOrders;
  const dateString = (offset = 0) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  const activeOrder = (order) => !["Delivered", "Rejected", "Cancelled"].includes(order.status);
  const roleDefinitions = [
    { name: "Super Admin", description: "Full demo access to every portal area.", permissions: ["Dashboard", "Orders", "Customers", "Riders", "Employees", "Menu", "Inventory", "Reports", "Notifications", "Support"] },
    { name: "Manager", description: "Day-to-day operations, menu and business reporting.", permissions: ["Dashboard", "Orders", "Customers", "Riders", "Menu", "Inventory", "Reports", "Notifications", "Support"] },
    { name: "Staff", description: "Limited operational view for order and menu work.", permissions: ["Dashboard", "Orders", "Menu", "Inventory"] }
  ];
  const pageNames = {
    dashboard: "Dashboard", orders: "Orders", customers: "Customers", riders: "Riders",
    employees: "Employees", roles: "Roles & access", menu: "Menu management", inventory: "Inventory",
    reports: "Sales & reports", notifications: "Notifications", support: "Support messages"
  };
  const seed = {
    customers: [
      { id: "CUS-1042", name: "Olivia Bennett", email: "olivia.bennett@email.test", phone: "+1 (415) 555-0182", joined: "2025-03-08", orders: 18, spend: 426.5, status: "Active" },
      { id: "CUS-1041", name: "Noah Williams", email: "noah.w@email.test", phone: "+1 (415) 555-0137", joined: "2025-03-06", orders: 12, spend: 312.8, status: "Active" },
      { id: "CUS-1040", name: "Ava Thompson", email: "ava.thompson@email.test", phone: "+1 (415) 555-0194", joined: "2025-03-04", orders: 9, spend: 208.25, status: "Active" },
      { id: "CUS-1039", name: "Liam Chen", email: "liam.chen@email.test", phone: "+1 (415) 555-0173", joined: "2025-03-01", orders: 24, spend: 689.1, status: "Active" },
      { id: "CUS-1038", name: "Mia Robinson", email: "mia.robinson@email.test", phone: "+1 (415) 555-0126", joined: "2025-02-26", orders: 4, spend: 96.4, status: "Inactive" },
      { id: "CUS-1037", name: "Ethan Patel", email: "ethan.p@email.test", phone: "+1 (415) 555-0168", joined: "2025-02-22", orders: 15, spend: 374.75, status: "Active" }
    ],
    riders: [
      { id: "RID-208", name: "Daniel Brooks", email: "daniel.b@email.test", phone: "+1 (415) 555-0141", vehicle: "E-bike", availability: "Available", status: "Active", deliveries: 186, rating: 4.9 },
      { id: "RID-207", name: "Sofia Garcia", email: "sofia.g@email.test", phone: "+1 (415) 555-0176", vehicle: "Scooter", availability: "On delivery", status: "Active", deliveries: 152, rating: 4.8 },
      { id: "RID-206", name: "Marcus Lee", email: "marcus.lee@email.test", phone: "+1 (415) 555-0118", vehicle: "Bicycle", availability: "Available", status: "Active", deliveries: 128, rating: 4.9 },
      { id: "RID-205", name: "Priya Shah", email: "priya.s@email.test", phone: "+1 (415) 555-0159", vehicle: "E-bike", availability: "Off duty", status: "Active", deliveries: 97, rating: 4.7 },
      { id: "RID-204", name: "James Wilson", email: "james.w@email.test", phone: "+1 (415) 555-0122", vehicle: "Scooter", availability: "Available", status: "Inactive", deliveries: 74, rating: 4.6 }
    ],
    employees: [
      { id: "EMP-031", name: "Maya Johnson", email: "maya.j@email.test", phone: "+1 (415) 555-0160", role: "Kitchen lead", accessRole: "Staff", shift: "Morning", status: "Active", joined: "2024-06-12" },
      { id: "EMP-030", name: "Leo Martinez", email: "leo.m@email.test", phone: "+1 (415) 555-0135", role: "Chef", accessRole: "Staff", shift: "Evening", status: "Active", joined: "2024-08-03" },
      { id: "EMP-029", name: "Grace Kim", email: "grace.k@email.test", phone: "+1 (415) 555-0191", role: "Cashier", accessRole: "Staff", shift: "Morning", status: "Active", joined: "2024-09-22" },
      { id: "EMP-028", name: "Oliver Davis", email: "oliver.d@email.test", phone: "+1 (415) 555-0146", role: "Kitchen assistant", accessRole: "Staff", shift: "Evening", status: "On leave", joined: "2024-10-10" },
      { id: "EMP-027", name: "Chloe Nguyen", email: "chloe.n@email.test", phone: "+1 (415) 555-0180", role: "Store manager", accessRole: "Manager", shift: "Day", status: "Active", joined: "2023-12-01" }
    ],
    menu: [
      { id: "FOOD-015", name: "Garden Avocado Bowl", category: "Healthy bowls", price: 14.5, description: "Creamy avocado, quinoa, greens and lemon tahini.", image: "", emoji: "🥗", available: true, sold: 142 },
      { id: "FOOD-014", name: "Classic Smash Burger", category: "Burgers", price: 16.0, description: "Grass-fed beef, aged cheddar and our house sauce.", image: "", emoji: "🍔", available: true, sold: 128 },
      { id: "FOOD-013", name: "Truffle Mushroom Pasta", category: "Pasta", price: 18.5, description: "Silky parmesan cream, wild mushrooms and truffle.", image: "", emoji: "🍝", available: true, sold: 96 },
      { id: "FOOD-012", name: "Crispy Chicken Wrap", category: "Wraps", price: 13.0, description: "Buttermilk chicken, crunchy slaw and herb dressing.", image: "", emoji: "🌯", available: false, sold: 81 },
      { id: "FOOD-011", name: "Berry Cheesecake", category: "Desserts", price: 8.5, description: "Vanilla bean cheesecake with fresh berry compote.", image: "", emoji: "🍰", available: true, sold: 74 },
      { id: "FOOD-010", name: "Iced Matcha Latte", category: "Drinks", price: 6.0, description: "Ceremonial matcha, oat milk and a touch of honey.", image: "", emoji: "🍵", available: true, sold: 68 }
    ],
    inventory: [
      { id: "ING-021", name: "Ripe avocados", category: "Produce", unit: "pieces", quantity: 24, minimum: 12, supplier: "Green Valley Farms", updated: "Today" },
      { id: "ING-020", name: "Free-range eggs", category: "Dairy & eggs", unit: "dozen", quantity: 8, minimum: 10, supplier: "Sunny Side Co.", updated: "Today" },
      { id: "ING-019", name: "Organic baby spinach", category: "Produce", unit: "bags", quantity: 5, minimum: 8, supplier: "Green Valley Farms", updated: "Yesterday" },
      { id: "ING-018", name: "Aged cheddar", category: "Dairy & eggs", unit: "kg", quantity: 12, minimum: 5, supplier: "Creamery House", updated: "Yesterday" },
      { id: "ING-017", name: "Ground coffee beans", category: "Pantry", unit: "kg", quantity: 2, minimum: 4, supplier: "Roast & Co.", updated: "Mar 7" },
      { id: "ING-016", name: "Chicken breast", category: "Meat & poultry", unit: "kg", quantity: 0, minimum: 6, supplier: "Oak Farms", updated: "Mar 7" },
      { id: "ING-015", name: "Quinoa", category: "Pantry", unit: "kg", quantity: 14, minimum: 5, supplier: "Harvest Pantry", updated: "Mar 6" }
    ],
    orders: [],
    notifications: [
      { id: "NTF-05", title: "Low stock: Organic baby spinach", message: "Only 5 bags left — below your 8 bag minimum. Add stock before the evening rush.", time: "8 min ago", kind: "inventory", read: false },
      { id: "NTF-03", title: "Rider shift updated", message: "Sofia Garcia is now on a delivery. There are 2 riders available.", time: "32 min ago", kind: "rider", read: false },
      { id: "NTF-02", title: "Daily sales goal reached", message: "You reached 80% of your weekday sales goal. Keep up the great work!", time: "1 hour ago", kind: "sales", read: true },
      { id: "NTF-01", title: "Welcome to QuickBite Admin", message: "Your local demo portal is ready. Changes save in this browser only.", time: "Yesterday", kind: "system", read: true }
    ],
    nextIds: { customers: 1043, riders: 209, employees: 32, menu: 16, inventory: 22, notifications: 6 },
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const money = (value) => QuickBiteAdminOrders.formatCurrency(value);
  const initials = (name) => String(name || "?").split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  const shortDate = (value) => value === "Today" ? "Today" : value;

  let state = loadState();
  syncAllRiderAvailability();
  let activePage = "dashboard";
  let orderStatusFilter = "All statuses";
  let inventoryFilter = "All categories";
  let reportPeriod = "This week";
  let dashboardPeriod = "This week";
  let accessToken = null;
  let currentAdmin = null;
  let orderRefreshTimer = null;
  let orderRefreshInFlight = null;
  let riderRefreshTimer = null;
  let riderRefreshInFlight = null;
  let ridersLoading = false;
  let ridersLoadError = "";
  let supportRefreshTimer = null;
  let supportRefreshInFlight = false;
  let supportConversations = [];
  let supportActiveCustomerId = "";
  let supportMessages = [];
  let supportMessagesCustomerId = "";
  let supportMessagesLoaded = false;
  let supportMessagesRequestVersion = 0;
  let supportError = "";
  let supportDraft = "";
  let supportReplyInFlight = false;
  let ordersLoadError = "";
  let ordersLoading = false;
  let lastOrdersRefresh = null;

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        const initial = structuredClone(seed);
        initial.riders = [];
        return initial;
      }
      const parsed = JSON.parse(saved);
      const loaded = { ...structuredClone(seed), ...parsed };
      loaded.orders = [];
      loaded.riders = [];
      loaded.notifications = removeDemoOrderNotifications(loaded.notifications);
      loaded.employees = loaded.employees.map((employee) => ({ accessRole: "Staff", ...employee }));
      return loaded;
    } catch (error) {
      console.error("Could not load QuickBite demo data.", error);
      const fallback = structuredClone(seed);
      fallback.riders = [];
      return fallback;
    }
  }

  function persist() {
    try {
      const savedState = { ...state };
      delete savedState.orders;
      delete savedState.riders;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedState));
    } catch (error) {
      console.error("Could not save QuickBite demo data.", error);
      toast("Changes could not be saved in this browser.", true);
    }
  }

  async function apiRequest(path, { method = "GET", body, authenticated = false, token = accessToken } = {}) {
    if (!API_BASE_URL) throw new Error("The QuickBite API URL is not configured.");
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (authenticated) {
      if (!token) throw new Error("Please sign in to continue.");
      headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let payload = null;
    try { payload = await response.json(); } catch (_) { /* Empty/non-JSON response. */ }
    if (!response.ok) {
      const error = new Error(payload?.error?.message || `The QuickBite API request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return payload?.data;
  }

  function updateAdminIdentity(user) {
    const name = user.name || user.username || user.email;
    const role = user.accessRole || (user.role === "admin" ? "Administrator" : "Employee");
    $$(".sidebar-user .user-meta b, .top-profile > div:nth-child(2) b").forEach((element) => { element.textContent = name; });
    $$(".sidebar-user .user-meta span, .top-profile > div:nth-child(2) span").forEach((element) => { element.textContent = role; });
    $$(".sidebar-user .avatar, .top-profile .avatar").forEach((element) => { element.textContent = initials(name); });
    $('[data-page="support"]')?.classList.toggle("is-hidden", user.role !== "admin" && !["Super Admin", "Manager"].includes(user.accessRole));
  }

  function init() {
    const now = new Date();
    $("#todayLabel").textContent = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    $("#yearLabel").textContent = now.getFullYear();
    $("#passwordToggle").addEventListener("click", togglePassword);
    $("#loginForm").addEventListener("submit", login);
    $("#mainNav").addEventListener("click", handleNavigation);
    $("#pageContent").addEventListener("click", handlePageClick);
    $("#pageContent").addEventListener("input", handleSearchInput);
    $("#pageContent").addEventListener("change", handlePageChange);
    $("#pageContent").addEventListener("submit", handlePageSubmit);
    $("#modalRoot").addEventListener("click", handleModalClick);
    $("#modalRoot").addEventListener("submit", submitRecordForm);
    $("#logoutButton").addEventListener("click", logout);
    $("#menuToggle").addEventListener("click", openSidebar);
    $("#sidebarClose").addEventListener("click", closeSidebar);
    $("#sidebarScrim").addEventListener("click", closeSidebar);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeModal();
    });
    document.addEventListener("click", (event) => {
      const link = event.target.closest(".sidebar-tip [data-page], .topbar [data-page], .sidebar-brand [data-page]");
      if (link) navigate(link.dataset.page);
    });
    updateCounts();
  }

  function togglePassword() {
    const input = $("#loginPassword");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("#passwordToggle").textContent = show ? "Hide" : "Show";
    $("#passwordToggle").setAttribute("aria-label", show ? "Hide password" : "Show password");
  }

  async function login(event) {
    event.preventDefault();
    const username = $("#loginUsername").value.trim();
    const password = $("#loginPassword").value;
    $("#usernameError").textContent = "";
    $("#passwordError").textContent = "";
    let valid = true;
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/i.test(username)) {
      $("#usernameError").textContent = "Enter a valid username (3–32 letters, numbers, dots, underscores or hyphens).";
      valid = false;
    }
    if (password.length < 6) {
      $("#passwordError").textContent = "Password must be at least 6 characters.";
      valid = false;
    }
    if (!valid) return;
    const submitButton = $("#loginForm button[type='submit']");
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    try {
      const session = await apiRequest("/auth/admin/login", {
        method: "POST",
        body: { username, password }
      });
      if (!session?.token) throw new Error("The QuickBite API did not return an access token.");
      accessToken = session.token;
      const user = await apiRequest("/auth/me", { authenticated: true });
      if (!user || !["admin", "employee"].includes(user.role)) {
        throw new Error("This account is not authorized for the Admin portal.");
      }
      currentAdmin = user;
      supportConversations = [];
      supportActiveCustomerId = "";
      clearSupportMessages();
      supportError = "";
      supportDraft = "";
      state.orders = [];
      state.riders = [];
      ordersLoadError = "";
      ridersLoadError = "";
      updateAdminIdentity(user);
      $("#loginScreen").classList.add("is-hidden");
      $("#appShell").classList.remove("is-hidden");
      navigate("dashboard");
      startOrderPolling();
      startRiderPolling();
      startSupportPolling();
      toast(`Welcome back, ${user.name || user.username || user.email}!`);
    } catch (error) {
      accessToken = null;
      $("#passwordError").textContent = error.status === 401
        ? "Username or password is incorrect."
        : error.message || "Unable to sign in. Please try again.";
    } finally {
      $("#loginPassword").value = "";
      submitButton.disabled = false;
      submitButton.removeAttribute("aria-busy");
    }
  }

  async function logout() {
    stopOrderPolling();
    stopRiderPolling();
    stopSupportPolling();
    const token = accessToken;
    accessToken = null;
    currentAdmin = null;
    supportConversations = [];
    supportActiveCustomerId = "";
    clearSupportMessages();
    supportError = "";
    supportDraft = "";
    state.orders = [];
    state.riders = [];
    ordersLoadError = "";
    ridersLoadError = "";
    if (token) {
      try { await apiRequest("/auth/logout", { method: "POST", authenticated: true, token }); } catch (_) { /* Discard the client token regardless. */ }
    }
    $("#appShell").classList.add("is-hidden");
    $("#loginScreen").classList.remove("is-hidden");
    $("#loginPassword").value = "";
    $("#passwordError").textContent = "";
    toast("You have been signed out.");
  }

  function startOrderPolling() {
    stopOrderPolling();
    refreshOrders();
    orderRefreshTimer = window.setInterval(() => refreshOrders(), 20000);
  }

  function stopOrderPolling() {
    if (orderRefreshTimer) window.clearInterval(orderRefreshTimer);
    orderRefreshTimer = null;
  }

  function startRiderPolling() {
    stopRiderPolling();
    refreshRiders();
    riderRefreshTimer = window.setInterval(() => {
      if (["dashboard", "riders"].includes(activePage)) refreshRiders();
    }, 20000);
  }

  function stopRiderPolling() {
    if (riderRefreshTimer) window.clearInterval(riderRefreshTimer);
    riderRefreshTimer = null;
  }

  function startSupportPolling() {
    stopSupportPolling();
    refreshSupportInbox();
    supportRefreshTimer = window.setInterval(refreshSupportInbox, 10000);
  }

  function stopSupportPolling() {
    if (supportRefreshTimer) window.clearInterval(supportRefreshTimer);
    supportRefreshTimer = null;
  }

  async function refreshOrders(manual = false) {
    if (!accessToken) return false;
    if (!orderRefreshInFlight) {
      ordersLoading = true;
      if (["dashboard", "orders", "reports", "riders"].includes(activePage)) renderPage();
      const requestToken = accessToken;
      orderRefreshInFlight = (async () => {
        try {
          const records = await apiRequest("/admin/orders", { authenticated: true, token: requestToken });
          if (!Array.isArray(records)) throw new Error("The QuickBite API returned an invalid order list.");
          if (accessToken !== requestToken) return false;
          state.orders = records.map(mapOrder);
          ordersLoadError = "";
          lastOrdersRefresh = new Date();
          return true;
        } catch (error) {
          if (accessToken === requestToken) {
            ordersLoadError = error.message || "Unable to load orders from the QuickBite API.";
          }
          return false;
        } finally {
          ordersLoading = false;
          orderRefreshInFlight = null;
          if (accessToken && ["dashboard", "orders", "reports", "riders"].includes(activePage)) renderPage();
          else updateCounts();
        }
      })();
    }
    const refreshed = await orderRefreshInFlight;
    if (manual) {
      toast(refreshed ? "Orders refreshed." : `Order refresh failed: ${ordersLoadError}`, !refreshed);
    }
    return refreshed;
  }

  function orderStatusBanner() {
    if (ordersLoadError) {
      return `<div class="order-error" role="alert"><span>Orders could not be refreshed: ${escapeHtml(ordersLoadError)}</span><button class="button button-secondary button-small" data-action="refresh-orders">Retry</button></div>`;
    }
    if (ordersLoading) return '<div class="order-refreshing" role="status">Refreshing live orders…</div>';
    return "";
  }

  function orderRefreshLabel() {
    return lastOrdersRefresh ? `Updated ${lastOrdersRefresh.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Not refreshed yet";
  }

  async function refreshRiders(manual = false) {
    if (!accessToken) return false;
    if (!riderRefreshInFlight) {
      ridersLoading = true;
      if (activePage === "riders") renderPage();
      const requestToken = accessToken;
      riderRefreshInFlight = (async () => {
        try {
          const records = await apiRequest("/admin/riders", { authenticated: true, token: requestToken });
          if (!Array.isArray(records)) throw new Error("The QuickBite API returned an invalid rider list.");
          if (accessToken !== requestToken) return false;
          state.riders = records.map(QuickBiteAdminOrders.mapRider);
          ridersLoadError = "";
          return true;
        } catch (error) {
          if (accessToken === requestToken) {
            ridersLoadError = error.message || "Unable to load Riders from the QuickBite API.";
          }
          return false;
        } finally {
          ridersLoading = false;
          riderRefreshInFlight = null;
          if (accessToken && ["dashboard", "riders"].includes(activePage)) renderPage();
        }
      })();
    }
    const refreshed = await riderRefreshInFlight;
    if (manual) {
      toast(refreshed ? "Riders refreshed." : `Rider refresh failed: ${ridersLoadError}`, !refreshed);
    }
    return refreshed;
  }

  function navigate(page) {
    if (!pageNames[page]) return;
    activePage = page;
    $$(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === page));
    $("#breadcrumbCurrent").textContent = pageNames[page];
    renderPage();
    closeSidebar();
    if (page === "support") refreshSupportInbox();
    if (page === "riders") refreshRiders();
  }

  function handleNavigation(event) {
    const link = event.target.closest("[data-page]");
    if (link) navigate(link.dataset.page);
  }

  function renderPage() {
    const renderers = {
      dashboard: renderDashboard, customers: renderCustomers, riders: renderRiders,
      employees: renderEmployees, roles: renderRoles, menu: renderMenu, inventory: renderInventory,
      orders: renderOrders, reports: renderReports, notifications: renderNotifications,
      support: renderSupport
    };
    $("#pageContent").innerHTML = renderers[activePage]();
    updateCounts();
  }

  function pageHeading(title, subtitle, action = "") {
    return `<div class="page-heading"><div><span class="eyebrow">QUICKBITE / ${escapeHtml(title.toUpperCase())}</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div><div class="heading-actions">${action}</div></div>`;
  }

  function addButton(label, type) {
    return `<button class="button button-primary button-small" data-action="add" data-type="${type}"><span class="plus">+</span>${label}</button>`;
  }

  function kpi(label, value, icon, foot, positive = true) {
    return `<article class="kpi-card"><div class="kpi-top"><span class="kpi-label">${label}</span><span class="kpi-icon">${icon}</span></div><div class="kpi-value">${value}</div><div class="kpi-foot"><span class="${positive ? "positive" : ""}">${foot}</span></div></article>`;
  }

  function renderDashboard() {
    const dashboardOrders = state.orders.filter((order) => !["Cancelled", "Rejected"].includes(order.status));
    const dashboardTotals = summarizeOrders(dashboardOrders);
    const activeRiders = state.riders.filter((rider) => rider.status === "Active").length;
    const availableRiders = state.riders.filter((rider) => rider.status === "Active" && rider.availability === "Available").length;
    const activeEmployees = state.employees.filter((employee) => employee.status === "Active").length;
    const latestOrders = state.orders.slice(0, 5);
    const chartData = salesForPeriod(dashboardPeriod);
    return `${pageHeading("Good morning, Alex", "Here’s what’s happening at your café today.", `<button class="button button-secondary button-small" data-action="refresh-orders">↻ &nbsp;Refresh orders</button><button class="button button-secondary button-small" data-action="export-orders">↓ &nbsp;Export</button><button class="button button-primary button-small" data-page="orders">View orders <span>→</span></button>`)}
      ${orderStatusBanner()}
      <div class="kpi-grid">
        ${kpi("Total orders", state.orders.length.toLocaleString(), "▤", '<span class="positive">↗ 12.8%</span> vs last week')}
        ${kpi("Total customers", state.customers.length.toLocaleString(), "♙", '<span class="positive">↗ 8.2%</span> vs last month')}
        ${kpi("Active riders", activeRiders, "♧", `${availableRiders} available today`)}
        ${kpi("Team members", activeEmployees, "♧", `${state.employees.length} total employees`)}
        ${kpi("Gross collections", money(dashboardTotals.grossCollections), "▥", `Food sales ${money(dashboardTotals.foodSales)} · Fees ${money(dashboardTotals.deliveryFeeCollections)}`)}
      </div>
      <div class="dashboard-grid">
        <section class="panel"><div class="panel-head"><div><h2 class="panel-title">Sales overview</h2><p class="panel-subtitle">Food sales, delivery fees, and gross collections</p></div><select class="select-compact" data-control="dashboard-period">${["Today", "This week", "This month"].map((period) => `<option ${period === dashboardPeriod ? "selected" : ""}>${period}</option>`).join("")}</select></div>${salesChart(chartData.chartSeries, true, chartData.labels)}<div class="sales-summary"><div><span>Food sales</span><b>${money(chartData.foodSales)}</b></div><div><span>Delivery fees</span><b>${money(chartData.deliveryFeeCollections)}</b></div><div><span>Gross collections</span><b>${money(chartData.grossCollections)}</b></div><div><span>Average order (gross)</span><b>${money(chartData.averageOrderValue)}</b></div><div><span>Orders today</span><b>${state.orders.filter((o) => o.date === dateString()).length}</b></div></div></section>
        <section class="panel"><div class="panel-head"><div><h2 class="panel-title">Today’s activity</h2><p class="panel-subtitle">A few things to keep an eye on</p></div></div><div class="activity-list">
          <div class="activity-item"><span class="activity-icon">⌁</span><div class="activity-copy"><b>Orders awaiting confirmation</b><span>Review new customer orders</span></div><span class="activity-value">${state.orders.filter((o) => o.status === "Pending").length}</span></div>
          <div class="activity-item"><span class="activity-icon">♧</span><div class="activity-copy"><b>Riders available</b><span>Ready for a delivery</span></div><span class="activity-value">${availableRiders}</span></div>
          <div class="activity-item"><span class="activity-icon">▦</span><div class="activity-copy"><b>Low-stock items</b><span>Needs a quick restock</span></div><span class="activity-value">${lowStockCount()}</span></div>
          <div class="activity-item"><span class="activity-icon">✦</span><div class="activity-copy"><b>Average rating</b><span>Guests love what you do</span></div><span class="activity-value">4.9 / 5</span></div>
        </div></section>
      </div>
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Recent orders</h2><p class="panel-subtitle">Your latest customer orders</p></div><button class="text-link" data-page="orders">All orders&nbsp; →</button></div>${ordersTable(latestOrders, false)}</section>`;
  }

  function renderCustomers() {
    const action = addButton("Add customer", "customers");
    return `${pageHeading("Customers", "Get to know the people who make your day.", action)}
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">All customers <span class="cell-secondary">${state.customers.length} records</span></h2></div><div class="table-tools"><label class="search-field">⌕ <input data-search="customers" placeholder="Search name, email or ID" aria-label="Search customers"></label><select class="filter-select" data-filter="customers"><option>All customers</option><option>Active</option><option>Inactive</option></select></div></div>${customersTable(state.customers)}</section>`;
  }

  function customersTable(records) {
    if (!records.length) return emptyState("No customers found", "Try changing the search or add your first customer.");
    return `<div class="table-wrap"><table><thead><tr><th>Customer</th><th>Customer ID</th><th>Orders</th><th>Total spent</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody>${records.map((item, index) => `<tr><td><div class="person-cell"><span class="mini-avatar ${avatarTone(index)}">${escapeHtml(initials(item.name))}</span><div><span class="cell-primary">${escapeHtml(item.name)}</span><span class="cell-secondary">${escapeHtml(item.email)}</span></div></div></td><td>${escapeHtml(item.id)}</td><td>${item.orders}</td><td>${money(item.spend)}</td><td>${escapeHtml(item.joined)}</td><td>${statusBadge(item.status)}</td><td><div class="row-actions"><button class="row-action" title="View customer" data-action="view" data-type="customers" data-id="${item.id}">◉</button><button class="row-action" title="Edit customer" data-action="edit" data-type="customers" data-id="${item.id}">✎</button><button class="row-action delete" title="Delete customer" data-action="delete" data-type="customers" data-id="${item.id}">×</button></div></td></tr>`).join("")}</tbody></table></div><div class="table-footer"><span>Showing ${records.length} of ${state.customers.length} customers</span><span>Demo data · saved in this browser</span></div>`;
  }

  function renderRiders() {
    return `${pageHeading("Riders", "Your delivery team, ready to roll.", addButton("Add rider", "riders"))}
      ${ridersLoadError ? `<div class="order-error" role="alert"><span>Riders could not be refreshed: ${escapeHtml(ridersLoadError)}</span><button class="button button-secondary button-small" data-action="refresh-riders">Retry</button></div>` : ""}
      ${ridersLoading && !state.riders.length ? '<div class="order-refreshing" role="status">Loading Riders…</div>' : ""}
      <div class="report-summary">
        <div class="report-stat"><span>Active riders</span><b>${state.riders.filter((r) => r.status === "Active").length}</b><small>On your team</small></div>
        <div class="report-stat"><span>Available now</span><b>${state.riders.filter((r) => r.status === "Active" && r.availability === "Available").length}</b><small>Ready for a delivery</small></div>
        <div class="report-stat"><span>On delivery</span><b>${state.riders.filter((r) => r.availability === "On delivery").length}</b><small>Currently out</small></div>
        <div class="report-stat"><span>Total deliveries</span><b>${state.riders.reduce((sum, r) => sum + Number(r.deliveries || 0), 0)}</b><small>All-time</small></div>
      </div>
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Rider directory</h2></div><div class="table-tools"><label class="search-field">⌕ <input data-search="riders" placeholder="Search riders" aria-label="Search riders"></label><select class="filter-select" data-filter="riders"><option>All availability</option><option>Available</option><option>On delivery</option><option>Off duty</option></select></div></div>${ridersTable(state.riders)}</section>`;
  }

  function ridersTable(records) {
    if (!records.length) return emptyState("No riders found", ridersLoadError ? "Rider data is unavailable until the API can be reached." : "Try another search or add a rider.");
    return `<div class="table-wrap"><table><thead><tr><th>Rider</th><th>Vehicle</th><th>Availability</th><th>Deliveries</th><th>Assigned today</th><th>Status</th><th></th></tr></thead><tbody>${records.map((item, index) => {
      const assigned = state.orders.filter((order) => order.riderId === item.id && activeOrder(order) && order.date === dateString()).length;
      const deactivateAction = item.status === "Active"
        ? `<button class="row-action delete" title="Deactivate rider" data-action="deactivate-rider" data-id="${escapeHtml(item.id)}">×</button>`
        : "";
      return `<tr><td><div class="person-cell"><span class="mini-avatar ${avatarTone(index)}">${escapeHtml(initials(item.name))}</span><div><span class="cell-primary">${escapeHtml(item.name)}</span><span class="cell-secondary">${escapeHtml(item.id)} · ${escapeHtml(item.phone)}</span></div></div></td><td>${escapeHtml(item.vehicle || "—")}</td><td>${statusBadge(item.availability)}</td><td>${Number(item.deliveries || 0)}</td><td><button class="view-link" data-action="rider-orders" data-id="${escapeHtml(item.id)}">${assigned} active</button></td><td>${statusBadge(item.status)}</td><td><div class="row-actions"><button class="row-action" title="Edit rider" data-action="edit" data-type="riders" data-id="${escapeHtml(item.id)}">✎</button>${deactivateAction}</div></td></tr>`;
    }).join("")}</tbody></table></div><div class="table-footer"><span>${records.length} riders</span><span>Tap active deliveries to see assigned orders</span></div>`;
  }

  function renderEmployees() {
    return `${pageHeading("Employees", "The people who make QuickBite feel like home.", addButton("Add employee", "employees"))}
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Team directory <span class="cell-secondary">${state.employees.length} team members</span></h2></div><div class="table-tools"><label class="search-field">⌕ <input data-search="employees" placeholder="Search team members" aria-label="Search employees"></label><select class="filter-select" data-filter="employees"><option>All roles</option>${[...new Set(state.employees.map((e) => e.role))].map((role) => `<option>${escapeHtml(role)}</option>`).join("")}</select></div></div>${employeesTable(state.employees)}</section>`;
  }

  function renderRoles() {
    return `${pageHeading("Roles & access", "Manage demo role assignments and review intended permissions.", "")}
      <div class="inventory-alert"><span>ⓘ</span><div><b>Demo role labels only</b><small>These roles describe intended access; this frontend does not enforce permissions or provide real security.</small></div></div>
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Role permissions</h2><p class="panel-subtitle">Example access levels for the QuickBite portal</p></div></div><div class="table-wrap"><table><thead><tr><th>Role</th><th>Description</th>${["Dashboard", "Orders", "Customers", "Riders", "Employees", "Menu", "Inventory", "Reports", "Notifications"].map((name) => `<th>${name}</th>`).join("")}<th>Team members</th></tr></thead><tbody>${roleDefinitions.map((role) => `<tr><td><span class="cell-primary">${escapeHtml(role.name)}</span></td><td>${escapeHtml(role.description)}</td>${["Dashboard", "Orders", "Customers", "Riders", "Employees", "Menu", "Inventory", "Reports", "Notifications"].map((name) => `<td>${role.permissions.includes(name) ? '<span class="badge badge-green">Allowed</span>' : '<span class="badge badge-neutral">No access</span>'}</td>`).join("")}<td>${state.employees.filter((employee) => employee.accessRole === role.name).length}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="panel table-panel" style="margin-top:14px"><div class="panel-head"><div><h2 class="panel-title">Employee role assignments</h2><p class="panel-subtitle">Change an employee’s demo portal role from their employee record.</p></div><button class="text-link" data-page="employees">Manage employees&nbsp; →</button></div><div class="table-wrap"><table><thead><tr><th>Employee</th><th>Job title</th><th>Portal role</th><th>Role description</th></tr></thead><tbody>${state.employees.map((employee) => `<tr><td><span class="cell-primary">${escapeHtml(employee.name)}</span><span class="cell-secondary">${escapeHtml(employee.email)}</span></td><td>${escapeHtml(employee.role)}</td><td>${escapeHtml(employee.accessRole || "Staff")}</td><td>${escapeHtml(roleDefinitions.find((role) => role.name === (employee.accessRole || "Staff"))?.description || "")}</td></tr>`).join("") || '<tr><td colspan="4">No employees available.</td></tr>'}</tbody></table></div></section>`;
  }

  function employeesTable(records) {
    if (!records.length) return emptyState("No employees found", "Try another search or add a team member.");
    return `<div class="table-wrap"><table><thead><tr><th>Employee</th><th>Employee ID</th><th>Job role</th><th>Portal role</th><th>Shift</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody>${records.map((item, index) => `<tr><td><div class="person-cell"><span class="mini-avatar ${avatarTone(index)}">${escapeHtml(initials(item.name))}</span><div><span class="cell-primary">${escapeHtml(item.name)}</span><span class="cell-secondary">${escapeHtml(item.email)}</span></div></div></td><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.role)}</td><td>${escapeHtml(item.accessRole || "Staff")}</td><td>${escapeHtml(item.shift)}</td><td>${escapeHtml(item.joined)}</td><td>${statusBadge(item.status)}</td><td><div class="row-actions"><button class="row-action" title="Edit employee" data-action="edit" data-type="employees" data-id="${item.id}">✎</button><button class="row-action delete" title="Delete employee" data-action="delete" data-type="employees" data-id="${item.id}">×</button></div></td></tr>`).join("")}</tbody></table></div><div class="table-footer"><span>Showing ${records.length} of ${state.employees.length} employees</span><span>Roles and status can be updated anytime</span></div>`;
  }

  function renderMenu() {
    const categories = [...new Set(state.menu.map((item) => item.category))];
    return `${pageHeading("Menu management", "A menu made with care, served with a smile.", addButton("Add food item", "menu"))}
      <div class="panel table-panel" style="margin-bottom:14px"><div class="panel-head"><div><h2 class="panel-title">Your menu <span class="cell-secondary">${state.menu.filter((item) => item.available).length} available · ${state.menu.length} items</span></h2></div><div class="table-tools"><label class="search-field">⌕ <input data-search="menu" placeholder="Search food items" aria-label="Search food items"></label><select class="filter-select" data-filter="menu"><option>All categories</option>${categories.map((category) => `<option>${escapeHtml(category)}</option>`).join("")}</select></div></div></div>
      <div class="menu-grid">${state.menu.map((item) => menuCard(item)).join("") || emptyState("Your menu is looking a little empty", "Add your first food item to get started.")}</div>`;
  }

  function menuCard(item) {
    const art = `<span aria-hidden="true">${escapeHtml(item.emoji || "🍽️")}</span>${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" onerror="this.remove()">` : ""}`;
    return `<article class="menu-card" data-menu-card data-category="${escapeHtml(item.category)}" data-name="${escapeHtml(item.name.toLowerCase())}"><div class="menu-art">${art}${statusBadge(item.available ? "Available" : "Unavailable")}</div><div class="menu-body"><div class="menu-body-top"><div><h3>${escapeHtml(item.name)}</h3><span class="menu-category">${escapeHtml(item.category)}</span></div><button class="row-action" title="Toggle availability" data-action="toggle-menu" data-id="${item.id}">${item.available ? "✓" : "○"}</button></div><p>${escapeHtml(item.description)}</p><div class="menu-foot"><span class="menu-price">${money(item.price)}</span><div class="menu-actions"><button class="row-action" title="Edit item" data-action="edit" data-type="menu" data-id="${item.id}">✎</button><button class="row-action delete" title="Delete item" data-action="delete" data-type="menu" data-id="${item.id}">×</button></div></div></div></article>`;
  }

  function renderInventory() {
    const low = lowStockCount();
    return `${pageHeading("Inventory", "Keep your kitchen stocked and the good things coming.", addButton("Add ingredient", "inventory"))}
      ${low ? `<div class="inventory-alert"><span>⚠</span><div><b>${low} item${low === 1 ? "" : "s"} running low</b><small>These ingredients are at or below their minimum stock levels.</small></div><button class="text-link" data-action="show-low-stock">Review&nbsp; →</button></div>` : ""}
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">Stock overview <span class="cell-secondary">${state.inventory.length} ingredients</span></h2></div><div class="table-tools"><label class="search-field">⌕ <input data-search="inventory" placeholder="Search ingredients" aria-label="Search inventory"></label><select class="filter-select" data-filter="inventory"><option>All categories</option>${[...new Set(state.inventory.map((i) => i.category))].map((category) => `<option>${escapeHtml(category)}</option>`).join("")}<option>Low stock</option></select></div></div>${inventoryTable(state.inventory)}</section>`;
  }

  function inventoryTable(records) {
    if (!records.length) return emptyState("No ingredients found", "Try a different search or category.");
    return `<div class="table-wrap"><table><thead><tr><th>Ingredient</th><th>Category</th><th>In stock</th><th>Minimum</th><th>Stock level</th><th>Supplier</th><th>Updated</th><th></th></tr></thead><tbody>${records.map((item, index) => {
      const pct = Math.min(100, item.minimum ? Math.round((item.quantity / (item.minimum * 2)) * 100) : 100);
      const tone = item.quantity === 0 ? "empty" : item.quantity <= item.minimum ? "low" : "";
      return `<tr><td><span class="cell-primary">${escapeHtml(item.name)}</span><span class="cell-secondary">${escapeHtml(item.id)}</span></td><td>${escapeHtml(item.category)}</td><td><div class="inline-control"><button data-action="stock-change" data-id="${item.id}" data-delta="-1" aria-label="Decrease stock">−</button><span>${item.quantity}</span><button data-action="stock-change" data-id="${item.id}" data-delta="1" aria-label="Increase stock">+</button></div></td><td>${item.minimum} ${escapeHtml(item.unit)}</td><td><span class="badge ${tone === "low" ? "badge-low" : tone === "empty" ? "badge-out-of-stock" : "badge-green"}">${tone === "empty" ? "Out of stock" : tone === "low" ? "Low stock" : "In stock"}</span><div class="stock-meter"><span class="${tone}" style="width:${pct}%"></span></div></td><td>${escapeHtml(item.supplier)}</td><td>${escapeHtml(shortDate(item.updated))}</td><td><div class="row-actions"><button class="row-action" title="Update ingredient" data-action="edit" data-type="inventory" data-id="${item.id}">✎</button><button class="row-action delete" title="Delete ingredient" data-action="delete" data-type="inventory" data-id="${item.id}">×</button></div></td></tr>`;
    }).join("")}</tbody></table></div><div class="table-footer"><span>${records.length} ingredients listed</span><span>Use + / − to adjust quantities</span></div>`;
  }

  function renderOrders() {
    const statuses = ["All statuses", ...ORDER_STATUSES];
    const orders = filteredOrders($("#orderSearch")?.value || "", orderStatusFilter);
    return `${pageHeading("Order management", "Live orders from QuickBite.", `<span class="refresh-label">${escapeHtml(orderRefreshLabel())}</span><button class="button button-secondary button-small" data-action="refresh-orders">↻ &nbsp;Refresh</button><button class="button button-secondary button-small" data-action="export-orders">↓ &nbsp;Export orders</button>`)}
      ${orderStatusBanner()}
      <div class="report-summary">
        <div class="report-stat"><span>Pending confirmation</span><b>${state.orders.filter((o) => o.status === "Pending").length}</b><small>Needs your attention</small></div>
        <div class="report-stat"><span>Confirmed</span><b>${state.orders.filter((o) => o.status === "Confirmed").length}</b><small>Ready for rider assignment</small></div>
        <div class="report-stat"><span>Active deliveries</span><b>${state.orders.filter((o) => ["Assigned", "Accepted", "Picked Up", "On the Way"].includes(o.status)).length}</b><small>With your riders</small></div>
        <div class="report-stat"><span>Delivered today</span><b>${state.orders.filter((o) => o.status === "Delivered" && o.date === dateString()).length}</b><small>Making people happy</small></div>
      </div>
      <section class="panel table-panel"><div class="panel-head"><div><h2 class="panel-title">All orders <span class="cell-secondary">${state.orders.length} orders</span></h2></div><div class="table-tools"><label class="search-field">⌕ <input id="orderSearch" data-search="orders" placeholder="Search order or customer" aria-label="Search orders"></label><select class="filter-select" data-filter="orders">${statuses.map((status) => `<option ${status === orderStatusFilter ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select></div></div>${ordersTable(orders, true)}</section>`;
  }

  function filteredOrders(search, filter) {
    const needle = search.toLowerCase();
    return state.orders.filter((order) => {
      const match = !needle || [order.id, order.customer, order.customerId].some((value) => String(value).toLowerCase().includes(needle));
      return match && (filter === "All statuses" || order.status === filter);
    });
  }

  function ordersTable(orders, includeRider) {
    if (!orders.length) return emptyState("No orders found", "Try a different search or status filter.");
    return `<div class="table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Food subtotal</th><th>Delivery fee</th><th>Grand total</th><th>Time</th><th>Status</th>${includeRider ? "<th>Rider</th>" : ""}<th></th></tr></thead><tbody>${orders.map((order, index) => {
      const rider = state.riders.find((r) => r.id === order.riderId);
      const itemText = order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ");
      return `<tr><td><span class="cell-primary">${escapeHtml(order.id)}</span><span class="cell-secondary">${escapeHtml(order.date)}</span></td><td><span class="cell-primary">${escapeHtml(order.customer)}</span><span class="cell-secondary">${escapeHtml(order.customerId)}</span></td><td><span class="cell-primary">${escapeHtml(itemText)}</span></td><td><span class="cell-primary">${money(order.subtotal)}</span></td><td><span class="cell-primary">${money(order.deliveryFee)}</span></td><td><span class="cell-primary">${money(order.total)}</span></td><td>${escapeHtml(order.time)}</td><td>${statusBadge(order.status)}</td>${includeRider ? `<td>${rider ? escapeHtml(rider.name) : order.riderId ? escapeHtml(order.riderId) : '<span class="cell-secondary">Unassigned</span>'}</td>` : ""}<td><div class="row-actions"><button class="view-link" data-action="order-detail" data-id="${escapeHtml(order.id)}">Details</button></div></td></tr>`;
    }).join("")}</tbody></table></div><div class="table-footer"><span>Showing ${orders.length} of ${state.orders.length} live orders</span><span>${escapeHtml(orderRefreshLabel())}</span></div>`;
  }

  function renderReports() {
    const periodData = salesForPeriod(reportPeriod);
    const completed = periodData.orders.filter((order) => order.status === "Delivered").length;
    const best = periodData.bestSellers.slice(0, 5);
    return `${pageHeading("Sales & reports", "The numbers behind all those happy meals.", `<select class="filter-select" data-control="report-period">${["Today", "This week", "This month"].map((p) => `<option ${p === reportPeriod ? "selected" : ""}>${p}</option>`).join("")}</select><button class="button button-secondary button-small" data-action="export-report">↓ &nbsp;Export report</button>`)}
      <div class="report-summary">
        <div class="report-stat"><span>Food sales · ${escapeHtml(reportPeriod)}</span><b>${money(periodData.foodSales)}</b><small>Food subtotal only</small></div>
        <div class="report-stat"><span>Delivery-fee collections · ${escapeHtml(reportPeriod)}</span><b>${money(periodData.deliveryFeeCollections)}</b><small>Delivery fees only</small></div>
        <div class="report-stat"><span>Gross collections · ${escapeHtml(reportPeriod)}</span><b>${money(periodData.grossCollections)}</b><small>Stored order totals</small></div>
        <div class="report-stat"><span>Average order value (gross)</span><b>${money(periodData.averageOrderValue)}</b><small>Per non-cancelled order</small></div>
        <div class="report-stat"><span>Orders completed</span><b>${completed}</b><small>${periodData.orders.length} non-cancelled orders this period</small></div>
        <div class="report-stat"><span>Best-selling item</span><b>${escapeHtml(best[0]?.name || "—")}</b><small>${best[0]?.quantity || 0} items sold this period</small></div>
      </div>
      <div class="report-grid">
        <section class="panel"><div class="panel-head"><div><h2 class="panel-title">${escapeHtml(reportPeriod)} sales</h2><p class="panel-subtitle">Food sales, delivery fees, and gross collections</p></div><span class="badge badge-green">↗ ${periodData.orders.length} orders</span></div>${salesChart(periodData.chartSeries, false, periodData.labels)}<div class="sales-summary"><div><span>Food sales</span><b>${money(periodData.foodSales)}</b></div><div><span>Delivery fees</span><b>${money(periodData.deliveryFeeCollections)}</b></div><div><span>Gross collections</span><b>${money(periodData.grossCollections)}</b></div><div><span>Best interval (gross)</span><b>${money(Math.max(...periodData.chartSeries[2].values))}</b></div><div><span>Period</span><b>${escapeHtml(reportPeriod)}</b></div></div></section>
        <section class="panel"><div class="panel-head"><div><h2 class="panel-title">Best sellers</h2><p class="panel-subtitle">Fan favorites, ranked for this period</p></div></div><div class="best-list">${best.map((item, index) => `<div class="best-item"><span class="best-rank">${String(index + 1).padStart(2, "0")}</span><div><b>${escapeHtml(item.name)}</b><span>${item.quantity} sold · ${escapeHtml(item.category)}</span></div><strong>${money(item.revenue)}</strong></div>`).join("") || '<div class="empty-state">No order items to report for this period.</div>'}</div></section>
      </div>`;
  }

  function renderNotifications() {
    const unread = state.notifications.filter((item) => !item.read).length;
    const actions = unread ? `<button class="button button-secondary button-small" data-action="mark-all-read">Mark all as read</button>` : "";
    return `${pageHeading("Notifications", "The latest from your team and your café.", actions)}
      <section class="notification-list">${state.notifications.map((item) => `<article class="notification-card ${item.read ? "" : "unread"}"><span class="notification-symbol">${notificationIcon(item.kind)}</span><div class="notification-copy"><h3>${escapeHtml(item.title)} ${item.read ? "" : '<span class="badge badge-blue">NEW</span>'}</h3><p>${escapeHtml(item.message)}</p><small>${escapeHtml(item.time)}</small></div><div class="notification-actions">${item.read ? "" : `<button class="button button-quiet button-small" data-action="mark-read" data-id="${item.id}">Mark read</button>`}<button class="row-action delete" title="Delete notification" data-action="delete-notification" data-id="${item.id}">×</button></div></article>`).join("") || emptyState("All caught up", "There are no notifications right now.")}</section>`;
  }

  function renderSupport() {
    const activeConversation = supportConversations.find((conversation) => conversation.customerId === supportActiveCustomerId);
    const conversationCards = supportConversations.map((conversation) => `
      <button class="support-conversation ${conversation.customerId === supportActiveCustomerId ? "active" : ""}" data-action="support-open" data-id="${escapeHtml(conversation.customerId)}">
        <span class="support-conversation-head"><b>${escapeHtml(conversation.customerName || "Customer")}</b>${conversation.unreadCount ? `<span class="badge badge-blue">${conversation.unreadCount}</span>` : ""}</span>
        <small>${escapeHtml(conversation.customerEmail || "")}</small>
        <span class="support-preview">${escapeHtml(conversation.lastMessage || "")}</span>
        <time>${escapeHtml(new Date(conversation.lastMessageAt).toLocaleString())}</time>
      </button>`).join("");
    const thread = activeConversation ? `
      <section class="panel support-thread">
        <div class="panel-head"><div><h2 class="panel-title">${escapeHtml(activeConversation.customerName || "Customer")}</h2><p class="panel-subtitle">${escapeHtml(activeConversation.customerEmail || "")}</p></div><span class="badge badge-green">Support conversation</span></div>
        <div class="support-messages" aria-live="polite">${supportMessages.map((message) => `
          <article class="support-message ${message.senderRole === "admin" ? "admin" : "customer"}">
            <div class="support-message-meta"><b>${message.senderRole === "admin" ? "QuickBite Support" : escapeHtml(activeConversation.customerName || "Customer")}</b><time>${escapeHtml(new Date(message.createdAt).toLocaleString())}</time></div>
            <p>${escapeHtml(message.body)}</p>
          </article>`).join("") || '<div class="empty-state">No messages yet. Send a reply to start this conversation.</div>'}</div>
        <form id="supportReplyForm" class="support-reply-form">
          <textarea id="supportReply" name="message" rows="3" maxlength="2000" required placeholder="Write a reply…">${escapeHtml(supportDraft)}</textarea>
          <button class="button button-primary" type="submit" ${supportReplyInFlight || !supportDraft.trim() ? "disabled" : ""}>${supportReplyInFlight ? "Sending…" : "Send reply"}</button>
        </form>
      </section>` : '<section class="panel support-thread"><div class="empty-state">Select a conversation to view messages and reply.</div></section>';

    return `${pageHeading("Support messages", "Customer conversations and unread messages.")}
      ${supportError ? `<div class="order-error" role="alert">${escapeHtml(supportError)}</div>` : ""}
      <div class="support-layout">
        <section class="panel support-inbox"><div class="panel-head"><div><h2 class="panel-title">Conversations</h2><p class="panel-subtitle">Refreshes automatically while this page is open.</p></div></div>
          <div class="support-conversation-list">${conversationCards || '<div class="empty-state">No customer conversations yet.</div>'}</div>
        </section>${thread}
      </div>`;
  }

  function notificationIcon(kind) {
    return ({ inventory: "▦", order: "▤", rider: "♧", sales: "↗", system: "✦" })[kind] || "✦";
  }

  function salesForPeriod(period) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let start = new Date(today);
    let end = new Date(today);
    if (period === "This week") {
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      end.setDate(start.getDate() + 6);
    } else if (period === "This month") {
      start.setDate(1);
      end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    }
    end.setHours(23, 59, 59, 999);
    const orders = state.orders.filter((order) => {
      if (["Cancelled", "Rejected"].includes(order.status)) return false;
      const orderDate = new Date(`${order.date}T12:00:00`);
      return orderDate >= start && orderDate <= end;
    });
    const chartSeries = [
      { label: "Food sales", color: "#1d6b4b", values: Array(7).fill(0) },
      { label: "Delivery fees", color: "#d99b37", values: Array(7).fill(0) },
      { label: "Gross collections", color: "#5277a5", values: Array(7).fill(0) }
    ];
    const addOrderToBucket = (index, order) => {
      const amounts = getOrderAmounts(order);
      chartSeries[0].values[index] += amounts.foodSales;
      chartSeries[1].values[index] += amounts.deliveryFeeCollections;
      chartSeries[2].values[index] += amounts.grossCollections;
    };
    const labels = [];
    if (period === "Today") {
      labels.push("9a", "11a", "1p", "3p", "5p", "7p", "9p");
      orders.forEach((order) => {
        const hour = orderTimeHour(order.time);
        const bucket = Math.max(0, Math.min(6, Math.floor((hour - 9) / 2)));
        addOrderToBucket(bucket, order);
      });
    } else if (period === "This week") {
      const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      labels.push(...names);
      orders.forEach((order) => {
        const day = new Date(`${order.date}T12:00:00`).getDay();
        addOrderToBucket((day + 6) % 7, order);
      });
    } else {
      const daysInMonth = end.getDate();
      const bucketSize = Math.ceil(daysInMonth / 7);
      for (let index = 0; index < 7; index += 1) {
        const first = index * bucketSize + 1;
        const last = Math.min(daysInMonth, first + bucketSize - 1);
        labels.push(first <= daysInMonth ? `${first}–${last}` : "");
      }
      orders.forEach((order) => {
        const day = new Date(`${order.date}T12:00:00`).getDate();
        const bucket = Math.min(6, Math.floor((day - 1) / bucketSize));
        addOrderToBucket(bucket, order);
      });
    }
    const bestSellers = new Map();
    orders.forEach((order) => order.items.forEach((item) => {
      const entry = bestSellers.get(item.name) || {
        name: item.name, quantity: 0, revenue: 0,
        category: state.menu.find((menuItem) => menuItem.name === item.name)?.category || "Menu item"
      };
      entry.quantity += Number(item.quantity) || 0;
      entry.revenue += (Number(item.quantity) || 0) * (Number(item.price) || 0);
      bestSellers.set(item.name, entry);
    }));
    return {
      orders, chartSeries, labels,
      ...summarizeOrders(orders),
      bestSellers: [...bestSellers.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    };
  }

  function orderTimeHour(value) {
    const match = String(value || "").match(/(\d{1,2})(?::\d{2})?\s*(AM|PM)/i);
    if (!match) return 12;
    let hour = Number(match[1]) % 12;
    if (match[2].toUpperCase() === "PM") hour += 12;
    return hour;
  }

  function salesChart(series, bars, chartLabels) {
    const max = Math.max(...series.flatMap((entry) => entry.values), 1) * 1.15;
    const gridLabels = [0, 1, 2, 3].map((i) => money(Math.round(max * (1 - i / 3))));
    const left = Math.max(36, Math.ceil(Math.max(...gridLabels.map((label) => label.length)) * 7 + 8));
    const width = 560, height = 172, right = 12, top = 12, bottom = 27;
    const usableW = width - left - right, usableH = height - top - bottom;
    const labels = chartLabels || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const grid = gridLabels.map((label, i) => {
      const y = top + usableH * (i / 3);
      return `<line class="chart-grid-line" x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"></line><text class="chart-label" text-anchor="end" x="${left - 8}" y="${y + 3}">${label}</text>`;
    }).join("");
    const xLabels = labels.map((label, i) => `<text class="chart-label" text-anchor="middle" x="${left + usableW * (i / Math.max(1, labels.length - 1))}" y="${height - 5}">${label}</text>`).join("");
    const legend = `<div class="chart-legend">${series.map((entry) => `<span><i style="background:${entry.color}"></i>${entry.label}</span>`).join("")}</div>`;
    if (bars) {
      const groupW = usableW / labels.length;
      const barW = groupW / (series.length + 1);
      const rects = series.flatMap((entry, seriesIndex) => entry.values.map((value, i) => {
        const x = left + groupW * i + (groupW - barW * series.length) / 2 + barW * seriesIndex;
        const h = usableH * value / max;
        return `<rect class="chart-bar" fill="${entry.color}" x="${x}" y="${top + usableH - h}" width="${barW * .86}" height="${h}" rx="3"></rect>`;
      })).join("");
      return `<div class="chart-area"><svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Food sales, delivery fees, and gross collections bar chart">${grid}${rects}${xLabels}</svg>${legend}</div>`;
    }
    const lines = series.map((entry) => {
      const points = entry.values.map((value, i) => [
        left + usableW * (i / Math.max(1, entry.values.length - 1)),
        top + usableH * (1 - value / max)
      ]);
      const path = points.map((point, index) => `${index ? "L" : "M"}${point[0]},${point[1]}`).join(" ");
      const dots = points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="${entry.color}" stroke-width="2"></circle>`).join("");
      return `<path d="${path}" fill="none" stroke="${entry.color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></path>${dots}`;
    }).join("");
    return `<div class="chart-area"><svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(reportPeriod)} food sales, delivery fees, and gross collections line chart">${grid}${lines}${xLabels}</svg>${legend}</div>`;
  }

  function handlePageClick(event) {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.page) { navigate(button.dataset.page); return; }
    const { action, type, id } = button.dataset;
    if (action === "add") openForm(type);
    else if (action === "edit") openForm(type, id);
    else if (action === "view") showRecord(type, id);
    else if (action === "delete") deleteRecord(type, id);
    else if (action === "order-detail") showOrder(id);
    else if (action === "refresh-orders") refreshOrders(true);
    else if (action === "refresh-riders") refreshRiders(true);
    else if (action === "deactivate-rider") deactivateRider(id);
    else if (action === "rider-orders") showRiderOrders(id);
    else if (action === "toggle-menu") toggleMenuItem(id);
    else if (action === "stock-change") changeStock(id, Number(button.dataset.delta));
    else if (action === "mark-read") markRead(id);
    else if (action === "mark-all-read") markAllRead();
    else if (action === "delete-notification") deleteNotification(id);
    else if (action === "support-open") openSupportConversation(id);
    else if (action === "show-low-stock") {
      inventoryFilter = "Low stock";
      const select = $('[data-filter="inventory"]');
      if (select) { select.value = inventoryFilter; applyFilters(); }
    } else if (action === "export-orders") exportCsv("quickbite-orders.csv", ["Order", "Customer", "Status", "Food subtotal (PKR)", "Delivery fee (PKR)", "Grand total (PKR)", "Date"], state.orders.map((o) => [o.id, o.customer, o.status, money(o.subtotal), money(o.deliveryFee), money(o.total), o.date]));
    else if (action === "export-report") {
      const report = salesForPeriod(reportPeriod);
      exportCsv("quickbite-sales-report.csv",
        ["Order ID", "Date", "Customer", "Status", "Food Subtotal (PKR)", "Delivery Fee (PKR)", "Grand Total (PKR)", "Item", "Quantity", "Unit Price (PKR)", "Line Total (PKR)"],
        salesReportRows(report.orders, money));
    }
  }

  function handleSearchInput(event) {
    if (event.target.id === "supportReply") {
      supportDraft = event.target.value;
      const sendButton = $("#supportReplyForm button[type='submit']");
      if (sendButton) sendButton.disabled = supportReplyInFlight || !supportDraft.trim();
      return;
    }
    if (!event.target.matches("[data-search]")) return;
    if (event.target.dataset.search === "orders") orderStatusFilter = $('[data-filter="orders"]')?.value || "All statuses";
    applyFilters();
  }

  async function handlePageSubmit(event) {
    if (event.target.id !== "supportReplyForm") return;
    event.preventDefault();
    const message = supportDraft.trim();
    if (!supportActiveCustomerId || !message || supportReplyInFlight) return;
    supportReplyInFlight = true;
    renderPage();
    try {
      await apiRequest(`/admin/support/conversations/${encodeURIComponent(supportActiveCustomerId)}/messages`, {
        method: "POST",
        body: { message },
        authenticated: true
      });
      supportDraft = "";
      await refreshSupportInbox();
      toast("Reply sent.");
    } catch (error) {
      supportError = error.message || "Unable to send the support reply.";
      toast(supportError, true);
    } finally {
      supportReplyInFlight = false;
      if (activePage === "support") renderPage();
    }
  }

  function openSupportConversation(customerId) {
    if (!supportConversations.some((conversation) => conversation.customerId === customerId)) return;
    supportActiveCustomerId = customerId;
    supportDraft = "";
    supportError = "";
    clearSupportMessages(customerId);
    renderPage();
    refreshSupportMessages(customerId).then((messagesLoaded) => {
      if (messagesLoaded) {
        supportConversations = supportConversations.map((conversation) =>
          conversation.customerId === customerId
            ? { ...conversation, unreadCount: 0 }
            : conversation
        );
        updateCounts();
      }
      if (activePage === "support") renderPage();
    });
  }

  function clearSupportMessages(customerId = "") {
    supportMessages = [];
    supportMessagesCustomerId = customerId;
    supportMessagesLoaded = false;
    supportMessagesRequestVersion += 1;
  }

  function mergeSupportMessages(existing, incoming) {
    const messagesById = new Map(existing.map((message) => [message.id, message]));
    for (const message of incoming) messagesById.set(message.id, message);
    return [...messagesById.values()].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt) || String(a.id).localeCompare(String(b.id))
    );
  }

  async function refreshSupportMessages(customerId) {
    const hasLoadedConversation = supportMessagesLoaded && supportMessagesCustomerId === customerId;
    const cursor = hasLoadedConversation ? supportMessages[supportMessages.length - 1]?.createdAt : "";
    const requestVersion = ++supportMessagesRequestVersion;
    const query = cursor ? `?after=${encodeURIComponent(cursor)}` : "";
    try {
      const messages = await apiRequest(`/admin/support/conversations/${encodeURIComponent(customerId)}/messages${query}`, {
        authenticated: true
      }) || [];
      if (requestVersion !== supportMessagesRequestVersion || supportActiveCustomerId !== customerId) return false;
      supportMessages = cursor ? mergeSupportMessages(supportMessages, messages) : messages;
      supportMessagesCustomerId = customerId;
      supportMessagesLoaded = true;
      supportError = "";
      return true;
    } catch (error) {
      if (requestVersion !== supportMessagesRequestVersion || supportActiveCustomerId !== customerId) return false;
      supportError = error.message || "Unable to load support messages.";
      return false;
    }
  }

  async function refreshSupportInbox() {
    if (!accessToken || supportRefreshInFlight) return;
    supportRefreshInFlight = true;
    try {
      supportConversations = await apiRequest("/admin/support/conversations", { authenticated: true }) || [];
      if (!supportConversations.some((conversation) => conversation.customerId === supportActiveCustomerId)) {
        supportActiveCustomerId = supportConversations[0]?.customerId || "";
        clearSupportMessages(supportActiveCustomerId);
      }
      if (activePage === "support" && supportActiveCustomerId) {
        const messagesLoaded = await refreshSupportMessages(supportActiveCustomerId);
        if (messagesLoaded) {
          supportConversations = supportConversations.map((conversation) =>
            conversation.customerId === supportActiveCustomerId
              ? { ...conversation, unreadCount: 0 }
              : conversation
          );
        }
      }
      else supportError = "";
    } catch (error) {
      supportError = error.message || "Unable to load support conversations.";
    } finally {
      supportRefreshInFlight = false;
      if (activePage === "support") renderPage();
      else updateCounts();
    }
  }

  function handlePageChange(event) {
    const control = event.target;
    if (control.matches("[data-filter]")) {
      if (control.dataset.filter === "orders") orderStatusFilter = control.value;
      applyFilters();
      return;
    }
    if (control.matches('[data-control="report-period"]')) {
      reportPeriod = control.value;
      renderPage();
      return;
    }
    if (control.matches('[data-control="dashboard-period"]')) {
      dashboardPeriod = control.value;
      renderPage();
      return;
    }
  }

  function applyFilters() {
    const type = activePage;
    const search = $(`[data-search="${type}"]`)?.value || "";
    const filter = $(`[data-filter="${type}"]`)?.value || "";
    const matchSearch = (values) => values.filter((item) => Object.values(item).join(" ").toLowerCase().includes(search.toLowerCase()));
    if (type === "customers") {
      const data = matchSearch(state.customers).filter((item) => !filter || filter === "All customers" || item.status === filter);
      $("[data-table-container]")?.remove();
      const panel = $(".table-panel");
        if (panel) { clearTable(panel); panel.insertAdjacentHTML("beforeend", customersTable(data)); }
    } else if (type === "riders") {
      let data = matchSearch(state.riders);
      if (filter && filter !== "All availability") data = data.filter((item) => item.availability === filter);
      const panel = $(".table-panel");
      if (panel) { clearTable(panel); panel.insertAdjacentHTML("beforeend", ridersTable(data)); }
    } else if (type === "employees") {
      let data = matchSearch(state.employees);
      if (filter && filter !== "All roles") data = data.filter((item) => item.role === filter);
      const panel = $(".table-panel");
      if (panel) { clearTable(panel); panel.insertAdjacentHTML("beforeend", employeesTable(data)); }
    } else if (type === "inventory") {
      let data = matchSearch(state.inventory);
      if (filter === "Low stock") data = data.filter((item) => item.quantity <= item.minimum);
      else if (filter && filter !== "All categories") data = data.filter((item) => item.category === filter);
      const panel = $(".table-panel");
      if (panel) { clearTable(panel); panel.insertAdjacentHTML("beforeend", inventoryTable(data)); }
    } else if (type === "menu") {
      const needle = search.toLowerCase();
      $$("[data-menu-card]").forEach((card) => {
        const categoryMatch = !filter || filter === "All categories" || card.dataset.category === filter;
        card.classList.toggle("is-hidden", !categoryMatch || !card.dataset.name.includes(needle));
      });
      if ($$("[data-menu-card]:not(.is-hidden)").length === 0 && !$(".menu-empty")) $(".menu-grid").insertAdjacentHTML("beforeend", '<div class="empty-state menu-empty"><strong>No menu items found</strong>Try another search or category.</div>');
      else $(".menu-empty")?.remove();
    } else if (type === "orders") {
      const panel = $(".table-panel");
      if (panel) { clearTable(panel); panel.insertAdjacentHTML("beforeend", ordersTable(filteredOrders(search, orderStatusFilter), true)); }
    }
  }

  function clearTable(panel) {
    panel.querySelector(".table-wrap")?.remove();
    panel.querySelector(".empty-state")?.remove();
    panel.querySelector(".table-footer")?.remove();
  }

  function handleModalClick(event) {
    if (event.target.matches(".modal-backdrop") || event.target.closest("[data-modal-close]")) closeModal();
    if (event.target.closest("#saveOrder")) saveOrderUpdate(event);
    const edit = event.target.closest('[data-action="edit"]');
    if (edit) openForm(edit.dataset.type, edit.dataset.id);
  }

  function openForm(type, id = "") {
    const record = id ? (state[type] || []).find((item) => item.id === id) : null;
    const title = `${record ? "Edit" : "Add"} ${type === "menu" ? "food item" : type === "inventory" ? "ingredient" : type.slice(0, -1)}`;
    const fields = formFields(type, record || {}, !id);
    const description = type === "riders"
      ? id ? "Update the persistent Rider account." : "Create a Rider account that can sign in to the Rider app."
      : "Changes are saved to this browser’s demo data.";
    $("#modalRoot").innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><div><h2 id="modalTitle">${title}</h2><p>${description}</p></div><button class="modal-close" data-modal-close aria-label="Close">×</button></div><form id="recordForm" data-type="${type}" data-id="${id}"><div class="modal-body"><div class="form-grid">${fields}</div><p id="formError" class="field-error"></p></div><div class="modal-foot"><button type="button" class="button button-secondary button-small" data-modal-close>Cancel</button><button type="submit" class="button button-primary button-small">Save changes</button></div></form></section></div>`;
  }

  function textField(name, label, value = "", options = {}) {
    const full = options.full ? " full" : "";
    const type = options.type || "text";
    const required = options.required === false ? "" : "required";
    const placeholder = options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : "";
    const min = options.min !== undefined ? ` min="${options.min}"` : "";
    const step = options.step !== undefined ? ` step="${options.step}"` : "";
    const minLength = options.minLength !== undefined ? ` minlength="${options.minLength}"` : "";
    const maxLength = options.maxLength !== undefined ? ` maxlength="${options.maxLength}"` : "";
    const autocomplete = options.autocomplete ? ` autocomplete="${escapeHtml(options.autocomplete)}"` : "";
    return `<div class="form-field${full}"><label for="field-${name}">${label}${required ? " *" : ""}</label><input id="field-${name}" name="${name}" type="${type}" value="${escapeHtml(value)}"${placeholder}${min}${step}${minLength}${maxLength}${autocomplete} ${required}></div>`;
  }

  function selectField(name, label, value, choices, full = false) {
    return `<div class="form-field${full ? " full" : ""}"><label for="field-${name}">${label} *</label><select id="field-${name}" name="${name}" required>${choices.map((choice) => `<option ${choice === value ? "selected" : ""}>${escapeHtml(choice)}</option>`).join("")}</select></div>`;
  }

  function textareaField(name, label, value = "") {
    return `<div class="form-field full"><label for="field-${name}">${label} *</label><textarea id="field-${name}" name="${name}" required>${escapeHtml(value)}</textarea></div>`;
  }

  function formFields(type, item = {}, isNew = false) {
    if (type === "customers") return `${textField("name", "Full name", item.name)}${textField("email", "Email address", item.email, { type: "email" })}${textField("phone", "Phone number", item.phone)}${selectField("status", "Status", item.status || "Active", ["Active", "Inactive"])}${textField("orders", "Total orders", item.orders ?? 0, { type: "number", min: 0 })}${textField("spend", "Total spent (PKR)", item.spend ?? 0, { type: "number", min: 0, step: ".01" })}`;
    if (type === "riders" && isNew) return `${textField("name", "Full name", item.name)}${textField("email", "Email address", item.email, { type: "email" })}${textField("phone", "Phone number", item.phone)}${textField("password", "Password", "", { type: "password", minLength: 8, maxLength: 72, autocomplete: "new-password" })}${textField("confirmPassword", "Confirm password", "", { type: "password", minLength: 8, maxLength: 72, autocomplete: "new-password" })}${selectField("vehicle", "Vehicle", item.vehicle || "E-bike", ["E-bike", "Scooter", "Bicycle", "Car"])}`;
    if (type === "riders") return `${textField("name", "Full name", item.name)}${textField("email", "Email address", item.email, { type: "email" })}${textField("phone", "Phone number", item.phone)}${selectField("vehicle", "Vehicle", item.vehicle || "E-bike", ["E-bike", "Scooter", "Bicycle", "Car"])}${selectField("availability", "Availability", item.availability || "Available", ["Available", "On delivery", "Off duty"])}${selectField("status", "Account status", item.status || "Active", ["Active", "Inactive"])}`;
    if (type === "employees") return `${textField("name", "Full name", item.name)}${textField("email", "Email address", item.email, { type: "email" })}${textField("phone", "Phone number", item.phone)}${selectField("role", "Job role", item.role || "Chef", ["Store manager", "Kitchen lead", "Chef", "Kitchen assistant", "Cashier", "Customer service"])}${selectField("accessRole", "Portal access role", item.accessRole || "Staff", roleDefinitions.map((role) => role.name))}${selectField("shift", "Shift", item.shift || "Morning", ["Morning", "Day", "Evening", "Night"])}${selectField("status", "Status", item.status || "Active", ["Active", "On leave", "Inactive"])}${textField("joined", "Start date", item.joined || dateString(), { type: "date" })}`;
    if (type === "menu") return `${textField("name", "Food name", item.name)}${selectField("category", "Category", item.category || "Burgers", ["Burgers", "Pizza", "Pakistani Food", "Healthy bowls", "Pasta", "Wraps", "Desserts", "Drinks", "Sides"])}${textField("price", "Price (PKR)", item.price ?? "", { type: "number", min: 0, step: ".01" })}${textField("image", "Image URL (optional)", item.image || "", { required: false, placeholder: "https://example.com/image.jpg" })}${textField("emoji", "Food icon", item.emoji || "🍽️", { required: false })}${selectField("available", "Availability", item.available === false ? "Unavailable" : "Available", ["Available", "Unavailable"])}${textField("sold", "Units sold", item.sold ?? 0, { type: "number", min: 0 })}${textareaField("description", "Description", item.description || "")}`;
    if (type === "inventory") return `${textField("name", "Ingredient name", item.name)}${selectField("category", "Category", item.category || "Produce", ["Produce", "Dairy & eggs", "Meat & poultry", "Pantry", "Beverages", "Other"])}${textField("quantity", "Current quantity", item.quantity ?? 0, { type: "number", min: 0 })}${textField("minimum", "Minimum stock level", item.minimum ?? 1, { type: "number", min: 0 })}${textField("unit", "Unit (e.g. kg, pieces)", item.unit || "pieces")}${textField("supplier", "Supplier", item.supplier)}${textField("updated", "Last updated", item.updated || "Today")}`;
    return "";
  }

  async function submitRecordForm(event) {
    event.preventDefault();
    const form = $("#recordForm");
    const type = form.dataset.type;
    const id = form.dataset.id;
    const data = Object.fromEntries(new FormData(form).entries());
    const isNew = !id;
    const error = validateRecord(type, data, isNew);
    if (error) { $("#formError").textContent = error; return; }
    if (type === "riders") {
      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      try {
        const existingRider = isNew ? null : state.riders.find((rider) => rider.id === id);
        const body = isNew
          ? {
            name: data.name.trim(),
            email: data.email.trim(),
            phone: data.phone.trim(),
            vehicle: data.vehicle,
            password: data.password
          }
          : {
            name: data.name.trim(),
            email: data.email.trim(),
            phone: data.phone.trim(),
            vehicle: data.vehicle,
            active: data.status === "Active",
            ...(existingRider?.availability !== data.availability && data.availability !== "On delivery"
              ? { availability: data.availability }
              : {})
          };
        const rider = await apiRequest(isNew ? "/admin/riders" : `/admin/riders/${encodeURIComponent(id)}`, {
          method: isNew ? "POST" : "PATCH",
          authenticated: true,
          body
        });
        const savedRider = QuickBiteAdminOrders.mapRider(rider);
        state.riders = isNew
          ? [savedRider, ...state.riders]
          : state.riders.map((item) => item.id === id ? savedRider : item);
        closeModal();
        renderPage();
        toast(isNew ? "Rider account created. They can now sign in to the Rider app." : "Rider account updated.");
      } catch (requestError) {
        $("#formError").textContent = requestError.message || `Unable to ${isNew ? "create" : "update"} the Rider account.`;
      } finally {
        submitButton.disabled = false;
      }
      return;
    }
    convertRecord(type, data);
    const records = state[type];
    if (id) {
      const index = records.findIndex((item) => item.id === id);
      if (index >= 0) records[index] = { ...records[index], ...data };
    } else {
      data.id = makeId(type);
      if (type === "customers") data.joined = new Date().toISOString().slice(0, 10);
      if (type === "employees") data.joined = data.joined || new Date().toISOString().slice(0, 10);
      if (type === "menu") data.sold = Number(data.sold || 0);
      if (type === "riders") data.deliveries = Number(data.deliveries || 0);
      records.unshift(data);
    }
    persist();
    closeModal();
    renderPage();
    toast(`${type === "menu" ? "Food item" : type.slice(0, -1)} ${id ? "updated" : "added"}.`);
  }

  function validateRecord(type, data, isNew = false) {
    if (!data.name?.trim()) return "Please enter a name.";
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return "Enter a valid email address.";
    if (type === "riders" && isNew) {
      if (typeof data.password !== "string" || data.password.length < 8 || data.password.length > 72 ||
          new TextEncoder().encode(data.password).length > 72) return "Password must be 8–72 characters and no more than 72 UTF-8 bytes.";
      if (data.password !== data.confirmPassword) return "Passwords do not match.";
    }
    if (type === "menu" && Number(data.price) < 0) return "Price cannot be negative.";
    if (type === "inventory" && Number(data.minimum) < 0) return "Minimum stock cannot be negative.";
    return "";
  }

  function convertRecord(type, data) {
    ["orders", "spend", "price", "sold", "quantity", "minimum", "deliveries", "rating"].forEach((key) => {
      if (key in data && data[key] !== "") data[key] = Number(data[key]);
    });
    if (type === "menu") data.available = data.available === "Available";
    if (type === "inventory") data.updated = "Today";
  }

  function makeId(type) {
    const prefixes = { customers: "CUS", riders: "RID", employees: "EMP", menu: "FOOD", inventory: "ING" };
    const next = state.nextIds[type] || 1;
    state.nextIds[type] = next + 1;
    return `${prefixes[type]}-${String(next).padStart(3, "0")}`;
  }

  function deleteRecord(type, id) {
    const item = (state[type] || []).find((record) => record.id === id);
    if (!item || !window.confirm(`Delete ${item.name}? This only removes it from local demo data.`)) return;
    state[type] = state[type].filter((record) => record.id !== id);
    persist();
    renderPage();
    toast("Record deleted.");
  }

  async function deactivateRider(id) {
    const rider = state.riders.find((item) => item.id === id);
    if (!rider || !window.confirm(`Deactivate ${rider.name}? They will no longer be able to sign in or receive orders.`)) return;
    try {
      const updated = await apiRequest(`/admin/riders/${encodeURIComponent(id)}`, {
        method: "PATCH",
        authenticated: true,
        body: { active: false }
      });
      const savedRider = QuickBiteAdminOrders.mapRider(updated);
      state.riders = state.riders.map((item) => item.id === id ? savedRider : item);
      renderPage();
      toast("Rider account deactivated.");
    } catch (error) {
      toast(error.message || "Unable to deactivate the Rider account.", true);
    }
  }

  function showRecord(type, id) {
    const item = (state[type] || []).find((record) => record.id === id);
    if (!item) return;
    const title = escapeHtml(item.name);
    const labels = type === "customers"
      ? [["Customer ID", item.id], ["Email", item.email], ["Phone", item.phone], ["Joined", item.joined], ["Orders", item.orders], ["Lifetime spend", money(item.spend)], ["Status", item.status]]
      : Object.entries(item).filter(([key]) => key !== "image").map(([key, value]) => [key.replace(/[A-Z]/g, (m) => ` ${m}`).replace(/^./, (m) => m.toUpperCase()), value]);
    $("#modalRoot").innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>${title}</h2><p>Customer details</p></div><button class="modal-close" data-modal-close aria-label="Close">×</button></div><div class="modal-body"><div class="detail-grid">${labels.map(([label, value]) => `<div class="detail-item"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("")}</div></div><div class="modal-foot"><button class="button button-secondary button-small" data-modal-close>Close</button><button class="button button-primary button-small" data-action="edit" data-type="${type}" data-id="${id}">Edit customer</button></div></section></div>`;
  }

  async function showOrder(id) {
    const order = state.orders.find((item) => item.id === id);
    if (!order) return;
    let riders = [];
    let riderLoadError = "";
    const canAssign = ["Confirmed", "Ready"].includes(order.status) &&
      (currentAdmin?.role === "admin" || ["Super Admin", "Manager"].includes(currentAdmin?.accessRole));
    if (canAssign) {
      try {
        const records = await apiRequest("/admin/riders", { authenticated: true });
        if (!Array.isArray(records)) throw new Error("The QuickBite API returned an invalid rider list.");
        riders = records.map(mapRider);
      } catch (error) {
        riderLoadError = error.message || "Unable to load available riders.";
      }
    }
    const riderOptions = canAssign && !riderLoadError
      ? assignableRiders(order, riders).map((rider) => `<option value="${escapeHtml(rider.id)}">${escapeHtml(rider.name)} · ${escapeHtml(rider.availability)}</option>`).join("")
      : "";
    const statusOptions = adminStatusOptions(order.status);
    const statusControl = statusOptions.length > 1
      ? `<select id="orderStatus">${statusOptions.map((status) => `<option ${status === order.status ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select>`
      : `<select id="orderStatus" disabled><option>${escapeHtml(order.status)}</option></select>`;
    const riderControl = ["Confirmed", "Ready"].includes(order.status)
      ? canAssign
        ? riderLoadError
          ? `<p class="field-error">Rider list unavailable: ${escapeHtml(riderLoadError)}</p>`
          : `<select id="orderRider"><option value="">Do not assign a rider</option>${riderOptions}</select><small>Only an available rider can be assigned.</small>`
        : `<p class="cell-secondary">Your role can confirm orders but cannot assign riders.</p>`
      : `<p class="cell-secondary">${order.riderId ? `Assigned rider ID: ${escapeHtml(order.riderId)}` : "Riders can be assigned after confirmation or when ready."}</p>`;
    $("#modalRoot").innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><div><h2 id="modalTitle">Order ${escapeHtml(order.id)}</h2><p>${escapeHtml(order.date)} · ${escapeHtml(order.time)}</p></div><button class="modal-close" data-modal-close aria-label="Close">×</button></div><div class="modal-body"><div class="detail-grid"><div class="detail-item"><span>Customer</span><b>${escapeHtml(order.customer)}</b></div><div class="detail-item"><span>Phone</span><b>${escapeHtml(order.customerPhone || "—")}</b></div><div class="detail-item"><span>Payment</span><b>${escapeHtml(order.payment)}</b></div><div class="detail-item"><span>Order status</span><b>${statusBadge(order.status)}</b></div><div class="detail-item"><span>Food subtotal</span><b>${money(order.subtotal)}</b></div><div class="detail-item"><span>Delivery fee</span><b>${money(order.deliveryFee)}</b></div><div class="detail-item"><span>Grand total</span><b>${money(order.total)}</b></div><div class="detail-item"><span>Delivery address</span><b>${escapeHtml(order.deliveryAddress || "—")}</b></div></div><div class="detail-section"><h3>Items</h3>${order.items.map((item) => `<div class="detail-line"><span>${item.quantity} × ${escapeHtml(item.name)}</span><b>${money(item.lineTotal || item.quantity * item.price)}</b></div>`).join("")}<div class="detail-line"><span>Food subtotal</span><b>${money(order.subtotal)}</b></div><div class="detail-line"><span>Delivery fee</span><b>${money(order.deliveryFee)}</b></div><div class="detail-line"><b>Grand total</b><b>${money(order.total)}</b></div></div><div class="form-grid"><div class="form-field"><label for="orderStatus">Update order status</label>${statusControl}</div><div class="form-field"><label for="orderRider">Assign a rider</label>${riderControl}</div></div><p id="orderError" class="field-error"></p></div><div class="modal-foot"><button class="button button-secondary button-small" data-modal-close>Close</button><button class="button button-primary button-small" id="saveOrder" data-id="${escapeHtml(order.id)}">Save order</button></div></section></div>`;
  }

  function assignableRiders(order, riders) {
    return riders.filter((rider) => {
      if (rider.status !== "Active") return false;
      const busyElsewhere = state.orders.some((candidate) =>
        candidate.id !== order.id && activeOrder(candidate) && candidate.riderId === rider.id);
      return !busyElsewhere && (rider.availability === "Available" || rider.id === order.riderId);
    });
  }

  async function saveOrderUpdate(event) {
    const id = event.target.closest("#saveOrder")?.dataset.id;
    const order = state.orders.find((item) => item.id === id);
    if (!order) return;
    const saveButton = $("#saveOrder");
    const riderId = $("#orderRider")?.value || "";
    const status = $("#orderStatus").value;
    if (riderId && riderId !== order.riderId && !["Confirmed", "Ready"].includes(status)) {
      $("#orderError").textContent = "A rider can only be assigned to a confirmed or ready order.";
      return;
    }
    saveButton.disabled = true;
    saveButton.setAttribute("aria-busy", "true");
    try {
      let updated = order;
      if (status !== order.status) {
        const response = await apiRequest(`/admin/orders/${encodeURIComponent(id)}/status`, {
          method: "PATCH",
          authenticated: true,
          body: { status }
        });
        updated = mapOrder(response);
        state.orders = state.orders.map((item) => item.id === id ? updated : item);
      }
      if (riderId && riderId !== updated.riderId) {
        const response = await apiRequest(`/admin/orders/${encodeURIComponent(id)}/assign`, {
          method: "POST",
          authenticated: true,
          body: { riderId }
        });
        updated = mapOrder(response);
        state.orders = state.orders.map((item) => item.id === id ? updated : item);
      }
      await refreshOrders();
      closeModal();
      renderPage();
      toast(`Order ${id} updated.`);
    } catch (error) {
      await refreshOrders();
      const errorNode = $("#orderError");
      if (errorNode) errorNode.textContent = error.message || "The order could not be updated.";
    } finally {
      const button = $("#saveOrder");
      if (button) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    }
  }

  function refreshRiderAvailability(riderId) {
    if (!riderId) return;
    const rider = state.riders.find((item) => item.id === riderId);
    if (!rider) return;
    const hasActiveAssignment = state.orders.some((order) => activeOrder(order) && order.riderId === riderId);
    if (hasActiveAssignment) rider.availability = "On delivery";
    else if (rider.availability === "On delivery") rider.availability = "Available";
  }

  function syncAllRiderAvailability() {
    state.riders.forEach((rider) => refreshRiderAvailability(rider.id));
  }

  function showRiderOrders(id) {
    const rider = state.riders.find((item) => item.id === id);
    const orders = state.orders.filter((order) => order.riderId === id);
    $("#modalRoot").innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><div><h2>${escapeHtml(rider?.name || "Rider")}’s deliveries</h2><p>${orders.length} assigned order${orders.length === 1 ? "" : "s"}</p></div><button class="modal-close" data-modal-close aria-label="Close">×</button></div><div class="modal-body">${orders.map((order) => `<div class="detail-line"><span>${escapeHtml(order.id)} · ${escapeHtml(order.customer)}</span><b>${statusBadge(order.status)}</b></div>`).join("") || '<div class="empty-state">No orders assigned yet.</div>'}</div><div class="modal-foot"><button class="button button-secondary button-small" data-modal-close>Close</button></div></section></div>`;
  }

  function toggleMenuItem(id) {
    const item = state.menu.find((entry) => entry.id === id);
    if (!item) return;
    item.available = !item.available;
    persist();
    renderPage();
    toast(`${item.name} is now ${item.available ? "available" : "unavailable"}.`);
  }

  function changeStock(id, delta) {
    const item = state.inventory.find((entry) => entry.id === id);
    if (!item) return;
    if (item.quantity + delta < 0) { toast("Stock quantity cannot be below zero.", true); return; }
    item.quantity += delta;
    item.updated = "Today";
    persist();
    renderPage();
    toast(`${item.name} stock updated.`);
  }

  function markRead(id) {
    const item = state.notifications.find((entry) => entry.id === id);
    if (!item) return;
    item.read = true;
    persist();
    renderPage();
  }

  function markAllRead() {
    state.notifications.forEach((item) => { item.read = true; });
    persist();
    renderPage();
    toast("All notifications marked as read.");
  }

  function deleteNotification(id) {
    state.notifications = state.notifications.filter((item) => item.id !== id);
    persist();
    renderPage();
    toast("Notification deleted.");
  }

  function updateCounts() {
    const pending = state.orders.filter((order) => order.status === "Pending").length;
    const unread = state.notifications.filter((item) => !item.read).length;
    const supportUnread = supportConversations.reduce((total, item) => total + Number(item.unreadCount || 0), 0);
    $("#pendingCount").textContent = pending;
    $("#unreadCount").textContent = unread;
    $("#supportUnreadCount").textContent = supportUnread;
    $("#topUnreadDot").classList.toggle("is-hidden", unread === 0);
  }

  function lowStockCount() {
    return state.inventory.filter((item) => item.quantity <= item.minimum).length;
  }

  function statusBadge(status) {
    const classes = {
      Active: "badge-active", Available: "badge-available", "On delivery": "badge-on-delivery",
      "Off duty": "badge-neutral", Inactive: "badge-neutral", "On leave": "badge-amber",
      New: "badge-new", Pending: "badge-pending", Confirmed: "badge-confirmed",
      Assigned: "badge-assigned", Accepted: "badge-accepted", "Picked Up": "badge-picked-up",
      "On the Way": "badge-on-the-way", Ready: "badge-green", Preparing: "badge-preparing", Delivered: "badge-delivered",
      Rejected: "badge-cancelled",
      Cancelled: "badge-cancelled", "Out of stock": "badge-out-of-stock", "Low stock": "badge-low",
      "In stock": "badge-green", Unavailable: "badge-neutral", "Paid": "badge-paid", "Refunded": "badge-neutral"
    };
    return `<span class="badge ${classes[status] || "badge-neutral"}">${escapeHtml(status)}</span>`;
  }

  function avatarTone(index) {
    return ["", "amber", "pink", "blue"][index % 4];
  }

  function emptyState(title, message) {
    return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}</div>`;
  }

  function closeModal() {
    $("#modalRoot").innerHTML = "";
  }

  function toast(message, error = false) {
    const region = $("#toastRegion");
    const node = document.createElement("div");
    node.className = `toast${error ? " error" : ""}`;
    node.innerHTML = `<span>${error ? "!" : "✓"}</span>${escapeHtml(message)}`;
    region.appendChild(node);
    window.setTimeout(() => node.remove(), 3000);
  }

  function openSidebar() {
    $("#sidebar").classList.add("open");
    $("#sidebarScrim").classList.add("visible");
  }

  function closeSidebar() {
    $("#sidebar").classList.remove("open");
    $("#sidebarScrim").classList.remove("visible");
  }

  function exportCsv(filename, headers, rows) {
    const csvCell = (value) => {
      let text = String(value ?? "");
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.style.position = "fixed";
    link.style.left = "-10000px";
    link.style.top = "0";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast("Your CSV export is ready.");
  }

  init();
})();
