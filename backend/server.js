const http = require("http");

const { loadEnv } = require("./lib/env");
const { startEmbeddedPostgres } = require("./lib/embeddedPostgres");
const { send, notFound, badRequest, parseBody, parseUrl } = require("./lib/http");
const { tokenForUser, publicUser, getAuthUser, requireRole } = require("./lib/auth");
const { today, uid } = require("./lib/utils");
const { JsonRepository } = require("./repositories/jsonRepository");
const { PGliteRepository } = require("./repositories/pgliteRepository");
const { PostgresRepository } = require("./repositories/postgresRepository");

loadEnv();

const HOST = process.env.API_HOST || "0.0.0.0";
const PORT = process.env.API_PORT || 4300;
const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || "";
const jsonRepository = new JsonRepository();
const pgliteRepository = process.env.PGLITE === "true"
  ? new PGliteRepository()
  : null;
let postgresRepository = null;
let embeddedInstance = null;

function ensureDbCollections(db) {
  db.auditLogs = Array.isArray(db.auditLogs) ? db.auditLogs : [];
  db.notifications = Array.isArray(db.notifications) ? db.notifications : [];
  db.orders = Array.isArray(db.orders) ? db.orders : [];
  db.products = Array.isArray(db.products) ? db.products : [];
  db.stores = Array.isArray(db.stores) ? db.stores : [];
  db.couriers = Array.isArray(db.couriers) ? db.couriers : [];
  db.users = Array.isArray(db.users) ? db.users : [];
}

function actorName(actor) {
  if (!actor) return "guest";
  return actor.name || actor.owner || actor.login || actor.phone || actor.id;
}

function logAudit(db, action, actor, details = {}) {
  ensureDbCollections(db);
  db.auditLogs.push({
    id: uid("audit"),
    action,
    actorRole: actor?.role || "guest",
    actorId: actor?.id || null,
    actorName: actorName(actor),
    details,
    timestamp: new Date().toISOString(),
  });

  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(-200);
  }
}

async function runWithRepository(work) {
  if (postgresRepository) {
    try {
      return await work(postgresRepository, "postgres");
    } catch (error) {
      console.warn("Postgres unavailable, falling back to JSON:", error.message);
    }
  }

  if (pgliteRepository) {
    try {
      return await work(pgliteRepository, "pglite");
    } catch (error) {
      console.warn("PGlite unavailable, falling back to JSON:", error.message);
    }
  }

  return work(jsonRepository, "json");
}

async function handleLogin(req, res, db) {
  const body = await parseBody(req);
  const role = String(body.role || "").trim();
  const login = String(body.login || "").trim();
  const password = String(body.password || "").trim();

  if (!role || !login || !password) {
    return badRequest(req, res, "role, login va password kerak");
  }

  let user = null;
  if (role === "admin") {
    user = db.users.find((u) => u.login === login && u.password === password && u.active);
  }
  if (role === "store") {
    user = db.stores.find((u) => u.phone === login && u.password === password && u.active);
    if (!user) {
      const pendingStore = db.stores.find((u) => u.phone === login && u.active && (u.firstLogin || u.resetApproved));
      if (pendingStore) {
        return send(req, res, 409, {
          error: "Parol hali yaratilmagan",
          code: "PASSWORD_SETUP_REQUIRED",
          storeId: pendingStore.id,
        });
      }
    }
  }
  if (role === "courier") {
    user = db.couriers.find((u) => u.login === login && u.password === password && u.active);
  }

  if (!user) {
    return send(req, res, 401, { error: "Login yoki parol xato" });
  }

  logAudit(db, "auth.login", { ...user, role }, {
    login,
  });

  send(req, res, 200, {
    token: tokenForUser({ role, id: user.id }),
    tokenTtlHours: Number(process.env.TOKEN_TTL_HOURS || 24 * 14),
    user: publicUser({ ...user, role }),
  });
}

async function handleCreateStore(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const body = await parseBody(req);
  if (!body.name || !body.owner || !body.phone) {
    return badRequest(req, res, "name, owner, phone kerak");
  }

  const firstLogin = Boolean(body.firstLogin);
  const initialPassword = String(body.password || "").trim();

  const store = {
    id: uid("store"),
    name: body.name,
    owner: body.owner,
    phone: body.phone,
    password: firstLogin ? "" : (initialPassword || "store123"),
    active: true,
    firstLogin,
    resetRequested: false,
    resetApproved: false,
    location: body.location || "",
    points: 0,
    discount: 0,
    role: "store",
  };

  db.stores.push(store);
  logAudit(db, "store.create", authUser, {
    storeId: store.id,
    storeName: store.name,
    firstLogin: store.firstLogin,
  });
  send(req, res, 201, {
    store: publicUser(store),
    credentials: {
      login: store.phone,
      password: store.firstLogin ? null : store.password,
      firstLogin: store.firstLogin,
    },
  });
}

async function handlePatchStore(req, res, db, authUser, id) {
  if (!requireRole(res, authUser, ["admin", "store"], send)) return;
  const store = db.stores.find((s) => s.id === id);
  if (!store) return notFound(req, res);
  if (authUser.role === "store" && authUser.id !== id) {
    return send(req, res, 403, { error: "Forbidden" });
  }
  const body = await parseBody(req);

  if (authUser.role === "store") {
    store.location = body.location ?? store.location;
    logAudit(db, "store.location.update", authUser, {
      storeId: store.id,
      location: store.location,
    });
  } else {
    Object.assign(store, {
      name: body.name ?? store.name,
      owner: body.owner ?? store.owner,
      phone: body.phone ?? store.phone,
      location: body.location ?? store.location,
      active: body.active ?? store.active,
      discount: body.discount ?? store.discount,
      points: body.points ?? store.points,
    });
    logAudit(db, "store.update", authUser, {
      storeId: store.id,
      storeName: store.name,
      active: store.active,
    });
  }

  send(req, res, 200, { store: publicUser({ ...store, role: "store" }) });
}

async function handleCreateCourier(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const body = await parseBody(req);
  if (!body.name || !body.login || !body.password) {
    return badRequest(req, res, "name, login, password kerak");
  }

  const courier = {
    id: uid("courier"),
    name: body.name,
    login: body.login,
    password: body.password,
    phone: body.phone || "",
    active: true,
  };

  db.couriers.push(courier);
  logAudit(db, "courier.create", authUser, {
    courierId: courier.id,
    courierName: courier.name,
  });
  send(req, res, 201, { courier: publicUser({ ...courier, role: "courier" }) });
}

async function handlePatchCourier(req, res, db, authUser, id) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const courier = db.couriers.find((c) => c.id === id);
  if (!courier) return notFound(req, res);
  const body = await parseBody(req);
  Object.assign(courier, {
    name: body.name ?? courier.name,
    login: body.login ?? courier.login,
    phone: body.phone ?? courier.phone,
    active: body.active ?? courier.active,
  });
  logAudit(db, "courier.update", authUser, {
    courierId: courier.id,
    courierName: courier.name,
    active: courier.active,
  });
  send(req, res, 200, { courier: publicUser({ ...courier, role: "courier" }) });
}

async function handleCreateProduct(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const body = await parseBody(req);
  if (!body.name || !body.category || typeof body.price !== "number") {
    return badRequest(req, res, "name, category, price kerak");
  }

  const product = {
    id: uid("product"),
    name: body.name,
    category: body.category,
    price: body.price,
    rating: body.rating ?? 4.5,
    weeklySold: body.weeklySold ?? 0,
    bonus: body.bonus ?? 0,
    stock: body.stock ?? 0,
    active: body.active ?? true,
  };

  db.products.push(product);
  logAudit(db, "product.create", authUser, {
    productId: product.id,
    productName: product.name,
  });
  send(req, res, 201, { product });
}

async function handlePatchProduct(req, res, db, authUser, id) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const product = db.products.find((p) => p.id === id);
  if (!product) return notFound(req, res);
  const body = await parseBody(req);

  Object.assign(product, {
    name: body.name ?? product.name,
    category: body.category ?? product.category,
    price: body.price ?? product.price,
    stock: body.stock ?? product.stock,
    rating: body.rating ?? product.rating,
    weeklySold: body.weeklySold ?? product.weeklySold,
    bonus: body.bonus ?? product.bonus,
    active: body.active ?? product.active,
  });

  logAudit(db, "product.update", authUser, {
    productId: product.id,
    productName: product.name,
    stock: product.stock,
    price: product.price,
  });

  send(req, res, 200, { product });
}

function handleDeleteProduct(req, res, db, authUser, id) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const deletedProduct = db.products.find((p) => p.id === id);
  const before = db.products.length;
  db.products = db.products.filter((p) => p.id !== id);
  if (db.products.length === before) return notFound(req, res);
  logAudit(db, "product.delete", authUser, {
    productId: id,
    productName: deletedProduct?.name || null,
  });
  send(req, res, 200, { success: true });
}

async function handleCreateOrder(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["store", "admin"], send)) return;
  const body = await parseBody(req);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return badRequest(req, res, "items kerak");

  const storeId = authUser.role === "store" ? authUser.id : body.storeId;
  const store = db.stores.find((s) => s.id === storeId);
  if (!store) return badRequest(req, res, "store topilmadi");

  const normalizedItems = [];
  let total = 0;

  for (const item of items) {
    const product = db.products.find((p) => p.id === item.productId);
    const qty = Number(item.qty);
    if (!product || !qty || qty < 1) continue;
    const subtotal = product.price * qty;
    normalizedItems.push({
      productId: product.id,
      name: product.name,
      qty,
      price: product.price,
      subtotal,
    });
    total += subtotal;
    product.stock = Math.max(0, product.stock - qty);
    product.weeklySold += qty;
  }

  if (!normalizedItems.length) return badRequest(req, res, "valid items kerak");

  const order = {
    id: uid("order"),
    storeId: store.id,
    storeName: store.name,
    location: store.location,
    status: "new",
    date: today(),
    items: normalizedItems,
    total,
    courierId: db.couriers[0]?.id || null,
  };

  store.points += Math.floor(total / 100000);
  const totalQty = normalizedItems.reduce((sum, item) => sum + item.qty, 0);
  if (totalQty >= 100) store.discount = Math.max(store.discount, 7);

  db.orders.push(order);
  logAudit(db, "order.create", authUser, {
    orderId: order.id,
    storeId: order.storeId,
    total: order.total,
    items: normalizedItems.length,
  });
  send(req, res, 201, { order });
}

async function handleUpdateOrderStatus(req, res, db, authUser, id) {
  if (!requireRole(res, authUser, ["admin", "courier"], send)) return;
  const order = db.orders.find((o) => o.id === id);
  if (!order) return notFound(req, res);
  const body = await parseBody(req);
  if (!body.status) return badRequest(req, res, "status kerak");
  order.status = body.status;
  logAudit(db, "order.status.update", authUser, {
    orderId: order.id,
    status: order.status,
  });
  send(req, res, 200, { order });
}

async function handleCreateNotification(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const body = await parseBody(req);
  if (!body.title || !body.body) return badRequest(req, res, "title va body kerak");
  const notification = {
    id: uid("notification"),
    title: body.title,
    body: body.body,
    date: today(),
  };
  db.notifications.push(notification);
  logAudit(db, "notification.create", authUser, {
    notificationId: notification.id,
    title: notification.title,
  });
  send(req, res, 201, { notification });
}

async function handlePasswordResetRequest(req, res, db) {
  const body = await parseBody(req);
  const store = db.stores.find((s) => s.phone === body.phone);
  if (!store) return notFound(req, res);
  store.resetRequested = true;
  logAudit(db, "password.reset.request", { id: store.id, role: "store", phone: store.phone, owner: store.owner }, {
    storeId: store.id,
    phone: store.phone,
  });
  send(req, res, 200, { success: true, message: "So'rov adminga yuborildi" });
}

async function handlePasswordResetApprove(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const body = await parseBody(req);
  const store = db.stores.find((s) => s.id === body.storeId);
  if (!store) return notFound(req, res);
  store.password = "";
  store.firstLogin = true;
  store.resetRequested = false;
  store.resetApproved = true;
  logAudit(db, "password.reset.approve", authUser, {
    storeId: store.id,
    storeName: store.name,
  });
  send(req, res, 200, { success: true });
}

async function handleStoreSetupPassword(req, res, db) {
  const body = await parseBody(req);
  const phone = String(body.phone || "").trim();
  const newPassword = String(body.newPassword || "").trim();
  if (!phone || newPassword.length < 5) {
    return badRequest(req, res, "phone va kamida 5 belgili newPassword kerak");
  }

  const store = db.stores.find((s) => s.phone === phone && s.active);
  if (!store) return notFound(req, res);
  if (!store.firstLogin && !store.resetApproved) {
    return send(req, res, 409, { error: "Bu magazin uchun parol yaratish ochilmagan" });
  }

  store.password = newPassword;
  store.firstLogin = false;
  store.resetApproved = false;
  logAudit(db, "password.setup", { id: store.id, role: "store", phone: store.phone, owner: store.owner }, {
    storeId: store.id,
    storeName: store.name,
  });
  send(req, res, 200, { success: true, store: publicUser({ ...store, role: "store" }) });
}

function handleDashboard(req, res, db, authUser) {
  if (!requireRole(res, authUser, ["admin"], send)) return;
  const totalRevenue = db.orders.reduce((sum, order) => sum + order.total, 0);
  const activeStores = db.stores.filter((s) => s.active).length;
  const pendingOrders = db.orders.filter((o) => !["delivered", "canceled"].includes(o.status)).length;
  send(req, res, 200, {
    stats: {
      activeStores,
      totalStores: db.stores.length,
      products: db.products.length,
      pendingOrders,
      totalRevenue,
    },
    resetRequests: db.stores.filter((s) => s.resetRequested).map(publicUser),
    latestNotifications: db.notifications.slice(-5).reverse(),
    latestAuditLogs: db.auditLogs.slice(-10).reverse(),
  });
}

async function serverHandler(req, res) {
  if (req.method === "OPTIONS") {
    return send(res, 200, { ok: true });
  }

  const { pathname, search } = parseUrl(req.url);

  return runWithRepository((repository, storage) => repository.mutate(async (db) => {
    ensureDbCollections(db);
    const authUser = await getAuthUser(req, repository);

    if (req.method === "GET" && pathname === "/api/health") {
      send(req, res, 200, {
        status: "ok",
        storage,
        host: HOST,
        port: Number(PORT),
        publicBaseUrl: PUBLIC_BASE_URL || null,
        corsOrigin: process.env.CORS_ORIGIN || "*",
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === "POST" && pathname === "/api/auth/login") {
      return handleLogin(req, res, db).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "GET" && pathname === "/api/dashboard") {
      return handleDashboard(req, res, db, authUser);
    }

    if (req.method === "GET" && pathname === "/api/stores") {
      if (!requireRole(res, authUser, ["admin"], send)) return;
      return send(res, 200, { stores: db.stores.map((s) => publicUser({ ...s, role: "store" })) });
    }

    if (req.method === "POST" && pathname === "/api/stores") {
      return handleCreateStore(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "PATCH" && pathname.startsWith("/api/stores/")) {
      const id = pathname.split("/").pop();
      return handlePatchStore(req, res, db, authUser, id).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "GET" && pathname === "/api/products") {
      const category = search.get("category");
      const query = (search.get("q") || "").toLowerCase();
      const products = db.products.filter((product) => {
        const categoryOk = !category || product.category === category;
        const queryOk = !query || product.name.toLowerCase().includes(query);
        return categoryOk && queryOk;
      });
      return send(res, 200, { products });
    }

    if (req.method === "POST" && pathname === "/api/products") {
      return handleCreateProduct(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "PATCH" && pathname.startsWith("/api/products/")) {
      const id = pathname.split("/").pop();
      return handlePatchProduct(req, res, db, authUser, id).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "DELETE" && pathname.startsWith("/api/products/")) {
      const id = pathname.split("/").pop();
      return handleDeleteProduct(req, res, db, authUser, id);
    }

    if (req.method === "GET" && pathname === "/api/orders") {
      if (!requireRole(res, authUser, ["admin", "store", "courier"], send)) return;
      let orders = db.orders;
      if (authUser.role === "store") orders = orders.filter((o) => o.storeId === authUser.id);
      if (authUser.role === "courier") orders = orders.filter((o) => o.courierId === authUser.id);
      return send(res, 200, { orders: orders.slice().reverse() });
    }

    if (req.method === "POST" && pathname === "/api/orders") {
      return handleCreateOrder(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "PATCH" && pathname.match(/^\/api\/orders\/[^/]+\/status$/)) {
      const id = pathname.split("/")[3];
      return handleUpdateOrderStatus(req, res, db, authUser, id).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "GET" && pathname === "/api/notifications") {
      return send(res, 200, { notifications: db.notifications.slice().reverse() });
    }

    if (req.method === "GET" && pathname === "/api/couriers") {
      if (!requireRole(res, authUser, ["admin"], send)) return;
      return send(res, 200, { couriers: db.couriers.map((c) => publicUser({ ...c, role: "courier" })) });
    }

    if (req.method === "POST" && pathname === "/api/couriers") {
      return handleCreateCourier(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "PATCH" && pathname.startsWith("/api/couriers/")) {
      const id = pathname.split("/").pop();
      return handlePatchCourier(req, res, db, authUser, id).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "POST" && pathname === "/api/notifications") {
      return handleCreateNotification(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "POST" && pathname === "/api/password-reset/request") {
      return handlePasswordResetRequest(req, res, db).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "POST" && pathname === "/api/password-reset/approve") {
      return handlePasswordResetApprove(req, res, db, authUser).catch(() => badRequest(res, "JSON xato"));
    }

    if (req.method === "POST" && pathname === "/api/stores/setup-password") {
      return handleStoreSetupPassword(req, res, db).catch(() => badRequest(res, "JSON xato"));
    }

    return notFound(req, res);
  }));
}

async function bootstrap() {
  if (process.env.EMBEDDED_POSTGRES === "true") {
    embeddedInstance = await startEmbeddedPostgres();
  }

  if (process.env.DATABASE_URL) {
    postgresRepository = new PostgresRepository({ connectionString: process.env.DATABASE_URL });
  }

  const server = http.createServer(serverHandler);
  server.listen(PORT, HOST, () => {
    console.log(`B2B backend running on http://${HOST}:${PORT}`);
    if (PUBLIC_BASE_URL) {
      console.log(`Public base URL: ${PUBLIC_BASE_URL}`);
    }
  });

  const shutdown = async () => {
    try {
      if (postgresRepository) await postgresRepository.close();
    } catch {}
    try {
      if (pgliteRepository) await pgliteRepository.close();
    } catch {}
    try {
      if (embeddedInstance) await embeddedInstance.stop();
    } catch {}
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((error) => {
  console.error("Backend bootstrap failed:", error);
  process.exit(1);
});
