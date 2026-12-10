/**
 * Dina & Zulfan Guest Operations
 * Google Apps Script backend, bound to the private event spreadsheet.
 *
 * Public calls are accepted only through the Netlify Function gateway.
 * The gateway secret and HMAC signing secret live in Script Properties.
 */

const GO_SCHEMA = {
  CONFIG: ["key", "value", "description", "updated_at"],
  IMPORT_STAGING: ["recipient_name", "group_label", "invited_count", "souvenir_quota", "category", "external_ref", "validation_status", "validation_error"],
  INVITATIONS: ["invitation_id", "external_ref", "token_hash", "token_version", "recipient_name", "group_label", "invited_count", "souvenir_quota", "rsvp_status", "attendance_scope", "rsvp_count", "checked_in_count", "souvenir_claimed_count", "category", "is_active", "created_at", "updated_at", "phone_number", "whatsapp_opt_in", "whatsapp_opt_in_at"],
  TRANSACTIONS: ["transaction_id", "idempotency_key", "invitation_id", "action", "quantity", "station_id", "challenge_id", "details_json", "result", "rejection_code", "created_at", "source"],
  QR_CHALLENGES: ["challenge_id", "station_id", "issued_at", "expires_at", "nonce_hash", "manual_code_hash", "status", "created_at"],
  STATION_DEVICES: ["device_id", "station_id", "pairing_code_hash", "pairing_expires_at", "device_token_hash", "is_active", "paired_at", "last_seen_at", "revoked_at"],
  GUESTBOOK: ["entry_id", "idempotency_key", "invitation_id", "display_name", "message", "moderation_status", "created_at", "moderated_at", "moderated_by"],
  IMPORT_LOGS: ["batch_id", "source_name", "rows_seen", "rows_created", "rows_rejected", "rows_flagged", "created_at", "summary"],
  AUDIT_LOG: ["audit_id", "actor", "action", "target_type", "target_id", "result", "metadata", "created_at"],
  DASHBOARD: ["metric", "value", "notes"]
};

const GO_DEFAULT_CONFIG = [
  ["TIMEZONE", "Asia/Jakarta", "Timezone used for guest-facing event times."],
  ["SITE_URL", "", "Canonical invitation website URL, for example https://your-site.netlify.app."],
  ["RSVP_CUTOFF_ISO", "", "Optional ISO 8601 cutoff for RSVP changes."],
  ["CHECKIN_START_ISO", "", "Required ISO 8601 check-in opening time."],
  ["CHECKIN_END_ISO", "", "Required ISO 8601 check-in closing time."],
  ["SOUVENIR_START_ISO", "", "Required ISO 8601 souvenir collection opening time."],
  ["SOUVENIR_END_ISO", "", "Required ISO 8601 souvenir collection closing time."],
  ["CHALLENGE_TTL_SECONDS", "60", "Lifetime of a signed station QR challenge."],
  ["REQUIRE_RSVP_FOR_CHECKIN", "FALSE", "If TRUE, only confirmed RSVPs can check in."],
  ["GUESTBOOK_MAX_PER_HOUR", "3", "Maximum guestbook submissions per invitation per rolling hour."]
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Guest Operations")
    .addItem("1. Setup / verify database tabs", "setupGuestOperations")
    .addItem("Refresh dashboard", "refreshGuestDashboard")
    .addSeparator()
    .addItem("Validate import staging", "validateGuestImport")
    .addItem("Import valid guests", "importValidGuests")
    .addItem("Generate missing invitation links", "generateMissingInvitationLinks")
    .addItem("Reissue one invitation link", "reissueInvitationLink")
    .addSeparator()
    .addItem("Create station pairing code", "createStationPairingCode")
    .addItem("Revoke station device", "revokeStationDevice")
    .addToUi();
}

function setupGuestOperations() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Open the event Google Sheet before running setup.");
  const props = PropertiesService.getScriptProperties();
  props.setProperty("SPREADSHEET_ID", ss.getId());

  Object.keys(GO_SCHEMA).forEach(function (name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    const expected = GO_SCHEMA[name];
    const lastCol = Math.max(sheet.getLastColumn(), expected.length);
    const current = sheet.getLastRow() > 0
      ? sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0].slice(0, expected.length)
      : [];
    if (current.length === 0 || current.every(function (v) { return !v; })) {
      sheet.getRange(1, 1, 1, expected.length).setValues([expected]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, expected.length).setFontWeight("bold");
    } else if (expected.some(function (header, i) { return current[i] !== header; })) {
      throw new Error("Header mismatch in tab " + name + ". No existing data was overwritten.");
    }
  });

  const config = ss.getSheetByName("CONFIG");
  const existingKeys = new Set(readObjectsFromSheet_(config).map(function (r) { return String(r.key); }));
  GO_DEFAULT_CONFIG.forEach(function (row) {
    if (!existingKeys.has(row[0])) {
      config.appendRow([row[0], row[1], row[2], nowIso_()]);
    }
  });
  refreshGuestDashboard();

  let gatewaySecret = props.getProperty("GATEWAY_SHARED_SECRET");
  let createdSecret = false;
  if (!gatewaySecret) {
    gatewaySecret = randomToken_();
    props.setProperty("GATEWAY_SHARED_SECRET", gatewaySecret);
    createdSecret = true;
  }
  if (!props.getProperty("STATION_HMAC_SECRET")) {
    props.setProperty("STATION_HMAC_SECRET", randomToken_() + randomToken_());
  }

  const message = createdSecret
    ? "Database tabs are ready. Copy this gateway secret into Netlify as GUEST_GAS_GATEWAY_SECRET. It is shown only now:\n\n" + gatewaySecret + "\n\nDo not put it in frontend code or GitHub."
    : "Database tabs are ready. Existing secrets were preserved. If the gateway secret is unavailable, rotate it before deployment.";
  SpreadsheetApp.getUi().alert("Guest Operations setup", message, SpreadsheetApp.getUi().ButtonSet.OK);
}


function refreshGuestDashboard() {
  const sheet = db_().getSheetByName("DASHBOARD");
  const rows = [
    ["Total invitation units", "=COUNTA(INVITATIONS!A2:A)", "One row can represent one person or one household."],
    ["Active invitations", '=COUNTIF(INVITATIONS!O2:O, TRUE)', "Invitations currently enabled."],
    ["People invited", "=SUM(INVITATIONS!G2:G)", "Total maximum guest allowance."],
    ["Confirmed RSVPs", '=COUNTIF(INVITATIONS!I2:I, "CONFIRMED")', "Invitation units with confirmed attendance."],
    ["Declined RSVPs", '=COUNTIF(INVITATIONS!I2:I, "DECLINED")', "Invitation units marked unable to attend."],
    ["Expected attendees", "=SUM(INVITATIONS!K2:K)", "Total people currently confirmed."],
    ["Checked-in invitations", '=COUNTIF(INVITATIONS!L2:L, ">0")', "Invitation units with a recorded check-in."],
    ["Checked-in attendees", "=SUM(INVITATIONS!L2:L)", "Total people recorded at check-in."],
    ["Souvenir quota", "=SUM(INVITATIONS!H2:H)", "Maximum souvenir allocation."],
    ["Souvenirs claimed", "=SUM(INVITATIONS!M2:M)", "Recorded souvenir claims."],
    ["Souvenirs remaining", "=MAX(0, SUM(INVITATIONS!H2:H)-SUM(INVITATIONS!M2:M))", "Remaining entitlement, not a physical inventory count."],
    ["Guestbook pending", '=COUNTIF(GUESTBOOK!F2:F, "PENDING")', "Messages awaiting moderation."],
    ["Guestbook approved", '=COUNTIF(GUESTBOOK!F2:F, "APPROVED")', "Messages allowed to display publicly."],
    ["Guestbook hidden", '=COUNTIF(GUESTBOOK!F2:F, "HIDDEN")', "Messages hidden by an administrator."]
  ];
  sheet.clearContents();
  sheet.getRange(1, 1, 1, 3).setValues([GO_SCHEMA.DASHBOARD]);
  sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#3A2B1E").setFontColor("#FFFFFF");
  sheet.getRange(2, 2, rows.length, 1).setNumberFormat("#,##0");
  sheet.autoResizeColumns(1, 3);
  SpreadsheetApp.getActive().toast("Dashboard refreshed.");
}

function validateGuestImport() {
  const sheet = db_().getSheetByName("IMPORT_STAGING");
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) {
    SpreadsheetApp.getActive().toast("No guest rows found in IMPORT_STAGING.");
    return;
  }
  const headers = values[0].map(String);
  const requiredHeaders = ["recipient_name", "invited_count", "souvenir_quota", "group_label", "category", "external_ref", "validation_status", "validation_error"];
  const missingHeaders = requiredHeaders.filter(function (header) { return headers.indexOf(header) < 0; });
  if (missingHeaders.length) throw new Error("IMPORT_STAGING is missing columns: " + missingHeaders.join(", "));
  const col = headerMap_(headers);
  const existingRefs = new Set(readObjects_("INVITATIONS").map(function (r) { return String(r.external_ref || "").trim(); }).filter(Boolean));
  const seen = new Set();
  const output = [];
  let valid = 0, rejected = 0, flagged = 0;

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every(function (v) { return v === "" || v === null; })) {
      output.push(["", ""]);
      continue;
    }
    const name = String(row[col.recipient_name] || "").trim();
    const invited = Number(row[col.invited_count]);
    const quotaRaw = row[col.souvenir_quota];
    const quota = quotaRaw === "" || quotaRaw === null ? invited : Number(quotaRaw);
    const ref = String(row[col.external_ref] || "").trim();
    const errors = [];
    const warnings = [];
    if (!ref) errors.push("external_ref is required for safe re-import");
    if (!name) errors.push("recipient_name is required");
    if (!Number.isInteger(invited) || invited < 1) errors.push("invited_count must be an integer >= 1");
    if (!Number.isInteger(quota) || quota < 0) errors.push("souvenir_quota must be an integer >= 0");
    if (ref && (existingRefs.has(ref) || seen.has(ref))) errors.push("external_ref already exists");
    if (ref) seen.add(ref);
    const status = errors.length ? "REJECTED" : "VALID";
    if (status === "VALID") valid++; else rejected++;
    if (warnings.length) flagged++;
    output.push([status, errors.concat(warnings).join("; ")]);
  }

  const statusCol = col.validation_status + 1;
  const errorCol = col.validation_error + 1;
  if (statusCol < 1 || errorCol < 1) throw new Error("IMPORT_STAGING headers are incomplete. Run setup first.");
  sheet.getRange(2, statusCol, output.length, 1).setValues(output.map(function (r) { return [r[0]]; }));
  sheet.getRange(2, errorCol, output.length, 1).setValues(output.map(function (r) { return [r[1]]; }));
  SpreadsheetApp.getActive().toast("Validation complete — valid: " + valid + ", rejected: " + rejected + ", flagged: " + flagged);
}

function importValidGuests() {
  validateGuestImport();
  const ss = db_();
  const staging = readObjects_("IMPORT_STAGING");
  const invitationsSheet = ss.getSheetByName("INVITATIONS");
  const headers = invitationsSheet.getRange(1, 1, 1, invitationsSheet.getLastColumn()).getValues()[0].map(String);
  const now = nowIso_();
  const newRecords = [];
  let rejected = 0, flagged = 0;

  staging.forEach(function (r) {
    if (!r.recipient_name && !r.invited_count) return;
    if (String(r.validation_status) !== "VALID") {
      rejected++;
      if (String(r.validation_error || "").indexOf("external_ref is empty") >= 0) flagged++;
      return;
    }
    const invited = Number(r.invited_count);
    const quota = r.souvenir_quota === "" || r.souvenir_quota === null ? invited : Number(r.souvenir_quota);
    const record = {
      invitation_id: uuid_(),
      external_ref: String(r.external_ref || "").trim(),
      token_hash: "",
      token_version: 0,
      recipient_name: safeSheetText_(r.recipient_name),
      group_label: safeSheetText_(r.group_label || ""),
      invited_count: invited,
      souvenir_quota: quota,
      rsvp_status: "PENDING",
      attendance_scope: "NONE",
      rsvp_count: 0,
      checked_in_count: 0,
      souvenir_claimed_count: 0,
      category: safeSheetText_(r.category || ""),
      is_active: true,
      created_at: now,
      updated_at: now,
      phone_number: "",
      whatsapp_opt_in: false,
      whatsapp_opt_in_at: ""
    };
    newRecords.push(headers.map(function (header) {
      return Object.prototype.hasOwnProperty.call(record, header) ? record[header] : "";
    }));
  });

  if (newRecords.length) {
    invitationsSheet.getRange(invitationsSheet.getLastRow() + 1, 1, newRecords.length, headers.length).setValues(newRecords);
  }

  appendObject_("IMPORT_LOGS", {
    batch_id: uuid_(),
    source_name: "IMPORT_STAGING",
    rows_seen: staging.length,
    rows_created: newRecords.length,
    rows_rejected: rejected,
    rows_flagged: flagged,
    created_at: now,
    summary: "Imported from IMPORT_STAGING."
  });
  SpreadsheetApp.getActive().toast("Imported " + newRecords.length + " invitations. Rejected: " + rejected + ".");
}

function generateMissingInvitationLinks() {
  const siteUrl = String(getConfig_("SITE_URL") || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\//i.test(siteUrl) || siteUrl.indexOf("your-site") >= 0) {
    throw new Error("Set CONFIG.SITE_URL to the deployed HTTPS website URL before generating links.");
  }

  const sheet = db_().getSheetByName("INVITATIONS");
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2) {
    SpreadsheetApp.getActive().toast("No invitations found.");
    return;
  }

  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const col = headerMap_(headers);
  const values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const exported = [];
  const now = nowIso_();

  values.forEach(function (row) {
    const invitationId = String(row[col.invitation_id] || "");
    if (!invitationId || !truthy_(row[col.is_active]) || String(row[col.token_hash] || "").trim()) return;
    const token = invitationLinkToken_(row[col.recipient_name], row[col.external_ref]);
    const nextVersion = Number(row[col.token_version] || 0) + 1;
    row[col.token_hash] = sha256Hex_(token);
    row[col.token_version] = nextVersion;
    row[col.updated_at] = now;
    exported.push([
      row[col.recipient_name],
      row[col.group_label],
      row[col.invited_count],
      row[col.souvenir_quota],
      siteUrl + "/i/" + encodeURIComponent(token),
      nextVersion
    ]);
  });

  if (!exported.length) {
    SpreadsheetApp.getActive().toast("No invitations are missing links.");
    return;
  }

  const csvRows = [["recipient_name", "group_label", "invited_count", "souvenir_quota", "invitation_url", "token_version"]].concat(exported);
  const csv = csvRows.map(function (row) { return row.map(csvCell_).join(","); }).join("\r\n");
  const file = DriveApp.createFile("dina-zulfan-invitation-links-" + Date.now() + ".csv", csv, MimeType.CSV);

  // Create the one-time raw-link export before persisting hashes. If the
  // spreadsheet write fails, trash the export so no token is orphaned.
  try {
    sheet.getRange(2, 1, values.length, lastCol).setValues(values);
  } catch (error) {
    file.setTrashed(true);
    throw error;
  }

  SpreadsheetApp.getUi().alert("Invitation links generated", "A one-time CSV export was created in your Google Drive:\n\n" + file.getUrl() + "\n\nRaw links are not stored in the database. Keep this export private.", SpreadsheetApp.getUi().ButtonSet.OK);
}

function reissueInvitationLink() {
  const ui = SpreadsheetApp.getUi();
  const prompt = ui.prompt("Reissue invitation link", "Enter the invitation_id from INVITATIONS. The previous link will stop working.", ui.ButtonSet.OK_CANCEL);
  if (prompt.getSelectedButton() !== ui.Button.OK) return;
  const invitationId = String(prompt.getResponseText() || "").trim();
  const invitation = findObject_("INVITATIONS", "invitation_id", invitationId);
  if (!invitation || !truthy_(invitation.is_active)) {
    ui.alert("Active invitation not found.");
    return;
  }

  const siteUrl = String(getConfig_("SITE_URL") || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\//i.test(siteUrl) || siteUrl.indexOf("your-site") >= 0) {
    throw new Error("Set CONFIG.SITE_URL to the deployed HTTPS website URL before generating links.");
  }

  const token = invitationLinkToken_(invitation.recipient_name, invitation.external_ref);
  const newVersion = Number(invitation.token_version || 0) + 1;
  const url = siteUrl + "/i/" + encodeURIComponent(token);
  const csv = [["recipient_name", "invitation_url", "token_version"], [invitation.recipient_name, url, newVersion]]
    .map(function (row) { return row.map(csvCell_).join(","); }).join("\r\n");
  const file = DriveApp.createFile("dina-zulfan-reissued-link-" + Date.now() + ".csv", csv, MimeType.CSV);
  try {
    updateObject_("INVITATIONS", invitation._row, {
      token_hash: sha256Hex_(token),
      token_version: newVersion,
      updated_at: nowIso_()
    });
  } catch (error) {
    file.setTrashed(true);
    throw error;
  }
  appendAudit_("ADMIN", "REISSUE_INVITATION_LINK", "INVITATION", invitationId, "SUCCESS", { tokenVersion: newVersion });
  ui.alert("Invitation link reissued", "The previous URL is now invalid. A private CSV containing the new link was created:\n\n" + file.getUrl(), ui.ButtonSet.OK);
}

function createStationPairingCode() {
  const ui = SpreadsheetApp.getUi();
  const stationPrompt = ui.prompt("Create station pairing code", "Enter CHECK_IN or SOUVENIR", ui.ButtonSet.OK_CANCEL);
  if (stationPrompt.getSelectedButton() !== ui.Button.OK) return;
  const station = String(stationPrompt.getResponseText() || "").trim().toUpperCase();
  if (station !== "CHECK_IN" && station !== "SOUVENIR") {
    ui.alert("Station must be CHECK_IN or SOUVENIR.");
    return;
  }
  const code = randomToken_().slice(0, 12).toUpperCase();
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  appendObject_("STATION_DEVICES", {
    device_id: uuid_(),
    station_id: station,
    pairing_code_hash: sha256Hex_(code),
    pairing_expires_at: expires,
    device_token_hash: "",
    is_active: false,
    paired_at: "",
    last_seen_at: "",
    revoked_at: ""
  });
  ui.alert("Pairing code — " + station, "Enter this code on the controlled station display within 10 minutes. It will be shown only once:\n\n" + code, ui.ButtonSet.OK);
}

function revokeStationDevice() {
  const ui = SpreadsheetApp.getUi();
  const prompt = ui.prompt("Revoke station device", "Enter the device_id shown in STATION_DEVICES.", ui.ButtonSet.OK_CANCEL);
  if (prompt.getSelectedButton() !== ui.Button.OK) return;
  const id = String(prompt.getResponseText() || "").trim();
  const device = findObject_("STATION_DEVICES", "device_id", id);
  if (!device) {
    ui.alert("Station device not found.");
    return;
  }
  updateObject_("STATION_DEVICES", device._row, { is_active: false, revoked_at: nowIso_() });
  ui.alert("Station device revoked.");
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(raw);
    const expected = PropertiesService.getScriptProperties().getProperty("GATEWAY_SHARED_SECRET");
    if (!expected || !constantTimeEqual_(String(body.gatewaySecret || ""), expected)) {
      return jsonOutput_({ ok: false, code: "UNAUTHORIZED_GATEWAY", message: "Request is not authorized.", data: null });
    }
    const action = String(body.action || "");
    let data;
    switch (action) {
      case "resolveInvitation":
        data = resolveInvitation_(body.token);
        break;
      case "submitRsvp":
        data = submitRsvp_(body);
        break;
      case "checkIn":
        data = checkIn_(body);
        break;
      case "claimSouvenir":
        data = claimSouvenir_(body);
        break;
      case "submitGuestbook":
        data = submitGuestbook_(body);
        break;
      case "pairStationDevice":
        data = pairStationDevice_(body);
        break;
      case "issueStationChallenge":
        data = issueStationChallenge_(body);
        break;
      default:
        return jsonOutput_({ ok: false, code: "UNKNOWN_ACTION", message: "Unsupported operation.", data: null });
    }
    return jsonOutput_({ ok: true, code: "OK", message: "Request completed.", data: data });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return jsonOutput_({
      ok: false,
      code: err && err.code ? err.code : "SERVER_ERROR",
      message: err && err.publicMessage ? err.publicMessage : "The request could not be completed.",
      data: null
    });
  }
}

function doGet() {
  return jsonOutput_({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Use the API gateway.", data: null });
}

function resolveInvitation_(token) {
  const invitation = findInvitationByToken_(token);
  if (!invitation || !truthy_(invitation.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
  const claimed = Number(invitation.souvenir_claimed_count || 0);
  const quota = Number(invitation.souvenir_quota || 0);
  return {
    invitation: {
      recipientName: String(invitation.recipient_name || ""),
      groupLabel: String(invitation.group_label || ""),
      invitedCount: Number(invitation.invited_count || 1),
      souvenirQuota: quota,
      rsvpStatus: String(invitation.rsvp_status || "PENDING"),
      attendanceScope: String(invitation.attendance_scope || "NONE"),
      rsvpCount: Number(invitation.rsvp_count || 0),
      checkedInCount: Number(invitation.checked_in_count || 0),
      souvenirClaimedCount: claimed,
      souvenirRemaining: Math.max(0, quota - claimed),
      phoneNumber: String(invitation.phone_number || ""),
      whatsappOptIn: truthy_(invitation.whatsapp_opt_in)
    },
    guestbook: getApprovedGuestbookEntries_()
  };
}

/**
 * Normalizes a guest-supplied phone number for WhatsApp reminders.
 * Returns a canonical E.164-style value, "" when nothing was supplied,
 * or null when the value is present but invalid. Indonesian numbers
 * starting with 0 are converted to +62.
 */
function normalizePhoneNumber_(raw) {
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

/**
 * Parses the optional WhatsApp opt-in fields of a submitRsvp request.
 * Returns null when the request carries no opt-in information (existing
 * phone fields are left untouched). Otherwise returns the requested
 * phone update. A phone number is never accepted without opt-in.
 */
function parsePhoneOptIn_(body) {
  const hasOptIn = body.whatsappOptIn !== undefined && body.whatsappOptIn !== null && body.whatsappOptIn !== "";
  const rawPhone = body.phoneNumber === undefined || body.phoneNumber === null ? "" : String(body.phoneNumber).trim();
  if (!hasOptIn && !rawPhone) return null;
  const wantsOptIn = body.whatsappOptIn === true || String(body.whatsappOptIn).toUpperCase() === "TRUE";
  if (rawPhone && !wantsOptIn) fail_("INVALID_INPUT", "Tick the WhatsApp reminder box to save a phone number.");
  if (wantsOptIn) {
    const phone = normalizePhoneNumber_(rawPhone);
    if (phone === null) fail_("INVALID_INPUT", "Enter a valid WhatsApp number (8-15 digits, optional leading +).");
    if (!phone) fail_("INVALID_INPUT", "Enter a WhatsApp number to enable reminders.");
    return { optIn: true, phoneNumber: phone };
  }
  return { optIn: false, phoneNumber: "" };
}

/**
 * Merges a parsed phone opt-in update into an INVITATIONS row update.
 * Only called when parsePhoneOptIn_ returned a value. The opt-in
 * timestamp is set only when opt-in flips from off to on.
 */
function applyPhoneUpdates_(updates, currentRow, phoneUpdates) {
  if (!phoneUpdates) return;
  updates.whatsapp_opt_in = phoneUpdates.optIn;
  if (phoneUpdates.optIn) {
    updates.phone_number = phoneUpdates.phoneNumber;
    if (!truthy_(currentRow.whatsapp_opt_in)) updates.whatsapp_opt_in_at = nowIso_();
  }
}

function submitRsvp_(body) {
  const invitation = findInvitationByToken_(body.token);
  if (!invitation || !truthy_(invitation.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
  const scope = String(body.attendanceScope || "");
  const attending = Number(body.attendingCount);
  const requestKey = String(body.idempotencyKey || "");
  if (["BOTH", "RECEPTION_ONLY", "NONE"].indexOf(scope) < 0) fail_("INVALID_INPUT", "Choose a valid attendance option.");
  if (!Number.isInteger(attending) || attending < 0 || attending > Number(invitation.invited_count)) fail_("INVALID_INPUT", "The attendance count is outside the invitation allowance.");
  if (scope === "NONE" && attending !== 0) fail_("INVALID_INPUT", "A declined RSVP must have zero attendees.");
  if (scope !== "NONE" && attending < 1) fail_("INVALID_INPUT", "At least one attendee is required.");
  if (!requestKey) fail_("INVALID_INPUT", "Missing request identifier.");
  const phoneUpdates = parsePhoneOptIn_(body);

  return withScriptLock_(function () {
    const duplicateRequest = findTransactionByIdempotency_(requestKey);
    if (duplicateRequest) {
      if (String(duplicateRequest.invitation_id) !== String(invitation.invitation_id) ||
          String(duplicateRequest.action) !== "RSVP" ||
          Number(duplicateRequest.quantity) !== attending) {
        fail_("DUPLICATE_REQUEST", "This request identifier was already used with different data.");
      }
      let savedDetails = {};
      try { savedDetails = JSON.parse(String(duplicateRequest.details_json || "{}")); } catch (_) {}
      if (String(savedDetails.attendanceScope || "") !== scope) {
        fail_("DUPLICATE_REQUEST", "This request identifier was already used with different data.");
      }
      const existing = findObject_("INVITATIONS", "invitation_id", invitation.invitation_id);
      const transactionTime = new Date(duplicateRequest.created_at).getTime();
      const invitationUpdateTime = existing ? new Date(existing.updated_at).getTime() : NaN;
      if (existing && truthy_(existing.is_active) &&
          (!Number.isFinite(invitationUpdateTime) || invitationUpdateTime < transactionTime)) {
        const duplicateUpdates = {
          rsvp_status: scope === "NONE" ? "DECLINED" : "CONFIRMED",
          attendance_scope: scope,
          rsvp_count: attending,
          updated_at: nowIso_()
        };
        applyPhoneUpdates_(duplicateUpdates, existing, phoneUpdates);
        updateObject_("INVITATIONS", existing._row, duplicateUpdates);
      }
      return transactionResult_(duplicateRequest, true);
    }

    const current = findObject_("INVITATIONS", "invitation_id", invitation.invitation_id);
    if (!current || !truthy_(current.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
    const cutoff = getConfig_("RSVP_CUTOFF_ISO");
    if (cutoff && Date.now() > new Date(cutoff).getTime()) fail_("RSVP_CLOSED", "The RSVP period has closed.");
    if (Number(current.checked_in_count || 0) > attending) {
      fail_("RSVP_CONFLICT", "The RSVP quantity cannot be lower than the number already checked in. Please contact the event team.");
    }

    const tx = appendTransaction_(current, "RSVP", attending, "RSVP", "", requestKey, { attendanceScope: scope });
    const invitationUpdates = {
      rsvp_status: scope === "NONE" ? "DECLINED" : "CONFIRMED",
      attendance_scope: scope,
      rsvp_count: attending,
      updated_at: nowIso_()
    };
    applyPhoneUpdates_(invitationUpdates, current, phoneUpdates);
    updateObject_("INVITATIONS", current._row, invitationUpdates);
    const auditMetadata = { scope: scope, attendingCount: attending };
    if (phoneUpdates) auditMetadata.whatsappOptIn = phoneUpdates.optIn;
    appendAudit_("GUEST", "SUBMIT_RSVP", "INVITATION", current.invitation_id, "SUCCESS", auditMetadata);
    return {
      transactionId: tx.transaction_id,
      rsvpStatus: scope === "NONE" ? "DECLINED" : "CONFIRMED",
      attendanceScope: scope,
      rsvpCount: attending,
      duplicate: false
    };
  });
}

function checkIn_(body) {
  const invitation = findInvitationByToken_(body.token);
  if (!invitation || !truthy_(invitation.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
  const quantity = Number(body.attendingCount);
  if (!Number.isInteger(quantity) || quantity < 1) fail_("INVALID_INPUT", "Enter a valid number of attendees.");
  const requestKey = String(body.idempotencyKey || "");
  if (!requestKey) fail_("INVALID_INPUT", "Missing request identifier.");

  return withScriptLock_(function () {
    const duplicateRequest = findTransactionByIdempotency_(requestKey);
    if (duplicateRequest) {
      if (String(duplicateRequest.invitation_id) !== String(invitation.invitation_id) ||
          String(duplicateRequest.action) !== "CHECK_IN" ||
          Number(duplicateRequest.quantity) !== quantity) fail_("DUPLICATE_REQUEST", "This request identifier was already used with different data.");
      updateInvitationCounters_(invitation.invitation_id);
      return transactionResult_(duplicateRequest, true);
    }
    assertEventWindow_("CHECKIN_START_ISO", "CHECKIN_END_ISO", "Check-in is not available right now.");
    const currentChallenge = validateStationChallenge_(body.challenge, "CHECK_IN");
    const current = findObject_("INVITATIONS", "invitation_id", invitation.invitation_id);
    if (!current || !truthy_(current.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
    if (String(current.rsvp_status) === "DECLINED") fail_("RSVP_REQUIRED", "This invitation was marked as unable to attend.");
    const maxAllowed = String(current.rsvp_status) === "CONFIRMED" && Number(current.rsvp_count) > 0
      ? Number(current.rsvp_count)
      : Number(current.invited_count);
    if (quantity > maxAllowed) fail_("INVALID_INPUT", "The attendee count exceeds this invitation's allowance.");
    if (String(getConfig_("REQUIRE_RSVP_FOR_CHECKIN")).toUpperCase() === "TRUE" && String(current.rsvp_status) !== "CONFIRMED") {
      fail_("RSVP_REQUIRED", "Please complete your RSVP before checking in.");
    }
    const accepted = readObjectsBy_("TRANSACTIONS", "invitation_id", current.invitation_id).filter(function (t) {
      return String(t.action) === "CHECK_IN" && String(t.result) === "ACCEPTED";
    });
    if (accepted.length) fail_("ALREADY_CHECKED_IN", "This invitation has already checked in.");
    const tx = appendTransaction_(current, "CHECK_IN", quantity, "CHECK_IN", currentChallenge.challengeId, requestKey);
    updateInvitationCounters_(current.invitation_id);
    appendAudit_("GUEST", "CHECK_IN", "INVITATION", current.invitation_id, "SUCCESS", { quantity: quantity });
    return transactionResult_(tx, false);
  });
}

function claimSouvenir_(body) {
  const invitation = findInvitationByToken_(body.token);
  if (!invitation || !truthy_(invitation.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
  const quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) fail_("INVALID_INPUT", "Enter a valid souvenir quantity.");
  const requestKey = String(body.idempotencyKey || "");
  if (!requestKey) fail_("INVALID_INPUT", "Missing request identifier.");

  return withScriptLock_(function () {
    const duplicateRequest = findTransactionByIdempotency_(requestKey);
    if (duplicateRequest) {
      if (String(duplicateRequest.invitation_id) !== String(invitation.invitation_id) ||
          String(duplicateRequest.action) !== "SOUVENIR" ||
          Number(duplicateRequest.quantity) !== quantity) fail_("DUPLICATE_REQUEST", "This request identifier was already used with different data.");
      updateInvitationCounters_(invitation.invitation_id);
      return transactionResult_(duplicateRequest, true);
    }
    assertEventWindow_("SOUVENIR_START_ISO", "SOUVENIR_END_ISO", "Souvenir collection is not available right now.");
    const currentChallenge = validateStationChallenge_(body.challenge, "SOUVENIR");
    const current = findObject_("INVITATIONS", "invitation_id", invitation.invitation_id);
    if (!current || !truthy_(current.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
    const invitationTransactions = readObjectsBy_("TRANSACTIONS", "invitation_id", current.invitation_id);
    const checkIns = invitationTransactions.filter(function (t) {
      return String(t.action) === "CHECK_IN" && String(t.result) === "ACCEPTED";
    });
    if (!checkIns.length) fail_("CHECKIN_REQUIRED", "Check in before collecting your souvenir.");
    const claimed = invitationTransactions.filter(function (t) {
      return String(t.action) === "SOUVENIR" && String(t.result) === "ACCEPTED";
    }).reduce(function (sum, t) { return sum + Number(t.quantity || 0); }, 0);
    const quota = Number(current.souvenir_quota || 0);
    if (claimed + quantity > quota) fail_("SOUVENIR_QUOTA_EXCEEDED", "The requested quantity exceeds the remaining souvenir allowance.");
    const tx = appendTransaction_(current, "SOUVENIR", quantity, "SOUVENIR", currentChallenge.challengeId, requestKey);
    updateInvitationCounters_(current.invitation_id);
    appendAudit_("GUEST", "CLAIM_SOUVENIR", "INVITATION", current.invitation_id, "SUCCESS", { quantity: quantity });
    return transactionResult_(tx, false);
  });
}

function submitGuestbook_(body) {
  const invitation = findInvitationByToken_(body.token);
  if (!invitation || !truthy_(invitation.is_active)) fail_("INVALID_TOKEN", "This invitation link is invalid or has been revoked.");
  const message = String(body.message || "").trim();
  const displayName = String(invitation.recipient_name || "").trim();
  const requestKey = String(body.idempotencyKey || "");
  if (message.length < 10 || message.length > 500) fail_("INVALID_INPUT", "The message must contain 10 to 500 characters.");
  if (!displayName || displayName.length > 100) fail_("INVALID_INPUT", "Enter a valid display name.");
  if (!requestKey) fail_("INVALID_INPUT", "Missing request identifier.");

  return withScriptLock_(function () {
    const duplicate = findObject_("GUESTBOOK", "idempotency_key", requestKey);
    if (duplicate) {
      if (String(duplicate.invitation_id) !== String(invitation.invitation_id)) fail_("DUPLICATE_REQUEST", "This request identifier was already used.");
      return { entryId: duplicate.entry_id, moderationStatus: duplicate.moderation_status, duplicate: true };
    }
    const maxPerHour = Math.max(1, Number(getConfig_("GUESTBOOK_MAX_PER_HOUR") || 3));
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recent = readObjectsBy_("GUESTBOOK", "invitation_id", invitation.invitation_id).filter(function (entry) {
      return new Date(entry.created_at).getTime() > oneHourAgo;
    });
    if (recent.length >= maxPerHour) fail_("RATE_LIMITED", "Too many messages were submitted. Please try again later.");
    const entryId = uuid_();
    appendObject_("GUESTBOOK", {
      entry_id: entryId,
      idempotency_key: requestKey,
      invitation_id: invitation.invitation_id,
      display_name: safeSheetText_(displayName),
      message: safeSheetText_(message),
      moderation_status: "PENDING",
      created_at: nowIso_(),
      moderated_at: "",
      moderated_by: ""
    });
    appendAudit_("GUEST", "SUBMIT_GUESTBOOK", "GUESTBOOK", entryId, "SUCCESS", {});
    return { entryId: entryId, moderationStatus: "PENDING", duplicate: false };
  });
}

function getApprovedGuestbookEntries_() {
  const cache = CacheService.getScriptCache();
  const cacheKey = "dz_guestbook_approved_v1";
  const cached = cache.get(cacheKey);
  if (cached) {
    try { return JSON.parse(cached); } catch (_) {}
  }
  const entries = readObjects_("GUESTBOOK").filter(function (entry) {
    return String(entry.moderation_status) === "APPROVED";
  }).sort(function (a, b) {
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  }).slice(0, 10).map(function (entry) {
    return {
      displayName: String(entry.display_name || ""),
      message: String(entry.message || ""),
      createdAt: entry.created_at
    };
  });
  cache.put(cacheKey, JSON.stringify(entries), 30);
  return entries;
}

function pairStationDevice_(body) {
  const station = String(body.stationId || "").toUpperCase();
  const pairingCode = String(body.pairingCode || "").trim().toUpperCase();
  if (["CHECK_IN", "SOUVENIR"].indexOf(station) < 0 || !pairingCode) fail_("INVALID_INPUT", "Invalid station pairing details.");
  return withScriptLock_(function () {
    const device = findObject_("STATION_DEVICES", "pairing_code_hash", sha256Hex_(pairingCode));
    if (!device || String(device.station_id) !== station || String(device.device_token_hash || "") || new Date(device.pairing_expires_at).getTime() < Date.now()) {
      fail_("INVALID_PAIRING_CODE", "This pairing code is invalid, expired, or already used.");
    }
    const token = randomToken_() + randomToken_();
    updateObject_("STATION_DEVICES", device._row, {
      pairing_code_hash: "",
      device_token_hash: sha256Hex_(token),
      is_active: true,
      paired_at: nowIso_(),
      last_seen_at: nowIso_()
    });
    appendAudit_("ADMIN", "PAIR_STATION_DEVICE", "STATION_DEVICE", device.device_id, "SUCCESS", { station: station });
    return { deviceId: device.device_id, stationId: station, deviceToken: token };
  });
}

function issueStationChallenge_(body) {
  const station = String(body.stationId || "").toUpperCase();
  const deviceToken = String(body.deviceToken || "");
  if (["CHECK_IN", "SOUVENIR"].indexOf(station) < 0 || !deviceToken) fail_("INVALID_INPUT", "Invalid station device.");
  const device = findObject_("STATION_DEVICES", "device_token_hash", sha256Hex_(deviceToken));
  if (!device || !truthy_(device.is_active) || String(device.station_id) !== station) fail_("INVALID_STATION_DEVICE", "This station device is not authorized.");

  const ttl = Math.max(20, Math.min(180, Number(getConfig_("CHALLENGE_TTL_SECONDS") || 60)));
  const issued = Date.now();
  const expires = issued + ttl * 1000;
  const id = uuid_();
  const nonce = randomToken_().slice(0, 24);
  const manualCode = String((parseInt(randomToken_().slice(0, 8), 16) % 900000) + 100000);
  const unsigned = ["DZ1", station, id, String(issued), String(expires), nonce].join("|");
  const secret = PropertiesService.getScriptProperties().getProperty("STATION_HMAC_SECRET");
  if (!secret) fail_("CONFIG_NOT_READY", "Station signing is not configured.");
  const signature = hmacSha256Hex_(unsigned, secret);
  const payload = unsigned + "|" + signature;

  appendObject_("QR_CHALLENGES", {
    challenge_id: id,
    station_id: station,
    issued_at: new Date(issued).toISOString(),
    expires_at: new Date(expires).toISOString(),
    nonce_hash: sha256Hex_(nonce),
    manual_code_hash: sha256Hex_(manualCode),
    status: "ACTIVE",
    created_at: nowIso_()
  });
  updateObject_("STATION_DEVICES", device._row, { last_seen_at: nowIso_() });
  return { stationId: station, challengeId: id, payload: payload, manualCode: manualCode, expiresAt: new Date(expires).toISOString() };
}

function validateStationChallenge_(payload, expectedStation) {
  const raw = String(payload || "").trim();
  if (/^\d{6}$/.test(raw)) {
    const manualHash = sha256Hex_(raw);
    const matches = readObjects_("QR_CHALLENGES").filter(function (row) {
      return String(row.station_id) === expectedStation &&
        String(row.manual_code_hash || "") === manualHash &&
        String(row.status) === "ACTIVE" &&
        new Date(row.expires_at).getTime() >= Date.now();
    });
    if (!matches.length) fail_("INVALID_CHALLENGE", "The manual station code is invalid or expired.");
    return { challengeId: matches[0].challenge_id, stationId: expectedStation };
  }
  const parts = raw.split("|");
  if (parts.length !== 7 || parts[0] !== "DZ1" || parts[1] !== expectedStation) fail_("WRONG_STATION", "Scan the QR at the correct station.");
  const unsigned = parts.slice(0, 6).join("|");
  const secret = PropertiesService.getScriptProperties().getProperty("STATION_HMAC_SECRET");
  if (!secret || !constantTimeEqual_(hmacSha256Hex_(unsigned, secret), parts[6])) fail_("INVALID_CHALLENGE", "This station QR is not valid.");
  const issued = Number(parts[3]);
  const expires = Number(parts[4]);
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || Date.now() < issued - 30000 || Date.now() > expires) {
    fail_("CHALLENGE_EXPIRED", "This station QR has expired. Scan the latest QR.");
  }
  const challenge = findObject_("QR_CHALLENGES", "challenge_id", parts[2]);
  if (!challenge || String(challenge.station_id) !== expectedStation || String(challenge.status) !== "ACTIVE" || String(challenge.nonce_hash) !== sha256Hex_(parts[5])) {
    fail_("INVALID_CHALLENGE", "This station QR is not recognized.");
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) fail_("CHALLENGE_EXPIRED", "This station QR has expired. Scan the latest QR.");
  return { challengeId: parts[2], stationId: expectedStation };
}

function appendTransaction_(invitation, action, quantity, station, challengeId, requestKey, details) {
  const record = {
    transaction_id: uuid_(),
    idempotency_key: requestKey,
    invitation_id: invitation.invitation_id,
    action: action,
    quantity: quantity,
    station_id: station,
    challenge_id: challengeId,
    details_json: JSON.stringify(details || {}),
    result: "ACCEPTED",
    rejection_code: "",
    created_at: nowIso_(),
    source: "INVITATION_WEB"
  };
  appendObject_("TRANSACTIONS", record);
  return record;
}

function transactionResult_(tx, duplicate) {
  return {
    transactionId: tx.transaction_id,
    action: tx.action,
    quantity: Number(tx.quantity),
    stationId: tx.station_id,
    createdAt: tx.created_at,
    duplicate: Boolean(duplicate)
  };
}

function updateInvitationCounters_(invitationId) {
  const transactions = readObjectsBy_("TRANSACTIONS", "invitation_id", invitationId).filter(function (t) {
    return String(t.result) === "ACCEPTED";
  });
  const checkin = transactions.filter(function (t) { return String(t.action) === "CHECK_IN"; })
    .reduce(function (sum, t) { return sum + Number(t.quantity || 0); }, 0);
  const souvenir = transactions.filter(function (t) { return String(t.action) === "SOUVENIR"; })
    .reduce(function (sum, t) { return sum + Number(t.quantity || 0); }, 0);
  const invitation = findObject_("INVITATIONS", "invitation_id", invitationId);
  if (invitation) updateObject_("INVITATIONS", invitation._row, {
    checked_in_count: checkin,
    souvenir_claimed_count: souvenir,
    updated_at: nowIso_()
  });
}

function findTransactionByIdempotency_(key) {
  return findObject_("TRANSACTIONS", "idempotency_key", key);
}

function findInvitationByToken_(token) {
  if (!token) return null;
  return findObject_("INVITATIONS", "token_hash", sha256Hex_(String(token)));
}

function assertEventWindow_(startKey, endKey, errorMessage) {
  const start = getConfig_(startKey);
  const end = getConfig_(endKey);
  if (!start || !end) fail_("CONFIG_NOT_READY", "The event operation window has not been configured.");
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();
  const now = Date.now();
  if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime > endTime) fail_("CONFIG_NOT_READY", "The event operation window is invalid.");
  if (now < startTime || now > endTime) fail_("EVENT_NOT_OPEN", errorMessage);
}

function appendAudit_(actor, action, targetType, targetId, result, metadata) {
  appendObject_("AUDIT_LOG", {
    audit_id: uuid_(),
    actor: actor,
    action: action,
    target_type: targetType,
    target_id: targetId,
    result: result,
    metadata: JSON.stringify(metadata || {}),
    created_at: nowIso_()
  });
}

function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) fail_("TEMPORARILY_BUSY", "The system is busy. Please retry the same action.");
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function readObjects_(sheetName) {
  const sheet = db_().getSheetByName(sheetName);
  if (!sheet) throw new Error("Missing database tab: " + sheetName);
  return readObjectsFromSheet_(sheet);
}

function readObjectsFromSheet_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0].map(String);
  return values.slice(1).map(function (row, index) {
    const record = { _row: index + 2 };
    headers.forEach(function (header, col) { record[header] = row[col]; });
    return record;
  }).filter(function (record) {
    return Object.keys(record).some(function (key) { return key !== "_row" && record[key] !== "" && record[key] !== null; });
  });
}

function readObjectsBy_(sheetName, field, value) {
  const sheet = db_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const col = headers.indexOf(field);
  if (col < 0) throw new Error("Field " + field + " does not exist in " + sheetName + ".");
  const matches = sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(value))
    .matchEntireCell(true)
    .matchCase(true)
    .findAll();
  return matches.map(function (match) {
    const rowNumber = match.getRow();
    const values = sheet.getRange(rowNumber, 1, 1, lastCol).getValues()[0];
    const record = { _row: rowNumber };
    headers.forEach(function (header, index) { record[header] = values[index]; });
    return record;
  });
}

function findObject_(sheetName, field, value) {
  const sheet = db_().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return null;
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const col = headers.indexOf(field);
  if (col < 0) throw new Error("Field " + field + " does not exist in " + sheetName + ".");
  const searchRange = sheet.getRange(2, col + 1, sheet.getLastRow() - 1, 1);
  const match = searchRange.createTextFinder(String(value))
    .matchEntireCell(true)
    .matchCase(true)
    .findNext();
  if (!match) return null;
  const rowNumber = match.getRow();
  const values = sheet.getRange(rowNumber, 1, 1, lastCol).getValues()[0];
  const record = { _row: rowNumber };
  headers.forEach(function (header, index) { record[header] = values[index]; });
  return record;
}

function appendObject_(sheetName, object) {
  const sheet = db_().getSheetByName(sheetName);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const row = headers.map(function (header) {
    return Object.prototype.hasOwnProperty.call(object, header) ? object[header] : "";
  });
  sheet.appendRow(row);
}

function updateObject_(sheetName, rowNumber, updates) {
  const sheet = db_().getSheetByName(sheetName);
  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const row = sheet.getRange(rowNumber, 1, 1, lastCol).getValues()[0];
  Object.keys(updates).forEach(function (key) {
    const col = headers.indexOf(key);
    if (col >= 0) row[col] = updates[key];
  });
  sheet.getRange(rowNumber, 1, 1, lastCol).setValues([row]);
}

function headerMap_(headers) {
  const out = {};
  headers.forEach(function (h, i) { out[String(h)] = i; });
  return out;
}

function db_() {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Run setupGuestOperations() from the bound spreadsheet first.");
  return SpreadsheetApp.openById(id);
}

function getConfig_(key) {
  const row = findObject_("CONFIG", "key", key);
  return row ? row.value : "";
}

function nowIso_() {
  return new Date().toISOString();
}

function uuid_() {
  return Utilities.getUuid();
}

function randomToken_() {
  return Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
}

/**
 * Human-readable bearer token: recipient + external reference + 96-bit random secret.
 * The complete value is hashed in INVITATIONS.token_hash; the readable prefix
 * is only a locator/label and is not treated as authentication by itself.
 */
function invitationLinkToken_(recipientName, externalRef) {
  function slug(value, maxLength) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLength)
      .replace(/-+$/g, "");
  }
  const firstName = slug(String(recipientName || "").trim().split(/\s+/)[0], 18) || "tamu";
  const reference = slug(externalRef, 16);
  const secret = randomToken_().slice(0, 24);
  return firstName + (reference ? "-" + reference : "") + "-" + secret;
}

function sha256Hex_(value) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8));
}

function hmacSha256Hex_(value, secret) {
  return bytesToHex_(Utilities.computeHmacSha256Signature(String(value), String(secret), Utilities.Charset.UTF_8));
}

function bytesToHex_(bytes) {
  return bytes.map(function (b) {
    const value = b < 0 ? b + 256 : b;
    return (value < 16 ? "0" : "") + value.toString(16);
  }).join("");
}

function constantTimeEqual_(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

function safeSheetText_(value) {
  const text = String(value == null ? "" : value).trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function csvCell_(value) {
  const text = String(value == null ? "" : value).replace(/"/g, '""');
  return '"' + text + '"';
}

function truthy_(value) {
  return value === true || String(value).toUpperCase() === "TRUE" || String(value) === "1";
}

function jsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, message) {
  const error = new Error(message || code);
  error.code = code;
  error.publicMessage = message || "The request could not be completed.";
  throw error;
}
