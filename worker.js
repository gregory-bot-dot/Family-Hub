
const FIREBASE_DB =
  "https://family-hub-d95d1-default-rtdb.europe-west1.firebasedatabase.app";

const ADMIN_UID = "MBoDlwZF2SM236mDdPxJuA5zl4z1";

const ALLOWED_ORIGIN = "https://gregory-bot-dot.github.io";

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
        familyContext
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
