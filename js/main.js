/* iOS Safari: nudge the muted masthead into autoplay. The HTML attributes
   (autoplay/muted/playsinline) are correct, but iOS is unreliable about
   honoring them — it wants muted set as a *property* and often a scripted
   play() call. Harmless everywhere autoplay already works. (Low Power Mode
   still blocks it — nothing in code can override that.) */
(function () {
  const v = document.querySelector(".masthead video");
  if (!v) return;
  v.muted = true;
  const play = () => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  play();
  const kick = () => { play(); };
  document.addEventListener("touchstart", kick, { once: true, passive: true });
  document.addEventListener("click", kick, { once: true });
})();

/* Index page: load projects.json, render filterable grid. */
(function () {
  const grid = document.getElementById("grid");
  const filters = document.getElementById("filters");
  const searchBox = document.getElementById("search");
  const countLine = document.getElementById("countLine");
  const khLink = document.getElementById("khLink");
  document.getElementById("yr").textContent = new Date().getFullYear();

  // theme toggle (shared behavior with all pages)
  document.getElementById("themeToggle").addEventListener("click", () => {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("theme", t);
  });

  let DATA = null;
  let activeCat = "all";
  let query = "";
  const MAXQ = 80;
  const HAY = new Map(); // project -> normalized searchable text

  // cache-buster: always load the latest content after edits
  fetch("data/projects.json?v=" + Date.now())
    .then((r) => r.json())
    .then((d) => {
      DATA = d;
      DATA.projects.forEach((p) => HAY.set(p, haystack(p)));
      buildFilters();
      readUrl();
      writeUrl(false); // drop an unknown filter or a default from the address
      render();
    })
    .catch(() => {
      grid.innerHTML = '<div class="empty">Could not load data/projects.json</div>';
    });

  function countFor(key) {
    if (key === "all") return DATA.projects.length;
    return DATA.projects.filter((p) => p.categories.includes(key)).length;
  }

  function buildFilters() {
    const search = filters.querySelector(".searchbox");
    DATA.categories.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fbtn";
      b.dataset.key = c.key;
      b.innerHTML = `${esc(c.label)}<span class="n">${countFor(c.key)}</span>`;
      b.addEventListener("click", () => {
        activeCat = c.key;
        syncButtons();
        writeUrl(true);
        render();
      });
      filters.insertBefore(b, search);
    });
    searchBox.addEventListener("input", () => {
      query = searchBox.value.trim().slice(0, MAXQ);
      writeUrl(false);
      render();
    });
  }

  function syncButtons() {
    filters.querySelectorAll(".fbtn").forEach((x) => {
      const on = x.dataset.key === activeCat;
      x.classList.toggle("active", on);
      x.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  /* ---- shareable views: index.html?filter=ai&q=Dunkin ----
     The address bar is the source of truth. Only a known category key is
     accepted for `filter`; `q` is only ever used as text. */
  function readUrl() {
    const sp = new URLSearchParams(location.search);
    const f = sp.get("filter");
    activeCat = DATA.categories.some((c) => c.key === f) ? f : "all";
    query = (sp.get("q") || "").trim().slice(0, MAXQ);
    searchBox.value = query;
    syncButtons();
  }

  // push = a deliberate filter click (gets a Back step); typing just replaces
  function writeUrl(push) {
    const u = new URL(location.href);
    if (activeCat === "all") u.searchParams.delete("filter");
    else u.searchParams.set("filter", activeCat);
    if (query) u.searchParams.set("q", query);
    else u.searchParams.delete("q");
    if (u.href === location.href) return;
    history[push ? "pushState" : "replaceState"](null, "", u);
  }

  window.addEventListener("popstate", () => {
    if (!DATA) return;
    readUrl();
    render();
  });

  // case links carry the current view so the case page can lead back to it
  function caseHref(slug) {
    const sp = new URLSearchParams({ p: slug });
    if (activeCat !== "all") sp.set("filter", activeCat);
    if (query) sp.set("q", query);
    return "project.html?" + sp;
  }

  /* ---- search ----
     Query and project text go through the same normalizer, so AI, A.I. and
     A.I all become the one token "ai". That token only matches as a whole
     word (AI, AI-generated), never inside campaign, Airheads or Craig.
     Every other word is an ordinary partial match; several words must all hit. */
  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/(^|[^a-z0-9])a\.i\.?(?![a-z0-9])/g, "$1ai");
  }

  function haystack(p) {
    return norm([
      p.title, p.subtitle, p.summary,
      ...p.categories, ...p.categories.map(catLabel),
      ...p.details.map((d) => d.label + " " + d.text),
      ...(p.keywords || []), // optional curated search words, never shown
    ].join(" "));
  }

  const WORD_AI = /(^|[^a-z0-9])ai([^a-z0-9]|$)/;

  // "ai-generated", "ai generated", "generative ai", "genai" (and "gen ai")
  // all mean the curated AI collection, whatever words a project uses
  const AI_ALIAS = /(^|\s)(ai[\s-]generated|generative\s+ai|gen\s?ai)(?=\s|$)/g;
  const CURATED_AI = "\u0000ai"; // stands in for an alias; can't be typed

  function matches(p) {
    if (activeCat !== "all" && !p.categories.includes(activeCat)) return false;
    const words = norm(query).replace(AI_ALIAS, "$1" + CURATED_AI).split(/\s+/).filter(Boolean);
    const hay = HAY.get(p);
    return words.every((w) =>
      w === CURATED_AI ? p.categories.includes("ai")
        : w === "ai" ? WORD_AI.test(hay)
        : hay.includes(w));
  }

  // "Kool Head", "Kool Head AI", "koolhead", "koolheadai" and nothing looser
  function wantsKoolHead() {
    const k = norm(query).replace(/[^a-z0-9]+/g, "");
    return k === "koolhead" || k === "koolheadai";
  }

  function catLabel(key) {
    const c = DATA.categories.find((x) => x.key === key);
    return c ? c.label : key;
  }

  function detail(p, label) {
    const d = p.details.find((x) => x.label.toLowerCase() === label);
    return d ? d.text : "";
  }

  function render() {
    const shown = DATA.projects.filter(matches);
    countLine.textContent =
      `${shown.length} / ${DATA.projects.length} projects` +
      (activeCat !== "all" ? ` · ${catLabel(activeCat)}` : "") +
      (query ? ` · “${query}”` : "");
    grid.innerHTML = "";
    // Kool Head lives on its own site, so it gets a pointer above the
    // results, never a card or a place in the count
    const kh = wantsKoolHead();
    khLink.hidden = !kh;
    if (!shown.length) {
      if (!kh) grid.innerHTML = '<div class="empty">No projects match. Clear the filter or search.</div>';
      return;
    }
    shown.forEach((p) => {
      const idx = DATA.projects.indexOf(p) + 1;
      const a = document.createElement("a");
      a.className = "card";
      a.href = caseHref(p.slug);
      a.innerHTML = `
        <div class="thumb">${p.coverVideo
          // optional looping card: muted/inline so it autoplays everywhere;
          // the still cover doubles as its poster until the clip loads
          ? `<video src="${p.coverVideo}" poster="${p.cover || ""}" autoplay muted loop playsinline preload="auto" aria-label="${esc(p.title)}"></video>`
          : p.cover ? `<img loading="lazy" src="${p.cover}" alt="${esc(p.title)}">` : ""}</div>
        <div class="body">
          <div class="id">NO_${String(idx).padStart(2, "0")}</div>
          <h3>${esc(p.title)}</h3>
          ${p.subtitle ? `<div class="meta">${esc(p.subtitle)}</div>` : ""}
          <div class="tags">${p.categories.map((c) =>
            `<span class="tag${c === activeCat ? " accent" : ""}">${esc(catLabel(c))}</span>`).join("")}</div>
        </div>`;
      grid.appendChild(a);
    });
  }

  function esc(s) {
    return String(s || "").replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
})();
