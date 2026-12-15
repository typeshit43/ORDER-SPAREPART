(function (root) {
  "use strict";

  var CAT = root.OrderCatalog;
  var MODELS = CAT.MODELS;
  var ALIASES = CAT.ALIASES;

  var PARTS = [
    { key: "lcd", label: "LCD", aliases: ["lcd", "layar", "display", "screen"] },
    { key: "lcdframe", label: "LCD+Frame", aliases: ["lcd+frame", "lcd frame", "lcd with frame", "lcd plus frame"] },
    { key: "batt", label: "Batt", aliases: ["batt", "baterai", "battery", "batrai", "batere"] },
    { key: "flexcas", label: "Flex Cas", aliases: ["flex cas", "flexcas", "flex charger", "charging port", "port cas", "konektor cas", "cas", "casan", "charger"] },
    { key: "backglass", label: "Backglass", aliases: ["backglass", "back glass", "kaca belakang", "bg"] },
    { key: "kamera", label: "Kamera", aliases: ["kamera", "camera", "cam"] },
    { key: "speaker", label: "Speaker", aliases: ["speaker", "speker", "spk"] },
    { key: "mic", label: "Mic", aliases: ["mic", "mik", "mikrofon"] },
    { key: "frame", label: "Frame", aliases: ["frame", "rangka", "bezel"] },
    { key: "touch", label: "Touch", aliases: ["touchscreen", "touch screen", "touch", "digitizer"] },
    { key: "flexonoff", label: "Flex On/Off", aliases: ["flex on off", "flex on/off", "on off", "power flex", "flex power"] },
    { key: "flexsignal", label: "Flex Signal", aliases: ["flex signal", "signal", "sinyal"] },
    { key: "getar", label: "Getar", aliases: ["getar", "vibrator", "vibration"] },
    { key: "lain", label: "Lainnya", aliases: [] }
  ];

  var QUALITIES = [
    { label: "Original", aliases: ["original", "ori"] },
    { label: "Incell", aliases: ["incell", "in-cell", "in cell"] },
    { label: "OLED", aliases: ["oled", "amoled"] },
    { label: "OEM", aliases: ["oem"] },
    { label: "Biasa", aliases: ["biasa", "standar", "standard", "kw", "copy"] }
  ];

  var COLORS = [
    { name: "Sierra Blue", aliases: ["sierra blue"] },
    { name: "Space Gray", aliases: ["space gray", "space grey", "space abu"] },
    { name: "Rose Gold", aliases: ["rose gold"] },
    { name: "Graphite", aliases: ["graphite", "grafit"] },
    { name: "Midnight", aliases: ["midnight"] },
    { name: "Starlight", aliases: ["starlight"] },
    { name: "Titanium", aliases: ["titanium", "titan"] },
    { name: "Natural", aliases: ["natural"] },
    { name: "Desert", aliases: ["desert"] },
    { name: "Blue", aliases: ["blue", "biru"] },
    { name: "Black", aliases: ["black", "hitam"] },
    { name: "White", aliases: ["white", "putih"] },
    { name: "Red", aliases: ["red", "merah"] },
    { name: "Gold", aliases: ["gold", "emas"] },
    { name: "Silver", aliases: ["silver", "perak"] },
    { name: "Green", aliases: ["green", "hijau"] },
    { name: "Purple", aliases: ["purple", "ungu"] },
    { name: "Pink", aliases: ["pink"] }
  ];

  var BRANDS = {
    iphone: "Apple", apple: "Apple", samsung: "Samsung",
    xiaomi: "Xiaomi", redmi: "Xiaomi", poco: "Xiaomi",
    oppo: "Oppo", vivo: "Vivo", realme: "Realme",
    infinix: "Infinix", tecno: "Tecno", huawei: "Huawei", honor: "Honor"
  };

  var WORD_CASE = {
    iphone: "iPhone", ipad: "iPad", ipod: "iPod",
    redmi: "Redmi", poco: "Poco", realme: "Realme", oppo: "Oppo",
    vivo: "Vivo", samsung: "Samsung", infinix: "Infinix", tecno: "Tecno",
    xiaomi: "Xiaomi", huawei: "Huawei", honor: "Honor",
    note: "Note", pro: "Pro", max: "Max", plus: "Plus", mini: "Mini",
    ultra: "Ultra", lite: "Lite", prime: "Prime", fe: "FE", se: "SE",
    neo: "Neo", power: "Power", play: "Play"
  };

  function escapeRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  var PART_INDEX = [];
  PARTS.forEach(function (p) {
    p.aliases.forEach(function (a) {
      PART_INDEX.push({ key: p.key, label: p.label, alias: a });
    });
  });
  PART_INDEX.sort(function (a, b) { return b.alias.length - a.alias.length; });
  var PART_RE = new RegExp(
    "^\\s*(" + PART_INDEX.map(function (x) { return escapeRe(x.alias); }).join("|") + ")\\b",
    "i"
  );

  var QTY_RE = /(\d{1,3})\s*(?:pcs|pc|buah|biji|unit|bks)\b/i;

  function detectPart(text) {
    var m = text.match(PART_RE);
    if (!m) return null;
    var found = m[1].toLowerCase();
    var def = null;
    for (var i = 0; i < PART_INDEX.length; i++) {
      if (PART_INDEX[i].alias === found) { def = PART_INDEX[i]; break; }
    }
    if (!def) return null;
    return { key: def.key, label: def.label, match: m[0], length: m[0].length };
  }

  function resolvePart(input) {
    var raw = String(input || "").replace(/\s+/g, " ").trim();
    if (!raw) return { key: "lain", label: "Lainnya", custom: false };
    var low = raw.toLowerCase();
    for (var i = 0; i < PARTS.length; i++) {
      var p = PARTS[i];
      if (p.key === low || p.label.toLowerCase() === low || p.aliases.indexOf(low) >= 0) {
        return { key: p.key, label: p.label, custom: false };
      }
    }
    return { key: "lain", label: titleCase(raw).slice(0, 40), custom: true };
  }

  function detectQuality(text) {
    var aliases = [];
    QUALITIES.forEach(function (q) {
      q.aliases.forEach(function (a) { aliases.push({ a: a, label: q.label }); });
    });
    aliases.sort(function (x, y) { return y.a.length - x.a.length; });
    for (var i = 0; i < aliases.length; i++) {
      var re = new RegExp("\\b" + escapeRe(aliases[i].a) + "\\b", "i");
      var m = text.match(re);
      if (m) return { label: aliases[i].label, match: m[0] };
    }
    return null;
  }

  function detectColor(text) {
    var aliases = [];
    COLORS.forEach(function (c) {
      c.aliases.forEach(function (a) { aliases.push({ a: a, name: c.name }); });
    });
    aliases.sort(function (x, y) { return y.a.length - x.a.length; });
    for (var i = 0; i < aliases.length; i++) {
      var re = new RegExp("\\b" + escapeRe(aliases[i].a) + "\\b", "i");
      var m = text.match(re);
      if (m) return { name: aliases[i].name, match: m[0] };
    }
    return null;
  }

  function removePhrase(text, phrase) {
    var i = text.toLowerCase().indexOf(phrase.toLowerCase());
    if (i < 0) return text;
    return (text.slice(0, i) + " " + text.slice(i + phrase.length)).replace(/\s+/g, " ").trim();
  }

  function titleCase(input) {
    return String(input || "").replace(/\s+/g, " ").trim().split(" ").map(function (w) {
      if (!w) return "";
      var low = w.toLowerCase();
      if (WORD_CASE[low]) return WORD_CASE[low];
      if (/^[a-z]\d+[a-z]?$/i.test(w)) return w.charAt(0).toUpperCase() + w.slice(1);
      if (/^\d+[a-z]$/i.test(w)) return w.slice(0, -1) + w.slice(-1).toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }

  function buildVariants(raw) {
    var variants = [];
    var seen = {};
    var toks = CAT.tokenize(raw);
    var brandHint = toks.length > 1 && BRANDS[toks[0]] ? BRANDS[toks[0]] : "";
    var series = toks.length > 1 && (toks[0] === "redmi" || toks[0] === "poco" || toks[0] === "xiaomi") ? toks[0] : "";
    function add(s) {
      var q = CAT.norm(s);
      if (!q || seen[q]) return;
      seen[q] = true;
      variants.push({ q: q, tokens: CAT.tokenize(s), brandHint: brandHint, series: series });
    }
    add(raw);
    if (toks.length > 1 && BRANDS[toks[0]]) {
      var rest = toks.slice(1).join(" ");
      add(rest);
      var ra = ALIASES[rest.toLowerCase()];
      if (ra) add(ra);
    }
    var fa = ALIASES[raw.trim().toLowerCase()];
    if (fa) add(fa);
    var last = toks[toks.length - 1];
    if (last && ALIASES[last]) add(toks.slice(0, -1).concat(ALIASES[last]).join(" "));
    return variants;
  }

  function scoreModel(item, variants) {
    var best = 0;
    variants.forEach(function (v) {
      if (v.brandHint && item.brand && v.brandHint !== item.brand) return;
      if (v.series && item.labelN.indexOf(v.series) < 0) return;
      var q = v.q;
      var qt = v.tokens;
      var s = 0;
      if (q === item.labelN || q === item.modelN) {
        s = 100;
      } else if (q.length >= 3 && (item.labelN.slice(-q.length) === q || item.modelN.slice(-q.length) === q)) {
        s = 90 - Math.min(12, (item.labelN.length - q.length) * 0.15);
      } else if (item.labelN.indexOf(q) === 0) {
        s = 84 - Math.min(12, (item.labelN.length - q.length) * 0.15);
      } else if (q.length >= 3 && item.labelN.indexOf(q) >= 0) {
        s = 78 - Math.min(12, (item.labelN.length - q.length) * 0.15);
      } else if (qt.length && qt.every(function (t) { return t.length >= 2 && item.tokens.indexOf(t) >= 0; })) {
        s = 76 - Math.min(12, (item.tokens.length - qt.length) * 0.5);
      }
      if (s > best) best = s;
    });
    return best;
  }

  function cleanModelInput(input) {
    var raw = String(input || "").replace(/\s+/g, " ").trim();
    var part = detectPart(raw);
    if (part && raw.toLowerCase().indexOf(part.match.toLowerCase()) === 0) {
      raw = raw.slice(part.length).trim();
    }
    raw = raw.replace(/\b\d{1,3}\s*(?:pcs|pc|buah|biji|unit|bks)\b/ig, " ");
    raw = raw.replace(/\([^()]*\)/g, " ").replace(/\[[^\]]*\]/g, " ");
    return raw.replace(/\s+/g, " ").trim();
  }

  function resolveModel(input) {
    var raw = cleanModelInput(input);
    if (!raw) return { label: "", matched: false, brand: "", score: 0 };
    var variants = buildVariants(raw);
    var best = null;
    var bestScore = 0;
    MODELS.forEach(function (item) {
      var s = scoreModel(item, variants);
      if (s > bestScore) { bestScore = s; best = item; }
    });
    if (best && bestScore >= 55) {
      return { label: best.label, matched: true, brand: best.brand, score: bestScore };
    }
    var toks = CAT.tokenize(raw);
    return {
      label: titleCase(raw),
      matched: false,
      brand: BRANDS[toks[0]] || "",
      score: bestScore
    };
  }

  function searchModels(input, limit) {
    var raw = cleanModelInput(input);
    if (!raw) return [];
    var variants = buildVariants(raw);
    var scored = [];
    MODELS.forEach(function (item) {
      var s = scoreModel(item, variants);
      if (s >= 45) scored.push({ item: item, score: s });
    });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.item.label.length !== b.item.label.length) return a.item.label.length - b.item.label.length;
      return a.item.label.localeCompare(b.item.label);
    });
    return scored.slice(0, limit || 8).map(function (x) { return x.item; });
  }

  function parseLine(rawLine) {
    var original = String(rawLine || "").trim();
    if (!original) return null;

    var line = original.replace(/^\d{1,2}[.)]\s+/, "").trim();
    if (!line) return null;
    if (/^(order(an)?|pesanan|daftar)\s*:?\s*$/i.test(line)) return null;
    if (/^\d+[.)]?$/.test(line)) return null;
    if (/order(an)?\s*:?\s*$/i.test(line) && line.split(/\s+/).length <= 4) return null;

    var notes = [];
    line = line.replace(/\(([^()]*)\)/g, function (_, n) {
      var v = n.trim();
      if (v) notes.push(v);
      return " ";
    });
    line = line.replace(/\[([^\]]*)\]/g, function (_, n) {
      var v = n.trim();
      if (v) notes.push(v);
      return " ";
    });
    line = line.replace(/\s+/g, " ").trim();

    var part = detectPart(line);
    var partKey = part ? part.key : "lain";
    var partLabel = part ? part.label : "Lainnya";
    if (part) line = line.slice(part.length).replace(/\s+/g, " ").trim();

    var quality = detectQuality(line);
    if (quality) line = removePhrase(line, quality.match);

    var color = "";
    if (partKey === "backglass") {
      var c = detectColor(line);
      if (c) {
        color = c.name;
        line = removePhrase(line, c.match);
      }
    }

    var qty = 1;
    var qtyFound = false;
    var qm = line.match(QTY_RE);
    if (qm) {
      qty = Math.max(1, parseInt(qm[1], 10));
      qtyFound = true;
      line = line.replace(qm[0], " ").replace(/\s+/g, " ").trim();
    } else {
      var tm = line.match(/(?:^|\s)(\d{1,2})\s*$/);
      if (tm) {
        var cand = parseInt(tm[1], 10);
        var before = line.replace(/(?:^|\s)\d{1,2}\s*$/, "").trim();
        if (cand >= 1 && cand <= 99 && before) {
          var withNum = resolveModel(line);
          var withoutNum = resolveModel(before);
          if (!withNum.matched) {
            qty = cand;
            qtyFound = true;
            line = before;
          }
        }
      }
    }

    line = line.replace(/\s+/g, " ").trim();

    if (partKey !== "backglass") {
      var trailing = detectColor(line);
      if (trailing) {
        var withoutColor = removePhrase(line, trailing.match).replace(/\s+/g, " ").trim();
        if (withoutColor && !resolveModel(line).matched && resolveModel(withoutColor).matched) {
          notes.push(String(trailing.match).toLowerCase());
          line = withoutColor;
        }
      }
    }

    var resolved = resolveModel(line);
    var model = resolved.label || titleCase(line);
    var reasons = [];
    if (!part) reasons.push("Jenis part belum dikenali");
    if (!model) reasons.push("Model kosong");
    if (model && !resolved.matched) reasons.push("Model belum cocok dengan daftar");
    if (!qtyFound) reasons.push("Jumlah tidak tertulis, dianggap 1");

    return {
      id: null,
      partKey: partKey,
      part: partLabel,
      model: model,
      qty: qty,
      quality: quality ? quality.label : "",
      color: color,
      notes: notes,
      matched: resolved.matched,
      needsCheck: !part || !model || !resolved.matched,
      checkReason: reasons.join(". ")
    };
  }

  function parseText(text) {
    var out = [];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      var item = parseLine(line);
      if (item) {
        item.id = "p" + out.length;
        out.push(item);
      }
    });
    return out;
  }

  function qualityWord(q) {
    var map = { "Biasa": "biasa", "Incell": "incell", "OLED": "oled", "Original": "ori", "OEM": "oem" };
    return map[q] || String(q || "").toLowerCase();
  }

  function buildMessage(items, settings) {
    if (!items || !items.length) return "";
    settings = settings || {};
    var shop = String(settings.shopName || "").trim();
    var lines = [];
    if (shop) {
      lines.push("Orderan " + shop);
      lines.push("");
    }
    items.forEach(function (it) {
      var s = "- " + it.part + " " + it.model;
      if (it.color) s += " " + it.color;
      s += " - " + it.qty + "pcs";
      if (it.quality) s += " " + qualityWord(it.quality);
      if (it.notes && it.notes.length) {
        s += " " + it.notes.map(function (n) {
          return "(" + String(n).replace(/^\(|\)$/g, "") + ")";
        }).join(" ");
      }
      lines.push(s);
    });
    return lines.join("\n");
  }

  var PART_MAP = {};
  PARTS.forEach(function (p) { PART_MAP[p.key] = p.label; });

  root.OrderParser = {
    PARTS: PARTS,
    PART_MAP: PART_MAP,
    QUALITIES: QUALITIES,
    BRANDS: BRANDS,
    buildMessage: buildMessage,
    parseLine: parseLine,
    parseText: parseText,
    qualityWord: qualityWord,
    cleanModelInput: cleanModelInput,
    resolvePart: resolvePart,
    resolveModel: resolveModel,
    searchModels: searchModels,
    titleCase: titleCase
  };
})(window);
