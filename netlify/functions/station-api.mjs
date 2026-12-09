export default async (request) => {
  const gasUrl = process.env.GAS_WEB_APP_URL;
  const gatewaySecret = process.env.GUEST_GAS_GATEWAY_SECRET;
  if (!gasUrl || !gatewaySecret) {
    return json({ ok: false, code: "SERVER_NOT_CONFIGURED", message: "Station service is not configured.", data: null }, 503);
  }

  let body;
  if (request.method === "GET") {
    const url = new URL(request.url);
    const stationId = String(url.searchParams.get("station") || "").toUpperCase();
    const deviceToken = bearerToken(request.headers.get("authorization"));
    if (!deviceToken || !["CHECK_IN", "SOUVENIR"].includes(stationId)) {
      return json({ ok: false, code: "INVALID_STATION_DEVICE", message: "Pair this display device first.", data: null }, 401);
    }
    body = { action: "issueStationChallenge", stationId, deviceToken };
  } else if (request.method === "POST") {
    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ ok: false, code: "INVALID_JSON", message: "Invalid request payload.", data: null }, 400);
    }
    if (String(payload.action || "") !== "pairStationDevice") {
      return json({ ok: false, code: "UNKNOWN_ACTION", message: "Unsupported station operation.", data: null }, 400);
    }
    body = {
      action: "pairStationDevice",
      stationId: payload.stationId,
      pairingCode: payload.pairingCode
    };
  } else {
    return json({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Use GET or POST.", data: null }, 405);
  }

  try {
    const upstream = await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, gatewaySecret }),
      redirect: "follow"
    });
    const text = await upstream.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch {
      return json({ ok: false, code: "UPSTREAM_INVALID_RESPONSE", message: "Station service returned an invalid response.", data: null }, 502);
    }
    return json(result, result.ok ? 200 : 400);
  } catch {
    return json({ ok: false, code: "UPSTREAM_UNAVAILABLE", message: "Station service is temporarily unavailable.", data: null }, 502);
  }
};

function bearerToken(value) {
  const match = /^Bearer\s+(.+)$/i.exec(String(value || ""));
  return match ? match[1].trim() : "";
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
