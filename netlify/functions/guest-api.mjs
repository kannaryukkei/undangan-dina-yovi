const ALLOWED_ACTIONS = new Set([
  "resolveInvitation",
  "submitRsvp",
  "checkIn",
  "claimSouvenir",
  "submitGuestbook",
  "getApprovedGuestbook"
]);

export default async (request) => {
  if (request.method !== "POST") {
    return json({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Use POST.", data: null }, 405);
  }

  const gasUrl = process.env.GAS_WEB_APP_URL;
  const gatewaySecret = process.env.GUEST_GAS_GATEWAY_SECRET;
  if (!gasUrl || !gatewaySecret) {
    return json({ ok: false, code: "SERVER_NOT_CONFIGURED", message: "Guest service is not configured.", data: null }, 503);
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 16000) {
      return json({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Request is too large.", data: null }, 413);
    }
    body = JSON.parse(raw || "{}");
  } catch {
    return json({ ok: false, code: "INVALID_JSON", message: "Invalid request payload.", data: null }, 400);
  }

  if (!body || !ALLOWED_ACTIONS.has(String(body.action || ""))) {
    return json({ ok: false, code: "UNKNOWN_ACTION", message: "Unsupported operation.", data: null }, 400);
  }

  const forwarded = { ...body, gatewaySecret };
  try {
    // Node fetch follows the Content Service redirect to script.googleusercontent.com.
    const upstream = await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(forwarded),
      redirect: "follow"
    });
    const text = await upstream.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch {
      return json({ ok: false, code: "UPSTREAM_INVALID_RESPONSE", message: "Guest service returned an invalid response.", data: null }, 502);
    }
    return json(result, result.ok ? 200 : 400);
  } catch {
    return json({ ok: false, code: "UPSTREAM_UNAVAILABLE", message: "Guest service is temporarily unavailable.", data: null }, 502);
  }
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
