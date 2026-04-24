function getAllowedOrigin(req) {
  const configured = String(process.env.CORS_ORIGIN || "*").trim();
  if (!configured || configured === "*") return "*";

  const requestOrigin = req.headers.origin;
  if (!requestOrigin) return configured.split(",")[0].trim();

  const allowedOrigins = configured
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return allowedOrigins.includes(requestOrigin) ? requestOrigin : allowedOrigins[0];
}

function normalizeArgs(arg1, arg2, arg3, arg4) {
  if (typeof arg4 === "undefined") {
    return {
      req: null,
      res: arg1,
      status: arg2,
      data: arg3,
    };
  }

  return {
    req: arg1,
    res: arg2,
    status: arg3,
    data: arg4,
  };
}

function send(arg1, arg2, arg3, arg4) {
  const { req, res, status, data } = normalizeArgs(arg1, arg2, arg3, arg4);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": req ? getAllowedOrigin(req) : "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Auth-Token",
  });
  res.end(JSON.stringify(data));
}

function notFound(arg1, arg2) {
  if (typeof arg2 === "undefined") {
    send(arg1, 404, { error: "Not found" });
    return;
  }

  send(arg1, arg2, 404, { error: "Not found" });
}

function badRequest(arg1, arg2, arg3) {
  if (typeof arg3 === "undefined") {
    send(arg1, 400, { error: arg2 });
    return;
  }

  send(arg1, arg2, 400, { error: arg3 });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function parseUrl(url) {
  const [pathname, queryString] = url.split("?");
  const search = new URLSearchParams(queryString || "");
  return { pathname, search };
}

module.exports = {
  send,
  notFound,
  badRequest,
  parseBody,
  parseUrl,
};
