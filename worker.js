
const FIREBASE_DB =
  "https://family-hub-d95d1-default-rtdb.europe-west1.firebasedatabase.app";

const ADMIN_UID = "MBoDlwZF2SM236mDdPxJuA5zl4z1";

const ALLOWED_ORIGIN = "https://gregory-bot-dot.github.io";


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

  if (endpoint.protocol !== "https:") {
    return new Response("Adresse HTTPS obligatoire", {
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

  if (!token || !env.PUSH_STORE) {
    return new Response("Configuration ou jeton manquant", {
      status: 400,
      headers: corsHeaders
    });
  }

  const firebaseUrl =
    `${FIREBASE_DB}/familyHub/${ADMIN_UID}/data.json?auth=${encodeURIComponent(token)}`;

  const response = await fetch(firebaseUrl);

  if (!response.ok) {
    return new Response("Accès aux données familiales refusé", {
      status: response.status,
      headers: corsHeaders
    });
  }

  const familyData = await response.text();

  await env.PUSH_STORE.put("family-data", familyData);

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
  ? familyContext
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
