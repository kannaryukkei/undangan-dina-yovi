/**
 * Apps Script ContentService transport.
 *
 * A Web App request is POSTed to /exec. ContentService returns a 302 to a
 * one-time script.googleusercontent.com URL. Fetch's automatic 302 handling
 * can rewrite POST to GET against /exec, so capture the redirect and GET its
 * one-time content URL explicitly.
 */
export async function postGasJson(gasUrl, payload) {
  const initial = await fetch(gasUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "manual",
    cache: "no-store"
  });

  if (isRedirect(initial.status)) {
    const location = initial.headers.get("location");
    if (!location) throw new Error("Apps Script returned a redirect without a Location header.");
    const redirected = await fetchContentUrl(new URL(location, gasUrl).toString());
    return parseJson(redirected);
  }

  return parseJson(initial);
}

async function fetchContentUrl(initialUrl) {
  let url = initialUrl;
  let missingContentRetries = 0;

  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store"
    });

    if (isRedirect(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Apps Script content URL redirected without a Location header.");
      url = new URL(location, url).toString();
      continue;
    }

    // The one-time ContentService URL has been observed to return a transient
    // 404 shortly after the 302 is issued. Retry this GET only; never replay
    // the original POST merely to retrieve its response.
    if (response.status === 404 && missingContentRetries < 2) {
      missingContentRetries++;
      await delay(missingContentRetries * 500);
      continue;
    }

    return response;
  }

  throw new Error("Apps Script content URL exceeded the redirect limit.");
}

function isRedirect(status) {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function parseJson(response) {
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error("Apps Script returned a non-JSON response (HTTP " + response.status + ").");
  }
  if (!response.ok) {
    const error = new Error(payload && payload.message ? payload.message : "Apps Script request failed.");
    error.status = response.status;
    error.code = payload && payload.code ? payload.code : "GAS_HTTP_ERROR";
    throw error;
  }
  return payload;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
