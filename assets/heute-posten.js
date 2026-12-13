/* Heute posten (Daniel, 08.12.2026) – ersetzt Buffer für Daniels persönliches Profil (Test, ob selbst gepostete Beiträge besser laufen).
   Ablauf: Freigabe im Chat (beitraege.status = freigegeben) → 7:30 Push aufs Handy → hier Text kopieren, Bild teilen, in LinkedIn posten
   → „Gepostet“ setzt status = veroeffentlicht (+ Link, falls eingefügt). Bilder liegen öffentlich auf der Vorschau des empiria-Repos. */
(function () {
  "use strict";
  var db = window.empiriaDb, wurzel = document.querySelector("[data-hp]");
  if (!db || !wurzel) return;
  var BILD = "https://empiria-git-daniel-empiria-gmb-h.vercel.app/assets/projekte/medienkonzept/postings/";
  // Kopieren mit Leerzeilen (Daniel 13.12.2026): LinkedIn am Mac verschluckt Leerzeilen aus reinem Text.
  // Deshalb zusätzlich als HTML: jede Zeile ein <p>, jede Leerzeile ein leerer Absatz <p><br></p>.
  function textKopieren(t) {
    var html = t.split("\n").map(function (z) { return z.trim() ? "<p>" + z.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</p>" : "<p><br></p>"; }).join("");
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      return navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([t], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })])
        .catch(function () { return navigator.clipboard.writeText(t); });
    }
    return navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject();
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function tag(iso) { return new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit" }); }
  function berlinDatum(d) { return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }); }   // JJJJ-MM-TT
  var heute = berlinDatum(new Date()), P = [];

  // Mehrere Bilder je Post möglich (Daniel, 09.12.2026): beitraege.bild = „rp72.jpg,rp78.jpg“
  function bilderVon(p) { return (p.bild || "").split(",").map(function (b) { return b.trim(); }).filter(Boolean).map(function (b) { return BILD + b + "?v=" + p.id; }); }

  function karteHeute(p) {
    var bilder = bilderVon(p);
    return '<article class="la-karte" data-id="' + p.id + '">' +
      '<p class="hp-tag">' + esc(tag(p.geplant_am)) + (p.status === "freigegeben" ? " · freigegeben" : " · noch nicht freigegeben") + "</p>" +
      (p.status !== "freigegeben" ? '<p class="la-warum" style="margin:0 0 14px">Gib den Post im Chat frei, dann erscheinen hier die Knöpfe zum Posten.</p>' :
      '<div class="la-knoepfe" style="margin:0 0 18px">' +
        '<button type="button" class="la-knopf la-knopf--senden" data-kopieren>Text kopieren</button>' +
        '<button type="button" class="la-knopf la-knopf--senden" data-teilen>' + (bilderVon(p).length > 1 ? "Bilder teilen oder sichern" : "Bild teilen oder sichern") + '</button>' +
        '<a class="la-knopf la-knopf--weg la-knopf--link" href="https://www.linkedin.com/feed/" target="_blank" rel="noopener">LinkedIn öffnen</a>' +
      "</div>") +
      bilder.map(function (u, n) { return '<img class="hp-bild" src="' + esc(u) + '" alt="Bild ' + (n + 1) + ' zum Post">'; }).join("") +
      '<p class="hp-text">' + esc(p.text) + "</p>" +
      (p.status !== "freigegeben" ? "</article>" :
      '<ol class="hp-schritte"><li>„Text kopieren“ tippen.</li><li>„Teilen oder sichern“ tippen und „Bild sichern“ wählen.</li><li>In LinkedIn „Beitrag erstellen“, Text einfügen, Bild aus den Fotos wählen (bei zwei Bildern beide), posten.</li><li>In der ersten Stunde auf Kommentare antworten.</li></ol>' +
      '<label class="la-label" for="hp-link-' + p.id + '" style="margin-top:18px">Link zum Post (optional)</label>' +
      '<input class="hp-feld" id="hp-link-' + p.id + '" data-link type="url" inputmode="url" placeholder="In LinkedIn: ··· › Link zum Beitrag kopieren">' +
      '<div class="la-knoepfe"><button type="button" class="la-knopf la-knopf--weg" data-gepostet>Gepostet</button>' +
      '<p class="la-folge">Setzt den Post im Redaktionsplan auf „veröffentlicht“.</p></div></article>');
  }

  function zeichnen() {
    var h = P.filter(function (p) { return berlinDatum(new Date(p.geplant_am)) === heute; });
    var offen = h.filter(function (p) { return p.status !== "veroeffentlicht"; });
    var erledigt = h.filter(function (p) { return p.status === "veroeffentlicht"; });
    var spaeter = P.filter(function (p) { return berlinDatum(new Date(p.geplant_am)) > heute && p.status !== "veroeffentlicht"; }).slice(0, 5);
    var html = "";
    if (offen.length) html += offen.map(karteHeute).join("");
    else if (erledigt.length) html += '<p class="la-leer"><b>Erledigt.</b> Der Post für heute ist veröffentlicht. Antworte in der ersten Stunde auf Kommentare.</p>';
    else html += '<p class="la-leer">Für heute ist kein Post geplant.</p>';
    if (spaeter.length) html += '<section class="la-teil" style="margin-top:34px"><h2 class="la-h2">Als Nächstes</h2><ul class="hp-naechste">' +
      spaeter.map(function (p) { return "<li><b>" + esc(tag(p.geplant_am)) + "</b><span>" + (p.status === "freigegeben" ? "" : "Entwurf · ") + esc((p.text || "").split("\n")[0]) + "</span></li>"; }).join("") + "</ul></section>";
    wurzel.innerHTML = html;
  }

  function laden() {
    var ab = new Date(); ab.setHours(0, 0, 0, 0); ab = new Date(ab.getTime() - 864e5).toISOString();
    return db.from("beitraege").select("id, geplant_am, status, text, bild, linkedin_url")
      .eq("kanal", "LinkedIn").eq("marke", "empiria").in("status", ["entwurf", "freigegeben", "veroeffentlicht"])
      .gte("geplant_am", ab).order("geplant_am", { ascending: true }).limit(12)
      .then(function (r) { if (r.error) throw r.error; P = r.data || []; zeichnen(); });
  }

  function merken(b, text) { var alt = b.textContent; b.textContent = text; setTimeout(function () { b.textContent = alt; }, 2200); }

  wurzel.addEventListener("click", function (e) {
    var b = e.target.closest("[data-kopieren],[data-teilen],[data-gepostet]"); if (!b) return;
    var c = b.closest("[data-id]"), id = +c.dataset.id, p = P.filter(function (x) { return x.id === id; })[0];
    if (b.hasAttribute("data-kopieren")) {
      textKopieren(p.text).then(function () { merken(b, "✓ Text kopiert"); }, function () { merken(b, "Kopieren ging nicht – Text lange drücken"); });
    } else if (b.hasAttribute("data-teilen")) {
      var urls = bilderVon(p);
      Promise.all(urls.map(function (u) { return fetch(u).then(function (r) { return r.blob(); }); })).then(function (blobs) {
        var files = blobs.map(function (blob, n) { return new File([blob], "post-" + id + "-" + (n + 1) + ".jpg", { type: "image/jpeg" }); });
        if (navigator.canShare && navigator.canShare({ files: files })) return navigator.share({ files: files });
        window.open(urls[0], "_blank");   // ohne Teilen-Funktion: Bild öffnen, lange drücken, sichern
      }).catch(function () { window.open(urls[0], "_blank"); });
    } else {
      var link = (c.querySelector("[data-link]").value || "").trim();
      b.disabled = true;
      db.from("beitraege").update({ status: "veroeffentlicht", linkedin_url: link || null }).eq("id", id).then(function (r) {
        if (r.error) { alert("Speichern hat nicht geklappt: " + r.error.message); b.disabled = false; return; }
        laden();
      });
    }
  });

  db.auth.getSession().then(function (s) {
    if (!s.data.session) {
      wurzel.innerHTML = '<p class="la-leer">Bitte einmal anmelden: <a href="/strategie/kontakte.html?zurueck=' + encodeURIComponent(location.pathname) + '">zur Anmeldung</a>. Auf dem iPhone den Code aus der Mail eingeben.</p>';
      return;
    }
    laden().catch(function (e) { wurzel.innerHTML = '<p class="la-leer">Laden hat nicht geklappt: ' + esc(e.message || e) + "</p>"; });
  });
})();
