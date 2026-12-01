/* ============================================================
   LUMI-VEST — API client
   On Vercel (with the Redis store configured) the site runs in "remote" mode:
   accounts, applications, licenses and activity live on the server and are
   shared across every device. Anywhere else (local preview, plain static
   hosting) it quietly falls back to "local" mode, which keeps data in the
   browser exactly as before.
   ============================================================ */
(function () {
  "use strict";

  var mode = "local";
  var healthInfo = {};
  var ready = (function () {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 3500);
    return fetch("/api/health", { cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        clearTimeout(timer);
        if (j) healthInfo = j;
        if (j && j.configured === true) mode = "remote";
        return mode;
      })
      .catch(function () { clearTimeout(timer); return mode; });
  })();

  function ApiError(status, payload) {
    var p = (payload && payload.error) || {};
    var e = new Error(p.title || "Request failed");
    e.name = "ApiError";
    e.status = status;
    e.code = p.code || "error";
    e.title = p.title || "Something went wrong";
    e.reasons = p.reasons || [];
    e.field = p.field || null;
    e.retryMs = p.retryMs || 0;
    return e;
  }

  async function call(method, route, body) {
    var headers = { "Content-Type": "application/json" };
    var s = window.LumiAuth && window.LumiAuth.getSession();
    if (s && s.token) headers.Authorization = "Bearer " + s.token;
    var res;
    try {
      res = await fetch("/api/" + route, {
        method: method, headers: headers, cache: "no-store",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      var ne = new Error("We couldn’t reach the server");
      ne.name = "ApiError";
      ne.code = "network";
      ne.title = "We couldn’t reach the server";
      ne.reasons = [navigator.onLine === false ? "You appear to be offline" : "Your connection may be unstable", "Try again in a moment"];
      throw ne;
    }
    var json = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var err = ApiError(res.status, json);
      if (res.status === 401 && err.code === "unauthorized" && s && window.LumiAuth) window.LumiAuth.clearSession();
      throw err;
    }
    return json;
  }

  window.LVApi = { ready: ready, mode: function () { return mode; }, health: function () { return healthInfo; }, call: call };
})();
