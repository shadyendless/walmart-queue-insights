// Runs in the page's MAIN world so it can see the real fetch/XHR responses.
// It patches fetch + XMLHttpRequest, watches for the validateTickets call,
// and forwards the parsed JSON to the content script via window.postMessage.
(function () {
  "use strict";

  const ENDPOINT = "validateTickets";
  const MESSAGE_TYPE = "WALMART_QUEUE_DATA";

  function isTarget(url) {
    return typeof url === "string" && url.indexOf(ENDPOINT) !== -1;
  }

  function forward(payload) {
    try {
      const data = JSON.parse(payload);
      if (!Array.isArray(data)) return;
      window.postMessage({ source: MESSAGE_TYPE, tickets: data }, "*");
    } catch (e) {
      // Not JSON we care about — ignore quietly.
    }
  }

  // --- Patch fetch ---
  const originalFetch = window.fetch;
  if (typeof originalFetch === "function") {
    window.fetch = function (...args) {
      const req = args[0];
      const url = typeof req === "string" ? req : req && req.url;
      const promise = originalFetch.apply(this, args);
      if (isTarget(url)) {
        promise
          .then((res) => res.clone().text())
          .then(forward)
          .catch(() => {});
      }
      return promise;
    };
  }

  // --- Patch XMLHttpRequest ---
  const OriginalXHR = window.XMLHttpRequest;
  if (OriginalXHR) {
    const open = OriginalXHR.prototype.open;
    OriginalXHR.prototype.open = function (method, url, ...rest) {
      this.__walmartWatch = isTarget(url);
      return open.call(this, method, url, ...rest);
    };

    const send = OriginalXHR.prototype.send;
    OriginalXHR.prototype.send = function (...args) {
      if (this.__walmartWatch) {
        this.addEventListener("load", () => {
          try {
            forward(this.responseText);
          } catch (e) {}
        });
      }
      return send.apply(this, args);
    };
  }
})();
