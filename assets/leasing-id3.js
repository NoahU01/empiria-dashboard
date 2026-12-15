/* Leasing Fahrzeug › ID.3 im Vergleich (Daniel, 15.12.2026): alle angefragten ID.3 nebeneinander, mit und ohne Angebot.
   Was ist gleich, wo liegen die Unterschiede (Kilometer, Akku, Farbe, Ausstattung, Panorama-Glasdach, Preis)?
   Daten: Tabelle leasing_anfragen (nur mit Anmeldung). Je Fahrzeug steht der Vergleich in der Spalte „vergleich“
   (Farbe, Akku, Felgen, Merkmale mit ja / nein / offen, Bilder, Quellen); Konditionen aus „angebote“.
   Kosten wie in den Angeboten: Kosten der GmbH im Monat netto (monatskosten_netto, bei 3-Wege mit Anzahlung,
   Vorsteuer und Umsatzsteuer auf die Schlussrate bei Rückgabe).
   Daniel, 15.12.2026: Der wichtigste Betrag ist, was das Auto privat kostet. Er steht vorn, die Kosten der GmbH darunter.
   Rechnung wie auf „Leasing Fahrzeug“ (assets/leasing-anfragen.js): privat = 50 % der Firmenkosten (Rate + Strom bei
   7.500 km im Jahr) + Versteuerung der Privatnutzung (0,25 % vom Bruttolistenpreis, auf 100 € abgerundet, × 35 %). */
(function () {
  "use strict";
  var db = window.empiriaDb;
  var zK = document.querySelector("[data-i3-karten]");
  if (!db || !zK) return;
  var zT = document.querySelector("[data-i3-tabelle]"), zG = document.querySelector("[data-i3-gleich]"),
    zD = document.querySelector("[data-i3-glasdach]"), zN = document.querySelector("[data-i3-nachweis]"), zU = document.querySelector("[data-i3-unter]");
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var fz = function (n) { return Number(n).toLocaleString("de-DE", { maximumFractionDigits: 0 }); };
  var euro = function (n) { return n == null ? null : fz(Math.round(n)) + " €"; };
  var STAND = { angebot: ["Angebot liegt vor", "gut"], rueckfrage: ["Rückfrage an dich", "neu"], antwort: ["Antwort da", "neu"],
    bestaetigt: ["Angebot angekündigt", "offen"], angefragt: ["Angefragt", "offen"], gefunden: ["Noch nicht angefragt", "offen"] };
  var KM = 7500, A = { strom_kwh: 0.3, e_aufschlag: 1.18, anteil_privat_firmenkosten: 0.5, steuersatz: 0.35 };
  function privatMonat(z, firma) {
    if (firma == null || !z.blp_brutto) return null;
    var strom = z.antrieb === "E" && z.verbrauch_kwh ? KM / 12 / 100 * z.verbrauch_kwh * A.e_aufschlag * A.strom_kwh : 0;
    var satz = z.antrieb === "E" ? 0.0025 : z.antrieb === "PHEV" ? 0.005 : 0.01;
    return (firma + strom) * A.anteil_privat_firmenkosten + Math.floor(z.blp_brutto / 100) * 100 * satz * A.steuersatz;
  }
  var MERKMALE = ["Rückfahrkamera", "Totwinkel-Assistent", "Wärmepumpe", "Ganzjahresreifen", "Travel Assist", "Parklenkassistent (Park Assist)",
    "Elektrische Sitze mit Memory und Massage", "Keyless Access", "Abgedunkelte Scheiben hinten", "Ambientebeleuchtung mehrfarbig"];

  db.auth.getSession().then(function (s) {
    if (!s.data.session) {
      zK.innerHTML = '<div class="kb-hinweis"><p>Bitte einmal auf der <a href="/strategie/kontakte.html?zurueck=' + encodeURIComponent(location.pathname) + '">Kontaktseite</a> anmelden, dann erscheint hier der Vergleich.</p></div>';
      return;
    }
    db.from("leasing_anfragen").select("id, titel, haendler, ort, stand, ez, km_stand, preis_inserat, inserat_url, bild_url, angebote, vergleich, aktualisiert_am, antrieb, verbrauch_kwh, blp_brutto")
      .order("reihenfolge").then(function (r) {
        if (r.error) { zK.innerHTML = '<p class="la-fehler">Der Vergleich konnte nicht geladen werden: ' + esc(r.error.message) + "</p>"; return; }
        var liste = (r.data || []).filter(function (z) { return z.vergleich && z.vergleich.merkmale; });
        if (!liste.length) { zK.innerHTML = '<p class="lf-unter">Noch keine ID.3 im Vergleich.</p>'; return; }
        zeichne(liste);
      });
  });

  /* günstigstes Angebot je Art und Laufzeit; Händlerangebot vor Inserat */
  function angebot(z, art, lz) {
    var b = null;
    (z.angebote || []).forEach(function (a) {
      if (a.monatskosten_netto == null && a.rate_netto == null) return;
      var passt = art === "Leasing" ? a.art === "Leasing" : a.art === "3-Wege-Finanzierung";
      if (!passt || (lz && a.laufzeit !== lz)) return;
      var w = a.monatskosten_netto != null ? a.monatskosten_netto : a.rate_netto, h = a.quelle === "Händlerangebot";
      if (!b || (h && !b.h) || (h === b.h && w < b.w)) b = { w: w, h: h, a: a };
    });
    if (b) b.p = privatMonat(z, b.w);
    return b;
  }
  function kurzname(z) { return z.ort + (z.vergleich.fahrzeug.indexOf("18737") > -1 ? " (2)" : z.vergleich.fahrzeug.indexOf("18744") > -1 ? " (1)" : ""); }
  function bilder(z) { var b = (z.vergleich.bilder || []).slice(); if (!b.length && z.bild_url && !z.vergleich.ersatz) b.push(z.bild_url); return b; }
  function preis(z) { return z.vergleich.kaufpreis || z.preis_inserat; }

  function zeichne(liste) {
    // Reihenfolge: mit Händlerangebot zuerst, darin nach den Kosten privat beim Leasing 48 Monate
    var sortwert = function (z) { var a = angebot(z, "Leasing", 48); return (a && a.h ? 0 : 1e6) + (a ? (a.p != null ? a.p : a.w) : 5e5); };
    liste.sort(function (a, b) { return sortwert(a) - sortwert(b); });
    var mitAngebot = liste.filter(function (z) { var a = angebot(z, "Leasing", 48); return a && a.h; }).length;
    if (zU) zU.textContent = liste.length + " angefragte ID.3, davon " + mitAngebot + " mit Angebot des Händlers. Erst die Wagen, dann was sie unterscheidet, zum Schluss was bei allen gleich ist.";
    zK.innerHTML = '<div class="lf-raster i3-raster">' + liste.map(karte).join("") + "</div>";
    zK.addEventListener("click", function (e) {
      var k = e.target.closest("[data-i3-ansicht]"); if (!k) return;
      var karte = k.closest(".lf-karte"), img = karte.querySelector(".lf-bild img"), rahmen = karte.querySelector(".lf-bild");
      img.src = k.getAttribute("data-i3-ansicht"); rahmen.style.setProperty("--lf-hg", "url('" + k.getAttribute("data-i3-ansicht") + "')");
      karte.querySelectorAll("[data-i3-ansicht]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === k)); });
    });
    zD.innerHTML = glasdach(liste);
    zT.innerHTML = tabelle(liste);
    zG.innerHTML = gleich(liste);
    zN.innerHTML = nachweis(liste);
  }

  function karte(z) {
    var v = z.vergleich, b = bilder(z), s = STAND[z.stand] || [z.stand, "offen"], l48 = angebot(z, "Leasing", 48);
    var bild = b.length
      ? '<div class="lf-bild" style="--lf-hg:url(\'' + esc(b[0]) + '\')"><img src="' + esc(b[0]) + '" alt="' + esc(v.fahrzeug) + '" loading="lazy"></div>' +
        (b.length > 1 ? '<div class="lf-ansichten">' + b.map(function (u, i) { return '<button type="button" data-i3-ansicht="' + esc(u) + '" aria-pressed="' + (i === 0) + '" aria-label="Ansicht ' + (i + 1) + '"><img src="' + esc(u) + '" alt="" loading="lazy"></button>'; }).join("") + "</div>" : "")
      : '<div class="lf-leer i3-leer">Kein Foto vom Ersatzwagen. Der Händler hat nur das Angebot geschickt.</div>';
    var rate = l48
      ? (l48.p != null ? '<p class="i3-rate"><b>' + euro(l48.p) + "</b> im Monat privat</p>" : "") +
        '<p class="i3-rate-unter">Leasing 48 Monate, ' + fz(l48.a.km_jahr || 10000) + " km im Jahr" + (l48.h ? "" : ", laut Inserat") +
        "<br>Kosten der GmbH " + euro(l48.w) + " netto im Monat</p>"
      : '<p class="i3-rate i3-rate--offen">Noch kein Preis</p>';
    return '<article class="lf-karte i3-karte">' + bild +
      '<div class="lf-text"><h3><small>' + esc(z.haendler.replace(/ \(.*\)$/, "")) + " · " + esc(z.ort) + "</small>" + esc(v.fahrzeug) + "</h3></div>" +
      '<p class="i3-chips"><span class="la-chip la-chip--' + s[1] + '">' + esc(s[0]) + "</span></p>" +
      '<dl class="i3-kern">' +
      "<div><dt>Kilometer</dt><dd>" + fz(v.km) + " km</dd></div>" +
      "<div><dt>Erstzulassung</dt><dd>" + esc(v.ez) + "</dd></div>" +
      "<div><dt>Farbe</dt><dd>" + esc(v.farbe) + "</dd></div>" +
      "<div><dt>Kaufpreis</dt><dd>" + (preis(z) ? euro(preis(z)) + " brutto" : "nicht genannt") + "</dd></div>" +
      "<div><dt>Entfernung</dt><dd>" + esc(v.entfernung) + "</dd></div>" +
      "</dl>" +
      '<div class="i3-preis">' + rate + "</div>" +
      (v.besonders ? '<p class="lf-notiz i3-besonders">' + esc(v.besonders) + "</p>" : "") +
      '<p class="i3-links">' + (z.inserat_url && !v.ersatz ? '<a href="' + esc(z.inserat_url) + '" target="_blank" rel="noopener">Inserat ansehen ↗</a>' : "") +
      '<a href="/strategie/leasing-anfrage.html?id=' + z.id + '">Alle Angebote und Verlauf</a></p>' +
      "</article>";
  }

  function glasdach(liste) {
    var ja = liste.filter(function (z) { return z.vergleich.panorama && z.vergleich.panorama.wert === "ja"; });
    var nein = liste.filter(function (z) { return z.vergleich.panorama && z.vergleich.panorama.wert === "nein"; });
    var offen = liste.length - ja.length - nein.length;
    var kern = ja.length ? ja.length + " von " + liste.length + " Wagen haben ein Panorama-Glasdach." :
      offen === liste.length ? "Bei keinem der " + liste.length + " Wagen ist ein Panorama-Glasdach genannt." : nein.length + " Wagen haben sicher keines.";
    return '<div class="i3-glas"><p class="i3-glas-kern">' + esc(kern) + "</p>" +
      "<p>Ich habe die Ausstattungslisten in den Angeboten aus " + esc(liste.filter(function (z) { return z.vergleich.ablage; }).map(function (z) { return z.ort; }).filter(function (o, i, a) { return a.indexOf(o) === i; }).join(", ").replace(/, ([^,]*)$/, " und $1")) + " und die Inserate aller Wagen durchsucht. " +
      "Das Wort Panorama oder Glasdach steht nirgends, nur der allgemeine Hinweis auf die Wartung eines Schiebedachs „sofern verbaut“. " +
      "Beim ID.3 ist das Glasdach eine Sonderausstattung und würde in den Listen stehen. Ein Glasdach ist also bei keinem der Wagen zu erwarten.</p>" +
      "<p>Auf den Fotos lässt es sich nicht eindeutig klären, weil das Dach beim ID.3 ohnehin schwarz abgesetzt ist. Sicher ist nur eine kurze Frage an den Händler.</p></div>";
  }

  function zeile(titel, liste, f, opt) {
    opt = opt || {};
    var werte = liste.map(f), zahlen = werte.map(function (w) { return w && w.n != null ? w.n : null; }).filter(function (n) { return n != null; });
    var best = opt.min ? Math.min.apply(null, zahlen) : opt.max ? Math.max.apply(null, zahlen) : null;
    return "<tr><th scope=\"row\" class=\"i3-merk\">" + esc(titel) + "</th>" + werte.map(function (w) {
      if (!w) return '<td class="i3-offen">–</td>';
      var kl = w.k ? " i3-" + w.k : "", b = best != null && w.n === best && zahlen.length > 1;
      return '<td class="' + (b ? "i3-best" : "") + kl + '">' + w.t + (w.u ? "<small>" + w.u + "</small>" : "") + "</td>";
    }).join("") + "</tr>";
  }
  function merkmal(z, m) {
    var x = z.vergleich.merkmale[m]; if (!x) return { t: "nicht genannt", k: "offen" };
    if (x[0] === "ja") return { t: "ja", k: "ja", u: x[1] ? esc(x[1]) : "" };
    if (x[0] === "nein") return { t: "nein", k: "nein", u: x[1] ? esc(x[1]) : "" };
    return { t: "nicht genannt", k: "offen", u: x[1] && x[1] !== "nicht genannt" ? esc(x[1]) : "" };
  }
  function tabelle(liste) {
    var kopf = "<thead><tr><th></th>" + liste.map(function (z) {
      var b = bilder(z)[0];
      return '<th scope="col" class="i3-kopf">' + (b ? '<img src="' + esc(b) + '" alt="" loading="lazy">' : '<span class="i3-kopf-leer"></span>') +
        "<b>" + esc(kurzname(z)) + "</b><small>" + esc(z.haendler.replace(/ \(.*\)$/, "").replace(/^Auto /, "")) + "</small></th>";
    }).join("") + "</tr></thead>";
    var kosten = function (art, lz) {
      return function (z) { var a = angebot(z, art, lz); if (!a) return null; return { n: a.w, t: euro(a.w), u: a.h ? "" : "laut Inserat", k: a.h ? "" : "offen" }; };
    };
    var privat = function (art, lz) {
      return function (z) { var a = angebot(z, art, lz); if (!a || a.p == null) return null; return { n: a.p, t: euro(a.p), u: a.h ? "" : "laut Inserat", k: a.h ? "" : "offen" }; };
    };
    var unterschiedlich = MERKMALE.filter(function (m) {
      var w = liste.map(function (z) { return (z.vergleich.merkmale[m] || ["offen"])[0]; });
      return w.some(function (x) { return x !== w[0]; }) || w[0] !== "ja";
    });
    var gruppe = function (t) { return '<tr class="i3-gruppe"><th colspan="' + (liste.length + 1) + '">' + esc(t) + "</th></tr>"; };
    var rumpf = gruppe("Kostet euch privat im Monat") +
      zeile("Leasing 48 Monate", liste, privat("Leasing", 48), { min: true }) +
      zeile("Leasing 36 Monate", liste, privat("Leasing", 36), { min: true }) +
      zeile("3-Wege 48 Monate", liste, privat("3-Wege", 48), { min: true }) +
      gruppe("Kosten der GmbH im Monat netto") +
      zeile("Leasing 48 Monate", liste, kosten("Leasing", 48), { min: true }) +
      zeile("Leasing 36 Monate", liste, kosten("Leasing", 36), { min: true }) +
      zeile("3-Wege 48 Monate", liste, kosten("3-Wege", 48), { min: true }) +
      gruppe("Preis") +
      zeile("Kaufpreis brutto", liste, function (z) { var p = preis(z); return p ? { n: p, t: euro(p) } : { t: "nicht genannt", k: "offen" }; }, { min: true }) +
      zeile("Neupreis (Liste)", liste, function (z) { var v = z.vergleich; return v.listenpreis ? { t: euro(v.listenpreis), u: esc(v.listenpreis_quelle) } : { t: "nicht genannt", k: "offen", u: esc(v.listenpreis_quelle || "") }; }) +
      gruppe("Fahrzeug") +
      zeile("Kilometer", liste, function (z) { return { n: z.vergleich.km, t: fz(z.vergleich.km) + " km" }; }, { min: true }) +
      zeile("Erstzulassung", liste, function (z) { return { t: esc(z.vergleich.ez) }; }) +
      zeile("Farbe", liste, function (z) { return { t: esc(z.vergleich.farbe), k: /grau/i.test(z.vergleich.farbe) ? "" : "anders" }; }) +
      zeile("Akku", liste, function (z) { return { t: esc(z.vergleich.akku) }; }) +
      zeile("Felgen", liste, function (z) { return { t: esc(z.vergleich.felgen), k: /19/.test(z.vergleich.felgen) ? "" : "anders" }; }) +
      zeile("Reifen", liste, function (z) { return /nicht genannt/.test(z.vergleich.reifen) ? { t: "nicht genannt", k: "offen" } : { t: esc(z.vergleich.reifen) }; }) +
      zeile("Batterie-Zertifikat", liste, function (z) { var b = z.vergleich.batterie || ""; return /^\d/.test(b) ? { t: esc(b.replace(/ \(.*$/, "")), u: esc((b.match(/\((.*)\)/) || [])[1] || ""), k: "ja" } : { t: esc(b || "nicht genannt"), k: "offen" }; }) +
      zeile("Panorama-Glasdach", liste, function (z) { var p = z.vergleich.panorama || {}; return p.wert === "ja" ? { t: "ja", k: "ja" } : p.wert === "nein" ? { t: "nein", k: "nein" } : { t: "nicht genannt", k: "offen" }; }) +
      zeile("Entfernung", liste, function (z) { return { t: esc(z.vergleich.entfernung) }; }) +
      gruppe("Ausstattung, die sich unterscheidet") +
      unterschiedlich.map(function (m) { return zeile(m, liste, function (z) { return merkmal(z, m); }); }).join("");
    return '<div class="la-tabelle i3-scroll"><table class="la-vgl i3-tab">' + kopf + "<tbody>" + rumpf + "</tbody></table></div>";
  }

  function gleich(liste) {
    var g = (liste[0].vergleich.gleich || []).filter(function (x) { return liste.every(function (z) { return (z.vergleich.gleich || []).indexOf(x) > -1; }); });
    MERKMALE.forEach(function (m) { if (liste.every(function (z) { return (z.vergleich.merkmale[m] || [])[0] === "ja"; })) g.push(m); });
    if (liste.every(function (z) { return /^58 kWh/.test(z.vergleich.akku); })) g.unshift("Akku 58 kWh netto");
    if (liste.every(function (z) { return z.vergleich.leistung === "150 kW"; })) g.unshift("150 kW Leistung, Heckantrieb");
    return '<ul class="i3-gleich">' + g.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }

  function nachweis(liste) {
    var stand = liste.reduce(function (m, z) { return z.vergleich.stand_vergleich > m ? z.vergleich.stand_vergleich : m; }, "");
    return "<details><summary>Quellen und Ablage (Stand " + esc(stand.split("-").reverse().join(".")) + ")</summary><ul>" + liste.map(function (z) {
      var v = z.vergleich;
      return "<li><b>" + esc(kurzname(z)) + ":</b> " + esc((v.quellen || []).join(", ")) +
        (v.ablage ? ". Angebote als PDF in der Nextcloud unter claude/Ausarbeitungen/02 Operativ/Zweitfahrzeug Leasing/Anfragen/" + esc(v.ablage) : "") + "</li>";
    }).join("") + "</ul></details>";
  }
})();
