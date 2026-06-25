// Runs in the isolated content-script world. Listens for queue data forwarded
// from interceptor.js (page world) and renders a floating overlay panel.
(function () {
  "use strict";

  const MESSAGE_TYPE = "WALMART_QUEUE_DATA";

  // The only admissionLikelihood values observed in real responses are
  // "likely" and "unlikely". We just relabel + color them — no invented
  // probabilities. Any other value Walmart sends falls through to a neutral
  // badge showing the raw string.
  const LIKELIHOOD = {
    likely: { label: "Likely", cls: "wq-good" },
    unlikely: { label: "Unlikely", cls: "wq-low" }
  };

  function likelihoodInfo(raw) {
    const key = String(raw || "").toLowerCase().replace(/[^a-z]/g, "");
    return LIKELIHOOD[key] || { label: raw || "Unknown", cls: "wq-mid" };
  }

  function formatTime(ts) {
    if (!ts || typeof ts !== "number") return "—";
    try {
      return new Date(ts).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
    } catch (e) {
      return "—";
    }
  }

  // --- Overlay scaffolding -------------------------------------------------

  let panel, listEl, updatedEl;

  function buildPanel() {
    panel = document.createElement("div");
    panel.id = "wq-panel";
    panel.innerHTML = [
      '<div id="wq-header">',
      '  <span id="wq-title">Queue Insights</span>',
      '  <span id="wq-updated"></span>',
      '  <button id="wq-toggle" title="Minimize">–</button>',
      "</div>",
      '<div id="wq-list"></div>',
      '<div id="wq-disclaimer">',
      "  Estimates only. This data is not deterministic and is in no way a ",
      "  guarantee of what you can buy or when. Numbers change on every refresh.",
      "</div>"
    ].join("");

    (document.body || document.documentElement).appendChild(panel);
    listEl = panel.querySelector("#wq-list");
    updatedEl = panel.querySelector("#wq-updated");

    const toggleBtn = panel.querySelector("#wq-toggle");
    toggleBtn.addEventListener("click", () => {
      const collapsed = panel.classList.toggle("wq-collapsed");
      toggleBtn.textContent = collapsed ? "+" : "–";
      toggleBtn.title = collapsed ? "Expand" : "Minimize";
    });

    restorePosition();
    makeDraggable(panel.querySelector("#wq-header"));

    // Keep the panel on-screen if the window is resized smaller.
    window.addEventListener("resize", () => {
      if (panel.style.left) {
        placeAt(parseFloat(panel.style.left), parseFloat(panel.style.top));
      }
    });
  }

  // --- Drag-to-move + persisted position ----------------------------------

  const POS_KEY = "wq-panel-pos";

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // Switch the panel from its default bottom/right anchoring to explicit
  // top/left so it can be positioned freely, keeping it inside the viewport.
  function placeAt(left, top) {
    const w = panel.offsetWidth;
    const h = panel.offsetHeight;
    left = clamp(left, 0, Math.max(0, window.innerWidth - w));
    top = clamp(top, 0, Math.max(0, window.innerHeight - h));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
    panel.style.right = "auto";
    panel.style.bottom = "auto";
  }

  function restorePosition() {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(POS_KEY) || "null");
    } catch (e) {}
    if (saved && typeof saved.left === "number") {
      placeAt(saved.left, saved.top);
    }
  }

  function makeDraggable(handle) {
    handle.addEventListener("pointerdown", (e) => {
      // Ignore clicks on the minimize button so it stays clickable.
      if (e.target.closest("#wq-toggle")) return;
      e.preventDefault();

      const rect = panel.getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;
      handle.setPointerCapture(e.pointerId);
      panel.classList.add("wq-dragging");

      const onMove = (ev) => placeAt(ev.clientX - offsetX, ev.clientY - offsetY);
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        panel.classList.remove("wq-dragging");
        try {
          localStorage.setItem(
            POS_KEY,
            JSON.stringify({
              left: parseFloat(panel.style.left) || 0,
              top: parseFloat(panel.style.top) || 0
            })
          );
        } catch (e) {}
      };

      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
    });
  }

  function renderTicket(t) {
    const meta = (t && t.customMetadata) || {};
    const item = meta.item || {};
    const info = likelihoodInfo(meta.admissionLikelihood);

    const card = document.createElement("div");
    card.className = "wq-card";

    const img = document.createElement("img");
    img.className = "wq-img";
    img.src = item.imageURL || "";
    img.alt = "";
    card.appendChild(img);

    const body = document.createElement("div");
    body.className = "wq-body";

    const name = document.createElement("a");
    name.className = "wq-name";
    name.textContent = item.name || "Unknown item";
    if (item.itemURL) {
      name.href = "https://www.walmart.com" + item.itemURL;
      name.target = "_blank";
      name.rel = "noopener";
    }
    body.appendChild(name);

    const price = document.createElement("div");
    price.className = "wq-price";
    price.textContent = item.currentPrice || "";
    body.appendChild(price);

    const badge = document.createElement("span");
    badge.className = "wq-badge " + info.cls;
    badge.textContent = info.label;
    body.appendChild(badge);

    const stats = document.createElement("div");
    stats.className = "wq-stats";
    stats.innerHTML =
      '<span>Ticket <b>#' +
      escapeHtml(String(t.ticket != null ? t.ticket : "—")) +
      "</b></span>" +
      "<span>Est. turn <b>" +
      escapeHtml(formatTime(t.expectedTurnTimeUnixTimestamp)) +
      "</b></span>";
    body.appendChild(stats);

    card.appendChild(body);
    return card;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    });
  }

  function render(tickets) {
    if (!panel) buildPanel();
    listEl.textContent = "";

    if (!tickets.length) {
      const empty = document.createElement("div");
      empty.id = "wq-empty";
      empty.textContent = "No active queue tickets found.";
      listEl.appendChild(empty);
    } else {
      tickets.forEach((t) => listEl.appendChild(renderTicket(t)));
    }

    updatedEl.textContent = "updated " + formatTime(Date.now());
  }

  // --- Wire up message listener -------------------------------------------

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== MESSAGE_TYPE || !Array.isArray(data.tickets)) {
      return;
    }
    if (document.body) {
      render(data.tickets);
    } else {
      document.addEventListener("DOMContentLoaded", () => render(data.tickets), {
        once: true
      });
    }
  });
})();
