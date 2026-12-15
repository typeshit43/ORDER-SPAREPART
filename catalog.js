(function (root) {
  "use strict";

  var CATALOG = {
    Apple: [
      "6", "6 Plus", "7", "7 Plus", "8", "8 Plus", "X", "XR", "XS", "XS Max",
      "11", "11 Pro", "11 Pro Max", "12 Mini", "12", "12 Pro", "12 Pro Max",
      "13 Mini", "13", "13 Pro", "13 Pro Max", "14", "14 Plus", "14 Pro", "14 Pro Max",
      "15", "15 Plus", "15 Pro", "15 Pro Max", "16", "16 Plus", "16 Pro", "16 Pro Max",
      "SE 2020", "SE 2022"
    ],
    Samsung: [
      "A02", "A02s", "A03", "A03s", "A04", "A04s", "A05", "A05s", "A06",
      "A10", "A10s", "A11", "A12", "A13", "A14", "A15", "A16",
      "A20", "A20s", "A21s", "A22", "A23", "A24", "A25", "A26",
      "A30", "A31", "A32", "A33", "A34", "A35", "A36",
      "A50", "A51", "A52", "A52s", "A53", "A54", "A55", "A56",
      "A70", "A71", "A72", "A73", "A80", "J5", "J7",
      "M12", "M13", "M14", "M15", "M21", "M22", "M23",
      "M31", "M32", "M33", "M34", "M35",
      "S20", "S21", "S21 FE", "S22", "S22 Ultra", "S23", "S23 Ultra",
      "S24", "S24 Ultra", "S25", "S25 Ultra",
      "Note 10", "Note 20", "Note 20 Ultra"
    ],
    Xiaomi: [
      "Redmi A1", "Redmi A2", "Redmi A3", "Redmi 9", "Redmi 9A", "Redmi 9C",
      "Redmi 10", "Redmi 10A", "Redmi 10C", "Redmi 11", "Redmi 12", "Redmi 12C",
      "Redmi 13", "Redmi 13C", "Redmi 14", "Redmi 14C",
      "Redmi Note 8", "Redmi Note 8 Pro", "Redmi Note 9", "Redmi Note 9 Pro",
      "Redmi Note 10", "Redmi Note 10 Pro", "Redmi Note 11", "Redmi Note 11 Pro",
      "Redmi Note 12", "Redmi Note 12 Pro", "Redmi Note 13", "Redmi Note 13 Pro",
      "Redmi Note 14", "Redmi Note 14 Pro",
      "Poco C3", "Poco C40", "Poco M3", "Poco M4", "Poco M5", "Poco M6",
      "Poco X3", "Poco X4", "Poco X5", "Poco X6",
      "Xiaomi 11", "Xiaomi 12", "Xiaomi 13", "Xiaomi 14"
    ],
    Oppo: [
      "A3s", "A5s", "A5 2020", "A7", "A12", "A15", "A16", "A17", "A18",
      "A31", "A33", "A53", "A54", "A57", "A58", "A78", "A79",
      "F9", "F11", "Reno 2", "Reno 3", "Reno 4", "Reno 5", "Reno 6",
      "Reno 7", "Reno 8", "Reno 10", "Reno 11", "Reno 12"
    ],
    Vivo: [
      "Y12", "Y12s", "Y15", "Y17", "Y19", "Y20", "Y21", "Y22", "Y27",
      "Y28", "Y30", "Y31", "Y33", "Y35", "Y36", "Y50", "Y51", "Y52",
      "Y53", "Y55", "Y66", "Y67", "Y76", "Y100",
      "V11", "V15", "V19", "V20", "V21", "V23", "V25", "V27", "V29"
    ],
    Realme: [
      "C1", "C2", "C3", "C11", "C12", "C15", "C17", "C20", "C21", "C25",
      "C30", "C31", "C33", "C35", "C51", "C53", "C55", "C61", "C63",
      "C65", "C67", "C75", "5", "6", "7", "8", "9", "9 Pro", "10", "11", "12",
      "Narzo 50", "Narzo 60"
    ],
    Infinix: [
      "Note 30", "Note 30 Pro", "Note 40", "Note 40 Pro",
      "Hot 30", "Hot 40", "Smart 8", "Zero 30"
    ],
    Tecno: [
      "Spark 8", "Spark 9", "Spark 10", "Spark 20",
      "Camon 18", "Camon 19", "Camon 20", "Pova 4", "Pova 5"
    ],
    Huawei: ["Y7a", "Y9 Prime", "Nova 5T", "Nova 7i", "Nova 9", "P30 Lite", "P40 Lite"],
    Honor: ["X6", "X7", "X8", "X9", "90 Lite", "200 Lite"]
  };

  var ALIASES = {
    xsm: "XS Max", xsmax: "XS Max", xr: "XR", xs: "XS",
    "6g": "6 Plus", "6p": "6 Plus", "7g": "7", "7p": "7 Plus", "8g": "8 Plus", "8p": "8 Plus",
    "11p": "11 Pro", "12p": "12 Pro", "13p": "13 Pro", "14p": "14 Pro", "15p": "15 Pro",
    "11pm": "11 Pro Max", "12pm": "12 Pro Max", "13pm": "13 Pro Max",
    "14pm": "14 Pro Max", "15pm": "15 Pro Max",
    se2020: "SE 2020", se2022: "SE 2022"
  };

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function tokenize(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  }

  var MODELS = [];
  Object.keys(CATALOG).forEach(function (brand) {
    CATALOG[brand].forEach(function (model) {
      var label = brand === "Apple" ? "iPhone " + model
        : brand === "Xiaomi" ? model
        : brand + " " + model;
      MODELS.push({
        brand: brand,
        model: model,
        label: label,
        labelN: norm(label),
        modelN: norm(model),
        tokens: tokenize(label)
      });
    });
  });

  var CUSTOM_KEY = "counter.order.models.v1";
  var MAX_CUSTOM = 200;

  function customItem(label) {
    var raw = String(label || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!raw) return null;
    return {
      brand: "",
      model: raw,
      label: raw,
      labelN: norm(raw),
      modelN: norm(raw),
      tokens: tokenize(raw),
      custom: true
    };
  }

  function isKnown(label) {
    var q = norm(label);
    if (!q) return true;
    for (var i = 0; i < MODELS.length; i++) {
      var m = MODELS[i];
      if (m.labelN === q || m.modelN === q) return true;
      if (q.length >= 3 && (m.labelN.slice(-q.length) === q || m.modelN.slice(-q.length) === q)) return true;
    }
    return false;
  }

  function readCustom() {
    try {
      var raw = localStorage.getItem(CUSTOM_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter(function (s) {
        return typeof s === "string" && s.trim();
      }).map(function (s) { return s.trim(); }).slice(-MAX_CUSTOM) : [];
    } catch (e) {
      return [];
    }
  }

  function writeCustom(list) {
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(-MAX_CUSTOM))); } catch (e) {}
  }

  function customModels() {
    return MODELS.filter(function (m) { return m.custom; }).map(function (m) { return m.label; });
  }

  function addModel(label, saveNow) {
    var item = customItem(label);
    if (!item || isKnown(item.label)) return false;
    MODELS.push(item);
    if (saveNow !== false) {
      var list = readCustom();
      list.push(item.label);
      writeCustom(list);
    }
    return true;
  }

  function clearModels() {
    for (var i = MODELS.length - 1; i >= 0; i--) {
      if (MODELS[i].custom) MODELS.splice(i, 1);
    }
    try { localStorage.removeItem(CUSTOM_KEY); } catch (e) {}
  }

  function setModels(list) {
    clearModels();
    (Array.isArray(list) ? list : []).forEach(function (label) { addModel(label, false); });
    writeCustom(customModels());
  }

  readCustom().forEach(function (label) { addModel(label, false); });

  root.OrderCatalog = {
    CATALOG: CATALOG,
    BRAND_ORDER: Object.keys(CATALOG),
    MODELS: MODELS,
    ALIASES: ALIASES,
    norm: norm,
    tokenize: tokenize,
    addModel: addModel,
    clearModels: clearModels,
    customModels: customModels,
    setModels: setModels
  };
})(window);
