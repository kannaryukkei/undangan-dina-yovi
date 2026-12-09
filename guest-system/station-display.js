(() => {
  "use strict";

  const stationId = window.location.pathname.toLowerCase().includes("souvenir") ? "SOUVENIR" : "CHECK_IN";
  const tokenKey = "dz_station_device_" + stationId.toLowerCase();
  const elements = {
    title: document.getElementById("station-title"),
    label: document.getElementById("station-label"),
    display: document.getElementById("station-display"),
    pairing: document.getElementById("pairing"),
    form: document.getElementById("pair-form"),
    code: document.getElementById("pairing-code"),
    pairButton: document.getElementById("pair-button"),
    qr: document.getElementById("qr"),
    expiry: document.getElementById("expiry"),
    manualCode: document.getElementById("manual-code"),
    status: document.getElementById("status")
  };

  let refreshTimer = null;
  let refreshInFlight = false;

  const isSouvenir = stationId === "SOUVENIR";
  elements.title.textContent = isSouvenir ? "Souvenir Collection" : "Guest Check-in";
  elements.label.textContent = isSouvenir ? "SOUVENIR STATION" : "CHECK-IN STATION";

  function setStatus(message) {
    elements.status.textContent = message || "";
  }

  function showPairing() {
    elements.display.classList.add("hidden");
    elements.pairing.classList.remove("hidden");
  }

  function showDisplay() {
    elements.pairing.classList.add("hidden");
    elements.display.classList.remove("hidden");
  }

  function readDeviceToken() {
    try { return localStorage.getItem(tokenKey) || ""; } catch (_) { return ""; }
  }

  function saveDeviceToken(token) {
    try { localStorage.setItem(tokenKey, token); } catch (_) {}
  }

  function clearDeviceToken() {
    try { localStorage.removeItem(tokenKey); } catch (_) {}
  }

  async function parseResponse(response) {
    let payload;
    try { payload = await response.json(); } catch (_) {
      throw new Error("The station service returned an unreadable response.");
    }
    if (!response.ok || !payload || payload.ok !== true) {
      const error = new Error(payload && payload.message ? payload.message : "The station request failed.");
      error.code = payload && payload.code ? payload.code : "REQUEST_FAILED";
      throw error;
    }
    return payload.data;
  }

  async function pairDevice(event) {
    event.preventDefault();
    const pairingCode = elements.code.value.trim();
    if (!pairingCode) return;
    elements.pairButton.disabled = true;
    setStatus("Menghubungkan perangkat...");
    try {
      const response = await fetch("/api/station", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pairStationDevice", stationId, pairingCode })
      });
      const data = await parseResponse(response);
      if (!data.deviceToken) throw new Error("The pairing response did not contain a device token.");
      saveDeviceToken(data.deviceToken);
      elements.code.value = "";
      setStatus("Perangkat berhasil dipasangkan.");
      showDisplay();
      await refreshChallenge();
      startRefreshLoop();
    } catch (error) {
      setStatus(error.message);
      showPairing();
    } finally {
      elements.pairButton.disabled = false;
    }
  }

  async function refreshChallenge() {
    if (refreshInFlight) return;
    const deviceToken = readDeviceToken();
    if (!deviceToken) {
      showPairing();
      return;
    }
    refreshInFlight = true;
    try {
      const response = await fetch("/api/station?station=" + encodeURIComponent(stationId), {
        method: "GET",
        headers: { "Authorization": "Bearer " + deviceToken },
        cache: "no-store"
      });
      const data = await parseResponse(response);
      if (!data.payload) throw new Error("No station QR payload was returned.");
      if (!window.QRCode) throw new Error("QR library gagal dimuat. Periksa koneksi internet perangkat display.");
      renderQr(data.payload);
      elements.expiry.textContent = "Kode berlaku sampai " + new Date(data.expiresAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (elements.manualCode) elements.manualCode.textContent = data.manualCode || "------";
      showDisplay();
      setStatus("QR aktif. Pastikan layar tetap menyala.");
    } catch (error) {
      if (error.code === "INVALID_STATION_DEVICE" || error.code === "INVALID_INPUT") {
        clearDeviceToken();
        stopRefreshLoop();
        showPairing();
      }
      setStatus(error.message);
    } finally {
      refreshInFlight = false;
    }
  }

  function renderQr(payload) {
    if (!window.QRCode) {
      setStatus("QR library gagal dimuat. Periksa koneksi internet perangkat display.");
      return;
    }
    elements.qr.replaceChildren();
    new QRCode(elements.qr, {
      text: payload,
      width: 300,
      height: 300,
      colorDark: "#1f1915",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.M
    });
  }

  function startRefreshLoop() {
    stopRefreshLoop();
    refreshTimer = window.setInterval(refreshChallenge, 30000);
  }

  function stopRefreshLoop() {
    if (refreshTimer) window.clearInterval(refreshTimer);
    refreshTimer = null;
  }

  elements.form.addEventListener("submit", pairDevice);

  if (readDeviceToken()) {
    showDisplay();
    refreshChallenge().then(startRefreshLoop);
  } else {
    showPairing();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && readDeviceToken()) refreshChallenge();
  });
})();
