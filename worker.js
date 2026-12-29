
const FIREBASE_DB =
  "https://family-hub-d95d1-default-rtdb.europe-west1.firebasedatabase.app";

const ADMIN_UID = "MBoDlwZF2SM236mDdPxJuA5zl4z1";

const FIREBASE_WEB_API_KEY = "AIzaSyD-lfTL1pI4rTr7Pa3CbKUTZHhEsmtW9A8";
const ALLOWED_ORIGIN = "https://gregory-bot-dot.github.io";

// Verify the Firebase identity independently of database access rules.
async function isAuthorizedUser(token) {
  if (!token) return false;
  try {
    const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(FIREBASE_WEB_API_KEY), {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({idToken: token})
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.users?.length === 1 && result.users[0].localId === ADMIN_UID && !result.users[0].disabled;
  } catch {
    return false;
  }
}


// ======================================================
// NOTIFICATIONS PUSH QUOTIDIENNES
// ======================================================

function base64UrlToBytes(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");

  return Uint8Array.from(
    atob(base64),
    char => char.charCodeAt(0)
  );
}

function bytesToBase64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function joinBytes(...arrays) {
  const length = arrays.reduce((sum, array) => sum + array.length, 0);
  const result = new Uint8Array(length);

  let offset = 0;

  for (const array of arrays) {
    result.set(array, offset);
    offset += array.length;
  }

  return result;
}

async function hmacSha256(keyBytes, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, data)
  );
}

async function hkdfExpand(prk, info, length) {
  const blocks = [];
  let previous = new Uint8Array(0);
  let counter = 1;
  let outputLength = 0;

  while (outputLength < length) {
    previous = await hmacSha256(
      prk,
      joinBytes(
        previous,
        info,
        new Uint8Array([counter])
      )
    );

    blocks.push(previous);
    outputLength += previous.length;
    counter++;
  }

  return joinBytes(...blocks).slice(0, length);
}

async function createVapidToken(endpoint, env) {
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) {
    throw new Error("Clés VAPID manquantes dans Cloudflare.");
  }

  const publicBytes = base64UrlToBytes(env.VAPID_PUBLIC_KEY);

  if (publicBytes.length !== 65) {
    throw new Error("Clé publique VAPID invalide.");
  }

  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: bytesToBase64Url(publicBytes.slice(1, 33)),
    y: bytesToBase64Url(publicBytes.slice(33, 65)),
    d: env.VAPID_PRIVATE_KEY,
    ext: true,
    key_ops: ["sign"]
  };

  const privateKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const audience = new URL(endpoint).origin;
  const expiration = Math.floor(Date.now() / 1000) + 12 * 60 * 60;

  const header = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({
      typ: "JWT",
      alg: "ES256"
    }))
  );

  const payload = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({
      aud: audience,
      exp: expiration,
      sub: "https://gregory-bot-dot.github.io/Family-Hub/"
    }))
  );

  const unsignedToken = header + "." + payload;

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(unsignedToken)
  );

  return unsignedToken + "." +
    bytesToBase64Url(new Uint8Array(signature));
}

async function encryptPushPayload(subscription, payload) {
  const userPublicBytes = base64UrlToBytes(
    subscription.keys.p256dh
  );

  const authSecret = base64UrlToBytes(
    subscription.keys.auth
  );

  const userPublicKey = await crypto.subtle.importKey(
    "raw",
    userPublicBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );

  const serverKeys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );

  const serverPublicBytes = new Uint8Array(
    await crypto.subtle.exportKey("raw", serverKeys.publicKey)
  );

  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: userPublicKey },
      serverKeys.privateKey,
      256
    )
  );

  const authPrk = await hmacSha256(
    authSecret,
    sharedSecret
  );

  const keyInfo = joinBytes(
    new TextEncoder().encode("WebPush: info\0"),
    userPublicBytes,
    serverPublicBytes
  );

  const inputKeyMaterial = await hkdfExpand(
    authPrk,
    keyInfo,
    32
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  const contentPrk = await hmacSha256(
    salt,
    inputKeyMaterial
  );

  const contentKey = await hkdfExpand(
    contentPrk,
    new TextEncoder().encode("Content-Encoding: aes128gcm\0"),
    16
  );

  const nonce = await hkdfExpand(
    contentPrk,
    new TextEncoder().encode("Content-Encoding: nonce\0"),
    12
  );

  const aesKey = await crypto.subtle.importKey(
    "raw",
    contentKey,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );

  const plainText = joinBytes(
    new TextEncoder().encode(JSON.stringify(payload)),
    new Uint8Array([2])
  );

  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aesKey,
      plainText
    )
  );

  const recordHeader = new Uint8Array(21);
  recordHeader.set(salt, 0);

  new DataView(recordHeader.buffer).setUint32(
    16,
    4096,
    false
  );

  recordHeader[20] = serverPublicBytes.length;

  return joinBytes(
    recordHeader,
    serverPublicBytes,
    encrypted
  );
}

function isAllowedPushEndpoint(value) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
       host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
       host === "wns.windows.com" || host.endsWith(".wns.windows.com"));
  } catch { return false; }
}

async function sendWebPush(subscription, payload, env) {
  const endpoint = subscription.endpoint;
  if (!isAllowedPushEndpoint(endpoint)) return new Response("Unsupported push endpoint", {status: 410});

  const token = await createVapidToken(endpoint, env);
  const body = await encryptPushPayload(subscription, payload);

  return fetch(endpoint, {
    redirect: "error",
    method: "POST",
    headers: {
      "Authorization": `vapid t=${token}, k=${env.VAPID_PUBLIC_KEY}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      "TTL": "86400"
    },
    body
  });
}

function getParisDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  return parts.find(p => p.type === "year").value + "-" +
    parts.find(p => p.type === "month").value + "-" +
    parts.find(p => p.type === "day").value;
}

function formatFamilyDate(date) {
  if (!date) return "";

  const parts = date.split("-");

  return parts.length === 3
    ? `${parts[2]}/${parts[1]}/${parts[0]}`
    : date;
}

function buildDailyFamilySummary(data, today) {
  const tasks = (data.tasks || []).filter(task =>
    !task.done &&
    task.date &&
    task.date <= today
  );

  const events = (data.events || []).filter(event => {
    if (!event.date || (event.recurrenceEnd && today > event.recurrenceEnd)) return false;

    if (event.date === today) return true;

    if (event.date > today) return false;

    const start = new Date(event.date + "T12:00:00Z");
    const current = new Date(today + "T12:00:00Z");
    const diff = Math.round(
      (current - start) / 86400000
    );

    if (event.recurrence === "daily") return true;
    if (event.recurrence === "weekly") return diff % 7 === 0;
    if (event.recurrence === "biweekly") return diff % 14 === 0;

    if (event.recurrence === "monthly") {
      return start.getUTCDate() === current.getUTCDate();
    }

    return false;
  });

  const lines = [];

  lines.push("Bonjour ! Voici le point familial du jour.");

  if (events.length) {
    lines.push("");
    lines.push("📅 Événements :");

    for (const event of events.slice(0, 5)) {
      const time = event.allDay
        ? "Toute la journée"
        : (event.startTime || "");

      lines.push(
        `• ${event.title || "Événement"}` +
        (time ? ` – ${time}` : "") +
        (event.person ? ` (${event.person})` : "")
      );
    }
  } else {
    lines.push("");
    lines.push("📅 Aucun événement prévu aujourd'hui.");
  }

  if (tasks.length) {
    lines.push("");
    lines.push("📋 Tâches à effectuer :");

    for (const task of tasks.slice(0, 6)) {
      const overdue = task.date < today ? " (en retard)" : "";

      lines.push(
        `• ${task.title || "Tâche"}` +
        (task.person ? ` – ${task.person}` : "") +
        overdue
      );
    }
  } else {
    lines.push("");
    lines.push("📋 Aucune tâche urgente aujourd'hui.");
  }

  const pendingShopping = (data.shopping || []).filter(
    item => !item.checked && !item.done
  );

  if (pendingShopping.length) {
    lines.push("");
    lines.push(
      `🛒 ${pendingShopping.length} article(s) encore sur la liste de courses.`
    );
  }

  return lines.join("\n").slice(0, 3500);
}

async function sendDailyFamilyNotifications(env) {
  if (!env.PUSH_STORE) {
    throw new Error("Le stockage PUSH_STORE est absent.");
  }

  const now = new Date();

  const parisTime = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(now);

  // Les deux déclencheurs UTC couvrent l'heure d'été et d'hiver.
  if (parisTime !== "07:00") return;

  const today = getParisDate();
  const lockKey = `daily-notification:${today}`;

  if (await env.PUSH_STORE.get(lockKey)) return;

  const storedData = await env.PUSH_STORE.get("family-data");

  if (!storedData) {
    throw new Error("Aucune donnée familiale enregistrée.");
  }

  const familyData = JSON.parse(storedData);
  const body = buildDailyFamilySummary(familyData, today);

  const payload = {
    title: "Family Hub – Le point familial",
    body,
    url: "https://gregory-bot-dot.github.io/Family-Hub/"
  };

  let cursor;
  let sent = 0;

  do {
    const page = await env.PUSH_STORE.list({
      prefix: "subscription:",
      cursor
    });

    for (const item of page.keys) {
      const rawSubscription = await env.PUSH_STORE.get(item.name);

      if (!rawSubscription) continue;

      const subscription = JSON.parse(rawSubscription);

      try {
        const response = await sendWebPush(
          subscription,
          payload,
          env
        );

        if (response.status === 404 || response.status === 410) {
          await env.PUSH_STORE.delete(item.name);
          continue;
        }

        if (!response.ok) {
          throw new Error(
            `Service push : erreur HTTP ${response.status}`
          );
        }

        sent++;
      } catch (error) {
        console.error("Erreur d'envoi push :", error);
      }
    }

    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  if (sent > 0) {
    await env.PUSH_STORE.put(lockKey, "sent", {
      expirationTtl: 172800
    });
  }

  console.log(`Notifications familiales envoyées : ${sent}`);
}
async function handlePushSubscribe(request, env, corsHeaders) {
  if (request.method !== "POST") {
    return new Response("Méthode non autorisée", {
      status: 405,
      headers: corsHeaders
    });
  }

  const authorization = request.headers.get("Authorization") || "";

  if (!authorization.startsWith("Bearer ") || !env.PUSH_STORE) {
    return new Response("Authentification ou configuration manquante", {
      status: 401,
      headers: corsHeaders
    });
  }

  const token = authorization.slice(7).trim();
    if (!(await isAuthorizedUser(token))) {
      return new Response("Accès non autorisé", {status: 401, headers: corsHeaders});
    }


  // Vérification de l'accès aux données Firebase
  const firebaseUrl =
    `${FIREBASE_DB}/familyHub/${ADMIN_UID}/data.json?auth=${encodeURIComponent(token)}`;

  const authResponse = await fetch(firebaseUrl);

  if (!authResponse.ok) {
    return new Response("Accès Firebase refusé", {
      status: 401,
      headers: corsHeaders
    });
  }

  let subscription;

  try {
    subscription = await request.json();
  } catch {
    return new Response("Abonnement invalide", {
      status: 400,
      headers: corsHeaders
    });
  }

  if (
    !subscription.endpoint ||
    !subscription.keys?.p256dh ||
    !subscription.keys?.auth
  ) {
    return new Response("Données d'abonnement incomplètes", {
      status: 400,
      headers: corsHeaders
    });
  }

  let endpoint;

  try {
    endpoint = new URL(subscription.endpoint);
  } catch {
    return new Response("Adresse de notification invalide", {
      status: 400,
      headers: corsHeaders
    });
  }

  if (!isAllowedPushEndpoint(endpoint.href)) {
    return new Response("Service de notification non autorisé", {
      status: 400,
      headers: corsHeaders
    });
  }

  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(subscription.endpoint)
  );

  const id = Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  await env.PUSH_STORE.put(
    `subscription:${id}`,
    JSON.stringify(subscription)
  );

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

async function handlePushUnsubscribe(request, env, corsHeaders) {
  if (request.method !== "POST") return new Response("Méthode non autorisée", {status:405,headers:corsHeaders});
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ") || !(await isAuthorizedUser(auth.slice(7).trim()))) return new Response("Accès non autorisé",{status:401,headers:corsHeaders});
  if (!env.PUSH_STORE) return new Response("Configuration manquante",{status:503,headers:corsHeaders});
  let body;
  try { body = await request.json(); } catch { return new Response("Requête invalide",{status:400,headers:corsHeaders}); }
  if (typeof body?.endpoint !== "string" || body.endpoint.length > 4096) return new Response("Adresse invalide",{status:400,headers:corsHeaders});
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body.endpoint));
  const id = Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,"0")).join("");
  await env.PUSH_STORE.delete("subscription:"+id);
  return new Response(null,{status:204,headers:corsHeaders});
}

async function handlePushSnapshot(request, env, corsHeaders) {
  if (request.method !== "POST") {
    return new Response("Méthode non autorisée", {
      status: 405,
      headers: corsHeaders
    });
  }

  const authorization = request.headers.get("Authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return new Response("Authentification requise", {
      status: 401,
      headers: corsHeaders
    });
  }

  const token = authorization.slice(7).trim();
    if (!(await isAuthorizedUser(token))) {
      return new Response("Accès non autorisé", {status: 401, headers: corsHeaders});
    }


  if (!token || !env.PUSH_STORE) {
    console.error("[PUSH_SNAPSHOT] configuration missing", {
      tokenPresent: Boolean(token),
      pushStorePresent: Boolean(env.PUSH_STORE)
    });
    return new Response("Configuration ou jeton manquant", {
      status: 400,
      headers: corsHeaders
    });
  }

  const firebaseUrl =
    `${FIREBASE_DB}/familyHub/${ADMIN_UID}/data.json?auth=${encodeURIComponent(token)}`;

  const response = await fetch(firebaseUrl);

  if (!response.ok) {
    console.error("[PUSH_SNAPSHOT] Firebase read failed", {
      status: response.status,
      statusText: response.statusText
    });
    return new Response("Accès aux données familiales refusé", {
      status: response.status,
      headers: corsHeaders
    });
  }

  const familyData = await response.json();
  if (!familyData || typeof familyData !== "object") {
    return new Response("Données familiales invalides", { status: 422, headers: corsHeaders });
  }
  const snapshot = {
    events: (Array.isArray(familyData.events) ? familyData.events : []).filter(Boolean).map(({date, recurrence, recurrenceEnd, title, allDay, startTime, person}) => ({date, recurrence, recurrenceEnd, title, allDay, startTime, person})),
    tasks: (Array.isArray(familyData.tasks) ? familyData.tasks : []).filter(Boolean).map(({date, done, title, person}) => ({date, done, title, person})),
    shopping: (Array.isArray(familyData.shopping) ? familyData.shopping : []).filter(Boolean).map(({checked, done}) => ({checked, done}))
  };
  await env.PUSH_STORE.put("family-data", JSON.stringify(snapshot));
  console.info("[PUSH_SNAPSHOT] snapshot stored");

  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

async function handleFamilyAssistant(request, env, corsHeaders) {
  if (request.method !== "POST") {
    return new Response("Méthode non autorisée", {
      status: 405,
      headers: corsHeaders
    });
  }

  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return new Response("Authentification requise", {
      status: 401,
      headers: corsHeaders
    });
  }

  const token = authorization.slice(7).trim();
    if (!(await isAuthorizedUser(token))) {
      return new Response("Accès non autorisé", {status: 401, headers: corsHeaders});
    }

  const body = await request.json();

  if (!body.question || typeof body.question !== "string") {
    return new Response("Question manquante", {
      status: 400,
      headers: corsHeaders
    });
  }

  const firebaseUrl = `${FIREBASE_DB}/familyHub/${ADMIN_UID}/data.json?auth=${encodeURIComponent(token)}`;
  const familyResponse = await fetch(firebaseUrl);

  if (!familyResponse.ok) {
    return new Response("Lecture des données familiales refusée", {
      status: familyResponse.status,
      headers: corsHeaders
    });
  }


const familyContext = await familyResponse.json();

const todayParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
}).formatToParts(new Date());

const today = todayParts.find(p => p.type === "year").value + "-" +
  todayParts.find(p => p.type === "month").value + "-" +
  todayParts.find(p => p.type === "day").value;

const addDays = (date, days) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const dayDiff = (start, target) =>
  Math.round(
    (new Date(target + "T00:00:00Z") -
     new Date(start + "T00:00:00Z")) / 86400000
  );

const upcomingEvents = [];

(familyContext.events || []).forEach(event => {
  if (!event.date) return;

  for (let i = 0; i <= 30; i++) {
    const date = addDays(today, i);
    if (date < event.date) continue;
    if (event.recurrenceEnd && date > event.recurrenceEnd) continue;

    const diff = dayDiff(event.date, date);
    const recurrence = event.recurrence || "none";
    let occurs = date === event.date;

    if (recurrence === "daily") occurs = true;
    if (recurrence === "weekly") occurs = diff % 7 === 0;
    if (recurrence === "biweekly") occurs = diff % 14 === 0;
    if (recurrence === "monthly") {
      occurs = new Date(event.date + "T12:00:00Z").getUTCDate() ===
        new Date(date + "T12:00:00Z").getUTCDate();
    }

    if (occurs) {
      upcomingEvents.push({ ...event, occurrenceDate: date });
    }
  }
});

const currentTimeParts = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
}).formatToParts(new Date());

const currentTime =
  currentTimeParts.find(p => p.type === "hour").value + ":" +
  currentTimeParts.find(p => p.type === "minute").value;

for (let i = upcomingEvents.length - 1; i >= 0; i--) {
  const event = upcomingEvents[i];

  if (
    event.occurrenceDate === today &&
    !event.allDay &&
    event.endTime &&
    event.endTime <= currentTime
  ) {
    upcomingEvents.splice(i, 1);
  }
}

upcomingEvents.sort((a, b) =>
  a.occurrenceDate.localeCompare(b.occurrenceDate) ||
  (a.startTime || "").localeCompare(b.startTime || "")
);

familyContext.assistantView = {
  today,
  upcomingTasks: (familyContext.tasks || []).filter(
    task => !task.done && (!task.date || task.date >= today)
  ),
  overdueTasks: (familyContext.tasks || []).filter(
    task => !task.done && task.date && task.date < today
  ),
  upcomingEvents,
  pendingShopping: (familyContext.shopping || []).filter(
    item => !item.checked && !item.done
  )
};

const historicalQuestion =
  /\b(historique|passé|passée|auparavant|ancien|ancienne|déjà eu|l'année dernière|le mois dernier|la semaine dernière|avons-nous fait|a-t-on fait)\b/i
    .test(body.question);

const assistantContext = historicalQuestion
  ? { assistantView: familyContext.assistantView, history: {
      events: (familyContext.events || []).map(({title, date, startTime, endTime, recurrence, recurrenceEnd}) => ({title, date, startTime, endTime, recurrence, recurrenceEnd})),
      tasks: (familyContext.tasks || []).map(({title, date, done}) => ({title, date, done}))
    } }
  : { assistantView: familyContext.assistantView };
  const aiResponse = await env.AI_HUB_PROXY.fetch(
    "https://ai-hub-proxy.pasquet-gregory.workers.dev/family-hub/assistant",
    {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.FAMILY_HUB_SERVICE_TOKEN,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        question: body.question,
        familyContext: assistantContext
      })
    }
  );

  return new Response(await aiResponse.text(), {
    status: aiResponse.status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      sendDailyFamilyNotifications(env).catch(error => {
        console.error("Erreur notification quotidienne :", error);
      })
    );
  },

  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    const corsHeaders = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };

    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Origine non autorisée", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders
      });
    }

    const url = new URL(request.url);


if (url.pathname === "/push/snapshot") {
  return handlePushSnapshot(request, env, corsHeaders);
}
if (url.pathname === "/push/unsubscribe") {
  return handlePushUnsubscribe(request, env, corsHeaders);
}
if (url.pathname === "/push/subscribe") {
  return handlePushSubscribe(request, env, corsHeaders);
}
if (url.pathname === "/assistant") {
  return handleFamilyAssistant(request, env, corsHeaders);
}

if (url.pathname !== "/data") {
      return new Response("Route inconnue", {
        status: 404,
        headers: corsHeaders
      });
    }

    if (!["GET", "PUT"].includes(request.method)) {
      return new Response("Méthode non autorisée", {
        status: 405,
        headers: corsHeaders
      });
    }

    const authorization = request.headers.get("Authorization") || "";

    if (!authorization.startsWith("Bearer ")) {
      return new Response("Authentification requise", {
        status: 401,
        headers: corsHeaders
      });
    }

    const token = authorization.slice(7).trim();
    if (!(await isAuthorizedUser(token))) {
      return new Response("Accès non autorisé", {status: 401, headers: corsHeaders});
    }


    if (!token) {
      return new Response("Jeton manquant", {
        status: 401,
        headers: corsHeaders
      });
    }

    const firebaseUrl = new URL(
      `${FIREBASE_DB}/familyHub/${ADMIN_UID}/data.json`
    );

    firebaseUrl.searchParams.set("auth", token);

    try {
      const options = {
        method: request.method,
        headers: {
          "Content-Type": "application/json"
        }
      };

      if (request.method === "PUT") {
        options.body = await request.text();
      }

      const response = await fetch(firebaseUrl.toString(), options);
      const result = await response.text();

      return new Response(result, {
        status: response.status,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        }
      });

    } catch (error) {
      return new Response(
        JSON.stringify({ error: "Erreur de connexion Firebase" }),
        {
          status: 502,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json"
          }
        }
      );
    }
  }
};
