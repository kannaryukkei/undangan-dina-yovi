import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import guestApi from "../netlify/functions/guest-api.mjs";
import stationApi from "../netlify/functions/station-api.mjs";
import { postGasJson } from "../netlify/functions/_shared/gas-client.mjs";

const originalFetch = globalThis.fetch;
const originalGasUrl = process.env.GAS_WEB_APP_URL;
const originalSecret = process.env.GUEST_GAS_GATEWAY_SECRET;

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalGasUrl === undefined) delete process.env.GAS_WEB_APP_URL;
  else process.env.GAS_WEB_APP_URL = originalGasUrl;
  if (originalSecret === undefined) delete process.env.GUEST_GAS_GATEWAY_SECRET;
  else process.env.GUEST_GAS_GATEWAY_SECRET = originalSecret;
});

function jsonRequest(url, method, payload, headers = {}) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
}

test("Apps Script ContentService 302 is followed with GET, not a replayed POST", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, method: options.method, redirect: options.redirect });
    if (calls.length === 1) {
      return new Response(null, {
        status: 302,
        headers: { Location: "https://script.googleusercontent.com/macros/echo?key=one-time" }
      });
    }
    return new Response(JSON.stringify({ ok: true, code: "OK", data: { persisted: true } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const result = await postGasJson("https://script.google.com/macros/s/test/exec", { action: "checkIn" });
  assert.deepEqual(result, { ok: true, code: "OK", data: { persisted: true } });
  assert.deepEqual(calls.map((call) => call.method), ["POST", "GET"]);
  assert.equal(calls[0].redirect, "manual");
  assert.equal(calls[1].url, "https://script.googleusercontent.com/macros/echo?key=one-time");
});

test("ContentService one-time URL 404 is retried without replaying the original POST", async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, method: options.method });
    if (calls.length === 1) {
      return new Response(null, {
        status: 302,
        headers: { Location: "https://script.googleusercontent.com/macros/echo?key=one-time" }
      });
    }
    if (calls.length === 2) return new Response("not ready", { status: 404 });
    return new Response(JSON.stringify({ ok: true, code: "OK", data: { idempotent: true } }), { status: 200 });
  };

  const result = await postGasJson("https://script.google.com/macros/s/test/exec", { action: "submitRsvp" });
  assert.equal(result.data.idempotent, true);
  assert.deepEqual(calls.map((call) => call.method), ["POST", "GET", "GET"]);
  assert.equal(calls[1].url, calls[2].url);
});

test("guest gateway rejects non-POST requests", async () => {
  const response = await guestApi(new Request("https://example.test/api/guest", { method: "GET" }));
  assert.equal(response.status, 405);
  assert.equal((await response.json()).code, "METHOD_NOT_ALLOWED");
});

test("guest gateway rejects actions outside the public allowlist", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("must not be called"); };
  const response = await guestApi(jsonRequest("https://example.test/api/guest", "POST", {
    action: "deleteAllGuestRecords"
  }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "UNKNOWN_ACTION");
  assert.equal(called, false);
});

test("guest gateway rejects oversized request bodies", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  const response = await guestApi(new Request("https://example.test/api/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "resolveInvitation", token: "x".repeat(17000) })
  }));
  assert.equal(response.status, 413);
  assert.equal((await response.json()).code, "PAYLOAD_TOO_LARGE");
});

test("guest gateway injects the server secret and forwards only allowed operations", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({ ok: true, code: "OK", data: { invitation: { recipientName: "Ahmad" } } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const response = await guestApi(jsonRequest("https://example.test/api/guest", "POST", {
    action: "resolveInvitation",
    token: "opaque-token"
  }));
  assert.equal(response.status, 200);
  assert.equal(captured.url, process.env.GAS_WEB_APP_URL);
  assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.redirect, "manual");
  assert.equal(captured.body.gatewaySecret, "server-only-secret");
  assert.equal(captured.body.token, "opaque-token");
  assert.equal((await response.json()).data.invitation.recipientName, "Ahmad");
});

test("guest gateway fails closed when server environment is missing", async () => {
  delete process.env.GAS_WEB_APP_URL;
  delete process.env.GUEST_GAS_GATEWAY_SECRET;
  const response = await guestApi(jsonRequest("https://example.test/api/guest", "POST", {
    action: "resolveInvitation",
    token: "opaque-token"
  }));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "SERVER_NOT_CONFIGURED");
});

test("station challenge endpoint requires a paired device token", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("must not be called"); };

  const response = await stationApi(new Request("https://example.test/api/station?station=CHECK_IN", {
    method: "GET"
  }));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, "INVALID_STATION_DEVICE");
  assert.equal(called, false);
});

test("station challenge endpoint forwards paired device credentials server-side", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  let forwarded;
  globalThis.fetch = async (_url, options) => {
    forwarded = JSON.parse(options.body);
    return new Response(JSON.stringify({ ok: true, code: "OK", data: { payload: "DZ1|CHECK_IN|test" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const response = await stationApi(new Request("https://example.test/api/station?station=CHECK_IN", {
    method: "GET",
    headers: { Authorization: "Bearer paired-device-token" }
  }));
  assert.equal(response.status, 200);
  assert.equal(forwarded.action, "issueStationChallenge");
  assert.equal(forwarded.stationId, "CHECK_IN");
  assert.equal(forwarded.deviceToken, "paired-device-token");
  assert.equal(forwarded.gatewaySecret, "server-only-secret");
});

test("station pairing accepts only the pairing action", async () => {
  process.env.GAS_WEB_APP_URL = "https://script.google.com/macros/s/test/exec";
  process.env.GUEST_GAS_GATEWAY_SECRET = "server-only-secret";
  let forwarded;
  globalThis.fetch = async (_url, options) => {
    forwarded = JSON.parse(options.body);
    return new Response(JSON.stringify({ ok: true, code: "OK", data: { deviceId: "device-1" } }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  };

  const response = await stationApi(jsonRequest("https://example.test/api/station", "POST", {
    action: "pairStationDevice",
    stationId: "SOUVENIR",
    pairingCode: "ABCDEF123456"
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(forwarded, {
    action: "pairStationDevice",
    stationId: "SOUVENIR",
    pairingCode: "ABCDEF123456",
    gatewaySecret: "server-only-secret"
  });
});

test("invitation HTML keeps root-relative assets and guest controls", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<base href="\/"\s*\/>/);
  assert.match(html, /id="env-guest-name"/);
  assert.match(html, /id="guest-operations-panel"/);
  assert.match(html, /id="guest-scanner-modal"/);
  assert.match(html, /guest-system\/guest-runtime\.js/);
  assert.match(html, /jsqr@1\.4\.0/);
});

test("Netlify configuration rewrites personalized invitations and station routes", async () => {
  const config = await readFile(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.match(config, /from = "\/i\/\*"/);
  assert.match(config, /from = "\/station\/\*"/);
  assert.match(config, /functions = "netlify\/functions"/);
});

test("guest invitation remains accessible when the backend is temporarily unavailable", async () => {
  const runtime = await readFile(new URL("../guest-system/guest-runtime.js", import.meta.url), "utf8");
  assert.match(runtime, /function showUnavailablePanel\(/);
  assert.match(runtime, /guest-retry-service/);
  assert.doesNotMatch(runtime, /envOpenButton\.disabled = true/);
  assert.match(runtime, /Undangan tetap bisa dibuka/);
});

test("guest runtime includes quantity selection and camera/manual scanner paths", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const runtime = await readFile(new URL("../guest-system/guest-runtime.js", import.meta.url), "utf8");
  const station = await readFile(new URL("../guest-system/station-display.js", import.meta.url), "utf8");
  assert.match(html, /id="guest-scanner-quantity"/);
  assert.match(runtime, /getUserMedia/);
  assert.match(runtime, /guest-scanner-manual-submit/);
  assert.match(runtime, /souvenirRemaining/);
  assert.match(station, /manualCode/);
});

test("Apps Script schema and code include station pairing, guestbook and dashboard", async () => {
  const code = await readFile(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
  assert.match(code, /STATION_DEVICES:/);
  assert.match(code, /manual_code_hash/);
  assert.match(code, /function refreshGuestDashboard\(/);
  assert.match(code, /function readObjectsBy_\(/);
  assert.match(code, /function getApprovedGuestbookEntries_\(/);
  assert.match(code, /function revokeStationDevice\(/);
});

test("Apps Script project files and guest integration modules exist", async () => {
  const code = await readFile(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../apps-script/appsscript.json", import.meta.url), "utf8"));
  const runtime = await readFile(new URL("../guest-system/guest-runtime.js", import.meta.url), "utf8");
  const station = await readFile(new URL("../guest-system/station-display.js", import.meta.url), "utf8");

  assert.equal(manifest.timeZone, "Asia/Jakarta");
  assert.match(code, /function setupGuestOperations\(/);
  assert.match(code, /function checkIn_\(/);
  assert.match(code, /external_ref is required for safe re-import/);
  assert.match(code, /function claimSouvenir_\(/);
  assert.match(code, /function pairStationDevice_\(/);
  assert.match(runtime, /getUserMedia/);
  assert.match(runtime, /renderGuestbook\(data\.guestbook \|\| \[\]\)/);
  assert.match(station, /\/api\/station\?station=/);
});

test("RSVP forms collect a WhatsApp number with opt-in", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="rsvp-phone"/);
  assert.match(html, /id="fb-rsvp-phone"/);
  assert.match(html, /id="rsvp-wa-optin"/);
  assert.match(html, /id="fb-rsvp-wa-optin"/);
  assert.match(html, /type="tel"/);
});

test("guest runtime sends phone and opt-in with the RSVP payload", async () => {
  const runtime = await readFile(new URL("../guest-system/guest-runtime.js", import.meta.url), "utf8");
  assert.match(runtime, /function normalizePhoneNumber\(/);
  assert.match(runtime, /phoneNumber: values\.phoneNumber/);
  assert.match(runtime, /whatsappOptIn: values\.whatsappOptIn/);
  assert.match(runtime, /prefillPhoneControls\(\)/);
});

test("Apps Script stores the WhatsApp opt-in phone on the invitation row", async () => {
  const code = await readFile(new URL("../apps-script/Code.gs", import.meta.url), "utf8");
  assert.match(code, /"phone_number", "whatsapp_opt_in", "whatsapp_opt_in_at"/);
  assert.match(code, /function normalizePhoneNumber_\(/);
  assert.match(code, /function parsePhoneOptIn_\(/);
  assert.match(code, /whatsapp_opt_in_at/);
  assert.match(code, /phoneNumber: String\(invitation\.phone_number \|\| ""\)/);
});
