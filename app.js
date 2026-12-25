(function () {
  "use strict";

  var P = window.OrderParser;
  var KEY = "counter.order.v1";
  var THEME_KEY = "counter.order.theme";
  // Bump with CACHE in sw.js. The query keeps the phone from reusing an older
  // stored worker when the tiny local server answers an update check slowly.
  var SW_URL = "./sw.js?v=26";
  var MAX_HISTORY = 50;
  var COMMON_PARTS = ["lcd", "batt", "flexcas", "backglass", "kamera"];
  var BRAND_ORDER = (window.OrderCatalog && window.OrderCatalog.BRAND_ORDER) || [];
  var BRAND_RANK = {};
  BRAND_ORDER.forEach(function (b, i) { BRAND_RANK[b] = i; });
  var PART_SEQUENCE = COMMON_PARTS.concat(P.PARTS.map(function (p) { return p.key; })
    .filter(function (k) { return COMMON_PARTS.indexOf(k) < 0 && k !== "lain"; }));
  var PART_RANK = {};
  PART_SEQUENCE.forEach(function (k, i) { PART_RANK[k] = i; });

  var state;
  var els = {};
  var loadWarning = "";
  var confirmResolve = null;
  var toastTimer = null;
  var scrollCorrections = [];

  var ui = {
    partKey: "lcd",
    quality: "",
    editId: null,
    editQuality: "",
    pasteItems: [],
    lastAdded: null,
    check: null
  };

  var IDS = [
    "themeBtn", "historyBtn", "settingsBtn", "shopBtn", "dateLine",
    "addForm", "partChips", "otherPartWrap", "otherPart", "otherPartList", "modelInput", "modelList",
    "modelError", "qtyMinus", "qtyInput", "qtyPlus", "qualityChips", "colorField",
    "colorInput", "noteInput", "detailBox", "sheetMeta", "clearBtn", "cartList",
    "cartEmpty", "pasteBtn", "pasteEmptyBtn", "sendBar", "sendCount", "sendBtn", "copyBtn",
    "shopFoot", "toast", "toastMsg", "toastAction", "pasteDialog", "pasteStep1",
    "pasteStep2", "pasteInput", "pasteError", "pasteBackBtn", "pasteParseBtn",
    "pasteAddBtn", "previewSummary", "previewList", "editDialog", "editForm",
    "editPart", "editPartList", "editModel", "editModelList", "editCheckHint", "editError",
    "editQtyMinus", "editQty", "editQtyPlus", "editQualityChips", "editColorField",
    "editColor", "editNote", "editDeleteBtn", "settingsDialog", "settingsForm",
    "setShop", "settingsError", "exportBtn",
    "importBtn", "importFile", "resetBtn", "historyDialog", "historyList",
    "historyEmpty", "confirmDialog", "confirmTitle", "confirmMsg",
    "confirmCancel", "confirmOk", "sheetRail", "checkCartBtn", "checkDialog",
    "checkSub", "checkHint", "checkCount", "checkList", "checkApplyBtn"
  ];

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    IDS.forEach(function (id) { els[id] = document.getElementById(id); });
    populateParts();
    bindEvents();
    initTheme();
    state = loadState();
    renderAll();
    if (loadWarning) {
      setTimeout(function () { showToast(loadWarning); }, 400);
    }
    registerSW();
  }

  /* ---------- storage ---------- */

  function defaultSettings() {
    return { shopName: "" };
  }

  function defaultState() {
    return { cart: [], history: [], settings: defaultSettings() };
  }

  function normalizeSettings(s) {
    s = s || {};
    return {
      shopName: String(s.shopName || s.senderName || "").slice(0, 80)
    };
  }

  function normalizeItem(it) {
    if (!it || typeof it !== "object") return null;
    var key = typeof it.partKey === "string" && P.PART_MAP[it.partKey] ? it.partKey : "lain";
    var qty = parseInt(it.qty, 10);
    if (!isFinite(qty) || qty < 1) qty = 1;
    if (qty > 999) qty = 999;
    var model = String(it.model || "").trim();
    rememberModel(model);
    var notes = Array.isArray(it.notes) ? it.notes.filter(function (n) {
      return typeof n === "string" && n.trim();
    }).map(function (n) { return n.trim(); }) : [];
    var part = String(it.part || "").trim() || P.PART_MAP[key] || "Lainnya";
    return {
      id: typeof it.id === "string" && it.id ? it.id : uid(),
      partKey: key,
      part: part.slice(0, 40),
      model: model,
      qty: qty,
      quality: typeof it.quality === "string" ? it.quality : "",
      color: typeof it.color === "string" ? it.color : "",
      notes: notes,
      needsCheck: !!it.needsCheck,
      got: !!it.got
    };
  }

  function normalizeHistory(h) {
    if (!h || typeof h !== "object") return null;
    var items = Array.isArray(h.items) ? h.items.map(normalizeItem).filter(Boolean) : [];
    if (!items.length) return null;
    var at = h.at && !isNaN(new Date(h.at).getTime()) ? h.at : new Date().toISOString();
    return {
      id: typeof h.id === "string" && h.id ? h.id : uid(),
      at: at,
      items: items,
      message: typeof h.message === "string" && h.message
        ? h.message
        : P.buildMessage(items, { shopName: h.shopName || h.senderName || "" }),
      shopName: String(h.shopName || h.senderName || "")
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      var data = JSON.parse(raw);
      return {
        cart: Array.isArray(data.cart) ? sortItems(data.cart.map(normalizeItem).filter(Boolean)) : [],
        history: Array.isArray(data.history)
          ? data.history.map(normalizeHistory).filter(Boolean).slice(0, MAX_HISTORY)
          : [],
        settings: normalizeSettings(data.settings)
      };
    } catch (e) {
      loadWarning = "Data lokal tidak terbaca. Aplikasi mulai dengan data kosong.";
      return defaultState();
    }
  }

  function save() {
    state.cart = sortItems(state.cart);
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      showToast("Tidak bisa menyimpan. Cadangkan lalu hapus riwayat.");
    }
  }

  /* ---------- helpers ---------- */

  function uid() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function clampQty(v) {
    var n = parseInt(v, 10);
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 999) n = 999;
    return n;
  }

  function rememberModel(name) {
    try {
      if (window.OrderCatalog && window.OrderCatalog.addModel) {
        window.OrderCatalog.addModel(name);
      }
    } catch (e) {}
  }

  function totalPcs(items) {
    return (items || []).reduce(function (a, b) { return a + (parseInt(b.qty, 10) || 0); }, 0);
  }

  function brandOf(model) {
    var first = String(model || "").trim().toLowerCase().split(/\s+/)[0];
    if (!first) return "Lainnya";
    var name = (P.BRANDS && P.BRANDS[first]) || first;
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  function partGroup(it) {
    var key = it.partKey;
    if (key && key !== "lain" && PART_RANK[key] !== undefined) {
      return { rank: PART_RANK[key], name: String(it.part || "") };
    }
    return { rank: PART_SEQUENCE.length, name: String(it.part || "Lainnya") };
  }

  function sortItems(items) {
    var knownBrand = BRAND_ORDER.length;
    var knownPart = PART_SEQUENCE.length;
    return (items || []).map(function (it, i) {
      return { it: it, i: i, b: brandOf(it.model), p: partGroup(it) };
    }).sort(function (x, y) {
      if (x.p.rank !== y.p.rank) return x.p.rank - y.p.rank;
      if (x.p.rank === knownPart && x.p.name !== y.p.name) return x.p.name.localeCompare(y.p.name);
      var xr = BRAND_RANK[x.b], yr = BRAND_RANK[y.b];
      xr = xr === undefined ? knownBrand : xr;
      yr = yr === undefined ? knownBrand : yr;
      if (xr !== yr) return xr - yr;
      if (xr === knownBrand && x.b !== y.b) return x.b.localeCompare(y.b);
      return x.i - y.i;
    }).map(function (x) { return x.it; });
  }

  function splitNotes(value) {
    return String(value || "").split(";").map(function (s) {
      return s.trim().replace(/^\(+/, "").replace(/\)+$/, "").trim();
    }).filter(Boolean).slice(0, 6);
  }

  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = false;
  }

  function hideError(el) {
    el.hidden = true;
    el.textContent = "";
  }

  function focusLine(id) {
    var buttons = els.cartList.querySelectorAll("button.line-btn");
    for (var i = 0; i < buttons.length; i++) {
      if (buttons[i].dataset.id === id) { buttons[i].focus(); return; }
    }
    els.modelInput.focus();
  }

  function focusSoon(fn) {
    window.setTimeout(fn, 0);
  }

  /* ---------- rendering ---------- */

  function renderDate() {
    try {
      els.dateLine.textContent = new Intl.DateTimeFormat("id-ID", {
        weekday: "short", day: "numeric", month: "short", year: "numeric"
      }).format(new Date());
    } catch (e) {
      els.dateLine.textContent = "";
    }
  }

  function renderShop() {
    var name = state.settings.shopName.trim();
    els.shopBtn.textContent = name || "Belum diatur";
    els.shopBtn.title = name ? "Ubah nama toko" : "Atur nama toko";
    els.shopFoot.textContent = name ? "Toko: " + name : "Toko belum diatur";
  }

  function lineMetaHtml(it, withGot) {
    var meta = [];
    if (it.quality) meta.push('<span class="stamp q">' + esc(it.quality.toUpperCase()) + "</span>");
    if (it.color) meta.push('<span class="line-color">' + esc(it.color) + "</span>");
    it.notes.forEach(function (n) {
      meta.push('<span class="line-note">(' + esc(n) + ")</span>");
    });
    if (withGot && it.got) meta.push('<span class="stamp got">DAPAT</span>');
    if (it.needsCheck) meta.push('<span class="stamp check">CEK</span>');
    return meta.length
      ? '<span class="line-meta">' + meta.join('<span class="dot" aria-hidden="true">·</span>') + "</span>"
      : "";
  }

  function renderCart() {
    var cart = state.cart;
    if (!cart.length) {
      els.cartList.innerHTML = "";
      els.cartList.hidden = true;
      els.cartEmpty.hidden = false;
      return;
    }
    els.cartList.hidden = false;
    els.cartEmpty.hidden = true;

    els.cartList.innerHTML = cart.map(function (it, i) {
      var metaHtml = lineMetaHtml(it, true);
      var label = (it.got ? "Sudah dapat. " : "") + "Ubah " + it.part + " " + it.model + ", " + it.qty + " pcs";
      return '<li><button type="button" class="line-btn" data-id="' + esc(it.id) +
        '" aria-label="' + esc(label) + '">' +
        '<span class="line-no">' + String(i + 1).padStart(2, "0") + "</span>" +
        '<span class="line-body"><span class="line-top">' +
        '<span class="stamp part">' + esc(it.part.toUpperCase()) + "</span>" +
        '<span class="line-model">' + esc(it.model) + "</span></span>" +
        metaHtml + "</span>" +
        '<span class="line-qty">' + it.qty + "×</span>" +
        '<span class="line-edit">Ubah</span></button></li>';
    }).join("");

    if (ui.lastAdded) {
      Array.prototype.forEach.call(els.cartList.children, function (li) {
        var b = li.firstElementChild;
        if (b && b.dataset.id === ui.lastAdded) b.classList.add("fresh");
      });
      ui.lastAdded = null;
    }
  }

  function renderSheet() {
    var lines = state.cart.length;
    var pcs = totalPcs(state.cart);
    var txt = lines + " baris · " + pcs + " pcs";
    els.sheetMeta.textContent = txt;
    els.sendCount.textContent = txt;
    els.clearBtn.hidden = lines === 0;
    els.checkCartBtn.hidden = lines === 0;
    els.sendBar.hidden = lines === 0;
    document.body.classList.toggle("has-cart", lines > 0);
  }

  function renderAll() {
    renderDate();
    renderShop();
    renderCart();
    renderSheet();
  }

  /* ---------- theme ---------- */

  function initTheme() {
    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    applyTheme(isDark);
    els.themeBtn.addEventListener("click", function () {
      isDark = !isDark;
      applyTheme(isDark);
      try { localStorage.setItem(THEME_KEY, isDark ? "dark" : "light"); } catch (e) {}
    });
  }

  function applyTheme(isDark) {
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    els.themeBtn.setAttribute("aria-pressed", isDark ? "true" : "false");
    els.themeBtn.setAttribute("aria-label", isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap");
    els.themeBtn.title = isDark ? "Mode terang" : "Mode gelap";
    var meta = document.getElementById("themeColor");
    if (meta) meta.setAttribute("content", isDark ? "#12110e" : "#f1eee6");
  }

  /* ---------- selects, chips, combo ---------- */

  function populateParts() {
    var extra = [];
    P.PARTS.forEach(function (p) {
      if (COMMON_PARTS.indexOf(p.key) < 0 && p.key !== "lain") {
        extra.push('<option value="' + esc(p.label) + '"></option>');
      }
    });
    els.otherPartList.innerHTML = extra.join("");
    els.editPartList.innerHTML = P.PARTS.filter(function (p) { return p.key !== "lain"; })
      .map(function (p) { return '<option value="' + esc(p.label) + '"></option>'; }).join("");
  }

  function syncChips(container, value) {
    Array.prototype.forEach.call(container.querySelectorAll("button.chip"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.q === value ? "true" : "false");
    });
  }

  function setPart(key) {
    key = String(key || "lain").trim() || "lain";
    ui.partKey = key;
    var chipKey = COMMON_PARTS.indexOf(key) >= 0 ? key : "lain";
    Array.prototype.forEach.call(els.partChips.querySelectorAll("button.chip"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.part === chipKey ? "true" : "false");
    });
    els.otherPartWrap.hidden = chipKey !== "lain";
    els.otherPart.value = chipKey === "lain" && key !== "lain" ? (P.PART_MAP[key] || "") : "";
    els.colorField.hidden = key !== "backglass";
    if (key !== "backglass") els.colorInput.value = "";
  }

  function setupCombo(input, list, onPick) {
    var items = [];
    var active = -1;

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }

    function render() {
      var q = input.value.trim();
      if (q.length < 2) { close(); return; }
      items = P.searchModels(q, 8);
      list.innerHTML = "";
      if (!items.length) {
        var empty = document.createElement("li");
        empty.className = "combo-empty";
        empty.setAttribute("role", "presentation");
        empty.textContent = "Tidak ada di daftar. Tetap bisa ditambahkan dan diingat.";
        list.appendChild(empty);
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        return;
      }
      items.forEach(function (it, i) {
        var li = document.createElement("li");
        li.id = list.id + "-opt-" + i;
        li.className = "combo-opt";
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        li.textContent = it.label;
        li.addEventListener("mousedown", function (e) {
          e.preventDefault();
          pick(i);
        });
        list.appendChild(li);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    function updateActive() {
      Array.prototype.forEach.call(list.querySelectorAll(".combo-opt"), function (li, i) {
        var on = i === active;
        li.setAttribute("aria-selected", on ? "true" : "false");
        if (on) {
          input.setAttribute("aria-activedescendant", li.id);
          li.scrollIntoView({ block: "nearest" });
        }
      });
    }

    function pick(i) {
      if (!items[i]) return;
      input.value = items[i].label;
      close();
      if (onPick) onPick(items[i]);
      else input.focus();
    }

    input.addEventListener("input", function () {
      active = -1;
      render();
    });
    input.addEventListener("focus", render);
    input.addEventListener("keydown", function (e) {
      if (list.hidden) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        active = Math.min(active + 1, items.length - 1);
        updateActive();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        active = Math.max(active - 1, 0);
        updateActive();
      } else if (e.key === "Enter" && active >= 0) {
        e.preventDefault();
        pick(active);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "Tab") {
        close();
      }
    });
    document.addEventListener("click", function (e) {
      if (!input.parentNode.contains(e.target)) close();
    });
    return { close: close };
  }

  /* ---------- add ---------- */

  function bindStepper(minus, input, plus) {
    minus.addEventListener("click", function () {
      input.value = clampQty(parseInt(input.value, 10) - 1);
    });
    plus.addEventListener("click", function () {
      input.value = clampQty(parseInt(input.value, 10) + 1);
    });
    input.addEventListener("blur", function () {
      input.value = clampQty(input.value);
    });
  }

  function addItem(e) {
    e.preventDefault();
    var raw = els.modelInput.value.trim();
    if (!raw) {
      showError(els.modelError, "Isi model HP dulu.");
      els.modelInput.focus();
      return;
    }
    hideError(els.modelError);

    var resolved = P.resolveModel(raw);
    var partInfo = P.resolvePart(ui.partKey === "lain" ? els.otherPart.value : ui.partKey);
    var item = normalizeItem({
      id: uid(),
      partKey: partInfo.key,
      part: partInfo.label,
      model: resolved.label || raw,
      qty: clampQty(els.qtyInput.value),
      quality: ui.quality,
      color: partInfo.key === "backglass" ? els.colorInput.value.trim() : "",
      notes: splitNotes(els.noteInput.value),
      needsCheck: !resolved.matched
    });

    state.cart.push(item);
    ui.lastAdded = item.id;
    save();
    renderCart();
    renderSheet();

    els.modelInput.value = "";
    els.qtyInput.value = "1";
    els.colorInput.value = "";
    els.noteInput.value = "";
    ui.quality = "";
    syncChips(els.qualityChips, "");
    els.modelInput.focus();
    showToast("Ditambah: " + item.part + " " + item.model, null, null, 2200);
  }

  /* ---------- edit ---------- */

  function openEdit(id) {
    var it = state.cart.find(function (x) { return x.id === id; });
    if (!it) return;
    ui.editId = id;
    ui.editQuality = it.quality;
    els.editPart.value = it.part;
    els.editModel.value = it.model;
    els.editQty.value = it.qty;
    els.editColor.value = it.color || "";
    els.editNote.value = (it.notes || []).join("; ");
    syncChips(els.editQualityChips, it.quality);
    els.editColorField.hidden = it.partKey !== "backglass";
    hideError(els.editError);
    els.editCheckHint.hidden = !it.needsCheck;
    els.editCheckHint.textContent = it.needsCheck
      ? "Model ini belum ada di daftar. Simpan untuk mengingatnya."
      : "";
    els.editDialog.showModal();
    els.editModel.focus();
    els.editModel.select();
  }

  function saveEdit(e) {
    e.preventDefault();
    var it = state.cart.find(function (x) { return x.id === ui.editId; });
    if (!it) { els.editDialog.close(); return; }
    var raw = els.editModel.value.trim();
    if (!raw) {
      showError(els.editError, "Isi model HP dulu.");
      els.editModel.focus();
      return;
    }
    hideError(els.editError);
    var resolved = P.resolveModel(raw);
    var partInfo = P.resolvePart(els.editPart.value);
    it.partKey = partInfo.key;
    it.part = partInfo.label;
    it.model = resolved.label || raw;
    rememberModel(it.model);
    it.qty = clampQty(els.editQty.value);
    it.quality = ui.editQuality;
    it.color = partInfo.key === "backglass" ? els.editColor.value.trim() : "";
    it.notes = splitNotes(els.editNote.value);
    it.needsCheck = false;
    it.got = false;
    ui.lastAdded = it.id;
    save();
    renderCart();
    renderSheet();
    els.editDialog.close();
    focusSoon(function () { focusLine(it.id); });
  }

  function deleteEdit() {
    var it = state.cart.find(function (x) { return x.id === ui.editId; });
    if (!it) { els.editDialog.close(); return; }
    var index = state.cart.indexOf(it);
    state.cart.splice(index, 1);
    var neighbor = state.cart[index] || state.cart[index - 1] || null;
    save();
    renderCart();
    renderSheet();
    els.editDialog.close();
    focusSoon(function () {
      if (neighbor) focusLine(neighbor.id);
      else els.modelInput.focus();
    });
    showToast("Baris dihapus.", "Urungkan", function () {
      state.cart.splice(index, 0, it);
      ui.lastAdded = it.id;
      save();
      renderCart();
      renderSheet();
    }, 8000);
  }

  /* ---------- clear ---------- */

  function clearCart() {
    if (!state.cart.length) return;
    askConfirm({
      title: "Kosongkan orderan?",
      message: "Semua baris dihapus. Kamu bisa mengurungkan lewat pesan di bawah.",
      confirmLabel: "Kosongkan"
    }).then(function (ok) {
      if (!ok) return;
      var backup = state.cart.slice();
      state.cart = [];
      save();
      renderCart();
      renderSheet();
      showToast("Orderan dikosongkan.", "Urungkan", function () {
        state.cart = backup;
        save();
        renderCart();
        renderSheet();
      }, 8000);
      focusSoon(function () { els.modelInput.focus(); });
    });
  }

  /* ---------- paste ---------- */

  function resetPaste() {
    ui.pasteItems = [];
    els.pasteInput.value = "";
    els.pasteStep1.hidden = false;
    els.pasteStep2.hidden = true;
    els.pasteError.hidden = true;
    els.pasteError.textContent = "";
    els.pasteBackBtn.hidden = true;
    els.pasteParseBtn.hidden = false;
    els.pasteAddBtn.hidden = true;
    els.previewSummary.textContent = "";
    els.previewList.innerHTML = "";
  }

  function openPaste() {
    resetPaste();
    els.pasteDialog.showModal();
    els.pasteInput.focus();
  }

  function parsePaste() {
    var items = P.parseText(els.pasteInput.value);
    if (!items.length) {
      showError(els.pasteError, "Tidak ada baris yang terbaca. Periksa formatnya.");
      els.pasteInput.focus();
      return;
    }
    hideError(els.pasteError);
    ui.pasteItems = items;
    renderPreview();
    els.pasteStep1.hidden = true;
    els.pasteStep2.hidden = false;
    els.pasteBackBtn.hidden = false;
    els.pasteParseBtn.hidden = true;
    els.pasteAddBtn.hidden = false;
    els.pasteAddBtn.textContent = "Tambah " + items.length + " baris";
    els.pasteAddBtn.focus();
  }

  function renderPreview() {
    var items = ui.pasteItems;
    var pcs = totalPcs(items);
    var checks = items.filter(function (x) { return x.needsCheck; }).length;
    els.previewSummary.textContent = items.length + " baris · " + pcs + " pcs" +
      (checks ? " · " + checks + " perlu dicek" : "");

    els.previewList.innerHTML = items.map(function (it, i) {
      var meta = [];
      if (it.quality) meta.push('<span class="stamp q">' + esc(it.quality.toUpperCase()) + "</span>");
      if (it.color) meta.push('<span class="line-color">' + esc(it.color) + "</span>");
      (it.notes || []).forEach(function (n) {
        meta.push('<span class="line-note">(' + esc(n) + ")</span>");
      });
      if (it.needsCheck) meta.push('<span class="stamp check">CEK</span>');
      return '<li class="pv"><span class="pv-no">' + String(i + 1).padStart(2, "0") + "</span><div>" +
        '<div class="pv-top"><span class="stamp part">' + esc(it.part.toUpperCase()) + "</span>" +
        '<span class="pv-model">' + esc(it.model) + '</span><span class="pv-qty">' + it.qty + "×</span></div>" +
        (meta.length ? '<div class="pv-meta">' + meta.join('<span class="dot" aria-hidden="true">·</span>') + "</div>" : "") +
        (it.needsCheck && it.checkReason ? '<p class="pv-reason">' + esc(it.checkReason) + "</p>" : "") +
        "</div></li>";
    }).join("");
  }

  function addParsed() {
    if (!ui.pasteItems.length) return;
    var n = ui.pasteItems.length;
    ui.pasteItems.forEach(function (it) {
      state.cart.push(normalizeItem({
        id: uid(),
        partKey: it.partKey,
        model: it.model,
        qty: it.qty,
        quality: it.quality,
        color: it.color,
        notes: it.notes,
        needsCheck: it.needsCheck
      }));
    });
    ui.lastAdded = state.cart[state.cart.length - 1].id;
    save();
    renderCart();
    renderSheet();
    els.pasteDialog.close();
    showToast(n + " baris ditambahkan.", null, null, 3000);
  }

  function pasteBack() {
    els.pasteStep1.hidden = false;
    els.pasteStep2.hidden = true;
    els.pasteBackBtn.hidden = true;
    els.pasteParseBtn.hidden = false;
    els.pasteAddBtn.hidden = true;
    els.pasteInput.focus();
  }

  /* ---------- send / copy ---------- */

  function shareOrder() {
    if (!state.cart.length) return;
    var msg = P.buildMessage(state.cart, state.settings);
    var entry = normalizeHistory({
      id: uid(),
      at: new Date().toISOString(),
      items: cloneJson(state.cart),
      message: msg,
      shopName: state.settings.shopName
    });
    state.history.unshift(entry);
    state.history = state.history.slice(0, MAX_HISTORY);

    var url = "https://wa.me/?text=" + encodeURIComponent(msg);
    try { window.open(url, "_blank", "noopener,noreferrer"); } catch (e) {}

    state.cart = [];
    save();
    renderCart();
    renderSheet();
    showToast("WhatsApp dibuka. Riwayat tersimpan.", "Riwayat", openHistory, 5200);
  }

  function copyOrder() {
    if (!state.cart.length) return;
    var msg = P.buildMessage(state.cart, state.settings);
    var done = function (ok) {
      showToast(ok ? "Teks orderan disalin." : "Tidak bisa menyalin. Coba lagi.", null, null, 3000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(msg).then(function () { done(true); }, function () { done(fallbackCopy(msg)); });
    } else {
      done(fallbackCopy(msg));
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }

  /* ---------- checklist ---------- */

  function checklistSource() {
    if (!ui.check) return [];
    if (ui.check.mode === "history") {
      var entry = state.history.find(function (h) { return h.id === ui.check.id; });
      return entry ? entry.items : [];
    }
    return state.cart;
  }

  function checklistCounts() {
    var items = checklistSource();
    var got = items.filter(function (it) { return it.got; }).length;
    return { total: items.length, got: got, missing: items.length - got };
  }

  function openChecklist(entry) {
    if (entry) {
      if (!entry.items.length) return;
      ui.check = { mode: "history", id: entry.id };
      var sub = histDate(entry.at);
      if (entry.shopName) sub += " · " + entry.shopName;
      els.checkSub.textContent = sub;
      els.checkHint.textContent = "Centang barang yang sudah datang. Yang belum dicentang bisa ditambahkan lagi ke orderan.";
    } else {
      if (!state.cart.length) return;
      ui.check = { mode: "cart", id: null };
      els.checkSub.textContent = "Orderan di layar";
      els.checkHint.textContent = "Centang barang yang sudah datang. Yang belum dicentang tetap di orderan untuk dipesan ulang.";
    }
    renderChecklist();
    els.checkDialog.showModal();
    var first = els.checkList.querySelector("button.ck-row");
    if (first) first.focus();
  }

  function renderChecklist() {
    var items = checklistSource();
    els.checkList.innerHTML = items.map(function (it) {
      var on = !!it.got;
      return '<li class="ck-item"><button type="button" class="ck-row" role="checkbox" aria-checked="' +
        (on ? "true" : "false") + '" data-ck="' + esc(it.id) + '">' +
        '<span class="ck-box" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 6.8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="ck-body"><span class="line-top">' +
        '<span class="stamp part">' + esc(it.part.toUpperCase()) + "</span>" +
        '<span class="line-model">' + esc(it.model) + "</span>" +
        '<span class="line-qty">' + it.qty + "×</span></span>" +
        lineMetaHtml(it, false) + "</span>" +
        '<span class="ck-state">' + (on ? "DAPAT" : "BELUM") + "</span></button></li>";
    }).join("");
    syncChecklistUi();
  }

  function syncChecklistUi() {
    if (!ui.check) return;
    var c = checklistCounts();
    els.checkCount.textContent = "Dapat " + c.got + " · Belum " + c.missing;
    var btn = els.checkApplyBtn;
    if (ui.check.mode === "history") {
      btn.disabled = c.missing === 0;
      btn.textContent = c.missing ? "Tambah " + c.missing + " baris ke orderan" : "Semua sudah dapat";
    } else {
      btn.disabled = c.got === 0;
      if (!c.got) btn.textContent = "Hapus yang sudah dapat";
      else if (c.missing === 0) btn.textContent = "Semua dapat, kosongkan";
      else btn.textContent = "Hapus " + c.got + " yang sudah dapat";
    }
  }

  function updateHistoryGot(entryId) {
    var entry = state.history.find(function (h) { return h.id === entryId; });
    if (!entry) return;
    var det = null;
    var all = els.historyList.querySelectorAll("details");
    for (var i = 0; i < all.length; i++) {
      if (all[i].dataset.id === entryId) { det = all[i]; break; }
    }
    if (!det) return;
    var summary = det.querySelector("summary");
    if (!summary) return;
    var old = summary.querySelector(".hist-got");
    if (old) old.remove();
    var got = entry.items.filter(function (it) { return it.got; }).length;
    if (got) {
      var span = document.createElement("span");
      span.className = "hist-got";
      span.textContent = got + " dari " + entry.items.length + " sudah dapat";
      summary.appendChild(span);
    }
  }

  function toggleChecklistItem(id) {
    var it = checklistSource().find(function (x) { return x.id === id; });
    if (!it) return;
    it.got = !it.got;
    save();
    var rows = els.checkList.querySelectorAll("button.ck-row");
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].dataset.ck === id) {
        rows[i].setAttribute("aria-checked", it.got ? "true" : "false");
        var stateEl = rows[i].querySelector(".ck-state");
        if (stateEl) stateEl.textContent = it.got ? "DAPAT" : "BELUM";
        break;
      }
    }
    if (ui.check && ui.check.mode === "cart") {
      renderCart();
      renderSheet();
    } else if (ui.check && ui.check.mode === "history") {
      updateHistoryGot(ui.check.id);
    }
    syncChecklistUi();
  }

  function showOrderSheet() {
    if (!els.sheetRail) return;
    try { els.sheetRail.scrollIntoView({ behavior: "smooth", block: "start" }); }
    catch (e) { els.sheetRail.scrollIntoView(); }
  }

  function applyChecklist() {
    if (!ui.check) return;
    if (ui.check.mode === "history") {
      var entry = state.history.find(function (h) { return h.id === ui.check.id; });
      if (!entry) { els.checkDialog.close(); return; }
      var missing = entry.items.filter(function (it) { return !it.got; });
      if (!missing.length) return;
      missing.forEach(function (it) {
        state.cart.push(normalizeItem(Object.assign({}, it, { id: uid(), got: false })));
      });
      ui.lastAdded = state.cart[state.cart.length - 1].id;
      save();
      renderCart();
      renderSheet();
      els.checkDialog.close();
      if (els.historyDialog.open) els.historyDialog.close();
      showToast(missing.length + " baris ditambahkan ke orderan.", "Lihat", showOrderSheet, 6500);
      return;
    }

    var got = state.cart.filter(function (it) { return it.got; });
    if (!got.length) return;
    var backup = state.cart.slice();
    var remaining = state.cart.length - got.length;
    state.cart = state.cart.filter(function (it) { return !it.got; });
    save();
    renderCart();
    renderSheet();
    els.checkDialog.close();
    var msg = remaining
      ? got.length + " baris sudah dapat dihapus. Sisa " + remaining + " baris."
      : "Semua " + got.length + " baris sudah dapat.";
    showToast(msg, "Urungkan", function () {
      state.cart = backup;
      save();
      renderCart();
      renderSheet();
    }, 8000);
  }

  /* ---------- history ---------- */

  function openHistory() {
    renderHistory();
    els.historyDialog.showModal();
  }

  function histDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      var day = new Intl.DateTimeFormat("id-ID", {
        weekday: "short", day: "numeric", month: "short"
      }).format(d);
      var time = new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(d);
      return day + " · " + time;
    } catch (e) {
      return d.toLocaleString();
    }
  }

  function renderHistory() {
    var list = state.history;
    els.historyEmpty.hidden = list.length > 0;
    els.historyList.hidden = list.length === 0;
    if (!list.length) { els.historyList.innerHTML = ""; return; }
    els.historyList.innerHTML = list.map(function (h) {
      var pcs = totalPcs(h.items);
      var got = h.items.filter(function (it) { return it.got; }).length;
      return '<li class="hist-item"><details data-id="' + esc(h.id) + '"><summary>' +
        '<span class="hist-date">' + esc(histDate(h.at)) + "</span>" +
        '<span class="hist-meta">' + esc(h.items.length + " baris · " + pcs + " pcs") + "</span>" +
        (h.shopName ? '<span class="hist-shop">' + esc(h.shopName) + "</span>" : "") +
        (got ? '<span class="hist-got">' + esc(got + " dari " + h.items.length + " sudah dapat") + "</span>" : "") +
        "</summary><div class=\"hist-body\">" +
        '<pre class="hist-msg">' + esc(h.message) + "</pre>" +
        '<div class="hist-actions">' +
        '<button type="button" class="ghost" data-hist="check" data-id="' + esc(h.id) + '">Cek barang</button>' +
        '<button type="button" class="ghost" data-hist="repeat" data-id="' + esc(h.id) + '">Ulangi orderan</button>' +
        '<button type="button" class="ghost danger" data-hist="delete" data-id="' + esc(h.id) + '">Hapus</button>' +
        "</div></div></details></li>";
    }).join("");
  }

  function repeatEntry(entry) {
    var go = function () {
      state.cart = entry.items.map(function (it) {
        return normalizeItem(Object.assign({}, it, { id: uid(), got: false }));
      });
      ui.lastAdded = state.cart.length ? state.cart[state.cart.length - 1].id : null;
      save();
      renderCart();
      renderSheet();
      els.historyDialog.close();
      showToast("Orderan dimuat. Periksa lalu bagikan.", null, null, 3400);
    };
    if (!state.cart.length) { go(); return; }
    askConfirm({
      title: "Ganti orderan sekarang?",
      message: "Orderan yang sedang dibuat akan diganti dengan riwayat ini.",
      confirmLabel: "Ganti"
    }).then(function (ok) { if (ok) go(); });
  }

  function deleteHistory(id) {
    var entry = state.history.find(function (h) { return h.id === id; });
    if (!entry) return;
    askConfirm({
      title: "Hapus riwayat ini?",
      message: "Satu riwayat orderan akan dihapus. Orderan di layar tidak berubah.",
      confirmLabel: "Hapus"
    }).then(function (ok) {
      if (!ok) return;
      state.history = state.history.filter(function (h) { return h.id !== id; });
      save();
      renderHistory();
    });
  }

  /* ---------- settings ---------- */

  function openSettings() {
    els.setShop.value = state.settings.shopName;
    hideError(els.settingsError);
    els.settingsDialog.showModal();
    els.setShop.focus();
  }

  function saveSettings(e) {
    e.preventDefault();
    hideError(els.settingsError);
    state.settings = normalizeSettings({
      shopName: els.setShop.value
    });
    save();
    renderShop();
    els.settingsDialog.close();
    showToast("Pengaturan disimpan.", null, null, 2600);
  }

  function exportBackup() {
    var payload = {
      app: "counter-order",
      version: 1,
      exportedAt: new Date().toISOString(),
      models: window.OrderCatalog.customModels(),
      state: state
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "counter-order-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast("Cadangan diunduh.", null, null, 2800);
  }

  function importBackup(file) {
    if (!file) return;
    file.text().then(function (text) {
      var parsed;
      try { parsed = JSON.parse(text); } catch (e) { throw new Error("json"); }
      var incoming = parsed && parsed.state ? parsed.state : parsed;
      if (!incoming || !Array.isArray(incoming.cart) || !Array.isArray(incoming.history)) {
        throw new Error("shape");
      }
      return askConfirm({
        title: "Pulihkan cadangan?",
        message: "Orderan, riwayat, pengaturan, dan model tambahan sekarang akan diganti dengan isi cadangan.",
        confirmLabel: "Pulihkan"
      }).then(function (ok) {
        if (!ok) return;
        if (window.OrderCatalog) {
          if (Array.isArray(parsed.models)) window.OrderCatalog.setModels(parsed.models);
          else window.OrderCatalog.clearModels();
        }
        state = {
          cart: incoming.cart.map(normalizeItem).filter(Boolean),
          history: incoming.history.map(normalizeHistory).filter(Boolean).slice(0, MAX_HISTORY),
          settings: normalizeSettings(incoming.settings)
        };
        save();
        renderAll();
        els.settingsDialog.close();
        showToast("Cadangan dipulihkan.", null, null, 3000);
      });
    }).catch(function () {
      showError(els.settingsError, "File cadangan tidak valid.");
    }).then(function () {
      els.importFile.value = "";
    });
  }

  function resetAll() {
    askConfirm({
      title: "Hapus semua data?",
      message: "Orderan, riwayat, pengaturan, dan model tambahan di perangkat ini akan dihapus. Tindakan ini tidak bisa dibatalkan.",
      confirmLabel: "Hapus semua"
    }).then(function (ok) {
      if (!ok) return;
      try { localStorage.removeItem(KEY); } catch (e) {}
      if (window.OrderCatalog) window.OrderCatalog.clearModels();
      state = defaultState();
      ui.partKey = "lcd";
      ui.quality = "";
      setPart("lcd");
      syncChips(els.qualityChips, "");
      els.modelInput.value = "";
      els.qtyInput.value = "1";
      els.colorInput.value = "";
      els.noteInput.value = "";
      save();
      renderAll();
      els.settingsDialog.close();
      showToast("Data dihapus.", null, null, 2800);
    });
  }

  /* ---------- confirm / toast ---------- */

  function askConfirm(opts) {
    return new Promise(function (resolve) {
      els.confirmTitle.textContent = opts.title || "Konfirmasi";
      els.confirmMsg.textContent = opts.message || "";
      els.confirmOk.textContent = opts.confirmLabel || "Lanjut";
      els.confirmDialog.returnValue = "";
      confirmResolve = resolve;
      els.confirmDialog.showModal();
      els.confirmCancel.focus();
    });
  }

  function showToast(msg, actionLabel, action, ms) {
    clearTimeout(toastTimer);
    els.toastMsg.textContent = msg;
    els.toast.hidden = false;
    if (actionLabel) {
      els.toastAction.hidden = false;
      els.toastAction.textContent = actionLabel;
      els.toastAction.onclick = function () {
        hideToast();
        if (action) action();
      };
    } else {
      els.toastAction.hidden = true;
      els.toastAction.onclick = null;
    }
    toastTimer = setTimeout(hideToast, ms || (actionLabel ? 6000 : 2800));
  }

  function hideToast() {
    clearTimeout(toastTimer);
    els.toast.hidden = true;
  }

  /* ---------- binding ---------- */

  function isNarrow() {
    return !!(window.matchMedia && window.matchMedia("(max-width: 999px)").matches);
  }

  function clearScrollRunway() {
    var runway = document.getElementById("scrollRunway");
    if (runway) runway.remove();
  }

  function ensureScrollRoom(target) {
    var runway = document.getElementById("scrollRunway");
    var added = runway ? (parseFloat(runway.style.height) || 0) : 0;
    var room = document.documentElement.scrollHeight - window.innerHeight - added;
    var need = Math.ceil(target - room + 8);
    if (need > 0) {
      if (!runway) {
        runway = document.createElement("div");
        runway.id = "scrollRunway";
        runway.setAttribute("aria-hidden", "true");
        runway.style.pointerEvents = "none";
        document.body.appendChild(runway);
      }
      runway.style.height = need + "px";
    } else if (runway) {
      runway.remove();
    }
  }

  function scrollFieldToTop(field, offset) {
    if (!isNarrow() || !field) return;
    var gap = offset === undefined ? 26 : offset;

    function apply() {
      var rect = field.getBoundingClientRect();
      var target = window.pageYOffset + rect.top - gap;
      if (target < 0) target = 0;
      ensureScrollRoom(target);
      if (Math.abs(window.pageYOffset - target) > 4) window.scrollTo(0, target);
    }

    apply();
    [90, 260, 430].forEach(function (delay) {
      scrollCorrections.push(window.setTimeout(function () {
        if (field.getBoundingClientRect().top > gap + 40) apply();
      }, delay));
    });
  }

  function focusField(field) {
    if (!field) return;
    try { field.focus({ preventScroll: true }); } catch (err) { field.focus(); }
  }

  function cancelScrollCorrections() {
    scrollCorrections.forEach(function (t) { window.clearTimeout(t); });
    scrollCorrections = [];
  }

  function bindEvents() {
    setPart("lcd");
    setupCombo(els.modelInput, els.modelList, function () {
      els.qtyInput.focus();
      els.qtyInput.select();
    });
    setupCombo(els.editModel, els.editModelList, null);

    window.addEventListener("scroll", function () {
      if (window.pageYOffset < 8) clearScrollRunway();
    }, { passive: true });
    ["touchstart", "pointerdown", "wheel", "keydown"].forEach(function (name) {
      window.addEventListener(name, cancelScrollCorrections, { passive: true });
    });
    window.addEventListener("resize", function () {
      if (!isNarrow()) clearScrollRunway();
    });

    els.partChips.addEventListener("click", function (e) {
      var b = e.target.closest("button.chip");
      if (!b) return;
      var key = b.dataset.part;
      if (key === "lain") {
        if (COMMON_PARTS.indexOf(ui.partKey) >= 0) setPart("lain");
        els.otherPartWrap.hidden = false;
        focusField(els.otherPart);
        scrollFieldToTop(els.otherPart, 20);
      } else {
        setPart(key);
        if (isNarrow()) focusField(els.modelInput);
        scrollFieldToTop(els.modelInput, 26);
      }
    });
    els.otherPart.addEventListener("input", function () {
      ui.partKey = els.otherPart.value.trim() || "lain";
      els.colorField.hidden = true;
      els.colorInput.value = "";
    });
    els.otherPart.addEventListener("change", function () {
      var info = P.resolvePart(els.otherPart.value);
      if (info.key !== "lain") {
        setPart(info.key);
      } else {
        els.otherPart.value = info.label === "Lainnya" ? "" : info.label;
        ui.partKey = els.otherPart.value || "lain";
      }
    });

    els.qualityChips.addEventListener("click", function (e) {
      var b = e.target.closest("button.chip");
      if (!b) return;
      ui.quality = ui.quality === b.dataset.q ? "" : b.dataset.q;
      syncChips(els.qualityChips, ui.quality);
    });
    els.editQualityChips.addEventListener("click", function (e) {
      var b = e.target.closest("button.chip");
      if (!b) return;
      ui.editQuality = ui.editQuality === b.dataset.q ? "" : b.dataset.q;
      syncChips(els.editQualityChips, ui.editQuality);
    });

    bindStepper(els.qtyMinus, els.qtyInput, els.qtyPlus);
    bindStepper(els.editQtyMinus, els.editQty, els.editQtyPlus);
    els.addForm.addEventListener("submit", addItem);
    els.editForm.addEventListener("submit", saveEdit);
    els.editDeleteBtn.addEventListener("click", deleteEdit);
    els.editPart.addEventListener("input", function () {
      els.editColorField.hidden = P.resolvePart(els.editPart.value).key !== "backglass";
    });
    els.modelInput.addEventListener("input", function () { hideError(els.modelError); });
    els.editModel.addEventListener("input", function () {
      hideError(els.editError);
      els.editCheckHint.hidden = true;
    });

    els.cartList.addEventListener("click", function (e) {
      var b = e.target.closest("button.line-btn");
      if (b) openEdit(b.dataset.id);
    });

    els.clearBtn.addEventListener("click", clearCart);
    els.sendBtn.addEventListener("click", shareOrder);
    els.copyBtn.addEventListener("click", copyOrder);

    els.pasteBtn.addEventListener("click", openPaste);
    els.pasteEmptyBtn.addEventListener("click", openPaste);
    els.pasteParseBtn.addEventListener("click", parsePaste);
    els.pasteBackBtn.addEventListener("click", pasteBack);
    els.pasteAddBtn.addEventListener("click", addParsed);

    els.historyBtn.addEventListener("click", openHistory);
    els.settingsBtn.addEventListener("click", openSettings);
    els.shopBtn.addEventListener("click", openSettings);
    els.settingsForm.addEventListener("submit", saveSettings);
    els.exportBtn.addEventListener("click", exportBackup);
    els.importBtn.addEventListener("click", function () { els.importFile.click(); });
    els.importFile.addEventListener("change", function () {
      importBackup(els.importFile.files && els.importFile.files[0]);
    });
    els.resetBtn.addEventListener("click", resetAll);

    els.historyList.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-hist]");
      if (!b) return;
      var id = b.dataset.id;
      var entry = state.history.find(function (h) { return h.id === id; });
      if (!entry) return;
      if (b.dataset.hist === "check") {
        openChecklist(entry);
      } else if (b.dataset.hist === "repeat") {
        repeatEntry(entry);
      } else {
        deleteHistory(id);
      }
    });

    els.checkCartBtn.addEventListener("click", function () { openChecklist(null); });
    els.checkList.addEventListener("click", function (e) {
      var b = e.target.closest("button.ck-row");
      if (b) toggleChecklistItem(b.dataset.ck);
    });
    els.checkApplyBtn.addEventListener("click", applyChecklist);
    els.checkDialog.addEventListener("close", function () { ui.check = null; });

    els.confirmOk.addEventListener("click", function () { els.confirmDialog.close("ok"); });
    els.confirmCancel.addEventListener("click", function () { els.confirmDialog.close("cancel"); });
    els.confirmDialog.addEventListener("close", function () {
      var ok = els.confirmDialog.returnValue === "ok";
      var r = confirmResolve;
      confirmResolve = null;
      if (r) r(ok);
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-close]"), function (b) {
      b.addEventListener("click", function () {
        var d = b.closest("dialog");
        if (d) d.close();
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      els.modelInput.focus();
    });
  }

  /* ---------- service worker + test hook ---------- */

  function registerSW() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "http:" && location.protocol !== "https:") return;
    var hadController = !!navigator.serviceWorker.controller;
    var promoted = false;

    window.addEventListener("load", function () {
      navigator.serviceWorker.register(SW_URL, { updateViaCache: "none" })
        .then(function (reg) {
          reg.update().catch(function () {});
          document.addEventListener("visibilitychange", function () {
            if (document.visibilityState === "visible") reg.update().catch(function () {});
          });
        })
        .catch(function () {});
    });

    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || promoted) return;
      promoted = true;
      showToast("Versi baru siap dipakai.", "Muat ulang", function () {
        window.location.reload();
      }, 15000);
    });
  }

  window.CounterOrder = {
    get state() { return state; },
    parse: function (text) { return P.parseText(text); },
    message: function () { return P.buildMessage(state.cart, state.settings); }
  };
})();
