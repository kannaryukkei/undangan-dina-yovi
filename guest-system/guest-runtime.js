(() => {
  "use strict";

  const pathMatch = window.location.pathname.match(/^\/i\/([^/]+)\/?$/i);
  const params = new URLSearchParams(window.location.search);
  const invitationToken = pathMatch ? decodeURIComponent(pathMatch[1]) : params.get("invite");
  if (!invitationToken) return;

  const API_URL = "/api/guest";
  const state = {
    token: invitationToken,
    invitation: null,
    ready: false,
    busy: false,
    scanMode: null,
    stream: null,
    raf: 0,
    video: null,
    canvas: null,
    context: null,
    scanInFlight: false,
    lastScanAt: 0,
    pendingKeys: new Map()
  };

  const byId = (id) => document.getElementById(id);
  const envOpenButton = byId("env-open-btn");
  const envGuestName = byId("env-guest-name");
  const statusSelects = [byId("rsvp-status"), byId("fb-rsvp-status")].filter(Boolean);
  const countSelects = new Map();

  function randomId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }

  function getIdempotencyKey(action, fingerprint) {
    const storageKey = "dz_pending_" + action + "_" + fingerprint;
    try {
      let key = sessionStorage.getItem(storageKey);
      if (!key) {
        key = randomId();
        sessionStorage.setItem(storageKey, key);
      }
      state.pendingKeys.set(action + ":" + fingerprint, storageKey);
      return key;
    } catch (_) {
      const mapKey = action + ":" + fingerprint;
      if (!state.pendingKeys.has(mapKey)) state.pendingKeys.set(mapKey, randomId());
      return state.pendingKeys.get(mapKey);
    }
  }

  function clearIdempotencyKey(action, fingerprint) {
    const mapKey = action + ":" + fingerprint;
    const storageKey = state.pendingKeys.get(mapKey);
    try { if (storageKey) sessionStorage.removeItem(storageKey); } catch (_) {}
    state.pendingKeys.delete(mapKey);
  }

  async function api(action, payload) {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ action, token: state.token, ...payload })
    });
    let result;
    try { result = await response.json(); }
    catch (_) { throw new Error("Respons server tidak dapat dibaca. Coba lagi."); }
    if (!response.ok || !result || result.ok !== true) {
      const error = new Error(result && result.message ? result.message : "Permintaan belum berhasil.");
      error.code = result && result.code ? result.code : "REQUEST_FAILED";
      throw error;
    }
    return result.data || {};
  }

  function statusToScope(value) {
    if (value === "Hadir (Akad & Resepsi)") return "BOTH";
    if (value === "Hadir (Resepsi)") return "RECEPTION_ONLY";
    return "NONE";
  }

  // Mirrors normalizePhoneNumber_ in apps-script/Code.gs. Returns the
  // canonical number, "" when empty, or null when invalid.
  function normalizePhoneNumber(raw) {
    const cleaned = String(raw || "").replace(/[\s().\-]/g, "");
    if (!cleaned) return "";
    let digits = cleaned;
    if (digits.charAt(0) === "+") {
      digits = digits.slice(1);
      if (!/^\d{8,15}$/.test(digits)) return null;
      return "+" + digits;
    }
    if (/^0\d{8,14}$/.test(digits)) return "+62" + digits.slice(1);
    if (/^62\d{8,13}$/.test(digits)) return "+" + digits;
    if (/^\d{8,15}$/.test(digits)) return "+" + digits;
    return null;
  }

  function prefillPhoneControls() {
    if (!state.invitation) return;
    [["rsvp-phone", "rsvp-wa-optin"], ["fb-rsvp-phone", "fb-rsvp-wa-optin"]].forEach(([phoneId, optInId]) => {
      const phone = byId(phoneId);
      const optIn = byId(optInId);
      if (phone) phone.value = String(state.invitation.phoneNumber || "");
      if (optIn) optIn.checked = state.invitation.whatsappOptIn === true;
    });
  }

  function scopeToStatus(scope) {
    if (scope === "BOTH") return "Hadir (Akad & Resepsi)";
    if (scope === "RECEPTION_ONLY") return "Hadir (Resepsi)";
    if (scope === "NONE") return "Berhalangan Hadir";
    return "";
  }

  function fingerprint(parts) {
    return parts.map((part) => String(part || "")).join("|");
  }

  function updateGuestName(name) {
    const clean = String(name || "").trim() || "Tamu Undangan";
    if (envGuestName) envGuestName.textContent = clean;
    ["rsvp-name", "fb-rsvp-name"].forEach((id) => {
      const input = byId(id);
      if (input) {
        input.value = clean;
        input.readOnly = true;
        input.setAttribute("aria-label", "Nama penerima undangan");
      }
    });
  }

  function insertCountSelector(formId, statusId, countId) {
    const form = byId(formId);
    const status = byId(statusId);
    if (!form || !status || countSelects.has(formId)) return;
    const wrapper = document.createElement("div");
    wrapper.className = "guest-count-control";
    const label = document.createElement("label");
    label.htmlFor = countId;
    label.textContent = "Jumlah tamu yang hadir";
    const select = document.createElement("select");
    select.id = countId;
    select.className = status.className;
    wrapper.append(label, select);
    status.insertAdjacentElement("afterend", wrapper);
    countSelects.set(formId, { wrapper, select });
  }

  function configureCountSelectors() {
    const max = Math.max(1, Number(state.invitation.invitedCount || 1));
    [["rsvp-form", "rsvp-status", "rsvp-count"], ["fb-rsvp-form", "fb-rsvp-status", "fb-rsvp-count"]].forEach(([formId, statusId, countId]) => {
      insertCountSelector(formId, statusId, countId);
      const control = countSelects.get(formId);
      if (!control) return;
      control.select.replaceChildren();
      for (let count = 1; count <= max; count++) {
        const option = document.createElement("option");
        option.value = String(count);
        option.textContent = count + (count === 1 ? " orang" : " orang");
        control.select.appendChild(option);
      }
      control.select.value = String(Math.max(1, Math.min(max, Number(state.invitation.rsvpCount || max))));
      control.wrapper.hidden = max <= 1;
      const status = byId(statusId);
      if (status) {
        if (state.invitation.rsvpStatus !== "PENDING") {
          status.value = scopeToStatus(state.invitation.attendanceScope) || status.value;
        }
        if (status.dataset.guestCountHandler !== "1") {
          status.addEventListener("change", () => {
            control.select.disabled = statusToScope(status.value) === "NONE";
          });
          status.dataset.guestCountHandler = "1";
        }
        control.select.disabled = statusToScope(status.value) === "NONE";
      }
    });
  }

  function setPanelStatus(message, isError) {
    const target = byId("guest-ops-status");
    if (!target) return;
    target.textContent = message || "";
    target.classList.toggle("guest-ops-error", Boolean(isError));
  }

  function setFormStatus(form, message, isError) {
    if (!form) return;
    let target = document.getElementById("guest-status-" + form.id);
    if (!target) {
      target = document.createElement("p");
      target.id = "guest-status-" + form.id;
      target.className = "guest-form-status";
      target.setAttribute("role", "status");
      form.insertAdjacentElement("afterend", target);
    }
    target.textContent = message || "";
    target.classList.toggle("guest-ops-error", Boolean(isError));
  }

  function safeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function formatTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) +
      " · " + date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  function renderGuestbook(entries) {
    ["wishes-list", "fb-wishes-list"].forEach((id) => {
      const list = byId(id);
      if (!list) return;
      list.replaceChildren();
      if (!entries || !entries.length) {
        list.appendChild(safeNode("div", "wish-item", "Jadilah yang pertama menuliskan doa restu untuk Dina & Zulfan."));
        return;
      }
      entries.forEach((entry) => {
        const item = safeNode("div", "wish-item");
        const head = safeNode("div", "wish-head");
        const name = safeNode("div", "wish-name", entry.displayName || "Tamu Undangan");
        const time = safeNode("div", "wish-time", formatTime(entry.createdAt));
        const message = safeNode("div", "wish-msg", entry.message || "");
        head.appendChild(name);
        item.append(head, time, message);
        list.appendChild(item);
      });
    });
    const pager = byId("wishes-pager");
    if (pager) pager.replaceChildren();
  }

  function configureOperationsPanel() {
    const panel = byId("guest-operations-panel");
    if (!panel) return;
    panel.classList.add("is-visible");
    const checkIn = byId("guest-open-checkin");
    const souvenir = byId("guest-open-souvenir");
    const retry = byId("guest-retry-service");
    const checkedIn = Number(state.invitation.checkedInCount || 0) > 0;
    const remaining = Number(state.invitation.souvenirRemaining || 0);
    if (checkIn) checkIn.disabled = checkedIn || state.invitation.rsvpStatus === "DECLINED";
    if (souvenir) souvenir.disabled = !checkedIn || remaining <= 0;
    if (retry) retry.hidden = true;
    const checkStatus = checkedIn ? "Check-in sudah tercatat." : "Belum check-in.";
    const souvenirStatus = remaining <= 0 ? "Jatah souvenir sudah habis." : remaining + " souvenir tersisa.";
    setPanelStatus(checkStatus + " " + souvenirStatus, false);
  }

  function showUnavailablePanel(error) {
    const panel = byId("guest-operations-panel");
    if (!panel) return;
    panel.classList.add("is-visible");
    const checkIn = byId("guest-open-checkin");
    const souvenir = byId("guest-open-souvenir");
    const retry = byId("guest-retry-service");
    if (checkIn) checkIn.disabled = true;
    if (souvenir) souvenir.disabled = true;
    if (retry) retry.hidden = error && error.code === "INVALID_TOKEN";
    setPanelStatus(
      (error && error.message ? error.message : "Layanan tamu belum tersedia.") +
      " Undangan tetap bisa dibuka. Coba sambungkan kembali sebelum menggunakan fitur tamu.",
      true
    );
  }

  async function resolveInvitation() {
    const data = await api("resolveInvitation", {});
    if (!data.invitation) throw new Error("Data undangan tidak ditemukan.");
    state.invitation = data.invitation;
    state.ready = true;
    updateGuestName(data.invitation.recipientName);
    configureCountSelectors();
    prefillPhoneControls();
    configureOperationsPanel();
    renderGuestbook(data.guestbook || []);
    return data.invitation;
  }

  function formPayload(form) {
    const isFallback = form.id === "fb-rsvp-form";
    const suffix = isFallback ? "fb-" : "";
    const status = byId(suffix + "rsvp-status");
    const wish = byId(suffix + "rsvp-wish");
    const countControl = countSelects.get(form.id);
    const scope = statusToScope(status ? status.value : "");
    const attendingCount = scope === "NONE" ? 0 : countControl ? Number(countControl.select.value) : Math.max(1, Number(state.invitation.invitedCount || 1));
    const phoneInput = byId(suffix + "rsvp-phone");
    const optInInput = byId(suffix + "rsvp-wa-optin");
    const optIn = optInInput ? optInInput.checked : false;
    const rawPhone = phoneInput ? phoneInput.value.trim() : "";
    let phoneNumber = "";
    let phoneError = "";
    if (optIn) {
      const normalized = normalizePhoneNumber(rawPhone);
      if (normalized === null) phoneError = "Nomor WhatsApp tidak valid. Gunakan 8\u201315 digit, boleh diawali +.";
      else if (!normalized) phoneError = "Isi nomor WhatsApp untuk mengaktifkan pengingat.";
      else phoneNumber = normalized;
    }
    // A phone typed without opt-in is ignored: never send a number the
    // guest did not consent to use for reminders.
    return {
      scope,
      attendingCount,
      message: wish ? wish.value.trim() : "",
      phoneNumber,
      whatsappOptIn: optIn,
      phoneError
    };
  }

  function attachInvitationForm(formId) {
    const form = byId(formId);
    if (!form) return;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (!state.ready) {
        setFormStatus(form, "Fitur RSVP dan buku tamu belum terhubung. Undangan tetap bisa dibuka; gunakan Coba Sambungkan Lagi.", true);
        return;
      }
      if (state.busy) return;

      const values = formPayload(form);
      if (!values.scope || !values.message) return;
      if (values.phoneError) {
        setFormStatus(form, values.phoneError, true);
        return;
      }
      state.busy = true;
      setFormStatus(form, "Menyimpan konfirmasi dan ucapan...", false);
      const submitButton = form.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      const rsvpFingerprint = fingerprint([values.scope, values.attendingCount, values.whatsappOptIn, values.phoneNumber]);
      const wishFingerprint = fingerprint([values.message]);
      let rsvpKey = "";
      let wishKey = "";
      try {
        rsvpKey = getIdempotencyKey("RSVP", rsvpFingerprint);
        await api("submitRsvp", {
          attendanceScope: values.scope,
          attendingCount: values.attendingCount,
          phoneNumber: values.phoneNumber,
          whatsappOptIn: values.whatsappOptIn,
          idempotencyKey: rsvpKey
        });
        wishKey = getIdempotencyKey("GUESTBOOK", wishFingerprint);
        await api("submitGuestbook", {
          displayName: state.invitation.recipientName,
          message: values.message,
          idempotencyKey: wishKey
        });
        clearIdempotencyKey("RSVP", rsvpFingerprint);
        clearIdempotencyKey("GUESTBOOK", wishFingerprint);

        const wish = byId(form.id === "fb-rsvp-form" ? "fb-rsvp-wish" : "rsvp-wish");
        if (wish) wish.value = "";
        setPanelStatus("RSVP tersimpan. Ucapan terkirim dan menunggu moderasi.", false);
        setFormStatus(form, "Konfirmasi kehadiran tersimpan. Ucapan masuk dan menunggu persetujuan.", false);
        if (window.showToast) window.showToast("RSVP & Ucapan Tersimpan");
        await resolveInvitation();
      } catch (error) {
        setPanelStatus(error.message, true);
        setFormStatus(form, error.message, true);
        if (window.showToast) window.showToast(error.message);
      } finally {
        state.busy = false;
        if (submitButton) submitButton.disabled = false;
      }
    }, true);
  }

  const modal = byId("guest-scanner-modal");
  const video = byId("guest-scanner-video");
  const canvas = byId("guest-scanner-canvas");
  const scannerStatus = byId("guest-scanner-status");
  const manualInput = byId("guest-scanner-manual-input");
  const manualButton = byId("guest-scanner-manual-submit");
  const quantityControl = byId("guest-scanner-quantity-control");
  const quantityLabel = byId("guest-scanner-quantity-label");
  const quantitySelect = byId("guest-scanner-quantity");

  function configureScannerQuantity(mode) {
    if (!quantityControl || !quantitySelect || !state.invitation) return;
    const invitation = state.invitation;
    const max = mode === "CHECK_IN"
      ? Math.max(1, Math.min(Number(invitation.rsvpStatus === "CONFIRMED" && invitation.rsvpCount > 0 ? invitation.rsvpCount : invitation.invitedCount || 1)))
      : Math.max(0, Number(invitation.souvenirRemaining || 0));
    quantitySelect.replaceChildren();
    if (quantityLabel) quantityLabel.textContent = mode === "CHECK_IN" ? "Jumlah orang yang hadir" : "Jumlah souvenir yang diambil";
    for (let value = 1; value <= max; value++) {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = value + (mode === "CHECK_IN" ? (value === 1 ? " orang" : " orang") : (value === 1 ? " buah" : " buah"));
      quantitySelect.appendChild(option);
    }
    const preferred = mode === "CHECK_IN"
      ? Number(invitation.rsvpCount || invitation.invitedCount || 1)
      : 1;
    quantitySelect.value = String(Math.max(1, Math.min(max || 1, preferred)));
    quantityControl.hidden = max <= 1;
    quantitySelect.disabled = max <= 0;
  }

  function setScannerStatus(message, isError) {
    if (!scannerStatus) return;
    scannerStatus.textContent = message || "";
    scannerStatus.classList.toggle("guest-ops-error", Boolean(isError));
  }

  function stopCamera() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (state.stream) {
      state.stream.getTracks().forEach((track) => track.stop());
      state.stream = null;
    }
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }

  async function openScanner(mode) {
    state.scanMode = mode;
    if (modal) modal.hidden = false;
    const title = byId("guest-scanner-title");
    if (title) title.textContent = mode === "CHECK_IN" ? "Scan Check-in" : "Scan Souvenir";
    configureScannerQuantity(mode);
    setScannerStatus(mode === "CHECK_IN" ? "Arahkan kamera ke QR Check-in di lokasi acara." : "Arahkan kamera ke QR Souvenir di lokasi acara.", false);
    if (manualInput) manualInput.value = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScannerStatus("Browser tidak mendukung akses kamera. Gunakan kode manual di bawah.", true);
      return;
    }
    if (!window.jsQR) {
      setScannerStatus("Komponen pemindai QR belum termuat. Gunakan kode manual atau muat ulang halaman.", true);
      return;
    }
    try {
      stopCamera();
      state.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } }
      });
      video.srcObject = state.stream;
      await video.play();
      scanFrame();
    } catch (error) {
      const message = error && error.name === "NotAllowedError"
        ? "Izin kamera ditolak. Aktifkan izin kamera atau gunakan kode manual."
        : "Kamera tidak dapat diakses. Gunakan kode manual.";
      setScannerStatus(message, true);
    }
  }

  function scanFrame() {
    if (!state.stream || !video || video.readyState < 2 || state.scanInFlight) {
      state.raf = requestAnimationFrame(scanFrame);
      return;
    }
    const now = Date.now();
    if (now - state.lastScanAt < 110) {
      state.raf = requestAnimationFrame(scanFrame);
      return;
    }
    state.lastScanAt = now;
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const scale = sourceWidth > 720 ? 720 / sourceWidth : 1;
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    if (width && height) {
      canvas.width = width;
      canvas.height = height;
      state.context = state.context || canvas.getContext("2d", { willReadFrequently: true });
      state.context.drawImage(video, 0, 0, width, height);
      const pixels = state.context.getImageData(0, 0, width, height);
      const code = window.jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "dontInvert" });
      if (code && code.data) {
        processStationPayload(code.data);
        return;
      }
    }
    state.raf = requestAnimationFrame(scanFrame);
  }

  async function processStationPayload(payload) {
    if (state.scanInFlight) return;
    state.scanInFlight = true;
    stopCamera();
    setScannerStatus("Memvalidasi QR dan menyimpan transaksi...", false);
    try {
      const rawPayload = String(payload || "").trim();
      const parts = rawPayload.split("|");
      const expected = state.scanMode;
      const isManualCode = /^\d{6}$/.test(rawPayload);
      if (!isManualCode && (parts.length !== 7 || parts[0] !== "DZ1" || parts[1] !== expected)) {
        throw Object.assign(new Error("QR tidak sesuai. Pastikan Anda memindai QR di lokasi yang benar."), { code: "WRONG_STATION" });
      }
      const idemAction = expected === "CHECK_IN" ? "CHECK_IN" : "SOUVENIR";
      // Reuse the same pending key even if the station QR rotates after an
      // uncertain network response. The key is cleared only after success.
      const idemFingerprint = fingerprint([state.token, idemAction]);
      const idem = getIdempotencyKey(idemAction, idemFingerprint);
      if (expected === "CHECK_IN") {
        if (state.invitation.rsvpStatus === "DECLINED") throw new Error("Undangan ini tercatat berhalangan hadir.");
        await api("checkIn", {
          challenge: rawPayload,
          attendingCount: Math.max(1, Number(quantitySelect && !quantityControl.hidden ? quantitySelect.value : state.invitation.rsvpCount || state.invitation.invitedCount || 1)),
          idempotencyKey: idem
        });
        setScannerStatus("Check-in berhasil dicatat.", false);
      } else {
        if (Number(state.invitation.checkedInCount || 0) <= 0) throw new Error("Lakukan check-in terlebih dahulu.");
        if (Number(state.invitation.souvenirRemaining || 0) <= 0) throw new Error("Jatah souvenir undangan ini sudah habis.");
        await api("claimSouvenir", {
          challenge: rawPayload,
          quantity: Math.max(1, Number(quantitySelect && !quantityControl.hidden ? quantitySelect.value : 1)),
          idempotencyKey: idem
        });
        setScannerStatus("Pengambilan 1 souvenir berhasil dicatat.", false);
      }
      clearIdempotencyKey(idemAction, idemFingerprint);
      await resolveInvitation();
      setTimeout(closeScanner, 1500);
    } catch (error) {
      setScannerStatus(error.message, true);
    } finally {
      state.scanInFlight = false;
    }
  }

  function closeScanner() {
    stopCamera();
    state.scanMode = null;
    state.scanInFlight = false;
    if (modal) modal.hidden = true;
  }

  if (byId("guest-open-checkin")) byId("guest-open-checkin").addEventListener("click", () => openScanner("CHECK_IN"));
  if (byId("guest-open-souvenir")) byId("guest-open-souvenir").addEventListener("click", () => openScanner("SOUVENIR"));
  if (byId("guest-scanner-start")) byId("guest-scanner-start").addEventListener("click", () => {
    if (state.scanMode) openScanner(state.scanMode);
    else setScannerStatus("Pilih Check-in atau Souvenir terlebih dahulu.", true);
  });
  if (byId("guest-scanner-stop")) byId("guest-scanner-stop").addEventListener("click", () => {
    stopCamera();
    setScannerStatus("Kamera dimatikan.", false);
  });
  if (byId("guest-scanner-close")) byId("guest-scanner-close").addEventListener("click", closeScanner);
  if (modal) modal.addEventListener("click", (event) => { if (event.target === modal) closeScanner(); });
  if (manualButton) manualButton.addEventListener("click", () => {
    const payload = manualInput ? manualInput.value.trim() : "";
    if (!payload) {
      setScannerStatus("Masukkan payload QR terlebih dahulu.", true);
      return;
    }
    processStationPayload(payload);
  });

  attachInvitationForm("rsvp-form");
  attachInvitationForm("fb-rsvp-form");

  const retryServiceButton = byId("guest-retry-service");
  if (retryServiceButton) retryServiceButton.addEventListener("click", async () => {
    retryServiceButton.disabled = true;
    setPanelStatus("Mencoba menghubungkan layanan tamu...", false);
    try {
      await resolveInvitation();
    } catch (error) {
      showUnavailablePanel(error);
    } finally {
      retryServiceButton.disabled = false;
    }
  });

  (async () => {
    try {
      await resolveInvitation();
    } catch (error) {
      updateGuestName("Tamu Undangan");
      showUnavailablePanel(error);
    }
  })();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") stopCamera();
  });
  window.addEventListener("pagehide", stopCamera);

  window.DinaZulfanGuest = Object.freeze({
    getInvitation: () => state.invitation ? { ...state.invitation } : null,
    refresh: resolveInvitation,
    closeScanner
  });
})();
