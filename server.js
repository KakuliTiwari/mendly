"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { URL } = require("node:url");
const nodemailer = require("nodemailer");

const ROOT = __dirname;
function loadLocalEnvironment() {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) return;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  });
}
loadLocalEnvironment();

const DATA_DIR = process.env.MENDLY_DATA_DIR
  ? path.resolve(process.env.MENDLY_DATA_DIR)
  : path.join(ROOT, "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const INBOX_FILE = path.join(DATA_DIR, "inbox.json");
const TECHNICIANS_FILE = path.join(DATA_DIR, "technicians.json");
const CONTACTS_FILE = path.join(DATA_DIR, "contacts.json");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";
const OWNER_EMAIL = (process.env.MENDLY_OWNER_EMAIL || "kakulitiwari@gmail.com").trim().toLowerCase();
const OWNER_DEMO_PASSWORD = process.env.MENDLY_OWNER_PASSWORD || "12345";
if ((process.env.NODE_ENV === "production" || process.env.RENDER === "true") &&
    (!process.env.MENDLY_OWNER_PASSWORD || process.env.MENDLY_OWNER_PASSWORD.length < 16)) {
  throw new Error("Set MENDLY_OWNER_PASSWORD to a unique value with at least 16 characters before production.");
}
const sessions = new Map();
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

fs.mkdirSync(DATA_DIR, { recursive: true });

function readList(file) {
  if (!fs.existsSync(file)) return [];
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeList(file, list) {
  const temporaryFile = file + ".tmp";
  fs.writeFileSync(temporaryFile, JSON.stringify(list, null, 2), "utf8");
  fs.renameSync(temporaryFile, file);
}

function makePasswordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function passwordMatches(password, user) {
  const candidate = Buffer.from(makePasswordHash(password, user.salt), "hex");
  const stored = Buffer.from(user.passwordHash, "hex");
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

function seedOwnerAccount() {
  const users = readList(USERS_FILE);
  if (users.some((user) => user.email === OWNER_EMAIL)) return;
  const salt = crypto.randomBytes(16).toString("hex");
  users.push({
    id: crypto.randomUUID(),
    name: "Mendly owner",
    email: OWNER_EMAIL,
    role: "owner",
    salt,
    passwordHash: makePasswordHash(OWNER_DEMO_PASSWORD, salt),
    createdAt: new Date().toISOString(),
  });
  writeList(USERS_FILE, users);
}

seedOwnerAccount();

function sendJson(response, status, payload, extraHeaders) {
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
    "x-content-type-options": "nosniff",
    ...(extraHeaders || {}),
  });
  response.end(JSON.stringify(payload));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function sessionUser(request) {
  const cookie = request.headers.cookie || "";
  const match = cookie.match(/(?:^|;\s*)mendly_session=([^;]+)/);
  if (!match) return null;
  const userId = sessions.get(match[1]);
  if (!userId) return null;
  return readList(USERS_FILE).find((user) => user.id === userId) || null;
}

function startSession(user) {
  const token = crypto.randomBytes(32).toString("base64url");
  sessions.set(token, user.id);
  return "mendly_session=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800";
}

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPhone(value) {
  return /^[0-9+() .-]{7,}$/.test(value);
}

function validateContactPayload(body) {
  const payload = {
    name: cleanText(body.name, 100),
    email: cleanText(body.email, 180).toLowerCase(),
    phone: cleanText(body.phone, 40),
    service: cleanText(body.service, 100),
    message: cleanText(body.message, 3000),
  };
  if (payload.name.length < 2) return { error: "Please enter your name." };
  if (!validEmail(payload.email)) return { error: "Please enter a valid email address." };
  if (!validPhone(payload.phone)) return { error: "Please enter a valid phone number." };
  if (!payload.service) return { error: "Please choose a service." };
  if (payload.message.length < 10) return { error: "Please add a little more detail." };
  return { payload };
}

function validateBookingPayload(body) {
  const result = validateContactPayload(body);
  if (result.error) return result;
  const area = cleanText(body.area, 180);
  if (area.length < 2) return { error: "Please enter an area or postal code." };
  const technician = cleanText(body.technician, 100);
  const technicianTrade = cleanText(body.technicianTrade, 100);
  const demoPrice = cleanText(body.demoPrice, 30);
  if (!/^Sample technician \d{2}$/.test(technician)) return { error: "Choose one of the sample technicians on the map." };
  if (!technicianTrade || !/^₹\d{3,4}$/.test(demoPrice)) return { error: "Choose a sample technician to see a demo price." };
  result.payload.area = area;
  result.payload.technician = technician;
  result.payload.technicianTrade = technicianTrade;
  result.payload.demoPrice = demoPrice;
  return result;
}

function validateTechnicianPayload(body) {
  const payload = {
    name: cleanText(body.name, 100),
    email: cleanText(body.email, 180).toLowerCase(),
    phone: cleanText(body.phone, 40),
    trade: cleanText(body.trade, 100),
    area: cleanText(body.area, 180),
  };
  if (payload.name.length < 2) return { error: "Please enter your name." };
  if (!validEmail(payload.email)) return { error: "Please enter a valid email address." };
  if (!validPhone(payload.phone)) return { error: "Please enter a valid phone number." };
  if (!payload.trade) return { error: "Please choose your trade." };
  if (payload.area.length < 2) return { error: "Please enter a service area." };
  return { payload };
}

function addInboxItem(type, data, status) {
  const inbox = readList(INBOX_FILE);
  const item = {
    id: crypto.randomUUID(),
    type,
    status: status || "New",
    read: false,
    createdAt: new Date().toISOString(),
    ...data,
  };
  inbox.unshift(item);
  writeList(INBOX_FILE, inbox);
  return item;
}

async function emailOwner(item) {
  const user = process.env.MENDLY_GMAIL_USER || OWNER_EMAIL;
  const password = process.env.MENDLY_GMAIL_APP_PASSWORD;
  if (!password) return false;

  const fields = [
    "Request type: " + item.type,
    "Status: " + item.status,
    "Name: " + item.name,
    "Email: " + item.email,
    "Phone: " + item.phone,
    "Service: " + (item.service || item.trade || ""),
    "Area: " + (item.area || ""),
    "Selected sample technician: " + (item.technician || ""),
    "Illustrative price: " + (item.demoPrice || ""),
    "Message: " + (item.message || ""),
    "Received: " + item.createdAt,
  ];
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass: password },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from: { name: "Mendly local preview", address: user },
      to: OWNER_EMAIL,
      subject: "Mendly — new " + item.type.toLowerCase(),
      text: fields.join("\n"),
    });
    const inbox = readList(INBOX_FILE);
    const storedItem = inbox.find((entry) => entry.id === item.id);
    if (storedItem) {
      storedItem.ownerEmailSent = true;
      writeList(INBOX_FILE, inbox);
    }
    return true;
  } catch {
    const inbox = readList(INBOX_FILE);
    const storedItem = inbox.find((entry) => entry.id === item.id);
    if (storedItem) {
      storedItem.ownerEmailSent = false;
      writeList(INBOX_FILE, inbox);
    }
    return false;
  }
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let content = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      content += chunk;
      if (content.length > 20000) {
        reject(Object.assign(new Error("Request is too large."), { statusCode: 413 }));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        const value = JSON.parse(content || "{}");
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
        resolve(value);
      } catch {
        reject(Object.assign(new Error("Please send a valid form response."), { statusCode: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function setCookie(response, value) {
  response.setHeader("set-cookie", value);
}

async function handleApi(request, response, route) {
  if (request.method === "GET" && route.pathname === "/api/health") {
    return sendJson(response, 200, { ok: true });
  }

  if (request.method === "GET" && route.pathname === "/api/auth/me") {
    const user = sessionUser(request);
    return user ? sendJson(response, 200, { user: publicUser(user) }) : sendJson(response, 401, { error: "You are not signed in." });
  }

  if (request.method === "POST" && route.pathname === "/api/auth/signup") {
    const body = await readRequestBody(request);
    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 180).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2) return sendJson(response, 400, { error: "Please enter your name." });
    if (!validEmail(email)) return sendJson(response, 400, { error: "Please enter a valid email address." });
    if (password.length < 8 || password.length > 128) return sendJson(response, 400, { error: "Choose a password with at least 8 characters." });
    const users = readList(USERS_FILE);
    if (users.some((user) => user.email === email)) return sendJson(response, 409, { error: "An account with this email already exists. Try logging in." });
    const salt = crypto.randomBytes(16).toString("hex");
    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      role: "customer",
      salt,
      passwordHash: makePasswordHash(password, salt),
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    writeList(USERS_FILE, users);
    setCookie(response, startSession(user));
    return sendJson(response, 201, { user: publicUser(user), message: "Your Mendly demo account is ready. You’re signed in." });
  }

  if (request.method === "POST" && route.pathname === "/api/auth/login") {
    const body = await readRequestBody(request);
    const email = cleanText(body.email, 180).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const user = readList(USERS_FILE).find((entry) => entry.email === email);
    if (!user || !password || !passwordMatches(password, user)) {
      return sendJson(response, 401, { error: "Email or password didn’t match. Check the details and try again." });
    }
    setCookie(response, startSession(user));
    return sendJson(response, 200, { user: publicUser(user), message: "You’re signed in as " + user.email + "." });
  }

  if (request.method === "POST" && route.pathname === "/api/auth/logout") {
    const cookie = request.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)mendly_session=([^;]+)/);
    if (match) sessions.delete(match[1]);
    setCookie(response, "mendly_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    return sendJson(response, 200, { ok: true });
  }

  if (request.method === "POST" && route.pathname === "/api/service-requests") {
    const body = await readRequestBody(request);
    const result = validateBookingPayload(body);
    if (result.error) return sendJson(response, 400, { error: result.error });
    const item = addInboxItem("Service request", result.payload, "Queued");
    const emailSent = await emailOwner(item);
    return sendJson(response, 201, {
      id: item.id,
      status: "queued",
      emailSent,
      message: emailSent
        ? "You’re in the queue. We’ll get back to you as soon as possible."
        : "You’re in the queue. We’ll get back to you as soon as possible. The request is in Mendly’s owner inbox while email alerts are being configured.",
    });
  }

  if (request.method === "POST" && route.pathname === "/api/technicians") {
    const body = await readRequestBody(request);
    const result = validateTechnicianPayload(body);
    if (result.error) return sendJson(response, 400, { error: result.error });
    const technician = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...result.payload };
    const technicians = readList(TECHNICIANS_FILE);
    technicians.unshift(technician);
    writeList(TECHNICIANS_FILE, technicians);
    const item = addInboxItem("Technician enquiry", result.payload);
    const emailSent = await emailOwner(item);
    return sendJson(response, 201, { emailSent, message: "Thanks — your details are in Mendly’s owner inbox." });
  }

  if (request.method === "POST" && route.pathname === "/api/contact") {
    const body = await readRequestBody(request);
    const result = validateContactPayload(body);
    if (result.error) return sendJson(response, 400, { error: result.error });
    const contact = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...result.payload };
    const contacts = readList(CONTACTS_FILE);
    contacts.unshift(contact);
    writeList(CONTACTS_FILE, contacts);
    const item = addInboxItem("Contact enquiry", result.payload);
    const emailSent = await emailOwner(item);
    return sendJson(response, 201, { emailSent, message: "Thanks — your enquiry is in Mendly’s owner inbox." });
  }

  if (request.method === "GET" && route.pathname === "/api/owner/inbox") {
    const user = sessionUser(request);
    if (!user || user.role !== "owner") return sendJson(response, 403, { error: "Sign in with the owner demo account to open this inbox." });
    return sendJson(response, 200, { items: readList(INBOX_FILE) });
  }

  const readMatch = route.pathname.match(/^\/api\/owner\/inbox\/([a-f0-9-]+)\/read$/i);
  if (request.method === "POST" && readMatch) {
    const user = sessionUser(request);
    if (!user || user.role !== "owner") return sendJson(response, 403, { error: "Owner access is required." });
    const inbox = readList(INBOX_FILE);
    const item = inbox.find((entry) => entry.id === readMatch[1]);
    if (!item) return sendJson(response, 404, { error: "This inbox item is no longer available." });
    item.read = true;
    writeList(INBOX_FILE, inbox);
    return sendJson(response, 200, { ok: true });
  }

  return sendJson(response, 404, { error: "This endpoint isn’t available." });
}

function serveStatic(request, response, route) {
  const relative = route.pathname === "/" ? "index.html" : decodeURIComponent(route.pathname).replace(/^\/+/, "");
  const file = path.resolve(ROOT, relative);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (file === DATA_DIR || file.startsWith(DATA_DIR + path.sep)) {
    response.writeHead(404).end("Not found");
    return;
  }
  const relativeParts = path.relative(ROOT, file).split(path.sep);
  const publicFiles = new Set(["index.html", "owner.html", "styles.css", "app.js", "owner.js", "favicon.svg"]);
  const isPhotoAsset = relativeParts[0] === "assets" && /\.(?:avif|jpe?g|png|webp)$/i.test(file);
  if (!isPhotoAsset && (relativeParts.length !== 1 || !publicFiles.has(relativeParts[0]))) {
    response.writeHead(404).end("Not found");
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500, { "content-type": "text/plain; charset=utf-8" }).end("Not found");
      return;
    }
    if (relative === "owner.html" && process.env.NODE_ENV !== "production" && process.env.RENDER !== "true") {
      const demoPanel = '<div class="demo-credentials"><strong>Demo owner login</strong><span>Email: ' +
        OWNER_EMAIL + '</span><span>Password: 12345</span><small>Local demo only. Replace this account before public launch.</small></div>';
      data = Buffer.from(data.toString("utf8").replace("<!-- LOCAL-DEMO-CREDENTIALS -->", demoPanel), "utf8");
    }
    response.writeHead(200, {
      "cache-control": "no-store",
      "content-type": mimeTypes[path.extname(file)] || "application/octet-stream",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "same-origin",
    });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  const route = new URL(request.url, "http://" + (request.headers.host || "localhost"));
  if (route.pathname.startsWith("/api/")) {
    if (request.method === "POST" && request.headers.origin) {
      try {
        if (new URL(request.headers.origin).host !== request.headers.host) return sendJson(response, 403, { error: "Cross-site requests are not accepted." });
      } catch {
        return sendJson(response, 403, { error: "Invalid request origin." });
      }
    }
    try {
      await handleApi(request, response, route);
    } catch (error) {
      if (error.statusCode === 413 || error.statusCode === 400) return sendJson(response, error.statusCode, { error: error.message });
      if (!response.headersSent) sendJson(response, 500, { error: "Mendly could not save that request. Please try again." });
      else response.destroy();
    }
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { allow: "GET, HEAD" }).end();
    return;
  }
  serveStatic(request, response, route);
});

server.listen(PORT, HOST, () => {
  process.stdout.write("Mendly listening on port " + PORT + "\n");
});
