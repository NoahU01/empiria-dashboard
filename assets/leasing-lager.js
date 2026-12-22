/* Leasing Fahrzeug › ID.3 Neo Lagerwagen (Daniel, 21.12.2026): alle Angebote für neue ID.3 Neo vom Lager als eine Liste,
   aufsteigend sortiert nach den Kosten aus privater Sicht; darunter die gebrauchten Favoriten Kempten und Treuchtlingen zum Vergleich.
   Daten: Tabelle leasing_anfragen (nur mit Anmeldung), Zeilen mit art = 'lager', „Unser ID.3 heute“ (art = 'bestand') und die Anfragen 38 und 40.
   Rechnung wie auf „Leasing Fahrzeug“ (assets/leasing-anfragen.js):
   - Gewerbeleasing: Firmenkosten = Rate netto + Auslieferung und Zulassung netto auf die Laufzeit verteilt + Energie (7.500 km im Jahr);
     privat = 50 % der Firmenkosten + Versteuerung der Privatnutzung (0,25 / 0,5 / 1 % vom Bruttolistenpreis, auf 100 € abgerundet, × 35 %).
   - Privatleasing: Rate brutto + Auslieferung und Zulassung brutto auf die Laufzeit verteilt + Energie brutto; in der GmbH bleibt nichts. */
(function () {
  "use strict";
  var db = window.empiriaDb;
  var zL = document.querySelector("[data-lk-liste]"), zV = document.querySelector("[data-lk-gebraucht]");
  if (!db || !zL) return;
  var zU = document.querySelector("[data-lk-unter]"), zB = document.querySelector("[data-lk-bestand]"),
    zR = document.querySelector("[data-lk-rechnung]"), zN = document.querySelector("[data-lk-nachweis]");
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var fz = function (n) { return Number(n).toLocaleString("de-DE", { maximumFractionDigits: 0 }); };
  var euro = function (n) { return n == null ? "–" : fz(Math.round(n)) + "\u00a0€"; };
  var datum = function (d) { return d ? d.split("-").reverse().join(".") : ""; };
  var KM = 7500, A = { strom_kwh: 0.3, e_aufschlag: 1.18, phev_kwh_100: 17, phev_anteil_elektrisch: 0.8, verbrenner_l_100: 7, benzin_brutto: 1.938, anteil_privat_firmenkosten: 0.5, steuersatz: 0.35 };
  var ANTRIEB = { E: "Elektro", PHEV: "Plug-in-Hybrid", Hybrid: "Hybrid ohne Stecker", Benzin: "Benziner" };
  var GUELTIG = { abgelaufen: ["abgelaufen", "aus"], offen: ["Angebot liegt vor", "offen"], abgelehnt: ["abgelehnt", "aus"] };
  var GEBRAUCHT = [38, 40, 45, 44];

  function satz(z) { return z.antrieb === "E" ? 0.0025 : z.antrieb === "PHEV" ? 0.005 : 0.01; }
  function energie(z) {
    var km = KM / 12 / 100;
    if (z.antrieb === "E") return z.verbrauch_kwh ? km * z.verbrauch_kwh * A.e_aufschlag * A.strom_kwh : 0;
    var sprit = A.benzin_brutto / 1.19;
    if (z.antrieb === "PHEV") return km * (A.phev_anteil_elektrisch * A.phev_kwh_100 * A.strom_kwh + (1 - A.phev_anteil_elektrisch) * A.verbrenner_l_100 * sprit);
    return km * A.verbrenner_l_100 * sprit;
  }
  function rechne(z, a) {
    var lz = a.laufzeit || 36, en = energie(z);
    if (a.privatleasing) return { privat: a.rate_brutto + (a.ueberfuehrung_brutto || 0) / lz + en * 1.19, firma: null, monat: a.rate_brutto };
    var monat = a.monatskosten_netto != null ? a.monatskosten_netto : a.rate_netto + (a.ueberfuehrung_netto || 0) / lz;
    var firma = monat + en, steuer = Math.floor(Number(z.blp_brutto) / 100) * 100 * satz(z) * A.steuersatz;
    return { privat: firma * A.anteil_privat_firmenkosten + steuer, firma: firma, monat: monat, steuer: steuer };
  }
  function varianten(z) {
    return (z.angebote || []).map(function (a) { return { a: a, r: rechne(z, a) }; }).sort(function (p, q) { return p.r.privat - q.r.privat; });
  }
  function art(a) { return (a.privatleasing ? "Privatleasing" : "Gewerbeleasing") + " · " + a.laufzeit + " Mon. · " + fz(a.km_jahr) + " km/Jahr"; }

  db.auth.getSession().then(function (s) {
    if (!s.data.session) {
      zL.innerHTML = '<div class="kb-hinweis"><p>Bitte einmal auf der <a href="/strategie/kontakte.html?zurueck=' + encodeURIComponent(location.pathname) + '">Kontaktseite</a> anmelden, dann erscheint hier die Liste.</p></div>';
      return;
    }
    db.from("leasing_anfragen").select("id, titel, modell, art, antrieb, fahrzeug_nr, blp_brutto, blp_quelle, angebote, versteuerung, verbrauch_kwh, el_reichweite_km, notiz, vergleich, haendler, ort, fahrzeit, ez, km_stand, bild_url, inserat_url")
      .in("art", ["lager", "bestand", "anfrage"]).order("reihenfolge").then(function (r) {
        if (r.error) { zL.innerHTML = '<p class="la-fehler">Die Liste konnte nicht geladen werden: ' + esc(r.error.message) + "</p>"; return; }
        zeichne(r.data || []);
      });
  });

  function zeichne(daten) {
    var heute = daten.filter(function (z) { return z.art === "bestand"; })[0];
    var gebraucht = daten.filter(function (z) { return GEBRAUCHT.indexOf(z.id) > -1; }).map(function (z) {
      var v = varianten(z).filter(function (y) { return y.a.art === "Leasing" && y.a.laufzeit === 48; }); return { z: z, v: v, best: v[0] }; })
      .filter(function (x) { return x.best; }).sort(function (p, q) { return p.best.r.privat - q.best.r.privat; });
    var liste = daten.filter(function (z) { return z.art === "lager"; }).map(function (z) { var v = varianten(z); return { z: z, v: v, best: v[0] }; })
      .filter(function (x) { return x.best; }).sort(function (p, q) { return p.best.r.privat - q.best.r.privat; });
    var aktuell = liste.filter(function (x) { return (x.z.vergleich || {}).gueltig === "offen"; }).length;
    if (zU) zU.textContent = (liste.length + gebraucht.length) + " Fahrzeuge, die eure Anforderungen erfüllen: Sitzheizung vorn, kein Panoramadach, 58\u00a0kWh, Rückfahrkamera, Apple CarPlay, Farbe Weiß, Schwarz oder Grau. Alle als Gewerbeleasing über 48 Monate mit 10.000 km im Jahr und ohne Anzahlung, je Block sortiert nach dem, was euch das Auto privat im Monat kostet.";
    var zNU = document.querySelector("[data-lk-neu-unter]");
    if (zNU) zNU.textContent = "Neuwagen mit Volldach und Sitzheizung. Armlehnen an den Vordersitzen hat keiner, nur die Mittelkonsole mit Armauflage. Bei Käsmann steht die Sitzheizung nicht im Angebot, Herr Hoffmann hat sie am 22.12.2026 per Mail bestätigt.";
    if (zV) zV.innerHTML = tabelle(gebraucht);
    if (heute && zB) {
      var h = rechne(heute, heute.angebote[0]);
      zB.innerHTML = '<p class="lk-bezug">Zum Vergleich: Euer ID.3 heute kostet euch privat <b>' + euro(h.privat) + "</b> im Monat (Leasing " + euro(heute.angebote[0].rate_netto) + " netto, läuft bis 18.12.2026).</p>";
    }
    zL.innerHTML = tabelle(liste);
    zR.innerHTML = [
      "<b>Privat im Monat beim Gewerbeleasing</b> ist die Hälfte der Firmenkosten plus die Versteuerung der Privatnutzung. Die Hälfte steht für das, was von jedem Firmen-Euro nach Körperschaft- und Kapitalertragsteuer privat ankäme. Versteuert wird mit 35 % auf 0,25 % (Elektro), 0,5 % (Plug-in-Hybrid) oder 1 % (Hybrid ohne Stecker und Benziner) vom Bruttolistenpreis.",
      "<b>Winterräder</b> sind bei Rappold (Life) und Bierschneider Aalen im Fahrzeugpreis enthalten. Bei Hahn stecken sie als ReifenClever-Paket in einer eigenen Variante mit höherer Rate. Bei Rappold (Style) folgt ein Angebot vom Teiledienst.",
      "<b>Firmenkosten</b> sind Rate netto plus Auslieferung (1.168,07 €) und Zulassung (100,84 €) netto, verteilt auf die Laufzeit, plus Energie bei 7.500 km im Jahr. Wo ein Händler eigene Beträge nennt, sind diese eingerechnet.",
      "<b>Energie</b> wie auf der Seite Leasing Fahrzeug: Strom 30 Ct je kWh mit 18 % Ladeverlust, Benzin 1,94 € brutto bei 7 Litern, Plug-in-Hybride zu 80 % elektrisch.",
      "<b>Bruttolistenpreis</b> wie vom Händler genannt, sonst der Gesamtpreis aus dem Angebot (netto) mal 1,19.",
      "<b>Nicht enthalten</b> sind Versicherung, Wartung (Aktion W1 für 31 € netto im Monat) und bei den Gebrauchten die Garantieverlängerung (Kempten 25 € brutto im Monat)."
    ].map(function (t) { return "<li>" + t + "</li>"; }).join("");
    zN.innerHTML = "<details><summary>Quellen und Ablage</summary><ul>" + liste.map(function (x) {
      return "<li><b>" + esc(x.z.titel) + ":</b> " + esc(x.z.notiz || "") + " Bruttolistenpreis: " + esc(x.z.blp_quelle || "") + ".</li>";
    }).join("") + "</ul><p>" + esc(((liste[0] || {}).z || {}).vergleich ? liste[0].z.vergleich.ablage : "") + "</p></details>";
  }

  /* Kompakte Tabelle wie auf „Leasing Fahrzeug“ (Daniel, 22.12.2026: mehr auf einen Blick, mit Foto) */
  function tabelle(liste) {
    return '<div class="la-tabelle"><table class="lf-vgl la-vgl lk-tab"><thead><tr><th>Fahrzeug</th><th class="la-bildzelle"><span class="la-sr">Bild</span></th><th class="la-mehr">Händler</th><th>Privat im Monat</th><th class="la-mehr">GmbH netto</th><th class="la-mehr">Unterlagen</th></tr></thead><tbody>' +
      liste.map(zeile).join("") + "</tbody></table></div>";
  }
  function reifen(x) {
    var z = x.z, v = z.vergleich || {}, w = x.v.filter(function (y) { return /Winterr/.test(y.a.hinweis || ""); })[0];
    if (w) return "mit Winterrädern " + euro(w.r.privat);
    if (z.art === "anfrage") return v.reifen ? String(v.reifen).replace(/\s*\(.*\)/g, "").replace(/\s*laut Händler/g, "").replace(/, Profiltiefe offen/, "").replace(/,\s+/g, " ").trim() : "";
    var t = v.ausstattung_kurz || "";
    return /nicht dabei/.test(t) ? "ohne Winterräder" : /Winterräder[^;.]*dabei/.test(t) ? "Winterräder inklusive" : "";
  }
  function zeile(x) {
    var z = x.z, v = z.vergleich || {}, b = x.best, k = v.kontakt || {};
    var neu = z.art !== "anfrage";
    var titel = z.titel.replace(/^VW /, "");
    var info = neu ? (v.gueltig_text || "") : [z.ez ? "EZ " + z.ez : "", z.km_stand ? fz(z.km_stand) + " km" : "", v.batterie ? "Batterie " + String(v.batterie).replace(/\s*\(.*\)$/, "") : ""].filter(Boolean).join(" · ");
    var hinweis = /Sitz- und Lenkradheizung laut Mail/.test(v.ausstattung_kurz || "") ? "Sitzheizung laut Mail vom 22.12.2026" : "";
    var bild = z.bild_url || (v.bilder || [])[0];
    var docs = (v.unterlagen || []).map(function (u) { return '<a href="#" class="lk-unterlage" data-datei="' + esc(u.datei) + '">' + esc(u.titel.replace(/ \d{2}\.\d{2}\.\d{4}$/, "").replace(/^Leasingangebot.*/, "Angebot").replace(/^Exposé mit Leasingangebot$/, "Angebot").replace(/^Fahrzeugdaten mit Listenpreis$/, "Fahrzeugdaten").replace(/^Winterräder Alu \(Teiledienst\)$/, "Winterräder")) + "</a>"; });
    if (k.mail_text) docs.push('<a href="#" class="lk-mail" data-id="' + z.id + '">Mail ' + esc(datum(k.mail_datum).slice(0, 6)) + "</a>");
    if (z.inserat_url) docs.push('<a href="' + esc(z.inserat_url) + '" target="_blank" rel="noopener">Inserat\u00a0↗</a>');
    MAILS[z.id] = { k: k, u: v.unterlagen || [], titel: z.titel };
    var tel = k.telefon ? '<a href="tel:' + esc(k.telefon.replace(/[^0-9+]/g, "")) + '">' + esc(k.telefon) + "</a>" : "";
    var name = k.name ? String(k.name).replace(/\s*\(.*\)$/, "") : "";
    return '<tr class="lk-zeile">' +
      "<td><a class=\"lk-titel\" href=\"/strategie/leasing-anfrage.html?id=" + z.id + "\">" + esc(titel) + "</a>" + (bild ? '<img class="la-nur-mobil la-daumen" src="' + esc(bild) + '" alt="" loading="lazy">' : "") +
        (info ? "<small>" + esc(info) + "</small>" : "") + (hinweis ? '<small class="lk-hinweis">' + esc(hinweis) + "</small>" : "") +
        '<small class="la-nur-mobil">' + esc((z.haendler || "").replace(/ \(.*\)$/, "")) + (tel ? " · " + tel : "") + "</small>" +
        (docs.length ? '<small class="la-nur-mobil lk-docs-klein">' + docs.join(" ") + "</small>" : "") + "</td>" +
      '<td class="la-bildzelle">' + (bild ? '<img src="' + esc(bild) + '" alt="" loading="lazy">' : "") + "</td>" +
      '<td class="la-mehr">' + esc((z.haendler || "").replace(/ \(.*\)$/, "")) + "<small>" + esc([z.ort, z.fahrzeit].filter(Boolean).join(" · ")) + "</small>" + (name ? "<small>" + esc(name) + (tel ? " · " + tel : "") + "</small>" : "") + "</td>" +
      '<td><b class="lk-betrag">' + euro(b.r.privat) + "</b>" + (reifen(x) ? "<small>" + esc(reifen(x)) + "</small>" : "") + "</td>" +
      '<td class="la-mehr">' + euro(b.r.firma) + "<small>Rate " + euro(b.a.rate_netto) + "</small><small>Liste " + euro(z.blp_brutto) + "</small></td>" +
      '<td class="la-mehr lk-docs-spalte">' + docs.join("") + "</td></tr>";
  }

  /* Unterlagen (privater Speicher „unterlagen“, öffnet nur angemeldet per signiertem Link), Mail in Outlook, Ansprechpartner */
  function links(z) {
    var v = z.vergleich || {}, k = v.kontakt || {}, u = v.unterlagen || [];
    var teile = u.map(function (x) { return '<a href="#" class="lk-unterlage" data-datei="' + esc(x.datei) + '">' + esc(x.titel) + " (PDF)</a>"; });
    if (k.mail_link) teile.push('<a href="' + esc(k.mail_link) + '" target="_blank" rel="noopener">Mail vom ' + esc(datum(k.mail_datum)) + " in Outlook</a>");
    var kontakt = k.name ? '<span class="lk-kontakt">' + esc(k.name) + (k.telefon ? ' · <a href="tel:' + esc(k.telefon.replace(/[^0-9+]/g, "")) + '">' + esc(k.telefon) + "</a>" : "") + (k.mail ? ' · <a href="mailto:' + esc(k.mail) + '">' + esc(k.mail) + "</a>" : "") + "</span>" : "";
    if (!teile.length && !kontakt) return "";
    return '<div class="lk-links">' + (teile.length ? '<p class="lk-docs">' + teile.join("") + "</p>" : "") + (kontakt ? "<p>" + kontakt + "</p>" : "") + "</div>";
  }
  /* Mail im Dashboard lesen (Text liegt in vergleich.kontakt.mail_text), ohne Anmeldung in Outlook */
  var MAILS = {};
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest(".lk-mail");
    if (!a) return;
    ev.preventDefault();
    var m = MAILS[a.getAttribute("data-id")]; if (!m) return;
    var d = document.querySelector("dialog.lk-dialog");
    if (!d) { d = document.createElement("dialog"); d.className = "lk-dialog"; document.body.appendChild(d);
      d.addEventListener("click", function (e) { if (e.target === d || (e.target.closest && e.target.closest(".lk-zu"))) d.close(); }); }
    var zeit = m.k.mail_zeit ? new Date(m.k.mail_zeit).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " Uhr" : datum(m.k.mail_datum);
    d.innerHTML = '<div class="lk-dialog-in"><button type="button" class="lk-zu" aria-label="Schließen">×</button>' +
      '<p class="lk-dialog-kopf">' + esc(m.k.mail_von || m.k.name || "") + " · " + esc(zeit) + "</p><h3>" + esc(m.k.mail_betreff || "") + "</h3>" +
      '<div class="lk-dialog-text">' + esc(m.k.mail_text).split("\n").map(function (l) { return "<p>" + l + "</p>"; }).join("") + "</div>" +
      (m.u.length ? '<p class="lk-docs">' + m.u.map(function (x) { return '<a href="#" class="lk-unterlage" data-datei="' + esc(x.datei) + '">' + esc(x.titel) + " (PDF)</a>"; }).join("") + "</p>" : "") +
      "</div>";
    d.showModal();
  });
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest(".lk-unterlage");
    if (!a) return;
    ev.preventDefault();
    var fenster = window.open("", "_blank");
    db.storage.from("unterlagen").createSignedUrl(a.getAttribute("data-datei"), 600).then(function (r) {
      if (r.error || !r.data) { if (fenster) fenster.close(); alert("Die Unterlage ließ sich nicht öffnen."); return; }
      if (fenster) fenster.location = r.data.signedUrl; else location.href = r.data.signedUrl;
    });
  });
})();
