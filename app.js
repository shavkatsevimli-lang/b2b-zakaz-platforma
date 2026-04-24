const SESSION_KEY = "b2b-zakaz-session:v1";
const API_URL_KEY = "b2b-zakaz-api-url:v1";
const AUTH_DRAFT_KEY = "b2b-zakaz-auth-draft:v1";
const runtimeConfig = window.B2B_CONFIG || {};
let logoutTimer = null;

const statusLabels = {
  new: "Yangi",
  seen: "Admin ko'rdi",
  approved: "Tasdiqlandi",
  preparing: "Tayyorlanmoqda",
  courier: "Dostavchikka berildi",
  delivered: "Yetkazildi",
  canceled: "Bekor qilindi",
};

const categories = ["Ichimlik", "Shirinlik", "Gigiyena", "Oziq-ovqat", "Aksiya"];

const money = (value) =>
  new Intl.NumberFormat("uz-UZ", {
    style: "currency",
    currency: "UZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

function normalizeUrl(url) {
  return String(url || "").trim().replace(/\/$/, "");
}

function discoverDefaultApiUrl() {
  const saved = normalizeUrl(localStorage.getItem(API_URL_KEY));
  if (saved) return saved;

  const publicApi = normalizeUrl(runtimeConfig.publicApiUrl);
  if (publicApi) return publicApi;

  const params = new URLSearchParams(location.search);
  const queryApi = normalizeUrl(params.get("api"));
  if (queryApi) return queryApi;

  if (location.protocol.startsWith("http") && location.hostname && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    return `${location.protocol}//${location.hostname}:4300`;
  }

  return normalizeUrl(runtimeConfig.localApiUrl) || "http://localhost:4300";
}

const defaultApiUrl = (() => {
  return discoverDefaultApiUrl();
})();

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY)) || null;
  } catch {
    return null;
  }
}

function loadAuthDraft() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_DRAFT_KEY)) || null;
  } catch {
    return null;
  }
}

function decodeTokenPayload(token) {
  try {
    const [encoded] = String(token || "").split(".");
    if (!encoded) return null;
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4 || 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function tokenExpiryLabel(token) {
  const payload = decodeTokenPayload(token);
  if (!payload?.exp) return "";
  return new Date(payload.exp).toLocaleString("uz-UZ", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

let state = {
  apiUrl: defaultApiUrl,
  currentUser: loadSession()?.user || null,
  token: loadSession()?.token || "",
  stores: [],
  couriers: [],
  products: [],
  orders: [],
  notifications: [],
  dashboard: null,
  loading: false,
  booting: true,
  lastError: "",
  serverOnline: false,
  serverStorage: "unknown",
  lastHealthAt: "",
  sessionExpiresAt: tokenExpiryLabel(loadSession()?.token || ""),
};

let view = {
  authRole: loadAuthDraft()?.role || "store",
  authLogin: loadAuthDraft()?.login || "",
  authPassword: loadAuthDraft()?.password || "",
  authNewPassword: loadAuthDraft()?.newPassword || "",
  query: "",
  category: "all",
  cart: {},
  adminTab: "dashboard",
  storeTab: "catalog",
  showSetupWizard: !state.serverOnline && !normalizeUrl(localStorage.getItem(API_URL_KEY)),
  lastCreatedStoreCredentials: null,
};

function app() {
  return document.querySelector("#app");
}

function persistSession() {
  if (!state.currentUser || !state.token) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }

  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      token: state.token,
      user: state.currentUser,
      sessionExpiresAt: state.sessionExpiresAt,
    })
  );
}

function persistAuthDraft() {
  localStorage.setItem(
    AUTH_DRAFT_KEY,
    JSON.stringify({
      role: view.authRole,
      login: view.authLogin,
      password: view.authPassword,
      newPassword: view.authNewPassword,
    })
  );
}

function clearAuthDraft() {
  localStorage.removeItem(AUTH_DRAFT_KEY);
  view.authLogin = "";
  view.authPassword = "";
  view.authNewPassword = "";
}

function saveApiUrl(url) {
  state.apiUrl = normalizeUrl(url);
  localStorage.setItem(API_URL_KEY, state.apiUrl);
}

function setAuthRole(role) {
  view.authRole = role;
  persistAuthDraft();
  render();
}

function setAuthField(field, value) {
  view[field] = value;
  persistAuthDraft();
}

function resetAppState() {
  clearLogoutTimer();
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(API_URL_KEY);
  clearAuthDraft();
  state.apiUrl = discoverDefaultApiUrl();
  state.currentUser = null;
  state.token = "";
  state.stores = [];
  state.couriers = [];
  state.products = [];
  state.orders = [];
  state.notifications = [];
  state.dashboard = null;
  state.lastError = "";
  state.sessionExpiresAt = "";
  view.showSetupWizard = true;
  view.lastCreatedStoreCredentials = null;
  toast("App ma'lumotlari tozalandi");
  state.booting = true;
  render();
  reloadData();
}

function clearLogoutTimer() {
  if (logoutTimer) {
    clearTimeout(logoutTimer);
    logoutTimer = null;
  }
}

function applySessionMetadata() {
  clearLogoutTimer();
  state.sessionExpiresAt = tokenExpiryLabel(state.token);

  const payload = decodeTokenPayload(state.token);
  if (!payload?.exp) return;

  const msLeft = payload.exp - Date.now();
  if (msLeft <= 0) {
    logout("Sessiya muddati tugadi. Qayta kiring.");
    return;
  }

  logoutTimer = setTimeout(() => {
    logout("Sessiya muddati tugadi. Qayta kiring.");
    toast("Sessiya muddati tugadi");
  }, msLeft);
}

function apiPresets() {
  const presets = [];
  const publicApi = normalizeUrl(runtimeConfig.publicApiUrl);
  const localApi = normalizeUrl(runtimeConfig.localApiUrl) || "http://localhost:4300";

  if (publicApi) {
    presets.push({ id: "public", label: "Public", url: publicApi });
  }

  presets.push({ id: "local", label: "Local", url: localApi });

  if (location.protocol.startsWith("http") && location.hostname && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    presets.push({
      id: "same-host",
      label: "Server",
      url: `${location.protocol}//${location.hostname}:4300`,
    });
  }

  return presets.filter((preset, index, list) => list.findIndex((item) => item.url === preset.url) === index);
}

function presetButtons() {
  const presets = apiPresets();
  if (!presets.length) return "";

  return `
    <div class="preset-row">
      ${presets.map((preset) => `
        <button class="ghost-btn" onclick="useApiPreset('${preset.id}')">${preset.label}</button>
      `).join("")}
    </div>
  `;
}

function setupWizard() {
  if (!view.showSetupWizard || state.currentUser) return "";

  return `
    <section class="panel">
      <h2>Birinchi ulanish</h2>
      <p class="muted">
        Ilova backend bilan ulanishi kerak. Lokal sinov uchun <strong>Local</strong>, public server bo'lsa <strong>Public</strong> ni tanlang yoki API manzilini qo'lda kiriting.
      </p>
      ${presetButtons()}
      <div class="row-actions">
        <button onclick="editApiUrl()">Qo'lda kiritish</button>
        <button onclick="resetAppState()">Reset</button>
        <button onclick="closeSetupWizard()">Yopish</button>
      </div>
    </section>
  `;
}

async function api(path, options = {}) {
  const payload = decodeTokenPayload(state.token);
  if (state.token && payload?.exp && payload.exp <= Date.now()) {
    logout("Sessiya muddati tugadi. Qayta kiring.");
    throw new Error("Sessiya muddati tugadi. Qayta kiring.");
  }

  let response;
  try {
    response = await fetch(`${state.apiUrl}${path}`, {
      method: options.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(state.token ? { "X-Auth-Token": state.token } : {}),
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error("Backend bilan aloqa bo'lmadi. API manzilini tekshiring.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.token) {
      logout("Sessiya muddati tugadi. Qayta kiring.");
      throw new Error("Sessiya muddati tugadi. Qayta kiring.");
    }
    throw new Error(data.error || "Server xatosi");
  }
  return data;
}

async function pollServerHealth() {
  try {
    const response = await fetch(`${state.apiUrl}/api/health`);
    const data = await response.json();
    state.serverOnline = response.ok;
    state.serverStorage = data.storage || "unknown";
    state.lastHealthAt = new Date().toLocaleTimeString("uz-UZ", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    state.serverOnline = false;
    state.serverStorage = "offline";
  }
}

async function reloadData() {
  if (!state.currentUser || !state.token) {
    await pollServerHealth();
    state.booting = false;
    render();
    return;
  }

  state.loading = true;
  render();

  try {
    state.lastError = "";
    await pollServerHealth();
    const tasks = [
      api("/api/products"),
      api("/api/orders"),
      api("/api/notifications"),
    ];

    if (state.currentUser.role === "admin") {
      tasks.push(api("/api/stores"));
      tasks.push(api("/api/couriers"));
      tasks.push(api("/api/dashboard"));
    } else if (state.currentUser.role === "store") {
      tasks.push(Promise.resolve({ stores: [] }));
      tasks.push(Promise.resolve({ couriers: [] }));
      tasks.push(Promise.resolve({ stats: null }));
    } else {
      tasks.push(Promise.resolve({ stores: [] }));
      tasks.push(Promise.resolve({ couriers: [] }));
      tasks.push(Promise.resolve({ stats: null }));
    }

    const [products, orders, notifications, stores, couriers, dashboard] = await Promise.all(tasks);

    state.products = products.products || [];
    state.orders = orders.orders || [];
    state.notifications = notifications.notifications || [];
    state.stores = stores.stores || [];
    state.couriers = couriers.couriers || [];
    state.dashboard = dashboard.stats ? dashboard : null;

    if (state.currentUser.role === "store") {
      const freshStore = await api("/api/auth/login", {
        method: "POST",
        body: {
          role: "store",
          login: state.currentUser.phone,
          password: state.currentUser._shadowPassword || state.currentUser.phone,
        },
      }).catch(() => null);

      if (freshStore?.user) {
        state.currentUser = {
          ...freshStore.user,
          _shadowPassword: state.currentUser._shadowPassword,
        };
      }
    }
  } catch (error) {
    state.lastError = error.message;
    toast(error.message);
  } finally {
    state.loading = false;
    state.booting = false;
    persistSession();
    render();
  }
}

function currentEntity() {
  if (!state.currentUser) return null;
  if (state.currentUser.role === "admin") return state.currentUser;
  if (state.currentUser.role === "store") return state.currentUser;
  return state.currentUser;
}

async function login(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  const role = String(form.get("role"));
  const loginValue = String(form.get("login")).trim();
  const password = String(form.get("password")).trim();
  const newPassword = String(form.get("newPassword") || "").trim();

  if (!loginValue || !password) return toast("Login va parol kiriting");

  try {
    state.loading = true;
    state.lastError = "";
    render();
    let result;
    try {
      result = await api("/api/auth/login", {
        method: "POST",
        body: {
          role,
          login: loginValue,
          password,
        },
      });
    } catch (error) {
      const needsSetup = role === "store" && newPassword.length >= 5 && String(error.message).includes("Parol hali yaratilmagan");
      if (!needsSetup) throw error;

      await api("/api/stores/setup-password", {
        method: "POST",
        body: {
          phone: loginValue,
          newPassword,
        },
      });

      result = await api("/api/auth/login", {
        method: "POST",
        body: {
          role,
          login: loginValue,
          password: newPassword,
        },
      });
    }

    state.token = result.token;
    state.currentUser = {
      ...result.user,
      _shadowPassword: role === "store" && newPassword.length >= 5 ? newPassword : password,
    };
    clearAuthDraft();
    applySessionMetadata();
    persistSession();
    await reloadData();
  } catch (error) {
    state.loading = false;
    state.lastError = error.message;
    render();
    toast(error.message);
  }
}

async function requestReset() {
  const phone = prompt("Telefon raqamni kiriting. Masalan: +998901112233");
  if (!phone) return;

  try {
    await api("/api/password-reset/request", {
      method: "POST",
      body: { phone: phone.trim() },
    });
    toast("So'rov adminga yuborildi");
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function logout(message = "") {
  clearLogoutTimer();
  state.currentUser = null;
  state.token = "";
  state.orders = [];
  state.products = [];
  state.stores = [];
  state.couriers = [];
  state.notifications = [];
  state.dashboard = null;
  state.sessionExpiresAt = "";
  if (message) state.lastError = message;
  persistSession();
  render();
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), 2800);
}

function editApiUrl() {
  const next = prompt("Backend API manzili", state.apiUrl);
  if (!next) return;
  saveApiUrl(next);
  toast("API manzil saqlandi");
  state.booting = true;
  reloadData();
}

function useApiPreset(id) {
  const preset = apiPresets().find((item) => item.id === id);
  if (!preset) return;
  saveApiUrl(preset.url);
  view.showSetupWizard = false;
  toast(`${preset.label} API tanlandi`);
  state.booting = true;
  reloadData();
}

function closeSetupWizard() {
  view.showSetupWizard = false;
  render();
}

function serverBadge() {
  const online = state.serverOnline;
  return `
    <div class="server-badge ${online ? "online" : "offline"}" title="Oxirgi tekshiruv: ${state.lastHealthAt || "yo'q"}">
      <span class="dot"></span>
      <strong>${online ? "Online" : "Offline"}</strong>
      <small>${state.serverStorage}</small>
    </div>
  `;
}

function deployHint() {
  return `
    <section class="panel">
      <h2>Internetda ishlatish</h2>
      <p class="muted">
        Hozir backend lokal kompyuterda ishlayapti. Kompyuter IP manzilisiz hamma joyda ishlashi uchun keyingi bosqichda
        backendni VPS yoki cloud serverga deploy qilamiz, keyin domen ulaymiz. Masalan: <strong>https://api.sizningdomeningiz.uz</strong>
      </p>
    </section>
  `;
}

function shell(title, body) {
  const user = currentEntity();
  return `
    <header class="topbar">
      <div>
        <strong>B2B Zakaz</strong>
        <span>${title}</span>
      </div>
      <div class="top-actions">
        ${serverBadge()}
        <span>${state.apiUrl}</span>
        <button class="icon-btn" title="API" onclick="editApiUrl()">API</button>
        <span>${user?.name || user?.owner || "Foydalanuvchi"}</span>
        <button class="icon-btn" title="Chiqish" onclick="logout()">X</button>
      </div>
    </header>
    ${body}
  `;
}

function statCards() {
  const stats = state.dashboard?.stats || {
    activeStores: state.stores.filter((s) => s.active).length,
    totalStores: state.stores.length,
    products: state.products.length,
    pendingOrders: state.orders.filter((o) => !["delivered", "canceled"].includes(o.status)).length,
    totalRevenue: state.orders.reduce((sum, order) => sum + order.total, 0),
  };

  return `
    <section class="stats">
      <div class="stat"><span>Magazinlar</span><strong>${stats.activeStores}/${stats.totalStores}</strong></div>
      <div class="stat"><span>Mahsulotlar</span><strong>${stats.products}</strong></div>
      <div class="stat"><span>Aktiv zakazlar</span><strong>${stats.pendingOrders}</strong></div>
      <div class="stat"><span>Umumiy savdo</span><strong>${money(stats.totalRevenue)}</strong></div>
    </section>
  `;
}

function authScreen() {
  return `
    <main class="auth">
      <section class="auth-panel">
        <div class="brand">
          <span class="brand-mark">BZ</span>
          <div>
            <h1>B2B Zakaz Platforma</h1>
            <p>Endi ma'lumotlar server orqali ishlaydi.</p>
          </div>
        </div>

        <div class="role-tabs">
          ${["store", "admin", "courier"].map((role) => `
            <button class="${view.authRole === role ? "active" : ""}" onclick="setAuthRole('${role}')">
              ${role === "store" ? "Magazin" : role === "admin" ? "Admin" : "Dostavchik"}
            </button>
          `).join("")}
        </div>

        <form onsubmit="login(event)" class="form">
          <input type="hidden" name="role" value="${view.authRole}" />
          <label>
            ${view.authRole === "store" ? "Telefon login" : "Login"}
            <input name="login" required value="${view.authLogin}" oninput="setAuthField('authLogin', this.value)" placeholder="${view.authRole === "store" ? "+998901112233" : view.authRole === "admin" ? "admin" : "ali"}" />
          </label>
          <label>
            Parol
            <input name="password" type="password" value="${view.authPassword}" oninput="setAuthField('authPassword', this.value)" placeholder="Parol" />
          </label>
          ${view.authRole === "store" ? `
            <label>
              Birinchi kirish yoki resetdan keyin yangi parol
              <input name="newPassword" type="password" value="${view.authNewPassword}" oninput="setAuthField('authNewPassword', this.value)" placeholder="Kamida 5 belgi" />
            </label>
          ` : ""}
          <button class="primary" type="submit" ${state.loading ? "disabled" : ""}>${state.loading ? "Kutilmoqda..." : "Kirish"}</button>
        </form>

        ${state.lastError ? `<div class="error-box">${state.lastError}</div>` : ""}
        ${setupWizard()}
        <button class="link" onclick="requestReset()">Parolni tiklash uchun admin ruxsati so'rash</button>
        <button class="link" onclick="editApiUrl()">API manzilini sozlash</button>
        <button class="link" onclick="resetAppState()">Appni reset qilish</button>
        ${!view.showSetupWizard ? presetButtons() : ""}
        <div class="demo">
          <strong>Status:</strong> ${state.serverOnline ? "Online" : "Offline"} / ${state.serverStorage}<br />
          <strong>Backend:</strong> ${state.apiUrl}<br />
          <strong>Lokal preset:</strong> ${normalizeUrl(runtimeConfig.localApiUrl) || "yo'q"}<br />
          ${state.sessionExpiresAt ? `<strong>Sessiya:</strong> ${state.sessionExpiresAt}<br />` : ""}
          <strong>Demo:</strong> admin/admin123, ali/ali123, magazin +998901112233 / store123
        </div>
      </section>
      <section class="auth-aside">
        <h2>Telefon uchun eslatma</h2>
        <p>Agar Android telefonda ishlatsangiz, API manzilini kompyuteringizning Wi-Fi IP manziliga almashtiring. Masalan: http://192.168.1.10:4300</p>
        <p>Hamma joyda IPsiz ishlashi uchun keyin backendni public serverga ko'chiramiz.</p>
      </section>
    </main>
  `;
}

function adminScreen() {
  const tabs = [
    ["dashboard", "Boshqaruv"],
    ["stores", "Magazinlar"],
    ["products", "Mahsulotlar"],
    ["orders", "Zakazlar"],
    ["couriers", "Dostavchik"],
    ["audit", "Audit"],
  ];

  return shell("Admin panel", `
    <main class="layout">
      <nav class="side">
        ${tabs.map(([id, label]) => `<button class="${view.adminTab === id ? "active" : ""}" onclick="view.adminTab='${id}'; render()">${label}</button>`).join("")}
      </nav>
      <section class="content">
        ${view.adminTab === "dashboard" ? adminDashboard() : ""}
        ${view.adminTab === "stores" ? adminStores() : ""}
        ${view.adminTab === "products" ? adminProducts() : ""}
        ${view.adminTab === "orders" ? ordersTable(true) : ""}
        ${view.adminTab === "couriers" ? adminCouriers() : ""}
        ${view.adminTab === "audit" ? adminAudit() : ""}
      </section>
    </main>
  `);
}

function adminDashboard() {
  const resetRequests = state.dashboard?.resetRequests || state.stores.filter((s) => s.resetRequested);
  return `
    ${statCards()}
    ${deployHint()}
    <section class="panel">
      <div class="panel-head">
        <h2>Hamma magazinlarga bildirishnoma</h2>
      </div>
      <form class="inline-form" onsubmit="addNotification(event)">
        <input name="title" required placeholder="Sarlavha" value="Bugun zakaz bering" />
        <input name="body" required placeholder="Xabar matni" value="Kerakli tovarlarni belgilang, dostavka tayyor." />
        <button class="primary">Yuborish</button>
      </form>
    </section>
    <section class="grid two">
      <div class="panel">
        <h2>Oxirgi bildirishnomalar</h2>
        ${state.notifications.slice(0, 5).map((n) => `<div class="list-row"><strong>${n.title}</strong><span>${n.body}</span></div>`).join("")}
      </div>
      <div class="panel">
        <h2>Parol tiklash so'rovlari</h2>
        ${resetRequests.map((s) => `
          <div class="list-row actions">
            <div><strong>${s.name}</strong><span>${s.phone}</span></div>
            <button onclick="approveReset('${s.id}')">Ruxsat</button>
          </div>
        `).join("") || `<p class="muted">So'rov yo'q.</p>`}
      </div>
    </section>
    <section class="panel">
      <h2>Oxirgi faoliyat</h2>
      ${(state.dashboard?.latestAuditLogs || []).map((log) => `
        <div class="list-row">
          <strong>${log.action}</strong>
          <span>${log.actorName} · ${new Date(log.timestamp).toLocaleString("uz-UZ")}</span>
        </div>
      `).join("") || `<p class="muted">Hali audit log yo'q.</p>`}
    </section>
  `;
}

async function addNotification(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/notifications", {
      method: "POST",
      body: {
        title: form.get("title"),
        body: form.get("body"),
      },
    });
    event.target.reset();
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

async function approveReset(id) {
  try {
    await api("/api/password-reset/approve", {
      method: "POST",
      body: { storeId: id, newPassword: "store123" },
    });
    toast("Parol store123 ga qaytdi");
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function adminStores() {
  return `
    <section class="panel">
      <div class="panel-head">
        <h2>Magazin qo'shish</h2>
      </div>
      <form class="inline-form" onsubmit="addStore(event)">
        <input name="name" required placeholder="Magazin nomi" />
        <input name="owner" required placeholder="Egasi" />
        <input name="phone" required placeholder="+998..." />
        <input name="location" placeholder="Lokatsiya/manzil" />
        <input name="password" placeholder="Boshlang'ich parol (ixtiyoriy)" />
        <select name="firstLogin">
          <option value="false">Tayyor parol beriladi</option>
          <option value="true">Magazin o'zi qo'yadi</option>
        </select>
        <button class="primary">Qo'shish</button>
      </form>
      ${view.lastCreatedStoreCredentials ? `
        <div class="demo">
          <strong>Yangi login:</strong> ${view.lastCreatedStoreCredentials.login}<br />
          ${
            view.lastCreatedStoreCredentials.firstLogin
              ? `<strong>Parol:</strong> admin ruxsatidan keyin magazin o'zi yaratadi`
              : `<strong>Parol:</strong> ${view.lastCreatedStoreCredentials.password}`
          }
        </div>
      ` : ""}
    </section>
    <section class="panel">
      <h2>Magazinlar</h2>
      <div class="table">
        ${state.stores.map((s) => `
          <div class="tr">
            <div><strong>${s.name}</strong><span>${s.owner} · ${s.location || "lokatsiya yo'q"}</span></div>
            <div>${s.phone}</div>
            <div>${s.active ? "Faol" : "Bloklangan"}</div>
            <div class="row-actions">
              <button onclick="toggleStore('${s.id}', ${!s.active})">${s.active ? "Blok" : "Aktiv"}</button>
            </div>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

async function addStore(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const result = await api("/api/stores", {
      method: "POST",
      body: {
        name: form.get("name"),
        owner: form.get("owner"),
        phone: form.get("phone"),
        location: form.get("location"),
        password: form.get("password"),
        firstLogin: form.get("firstLogin") === "true",
      },
    });
    view.lastCreatedStoreCredentials = result.credentials || null;
    event.target.reset();
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function adminAudit() {
  const logs = state.dashboard?.latestAuditLogs || [];
  return `
    <section class="panel">
      <h2>Audit log</h2>
      ${logs.map((log) => `
        <div class="list-row">
          <strong>${log.action}</strong>
          <span>${log.actorName} · ${new Date(log.timestamp).toLocaleString("uz-UZ")}</span>
        </div>
      `).join("") || `<p class="muted">Hali audit log yo'q.</p>`}
    </section>
  `;
}

async function toggleStore(id, active) {
  try {
    await api(`/api/stores/${id}`, {
      method: "PATCH",
      body: { active },
    });
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function adminProducts() {
  const filtered = filteredProducts();
  return `
    <section class="panel">
      <div class="panel-head">
        <h2>Mahsulot qo'shish</h2>
      </div>
      <form class="inline-form" onsubmit="addProduct(event)">
        <input name="name" required placeholder="Mahsulot nomi" />
        <select name="category">${categories.map((c) => `<option>${c}</option>`).join("")}</select>
        <input name="price" required type="number" placeholder="Narx" />
        <input name="stock" required type="number" placeholder="Qoldiq" value="100" />
        <button class="primary">Qo'shish</button>
      </form>
    </section>
    ${catalogFilters()}
    <section class="panel">
      <h2>Mahsulotlar (${filtered.length})</h2>
      <div class="product-admin-list">
        ${filtered.map((p) => productAdminRow(p)).join("")}
      </div>
    </section>
  `;
}

function productAdminRow(product) {
  return `
    <div class="product-row">
      <div>
        <strong>${product.name}</strong>
        <span>${product.category} · reyting ${product.rating} · hafta ${product.weeklySold} dona</span>
      </div>
      <div>${money(product.price)}</div>
      <div>Qoldiq: ${product.stock}</div>
      <div class="row-actions">
        <button onclick="editProduct('${product.id}')">O'zgartirish</button>
        <button onclick="deleteProduct('${product.id}')">O'chirish</button>
      </div>
    </div>
  `;
}

async function addProduct(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/products", {
      method: "POST",
      body: {
        name: form.get("name"),
        category: form.get("category"),
        price: Number(form.get("price")),
        stock: Number(form.get("stock")),
      },
    });
    event.target.reset();
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

async function editProduct(id) {
  const product = state.products.find((p) => p.id === id);
  const price = prompt("Yangi narx", product.price);
  if (!price) return;
  const stock = prompt("Yangi qoldiq", product.stock);
  if (!stock) return;
  try {
    await api(`/api/products/${id}`, {
      method: "PATCH",
      body: {
        price: Number(price),
        stock: Number(stock),
      },
    });
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

async function deleteProduct(id) {
  if (!confirm("Mahsulot o'chirilsinmi?")) return;
  try {
    await api(`/api/products/${id}`, { method: "DELETE" });
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function adminCouriers() {
  return `
    <section class="panel">
      <h2>Dostavchik qo'shish</h2>
      <form class="inline-form" onsubmit="addCourier(event)">
        <input name="name" required placeholder="Ism" />
        <input name="login" required placeholder="Login" />
        <input name="password" required placeholder="Parol" />
        <input name="phone" placeholder="Telefon" />
        <button class="primary">Qo'shish</button>
      </form>
    </section>
    <section class="panel">
      <h2>Dostavchiklar</h2>
      ${state.couriers.map((c) => `
        <div class="list-row actions">
          <div><strong>${c.name}</strong><span>${c.login} · ${c.phone}</span></div>
          <button onclick="toggleCourier('${c.id}', ${!c.active})">${c.active ? "Blok" : "Aktiv"}</button>
        </div>
      `).join("")}
    </section>
  `;
}

async function addCourier(event) {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    await api("/api/couriers", {
      method: "POST",
      body: {
        name: form.get("name"),
        login: form.get("login"),
        password: form.get("password"),
        phone: form.get("phone"),
      },
    });
    event.target.reset();
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

async function toggleCourier(id, active) {
  try {
    await api(`/api/couriers/${id}`, {
      method: "PATCH",
      body: { active },
    });
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function catalogFilters() {
  return `
    <section class="filters">
      <input value="${view.query}" placeholder="Mahsulot qidirish..." oninput="view.query=this.value; render()" />
      <select onchange="view.category=this.value; render()">
        <option value="all">Hamma kategoriya</option>
        ${categories.map((c) => `<option value="${c}" ${view.category === c ? "selected" : ""}>${c}</option>`).join("")}
      </select>
    </section>
  `;
}

function filteredProducts() {
  const q = view.query.trim().toLowerCase();
  return state.products.filter((p) => {
    const matchesQuery = !q || p.name.toLowerCase().includes(q);
    const matchesCategory = view.category === "all" || p.category === view.category;
    return matchesQuery && matchesCategory;
  });
}

function storeScreen() {
  const store = currentEntity();
  const tabs = [
    ["catalog", "Katalog"],
    ["orders", "Zakazlarim"],
    ["bonus", "Bonus"],
    ["location", "Lokatsiya"],
  ];

  return shell("Magazin panel", `
    <main class="layout">
      <nav class="side">
        ${tabs.map(([id, label]) => `<button class="${view.storeTab === id ? "active" : ""}" onclick="view.storeTab='${id}'; render()">${label}</button>`).join("")}
      </nav>
      <section class="content">
        <section class="store-hero">
          <div><h1>${store.name}</h1><p>${store.owner} · ${store.phone}</p></div>
          <div class="hero-score"><span>Skidka</span><strong>${store.discount}%</strong></div>
          <div class="hero-score"><span>Ball</span><strong>${store.points}</strong></div>
        </section>
        ${deployHint()}
        ${view.storeTab === "catalog" ? storeCatalog() : ""}
        ${view.storeTab === "orders" ? ordersTable(false) : ""}
        ${view.storeTab === "bonus" ? storeBonus() : ""}
        ${view.storeTab === "location" ? storeLocation() : ""}
      </section>
    </main>
  `);
}

function storeCatalog() {
  const products = filteredProducts();
  const cartCount = Object.values(view.cart).reduce((sum, qty) => sum + qty, 0);
  return `
    <section class="panel">
      <h2>Bildirishnomalar</h2>
      ${state.notifications.slice(0, 3).map((n) => `<div class="notice"><strong>${n.title}</strong><span>${n.body}</span></div>`).join("")}
    </section>
    ${catalogFilters()}
    <section class="catalog">
      ${products.map((p) => productCard(p)).join("")}
    </section>
    <div class="cartbar">
      <span>Savatda ${cartCount} dona</span>
      <button class="primary" onclick="placeOrder()" ${cartCount ? "" : "disabled"}>Zakaz berish</button>
    </div>
  `;
}

function productCard(product) {
  const qty = view.cart[product.id] || 0;
  const hot = product.weeklySold >= 100;
  return `
    <article class="product-card">
      <div class="product-icon">${product.category.slice(0, 2).toUpperCase()}</div>
      <div class="product-meta">
        <span>${product.category}</span>
        <strong>${product.name}</strong>
        <small>Reyting ${product.rating} · Haftada ${product.weeklySold}${hot ? " · 100+ bonus" : ""}</small>
      </div>
      <div class="price">${money(product.price)}</div>
      <div class="stepper">
        <button onclick="setQty('${product.id}', -1)">-</button>
        <span>${qty}</span>
        <button onclick="setQty('${product.id}', 1)">+</button>
      </div>
    </article>
  `;
}

function setQty(productId, delta) {
  view.cart[productId] = Math.max(0, (view.cart[productId] || 0) + delta);
  if (view.cart[productId] === 0) delete view.cart[productId];
  render();
}

async function placeOrder() {
  const items = Object.entries(view.cart)
    .map(([productId, qty]) => ({ productId, qty }))
    .filter((item) => item.qty > 0);

  if (!items.length) return;

  try {
    await api("/api/orders", {
      method: "POST",
      body: { items },
    });
    view.cart = {};
    view.storeTab = "orders";
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function storeBonus() {
  const store = currentEntity();
  const myOrders = state.orders.filter((o) => o.storeId === store.id);
  const totalQty = myOrders.flatMap((o) => o.items).reduce((sum, item) => sum + item.qty, 0);
  return `
    <section class="grid two">
      <div class="panel bonus-card">
        <span>Ball</span>
        <strong>${store.points}</strong>
        <p>Har 100 000 so'm zakaz uchun 1 ball qo'shiladi.</p>
      </div>
      <div class="panel bonus-card">
        <span>Skidka</span>
        <strong>${store.discount}%</strong>
        <p>100+ dona zakaz qilgan magazinlarga yuqori skidka ochiladi.</p>
      </div>
    </section>
    <section class="panel">
      <h2>Zakazga qiziqtirish</h2>
      <div class="progress">
        <span>100 dona target</span>
        <strong>${Math.min(totalQty, 100)}/100</strong>
        <div><i style="width:${Math.min(totalQty, 100)}%"></i></div>
      </div>
    </section>
  `;
}

function storeLocation() {
  const store = currentEntity();
  return `
    <section class="panel">
      <h2>Magazin lokatsiyasi</h2>
      <form class="form narrow" onsubmit="updateLocation(event)">
        <label>
          Manzil yoki xarita linki
          <input name="location" value="${store.location || ""}" placeholder="Masalan: Toshkent, Yunusobod..." />
        </label>
        <button class="primary">Saqlash</button>
      </form>
    </section>
  `;
}

async function updateLocation(event) {
  event.preventDefault();
  const location = new FormData(event.target).get("location");
  try {
    await api(`/api/stores/${state.currentUser.id}`, {
      method: "PATCH",
      body: { location },
    });
    state.currentUser.location = location;
    persistSession();
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function ordersTable(isAdmin) {
  return `
    <section class="panel">
      <h2>${isAdmin ? "Barcha zakazlar" : "Zakazlar"}</h2>
      <div class="table">
        ${state.orders.map((o) => `
          <div class="order-card">
            <div class="order-head">
              <div><strong>${o.storeName}</strong><span>${o.date} · ${o.location || "lokatsiya yo'q"}</span></div>
              <span class="badge">${statusLabels[o.status]}</span>
            </div>
            <div class="order-items">${o.items.map((i) => `${i.name} x${i.qty}`).join(", ")}</div>
            <div class="order-foot">
              <strong>${money(o.total)}</strong>
              ${isAdmin || state.currentUser?.role === "courier" ? statusButtons(o) : ""}
            </div>
          </div>
        `).join("") || `<p class="muted">Hali zakaz yo'q.</p>`}
      </div>
    </section>
  `;
}

function statusButtons(order) {
  const statuses = Object.entries(statusLabels);
  return `
    <select onchange="changeOrderStatus('${order.id}', this.value)">
      ${statuses.map(([id, label]) => `<option value="${id}" ${order.status === id ? "selected" : ""}>${label}</option>`).join("")}
    </select>
  `;
}

async function changeOrderStatus(id, status) {
  try {
    await api(`/api/orders/${id}/status`, {
      method: "PATCH",
      body: { status },
    });
    await reloadData();
  } catch (error) {
    toast(error.message);
  }
}

function courierScreen() {
  const courier = currentEntity();
  return shell("Dostavchik panel", `
    <main class="content single">
      <section class="store-hero">
        <div><h1>${courier.name}</h1><p>${courier.phone || courier.login}</p></div>
        <div class="hero-score"><span>Aktiv</span><strong>${state.orders.filter((o) => o.status !== "delivered").length}</strong></div>
      </section>
      ${deployHint()}
      ${ordersTable(false)}
    </main>
  `);
}

function loadingScreen() {
  return `
    <main class="auth">
      <section class="auth-panel">
        <div class="brand">
          <span class="brand-mark">BZ</span>
          <div>
            <h1>Yuklanmoqda...</h1>
            <p>Server bilan bog'lanmoqda: ${state.apiUrl}</p>
          </div>
        </div>
        ${state.lastError ? `<div class="error-box">${state.lastError}</div>` : ""}
        <button class="link" onclick="editApiUrl()">API manzilini o'zgartirish</button>
      </section>
      <section class="auth-aside"></section>
    </main>
  `;
}

function render() {
  if (state.booting) {
    app().innerHTML = loadingScreen();
    return;
  }

  if (!state.currentUser) {
    app().innerHTML = authScreen();
    return;
  }

  if (state.currentUser.role === "admin") app().innerHTML = adminScreen();
  if (state.currentUser.role === "store") app().innerHTML = storeScreen();
  if (state.currentUser.role === "courier") app().innerHTML = courierScreen();
}

window.login = login;
window.logout = logout;
window.requestReset = requestReset;
window.editApiUrl = editApiUrl;
window.useApiPreset = useApiPreset;
window.closeSetupWizard = closeSetupWizard;
window.resetAppState = resetAppState;
window.addNotification = addNotification;
window.approveReset = approveReset;
window.addStore = addStore;
window.toggleStore = toggleStore;
window.addProduct = addProduct;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.addCourier = addCourier;
window.toggleCourier = toggleCourier;
window.setQty = setQty;
window.placeOrder = placeOrder;
window.updateLocation = updateLocation;
window.changeOrderStatus = changeOrderStatus;
window.view = view;
window.render = render;
window.setAuthRole = setAuthRole;
window.setAuthField = setAuthField;

render();
applySessionMetadata();
reloadData();
setInterval(() => {
  pollServerHealth().then(render).catch(() => {});
}, 15000);
