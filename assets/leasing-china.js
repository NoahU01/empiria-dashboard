/* Leasing Fahrzeug › BYD, Leapmotor, Xpeng (Daniel, 02.12.2026): alle in Deutschland bestellbaren Modelle der drei Marken,
   Größe im Vergleich zum ID.3 (außen, innen, Kofferraum) und Kosten für 36 und 48 Monate (Leasing und 3-Wege-Finanzierung).
   Daten: assets/leasing-china.json (öffentliche Markt- und Herstellerangaben mit Quelle je Wert, Fotos von Wikimedia Commons).
   Rechnung wie auf der Seite Leasing Fahrzeug (assets/leasing-anfragen.js):
   Leasing      GmbH je Monat = Rate netto + Überführung netto ÷ Laufzeit
   3-Wege       GmbH je Monat = (Anzahlung + alle Raten − Vorsteuer aus dem Kaufpreis + Umsatzsteuer auf die Schlussrate bei Rückgabe + Überführung netto) ÷ Laufzeit
   dazu Energie bei 7.500 km im Jahr; privat = 50 % der Firmenkosten + Listenpreis × 0,25 % (Elektro) bzw. 0,5 % (Plug-in) × 35 %. */
(function () {
  "use strict";
  var zG = document.querySelector("[data-lc-groesse]"), zP = document.querySelector("[data-lc-preise]"), zM = document.querySelector("[data-lc-modelle]");
  if (!zG) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var fz = function (n, st) { st = st == null ? 0 : st; return Number(n).toLocaleString("de-DE", { minimumFractionDigits: st, maximumFractionDigits: st }); };
  var euro = function (n) { return n == null ? "–" : fz(Math.round(n)) + " €"; };
  var euro2 = function (n) { return n == null ? "–" : fz(n, 2) + " €"; };
  var ANTRIEB = { E: "Elektro", PHEV: "Plug-in-Hybrid", REEV: "Range-Extender" };
  var A = { km_jahr: 7500, strom_kwh: 0.3, e_aufschlag: 1.18, phev_kwh_100: 17, phev_anteil_elektrisch: 0.8, verbrenner_l_100: 7, benzin_brutto: 1.938, anteil_privat_firmenkosten: 0.5, steuersatz: 0.35 };
  var LINK = function (u, t) { return u ? ' <a class="lc-q" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t || "Quelle") + " ↗</a>" : ""; };

  function satz(m) { return m.antrieb === "E" ? 0.0025 : 0.005; }   // Range-Extender gilt steuerlich als Plug-in-Hybrid
  function energie(m) {
    var km = A.km_jahr / 12 / 100;
    if (m.antrieb === "E") return m.verbrauch_kwh_100 ? km * m.verbrauch_kwh_100 * A.e_aufschlag * A.strom_kwh : null;
    var sprit = A.benzin_brutto / 1.19;
    return km * (A.phev_anteil_elektrisch * A.phev_kwh_100 * A.strom_kwh + (1 - A.phev_anteil_elektrisch) * A.verbrenner_l_100 * sprit);
  }
  // Kosten der GmbH je Monat (netto) für ein Angebot; Privatangebote (brutto) werden netto gerechnet und so gekennzeichnet
  function gmbh(a) {
    var n = a.laufzeit;
    if (a.art === "Leasing") {
      var rate = a.rate_netto != null ? a.rate_netto : a.rate_brutto != null ? a.rate_brutto / 1.19 : null;
      if (rate == null) return null;
      return { rate: rate, monat: rate + ((a.ueberfuehrung_netto || 0) + (a.schlusszahlung_netto || 0)) / n };
    }
    var r = a.rate_brutto != null ? a.rate_brutto : a.rate_netto;   // Finanzierungsraten enthalten keine Umsatzsteuer
    if (r == null || a.kaufpreis_brutto == null || a.schlussrate_brutto == null) return null;
    var vorsteuer = a.kaufpreis_brutto / 1.19 * 0.19, ust = a.schlussrate_brutto / 1.19 * 0.19;
    return { rate: r, vorsteuer: vorsteuer, ust: ust, monat: ((a.anzahlung_brutto || 0) + (a.raten_summe != null ? a.raten_summe : r * n) - vorsteuer + ust + (a.ueberfuehrung_netto || 0)) / n };
  }
  function rechne(m, a) {
    var g = gmbh(a); if (!g) return null;
    var en = energie(m), firma = g.monat + (en || 0);
    var steuer = m.blp_brutto ? Math.floor(m.blp_brutto / 100) * 100 * satz(m) * A.steuersatz : null;
    return { g: g, en: en, firma: firma, steuer: steuer, privat: steuer != null ? firma * A.anteil_privat_firmenkosten + steuer : null };
  }
  function name(m) { return m.marke + " " + m.modell; }

  fetch("/assets/leasing-china.json?v=202612132200").then(function (r) { return r.json(); }).then(function (d) {
    Object.keys(d.annahmen || {}).forEach(function (k) { A[k] = d.annahmen[k]; });
    var stand = document.querySelector("[data-lc-stand]");
    if (stand) stand.textContent = "Alle in Deutschland bestellbaren Modelle der drei Marken, gemessen am ID.3. Stand " + d.stand + ". Jeder Wert mit Quelle; was nicht zu finden war, steht als „–“.";
    var unter = document.querySelector("[data-lc-preis-unter]");
    if (unter) unter.innerHTML = "Für die GmbH, ohne Sonderzahlung, " + fz(d.angebote_km || 10000) + " km im Jahr. Je Modell die gefundene Variante; groß steht, was es euch privat im Monat kostet, darunter die Kosten der GmbH und die Lieferung – fett, wenn das Auto bis zur Rückgabe des ID.3 da sein kann. Sortiert nach dem günstigsten Wert.";
    zeichneJetzt(d);
    zeichneGroesse(d);
    zeichnePreise(d);
    zeichneModelle(d);
  }).catch(function () { zG.innerHTML = '<p class="lf-unter">Die Daten konnten nicht geladen werden.</p>'; });

  /* ---------- Größe ---------- */
  var SPALTEN = [
    { g: "Außen", t: "Länge", f: function (m) { return m.aussen && m.aussen.laenge_mm; }, e: "m" },
    { g: "Außen", t: "Breite", f: function (m) { return m.aussen && m.aussen.breite_mm; }, e: "m" },
    { g: "Außen", t: "Höhe", f: function (m) { return m.aussen && m.aussen.hoehe_mm; }, e: "m" },
    { g: "Außen", t: "Radstand", f: function (m) { return m.aussen && m.aussen.radstand_mm; }, e: "m" },
    { g: "Innen hinten", t: "Kopf", f: function (m) { return m.innen && m.innen.kopf_hinten_mm; }, e: "cm" },
    { g: "Innen hinten", t: "Beine", f: function (m) { return m.innen && m.innen.bein_hinten_mm; }, e: "cm" },
    { g: "Innen hinten", t: "Breite", f: function (m) { return m.innen && m.innen.breite_hinten_mm; }, e: "cm" },
    { g: "Kofferraum", t: "Sitze oben", f: function (m) { return m.kofferraum && m.kofferraum.l; }, e: "l" },
    { g: "Kofferraum", t: "umgeklappt", f: function (m) { return m.kofferraum && m.kofferraum.l_max; }, e: "l" }
  ];
  function wert(v, e) { return e === "m" ? fz(v / 1000, 2) + " m" : e === "cm" ? fz(v / 10) + " cm" : fz(v) + " l"; }
  function abw(v, ref, e) {
    if (v == null || ref == null) return "";
    var x = e === "l" ? Math.round(v - ref) : Math.round((v - ref) / 10);
    var t = x === 0 ? "wie ID.3" : (x > 0 ? "+" : "−") + fz(Math.abs(x)) + (e === "l" ? " l" : " cm");
    return '<small class="lc-d lc-d--' + (x > 0 ? "mehr" : x < 0 ? "weniger" : "gleich") + '">' + t + "</small>";
  }
  function zeichneGroesse(d) {
    var ref = d.referenz, alle = d.modelle.filter(function (m) { return m.aussen && m.aussen.laenge_mm; });
    alle.sort(function (a, b) { return a.aussen.laenge_mm - b.aussen.laenge_mm; });
    // nur Spalten zeigen, zu denen es für den ID.3 und mindestens ein Modell einen Wert gibt
    var sp = SPALTEN.filter(function (s) { return s.f(ref) != null && alle.some(function (m) { return s.f(m) != null; }); });
    var max = Math.max.apply(null, alle.map(function (m) { return m.aussen.laenge_mm; }).concat([ref.aussen.laenge_mm]));
    var balken = function (l) { return '<span class="lc-balken" aria-hidden="true"><i style="width:' + (l / max * 100).toFixed(1) + '%"></i><b style="left:' + (ref.aussen.laenge_mm / max * 100).toFixed(1) + '%"></b></span>'; };
    var gruppen = [];
    sp.forEach(function (s) { var g = gruppen[gruppen.length - 1]; if (g && g.g === s.g) g.n++; else gruppen.push({ g: s.g, n: 1 }); });
    var kopf = '<thead><tr class="lc-gruppen"><th></th>' + gruppen.map(function (g) { return '<th colspan="' + g.n + '">' + esc(g.g) + "</th>"; }).join("") + "</tr>" +
      "<tr><th>Modell</th>" + sp.map(function (s, i) { var neu = i === 0 || sp[i - 1].g !== s.g; return "<th" + (neu ? ' class="lc-neu"' : "") + ">" + esc(s.t) + "</th>"; }).join("") + "</tr></thead>";
    var zeile = function (m, istRef) {
      return "<tr" + (istRef ? ' class="la-heute lc-ref"' : "") + '><td class="lc-name">' + (istRef ? "<b>Euer ID.3</b><small>Bezugsgröße</small>" :
        '<a href="#lc-' + esc(m.id) + '">' + esc(m.modell) + "</a><small>" + esc(m.marke) + (m.verfuegbar && m.verfuegbar !== "bestellbar" ? " · " + esc(m.verfuegbar) : "") + "</small>") +
        "</td>" + sp.map(function (s, i) {
          var v = s.f(m), neu = i === 0 || sp[i - 1].g !== s.g;
          // Innenmaße mit anderer Messart (Herstellerangabe statt cars-data.com): Wert ohne Abweichung zum ID.3
          var anders = s.g === "Innen hinten" && m.innen && m.innen.anders_gemessen;
          return "<td" + (neu ? ' class="lc-neu"' : "") + ">" + (v == null ? '<span class="la-leer">–</span>' : wert(v, s.e) + (istRef ? "" : anders ? '<small class="lc-d lc-d--gleich">anders gemessen</small>' : abw(v, s.f(ref), s.e))) + (i === 0 ? balken(m.aussen.laenge_mm) : "") + "</td>";
        }).join("") + "</tr>";
    };
    var hinweise = [];
    [ref].concat(alle).forEach(function (m) { if (m.innen && m.innen.hinweis && hinweise.indexOf(m.innen.hinweis) < 0) hinweise.push(m.innen.hinweis); });
    zG.innerHTML = '<div class="la-tabelle lc-scroll"><table class="lf-vgl la-vgl lc-groesse">' + kopf + "<tbody>" + zeile(ref, true) + alle.map(function (m) { return zeile(m, false); }).join("") + "</tbody></table></div>" +
      '<details class="lf-annahmen"><summary>So wurde gemessen</summary><ul>' +
      "<li><b>Außen</b>: Herstellerangaben, Breite ohne Spiegel. Der Balken zeigt die Länge, der senkrechte Strich die Länge des ID.3.</li>" +
      hinweise.map(function (h) { return "<li><b>Innen</b>: " + esc(h) + "</li>"; }).join("") +
      "<li><b>Kofferraum</b>: Herstellerangaben nach VDA, „umgeklappt“ bis zum Dach.</li>" +
      '<li><b>ID.3</b>: ' + esc(ref.variante || "aktuelles Modell") + LINK(ref.aussen && ref.aussen.quelle, "Außenmaße") + LINK(ref.innen && ref.innen.quelle, "Innenmaße") + LINK(ref.kofferraum && ref.kofferraum.quelle, "Kofferraum") + "</li></ul></details>";
  }

  /* ---------- Preise ---------- */
  var FELDER = [["Leasing", 36], ["Leasing", 48], ["3-Wege-Finanzierung", 36], ["3-Wege-Finanzierung", 48]];
  function zelle(m, art, n) {
    var t = (m.angebote || []).filter(function (a) { return a.art === art && a.laufzeit === n; })
      .map(function (a) { return { a: a, r: rechne(m, a) }; }).filter(function (x) { return x.r; })
      .sort(function (p, q) { return (!!p.a.abweichend - !!q.a.abweichend) || (p.r.privat || p.r.firma) - (q.r.privat || q.r.firma); });
    if (!t[0]) return null;
    // Kommt das günstigste Angebot erst später, steht das günstigste rechtzeitig lieferbare darunter
    if (!rechtzeitig(t[0].a)) t[0].frueh = t.filter(function (x) { return rechtzeitig(x.a) && !x.a.lieferung_modell; })[0] || null;
    return t[0];
  }
  function rechtzeitig(a) {
    var l = a.lieferung || "";
    return /sofort|lager/i.test(l) || /(^|\D)(1[0-2])\/2026/.test(l) || /dezember 2026/i.test(l);
  }
  // Lieferung (Daniel, 02.12.2026): rechtzeitig = sofort, Lagerwagen oder bis 12/2026 – der ID.3 geht um den 20.12.2026 zurück
  function liefer(a) {
    var l = a.lieferung;
    if (!l) return '<small class="la-unter lc-liefer lc-liefer--offen">Lieferzeit nicht genannt</small>';
    var frueh = rechtzeitig(a);
    return '<small class="la-unter lc-liefer' + (frueh ? " lc-liefer--ja" : "") + '">' + (a.lieferung_modell ? "Lieferzeit des Modells: " : "Lieferung: ") + esc(l) + "</small>";
  }
  function kurzAnbieter(t) {
    t = String(t || "Quelle").split(/ \(| über | via |, /)[0].replace(/ (S\.p\.A\.|SE|GmbH)( .*)?$/, "");
    return t.length > 34 ? t.slice(0, 32) + "…" : t;
  }
  function zeichnePreise(d) {
    var zeilen = d.modelle.map(function (m) {
      var z = FELDER.map(function (f) { return zelle(m, f[0], f[1]); });
      var min = Math.min.apply(null, z.filter(Boolean).map(function (x) { return x.r.privat; }).concat([Infinity]));
      return { m: m, z: z, min: min };
    });
    zeilen.sort(function (a, b) { return a.min - b.min || a.m.marke.localeCompare(b.m.marke); });
    var mitPreis = zeilen.filter(function (x) { return x.min < Infinity; }), ohne = zeilen.filter(function (x) { return x.min === Infinity; });
    var td = function (x, min) {
      if (!x) return '<td><span class="la-leer">nicht gefunden</span></td>';
      var a = x.a, r = x.r;
      var info = a.art === "Leasing" ? "Rate " + euro(r.g.rate) + " netto" + (a.ueberfuehrung_netto ? " · Überführung " + euro(a.ueberfuehrung_netto) : "") + (a.schlusszahlung_netto ? " · Schlusszahlung " + euro(a.schlusszahlung_netto) : "")
        : "Rate " + euro(r.g.rate) + " · Anzahlung " + euro(a.anzahlung_brutto || 0) + " · Schlussrate " + euro(a.schlussrate_brutto) + (a.zins_eff != null ? " · " + fz(a.zins_eff, 2) + " %" : "");
      return '<td><span class="la-angebot la-pv' + (r.privat === min ? " la-best" : "") + '"><b>' + euro(r.privat) + "</b> privat</span>" +
        '<small class="la-unter">GmbH ' + euro(r.firma) + " · " + info + (a.km_jahr && a.km_jahr !== (d.angebote_km || 10000) ? " · " + fz(a.km_jahr) + " km" : "") + "</small>" +
        (a.abweichend ? '<small class="la-unter lc-privatangebot">Andere Variante: ' + esc(a.variante || "") + (a.abweichung ? ", " + esc(a.abweichung) : "") + "</small>" : "") +
        (a.gewerbe === false ? '<small class="la-unter lc-privatangebot">' + (a.art === "Leasing" ? "Privatangebot, netto gerechnet" : "Rechenbeispiel für Privatkunden") + "</small>" : "") +
        liefer(a) + '<small class="la-unter">' + LINK(a.url, kurzAnbieter(a.anbieter)).replace(/^ /, "") + "</small>" +
        (x.frueh ? '<small class="la-unter lc-frueh"><b>' + euro(x.frueh.r.privat) + "</b> privat, wenn es " + (/sofort|lager/i.test(x.frueh.a.lieferung) ? "sofort" : esc(x.frueh.a.lieferung)) + " da sein soll" + LINK(x.frueh.a.url, kurzAnbieter(x.frueh.a.anbieter)) + "</small>" : "") + "</td>";
    };
    zP.innerHTML = '<div class="la-tabelle lc-scroll"><table class="lf-vgl la-vgl lc-preise"><thead><tr><th>Modell</th><th>Leasing 36 Monate</th><th>Leasing 48 Monate</th><th>3-Wege 36 Monate</th><th>3-Wege 48 Monate</th></tr></thead><tbody>' +
      mitPreis.map(function (x) {
        return '<tr><td class="lc-name"><a href="#lc-' + esc(x.m.id) + '">' + esc(x.m.modell) + "</a><small>" + esc(x.m.marke) + (x.m.variante ? " · " + esc(x.m.variante) : "") + "</small><small>" + [x.m.aussen && x.m.aussen.laenge_mm ? fz(x.m.aussen.laenge_mm / 1000, 2) + "\u00a0m (" + (x.m.aussen.laenge_mm >= d.referenz.aussen.laenge_mm ? "+" : "−") + fz(Math.abs(Math.round((x.m.aussen.laenge_mm - d.referenz.aussen.laenge_mm) / 10))) + "\u00a0cm)" : "", "Liste " + euro(x.m.blp_brutto)].filter(Boolean).join(" · ") + "</small></td>" +
          x.z.map(function (c) { return td(c, x.min); }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      (ohne.length ? '<p class="lf-unter lc-ohne">Ohne gefundenes Angebot: ' + ohne.map(function (x) { return esc(name(x.m)); }).join(", ") + ".</p>" : "") +
      '<details class="lf-annahmen"><summary>So rechnen wir</summary><ul>' +
      "<li><b>Privat im Monat</b> = 50 % der Kosten der GmbH + Versteuerung der Privatnutzung. Die 50 % stehen für das, was von jedem Firmen-Euro nach Körperschaft- und Kapitalertragsteuer privat ankäme.</li>" +
      "<li><b>Leasing</b>: Rate netto + (Überführung + Schlusszahlung bei Rückgabe) ÷ Laufzeit, ohne Sonderzahlung.</li>" +
      "<li><b>3-Wege-Finanzierung</b>: (Anzahlung + alle Raten − Vorsteuer aus dem Kaufpreis + Umsatzsteuer auf die Schlussrate bei Rückgabe + Überführung) ÷ Laufzeit. Das Auto geht am Ende zur Schlussrate zurück.</li>" +
      "<li><b>Energie</b>: " + fz(A.km_jahr) + " km im Jahr, Strom " + fz(A.strom_kwh * 100) + " ct je kWh, WLTP-Verbrauch + " + fz((A.e_aufschlag - 1) * 100) + " % Ladeverlust; Range-Extender wie Plug-in-Hybrid zu " + fz(A.phev_anteil_elektrisch * 100) + " % elektrisch.</li>" +
      "<li><b>Versteuerung</b>: Listenpreis (abgerundet auf volle 100 €) × 0,25 % Elektro, 0,5 % Plug-in-Hybrid und Range-Extender, davon 35 % Einkommensteuer.</li>" +
      "<li><b>Privatangebote</b>: Wo nur ein Leasing für Privatkunden zu finden war, ist die Rate durch 1,19 geteilt. Die 3-Wege-Finanzierungen sind die Rechenbeispiele der Herstellerbanken für Privatkunden; gerechnet ist mit dem Preis nach Nachlass. Händler geben Gewerbekunden oft andere Konditionen.</li>" +
      "<li><b>Andere Variante</b>: Gibt es zur Ausstattung mit Pflichtpunkten kein Angebot, steht das der nächsten Variante da, mit Hinweis. Die Versteuerung rechnet weiter mit dem Listenpreis der Referenzvariante.</li>" +
      "<li><b>Nicht enthalten</b>: Versicherung, Kfz-Steuer, Reparaturen, Sozialversicherung auf den geldwerten Vorteil.</li></ul></details>";
  }


  /* ---------- Jetzt zu haben (Daniel, 13.12.2026) ----------
     Oben nur Modelle, die wirklich in Frage kommen: mindestens ein Auto steht sofort beim Händler (Feld „sofort“, geprüft am Stand-Datum),
     Farbe Weiß, Schwarz oder Grau (bei Leasinginseraten ohne Farbangabe: beim Händler erfragen), Liste bis 50.000 €, keine fehlende Pflichtausstattung. */
  var FARBE = { weiss: "weiß", schwarz: "schwarz", grau: "grau" };
  function inFrage(m) {
    if (!m.blp_brutto || m.blp_brutto > 50000) return [];
    var p = m.pflicht || {};
    if (Object.keys(PF).some(function (k) { return /^nein/i.test(p[k] || ""); })) return [];
    return (m.sofort || []).filter(function (x) { return !x.farbe || FARBE[x.farbe]; });
  }
  // Privat im Monat je verfügbarem Auto: mit Rate wie ein Leasingangebot gerechnet (rechne), sonst Schätzung bei Kauf über die GmbH
  var KAUF = { laufzeit: 48, restwert_anteil: 0.4, zins: 0.05 };
  function jetztKosten(m, a) {
    if (a.rate_netto != null) {
      var r = rechne(m, { art: "Leasing", laufzeit: a.laufzeit || 48, rate_netto: a.rate_netto, ueberfuehrung_netto: a.ueberfuehrung_netto || 0 });
      return r && { r: r, text: "Leasing " + euro(a.rate_netto) + " netto, " + (a.laufzeit || 48) + " Monate" + (a.ueberfuehrung_netto ? ", Überführung " + euro(a.ueberfuehrung_netto) + " netto" : "") + (a.rate_hinweis ? " (" + a.rate_hinweis + ")" : "") };
    }
    if (!a.preis_brutto) return null;
    var netto = a.preis_brutto / 1.19, rest = netto * KAUF.restwert_anteil, n = KAUF.laufzeit;
    var monat = (netto - rest) / n + (netto + rest) / 2 * KAUF.zins / 12;
    var en = energie(m), firma = monat + (en || 0), steuer = m.blp_brutto ? Math.floor(m.blp_brutto / 100) * 100 * satz(m) * A.steuersatz : null;
    return { r: { firma: firma, privat: steuer != null ? firma * A.anteil_privat_firmenkosten + steuer : null }, schaetzung: true,
      text: "Schätzung bei Kauf über die GmbH für " + euro(a.preis_brutto) + " brutto" };
  }
  function zeichneJetzt(d) {
    var zJ = document.querySelector("[data-lc-jetzt]"), unter = document.querySelector("[data-lc-jetzt-unter]");
    if (!zJ) return;
    Object.keys(d.kauf_annahmen || {}).forEach(function (k) { KAUF[k] = d.kauf_annahmen[k]; });
    if (unter) unter.textContent = "Nur Modelle, von denen am " + d.stand + " mindestens ein Auto sofort beim Händler stand: in Weiß, Schwarz oder Grau, Liste bis 50.000 €, mit CarPlay, Rückfahrkamera und Sitzheizung. Groß steht, was das Auto euch privat im Monat kostet, gerechnet wie unten bei den Preisen. Bei reinen Kaufangeboten ist es eine Schätzung: Die GmbH kauft, nach " + KAUF.laufzeit + " Monaten bleiben " + fz(KAUF.restwert_anteil * 100) + " % Restwert, " + fz(KAUF.zins * 100) + " % Zins auf das gebundene Geld. Zuerst die Modelle mit Gewerbeleasing. Ob das Auto noch da ist, klärt ein Anruf beim Händler.";
    var liste = d.modelle.map(function (m) { return { m: m, s: inFrage(m) }; }).filter(function (x) { return x.s.length; });
    liste.forEach(function (x) {
      x.s.forEach(function (a) { a.k = jetztKosten(x.m, a); });
      x.s.sort(function (a, b) { return (b.gewerbeleasing - a.gewerbeleasing) || ((a.k ? a.k.r.privat : 1e9) - (b.k ? b.k.r.privat : 1e9)); });
      x.gw = x.s.some(function (a) { return a.gewerbeleasing; });
      x.min = Math.min.apply(null, x.s.map(function (a) { return a.k && a.k.r.privat != null ? a.k.r.privat : Infinity; }));
    });
    liste.sort(function (a, b) { return (b.gw - a.gw) || (a.min - b.min); });
    if (!liste.length) { zJ.innerHTML = '<p class="lf-unter">Zum Stand ' + esc(d.stand) + " ist keines der Modelle sofort zu haben.</p>"; return; }
    zJ.innerHTML = '<div class="lf-raster lc-jetzt">' + liste.map(function (x) {
      var m = x.m, b = (m.bilder || [])[0], au = m.aussen || {};
      return '<article class="lf-karte">' +
        (b ? '<a class="lf-bild lc-jetzt-bild" href="#lc-' + esc(m.id) + '" style="--lf-hg: url(&quot;' + esc(b.klein) + '&quot;)"><img src="' + esc(b.gross) + '" alt="' + esc(name(m)) + '"></a>' : '<div class="lf-leer">Keine freien Fotos gefunden</div>') +
        '<div class="lf-text"><h3><small>' + esc(m.marke) + "</small>" + esc(m.modell) + "</h3>" +
        '<span class="lf-antrieb' + (m.antrieb === "E" ? " lf-antrieb--e" : "") + '">' + esc(ANTRIEB[m.antrieb] || m.antrieb) + "</span></div>" +
        '<p class="lf-notiz">' + ["Liste " + euro(m.blp_brutto), au.laenge_mm ? fz(au.laenge_mm / 1000, 2) + " m lang" : "", m.antrieb === "E" ? (m.reichweite_km ? fz(m.reichweite_km) + " km WLTP" : "") : (m.el_reichweite_km ? fz(m.el_reichweite_km) + " km elektrisch" : "")].filter(Boolean).join(" · ") + "</p>" +
        '<ul class="lc-jetzt-liste">' + x.s.map(function (a) {
          var k = a.k;
          return "<li>" + (k && k.r.privat != null ? '<span class="lc-jetzt-preis"><b>' + euro(k.r.privat) + "</b> privat im Monat" + (k.schaetzung ? " (geschätzt)" : "") + "</span>" : "") +
            "<b>" + (a.gewerbeleasing ? "Gewerbeleasing" : "Kauf beim Händler") + "</b><span>" + esc(a.haendler) + ", " + esc(a.ort) + (a.km_crailsheim ? " (etwa " + fz(a.km_crailsheim) + " km)" : "") + "</span>" +
            "<span>" + esc([a.zustand, a.farbe ? FARBE[a.farbe] : "Farbe erfragen"].filter(Boolean).join(" · ")) + "</span>" +
            (k ? "<span>GmbH " + euro(k.r.firma) + " im Monat · " + esc(k.text) + "</span>" : "") +
            (a.url ? "<span>" + LINK(a.url, "Inserat").replace(/^ /, "") + "</span>" : "") + "</li>";
        }).join("") + "</ul>" +
        '<p class="lc-jetzt-mehr"><a href="#lc-' + esc(m.id) + '">Maße, Preise und Ausstattung</a></p></article>';
    }).join("") + "</div>";
  }

  /* ---------- Modelle ---------- */
  var PF = { carplay: "CarPlay", rueckfahrkamera: "Rückfahrkamera", sitzheizung: "Sitzheizung" };
  function pflicht(m) {
    var p = m.pflicht || {};
    return Object.keys(PF).map(function (k) {
      var v = String(p[k] || "unklar").toLowerCase(), ok = /^ja/.test(v), nein = /^nein/.test(v);
      return '<span class="lc-pf lc-pf--' + (ok ? "ja" : nein ? "nein" : "offen") + '">' + (ok ? "✓ " : nein ? "✗ " : "? ") + PF[k] + (!ok && !nein && v !== "unklar" ? " (" + esc(p[k]) + ")" : "") + "</span>";
    }).join("");
  }
  function passt(m) {
    var g = [];
    if (m.blp_brutto > 50000) g.push("Liste über 50.000 €");
    var p = m.pflicht || {};
    Object.keys(PF).forEach(function (k) { if (/^nein/i.test(p[k] || "")) g.push("ohne " + PF[k]); });
    if (m.verfuegbar && m.verfuegbar !== "bestellbar") g.push(m.verfuegbar);
    return g.length ? '<p class="lc-passt lc-passt--nein">' + esc(g.join(" · ")) + "</p>" : '<p class="lc-passt">passt zum Suchprofil</p>';
  }
  function zeichneModelle(d) {
    var quellen = [], marken = [];
    d.modelle.forEach(function (m) { if (marken.indexOf(m.marke) < 0) marken.push(m.marke); });
    zM.innerHTML = marken.map(function (mk) {
      var liste = d.modelle.filter(function (m) { return m.marke === mk; }).sort(function (a, b) { return (a.aussen ? a.aussen.laenge_mm : 0) - (b.aussen ? b.aussen.laenge_mm : 0); });
      return '<h3 class="lc-marke">' + esc(mk) + "</h3>" + '<div class="lf-raster">' + liste.map(function (m) {
        var b = m.bilder || [], h = '<article class="lf-karte" id="lc-' + esc(m.id) + '" data-lf-karte>';
        if (b.length) {
          h += '<button class="lf-bild" type="button" data-lf-gross aria-label="' + esc(name(m)) + ' groß ansehen" style="--lf-hg: url(&quot;' + esc(b[0].klein) + '&quot;)">' +
            '<img src="' + esc(b[0].gross) + '" alt="' + esc(name(m)) + '" loading="lazy" data-voll="' + esc(b[0].voll) + '"></button>';
          if (b.length > 1) h += '<div class="lf-ansichten">' + b.map(function (x, i) {
            return '<button type="button" aria-pressed="' + (i === 0) + '" aria-label="Ansicht ' + (i + 1) + '" data-gross="' + esc(x.gross) + '" data-klein="' + esc(x.klein) + '" data-voll="' + esc(x.voll) + '"><img src="' + esc(x.klein) + '" alt="" loading="lazy"></button>';
          }).join("") + "</div>";
          b.forEach(function (x) { quellen.push({ name: name(m), x: x }); });
        } else h += '<div class="lf-leer">Keine freien Fotos gefunden</div>';
        var au = m.aussen || {}, kr = m.kofferraum || {};
        h += '<div class="lf-text"><h3><small>' + esc(m.marke) + "</small>" + esc(m.modell) + "</h3>" +
          '<span class="lf-antrieb' + (m.antrieb === "E" ? " lf-antrieb--e" : "") + '">' + esc(ANTRIEB[m.antrieb] || m.antrieb) + "</span></div>" +
          passt(m) +
          '<p class="lf-notiz">' + [m.variante, m.karosserie].filter(Boolean).map(esc).join(" · ") + "</p>" +
          '<p class="lf-notiz">' + [au.laenge_mm ? fz(au.laenge_mm / 1000, 2) + " m lang (ID.3 " + fz(d.referenz.aussen.laenge_mm / 1000, 2) + " m)" : "", kr.l ? fz(kr.l) + " l Kofferraum" : ""].filter(Boolean).join(" · ") + "</p>" +
          '<p class="lf-notiz">' + [m.blp_brutto ? "Liste " + euro(m.blp_brutto) : "", m.antrieb === "E" ? (m.reichweite_km ? fz(m.reichweite_km) + " km WLTP" : "") : (m.el_reichweite_km ? fz(m.el_reichweite_km) + " km elektrisch" : ""), m.akku_kwh ? fz(m.akku_kwh, m.akku_kwh % 1 ? 1 : 0) + " kWh" : ""].filter(Boolean).join(" · ") + LINK(m.blp_quelle, "Preisliste") + "</p>" +
          '<p class="lc-pflicht">' + pflicht(m) + "</p>" +
          (m.notiz ? '<details class="lf-alt"><summary>Varianten und Hinweise</summary><p class="lf-notiz">' + esc(m.notiz) + "</p></details>" : "") +
          "</article>";
        return h;
      }).join("") + "</div>";
    }).join("");
    var nw = document.querySelector("[data-lc-nachweis]");
    if (nw) nw.innerHTML = "<details><summary>Bildnachweis – Fotos von Wikimedia Commons</summary><ul>" + quellen.map(function (q) {
      return "<li>" + esc(q.name) + ': <a href="' + esc(q.x.seite) + '" target="_blank" rel="noopener">' + esc(q.x.urheber || "unbekannt") + "</a>, " + esc(q.x.lizenz) + "</li>";
    }).join("") + "</ul></details>";
  }

  // Ansicht umschalten und Großansicht (wie auf der Seite Leasing Fahrzeug)
  if (zM) zM.addEventListener("click", function (e) {
    var t = e.target.closest(".lf-ansichten button");
    if (t) {
      var karte = t.closest("[data-lf-karte]"), img = karte.querySelector(".lf-bild img");
      img.src = t.getAttribute("data-gross"); img.setAttribute("data-voll", t.getAttribute("data-voll"));
      img.parentNode.style.setProperty("--lf-hg", 'url("' + t.getAttribute("data-klein") + '")');
      karte.querySelectorAll(".lf-ansichten button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === t)); });
      return;
    }
    var g = e.target.closest("[data-lf-gross]");
    if (!g) return;
    var bild = g.querySelector("img");
    dlg.querySelector("img").src = bild.getAttribute("data-voll"); dlg.querySelector("img").alt = bild.alt;
    dlg.querySelector("span").textContent = bild.alt; dlg.showModal();
  });
  var dlg = document.createElement("dialog");
  dlg.className = "lf-gross";
  dlg.innerHTML = '<img alt=""><div class="lf-gross-leiste"><span></span><button type="button">Schließen</button></div>';
  document.body.appendChild(dlg);
  dlg.querySelector("button").addEventListener("click", function () { dlg.close(); });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
})();
