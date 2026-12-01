/* Kontakte – CRM. Drei Ebenen, per Adresse (#…) ansteuerbar:
   Übersicht (#personen, #firmen, #faellig, #todo, #marken, #klaeren, #vorschlaege),
   Firma (#f=ID) und Person (#k=ID, volle Breite – ohne Liste daneben).
   Anmeldung per Login-Link; lesen darf nur, wer auf der Freigabeliste steht (Datenbank-Regel),
   der Schlüssel unten ist bewusst öffentlich und allein wertlos. */
(function () {
  "use strict";
  var db = window.supabase.createClient("https://abwynhhoyhppvcecrxxa.supabase.co", "sb_publishable_P7tU5WUl5L4QuhAgzxqW3g_jTG1CxON",
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  var wurzel = document.querySelector("[data-kontakte]");
  var kopfKonto = document.querySelector("[data-kb-konto]");
  var alle = [], vorschlaege = [], aufgaben = [], zustand = { tab: "personen", suche: "" };

  // Kontaktbriefing: Absätze getrennt durch Leerzeile; Zeilen eines Absatzes als Punkte mit hängendem Einzug
  function briefingHtml(text) {
    return String(text).split(/\n\s*\n/).map(function (abs) {
      var z = abs.split(/\n/).map(function (x) { return x.replace(/^\s*[•·\-–]\s*/, "").trim(); }).filter(Boolean);
      if (!z.length) return "";
      if (z.length === 1) return '<p class="kt3-t">' + esc(z[0]) + "</p>";
      var kopf = /:$/.test(z[0]) ? '<p class="kt3-t kt3-t--kopf">' + esc(z.shift()) + "</p>" : "";
      return kopf + '<ul class="kt3-punkte">' + z.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    }).join("");
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function datum(d) { return d ? new Date(d).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" }) : "–"; }
  function name(k) { return [k.vorname, k.nachname].filter(Boolean).join(" "); }
  function firma(k) { return k.organisationen ? k.organisationen.name : ""; }
  function zuletzt(d) {
    if (!d) return '<span class="kt3-leise">noch kein Kontakt</span>';
    var t = Math.floor((Date.now() - new Date(d)) / 864e5);
    return t < 1 ? "heute" : t < 2 ? "gestern" : t < 60 ? "vor " + t + " Tagen" : datum(d);
  }
  function faellig(k) {
    if (k.kontaktstopp || !k.rhythmus_tage) return false;
    if (!k.letzter_kontakt) return true;
    return new Date(k.letzter_kontakt).getTime() + k.rhythmus_tage * 864e5 <= Date.now();
  }
  var EBENE = ["Vorstand", "Geschäftsführung", "Bereichsleitung", "Hauptabteilungsleitung", "Abteilungsdirektion", "Organisationsdirektion",
               "Regionaldirektion", "Regionalleitung", "Abteilungsleitung", "Gruppenleitung", "Teamleitung", "Leitung, Ebene offen", "Fach-/Expertenrolle"];
  function ebeneRang(k) { var i = EBENE.indexOf(k.entscheidungsebene); return i < 0 ? 99 : i; }
  // In Listen immer „Nachname, Vorname“ und nach Nachname sortiert (Daniel, 07.10.2026)
  function nv(k) { return [k.nachname, k.vorname].filter(Boolean).join(", "); }
  function nachNachname(a, b) { return (a.nachname || "").localeCompare(b.nachname || "", "de") || (a.vorname || "").localeCompare(b.vorname || "", "de"); }
  function lk(k) { return '<a class="kt3-p" href="#k=' + k.id + '">' + esc(nv(k)) + "</a>"; }
  function lf(o) { return o ? '<a class="kt3-f" href="#f=' + o.id + '">' + esc(o.name) + "</a>" : '<span class="kt3-leise">ohne Firma</span>'; }

  /* ---------- Anmeldung ---------- */
  // Anmeldung in zwei Schritten, damit sie auch in der Web-App auf dem Homescreen (eigener Speicher, getrennt von Safari) klappt:
  // 1) Mail anfordern  2) Code aus der Mail eingeben ODER den kopierten Login-Link einfügen – beides meldet direkt hier an.
  function zurueck() { var z = new URLSearchParams(location.search).get("zurueck"); return z && /^\/strategie\/[\w-]+\.html$/.test(z) ? z : null; }
  function anmeldenZeigen(hinweis, mail) {
    if (kopfKonto) kopfKonto.innerHTML = "";
    wurzel.innerHTML = '<div class="kb-hinweis kt-login"><p>' + (hinweis || "Melde dich einmal an: Du bekommst eine Mail an deine Adresse. Danach bleibst du auf diesem Gerät angemeldet – auch in der Web-App auf dem Homescreen.") + "</p>" +
      (mail ? "" : '<form data-login><input class="kb-suche" type="email" required value="daniel.stroebel@empiria.de" aria-label="Mailadresse"> <button class="kb-knopf" type="submit">Anmelde-Mail schicken</button></form>') +
      (mail ? '<form data-code class="kt-code"><input class="kb-suche" type="text" inputmode="text" autocomplete="one-time-code" required placeholder="Login-Link aus der Mail hier einfügen" aria-label="Login-Link oder Code"> <button class="kb-knopf" type="submit">Anmelden</button>' +
        (navigator.clipboard && navigator.clipboard.readText ? ' <button class="kb-knopf kt-einfuegen" type="button" data-einfuegen>Kopierten Link einfügen und anmelden</button>' : "") +
        '<p class="kt-code-hilfe">So bleibst du in der Web-App: in der Mail <b>lange</b> auf den Link tippen → „Link kopieren“ → zurück in die Web-App → „Kopierten Link einfügen und anmelden“. Kurz auf den Link tippen öffnet den Browser statt der Web-App. <button type="button" class="kt-neu" data-neu>Andere Adresse / neue Mail</button></p></form>' : "") + "</div>";
    var f = wurzel.querySelector("[data-login]");
    if (f) f.addEventListener("submit", function (e) {
      e.preventDefault();
      var m = e.target.querySelector("input").value.trim();
      db.auth.signInWithOtp({ email: m, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } }).then(function (r) {
        if (r.error) anmeldenZeigen("Das hat nicht geklappt: " + esc(r.error.message));
        else anmeldenZeigen("Mail ist unterwegs an <b>" + esc(m) + "</b>.", m);
      });
    });
    var c = wurzel.querySelector("[data-code]");
    if (c) {
      c.querySelector("input").focus();
      wurzel.querySelector("[data-neu]").onclick = function () { anmeldenZeigen(); };
      // Ein Tipp: Link aus der Zwischenablage holen und direkt anmelden (iPadOS fragt einmal „Einsetzen“)
      var ein = wurzel.querySelector("[data-einfuegen]");
      if (ein) ein.onclick = function () {
        navigator.clipboard.readText().then(function (t) {
          if (!t) return;
          c.querySelector("input").value = t.trim();
          if (c.requestSubmit) c.requestSubmit(); else c.querySelector('[type="submit"]').click();
        }).catch(function () { c.querySelector("input").focus(); });
      };
      c.addEventListener("submit", function (e) {
        e.preventDefault();
        var x = c.querySelector("input").value.trim(), versuch;
        var tok = x.match(/[?&#]token=([^&#\s]+)/), hash = x.match(/token_hash=([^&#\s]+)/);
        if (hash || tok) versuch = db.auth.verifyOtp({ token_hash: decodeURIComponent((hash || tok)[1]), type: "magiclink" });
        else versuch = db.auth.verifyOtp({ email: mail, token: x.replace(/\s/g, ""), type: "email" });
        versuch.then(function (r) {
          if (r.error) { anmeldenZeigen("Code oder Link passt nicht (" + esc(r.error.message) + ") – bitte neu versuchen.", mail); return; }
          if (zurueck()) location.replace(zurueck()); else location.reload();
        });
      });
    }
  }

  /* ---------- Seitenkopf (Daniel, 28.10.2026) ----------
     Subheadline und Headline stehen immer links an derselben Stelle. Liste: „Kontaktdatenbank“ / „Kontakte.“
     Person oder Firma: „Kontaktdatenbank · Person“ (führt zurück zur Liste), der Name als Headline. */
  var KOPF = { k: document.querySelector(".db-kopf .kicker"), h: document.querySelector(".db-kopf h1") };
  if (KOPF.k) { KOPF.kText = KOPF.k.innerHTML; KOPF.hText = KOPF.h.innerHTML; }
  function kopfSetzen(titel, zurueck) {
    if (!KOPF.k) return;
    KOPF.k.innerHTML = titel ? '<a href="' + zurueck + '">' + KOPF.kText + '</a><span class="kt-kopf-art">· ' + (zurueck === "#firmen" ? "Firma" : "Person") + "</span>" : KOPF.kText;
    KOPF.h.innerHTML = titel ? esc(titel) : KOPF.hText;
  }

  /* ---------- Laden ---------- */
  var AUFGABEN_FELDER = "id, titel, beschreibung, faellig_am, angelegt_am, kontakt_id, organisation_id, organisationen(id, name), kontakte(id, vorname, nachname)";
  function laden() {
    wurzel.innerHTML = '<div class="kb-laedt"><span></span><span></span><span></span></div>';
    return Promise.all([
      db.from("kontakte").select("id, kontakt_nr, vorname, nachname, position, entscheidungsebene, prioritaet, beziehungsstatus, kontaktart, " +
        "rhythmus_tage, letzter_kontakt, naechster_kontakt, kontaktstopp, klaeren, weihnachtsgeschenk, weihnachtsmail, organisationen(id, name, gruppe, klaeren), kontakt_marken(marke, bestaetigt)").order("nachname"),
      db.from("vorschlaege").select("id, kontakt_id, feld, wert, beleg, quelle, sicherheit").eq("status", "offen").order("sicherheit"),
      db.from("aufgaben").select(AUFGABEN_FELDER).eq("status", "offen").order("angelegt_am"),
      db.from("kampagnen_teilnehmer").select("kontakt_id, status").eq("kampagne_id", BR_KAMPAGNE)
    ]).then(function (r) {
      BR = {}; ((r[3] && r[3].data) || []).forEach(function (t) { BR[t.kontakt_id] = t.status; });
      if (r[0].error) { wurzel.innerHTML = '<div class="kb-hinweis"><p>Fehler: ' + esc(r[0].error.message) + "</p></div>"; return; }
      alle = r[0].data || []; vorschlaege = r[1].data || []; aufgaben = r[2].data || [];
      if (!alle.length) { wurzel.innerHTML = '<div class="kb-hinweis"><p>Keine Kontakte sichtbar – ist diese Mailadresse freigegeben?</p></div>'; return; }
      route();
    });
  }

  /* ---------- Navigation über die Adresse ---------- */
  function route() {
    var h = location.hash.replace("#", "");
    document.body.classList.toggle("kt3-detail", /^[kf]=\d+$/.test(h));
    if (/^k=\d+$/.test(h)) return person(+h.slice(2));
    if (/^f=\d+$/.test(h)) return firmaSeite(+h.slice(2));
    if (h && TABS.some(function (t) { return t[0] === h; })) zustand.tab = h;
    uebersicht();
  }
  window.addEventListener("hashchange", function () { if (alle.length) { route(); window.scrollTo(0, 0); } });

  /* ---------- Übersicht ---------- */
  var TABS = [["personen", "Personen"], ["firmen", "Firmen"], ["faellig", "Wieder dran"], ["todo", "To-dos"], ["marken", "Marken"], ["klaeren", "Klärfälle"], ["vorschlaege", "Vorschläge"], ["budgetretter", "Budgetretter"], ["xmas", "Xmas"]];
  function tabsHtml() {
    return '<nav class="kt-tabs" aria-label="Ansicht">' + TABS.filter(function (t) {
      return !(t[0] === "vorschlaege" && !vorschlaege.length) && !(t[0] === "todo" && !aufgaben.length);
    }).map(function (t) {
      return '<a href="#' + t[0] + '"' + (t[0] === "xmas" || t[0] === "budgetretter" ? ' class="kt-tab-leise"' : "") + ' aria-current="' + (zustand.tab === t[0] ? "page" : "false") + '">' + t[1] + "</a>";
    }).join("") + "</nav>";
  }
  function suchfeld(platzhalter) {
    return '<input class="kb-suche kt3-suche" type="search" placeholder="' + platzhalter + '" value="' + esc(zustand.suche) + '" data-suche>';
  }
  function treffer(k, q) { return !q || (name(k) + " " + firma(k) + " " + (k.position || "")).toLowerCase().indexOf(q) > -1; }

  function uebersicht() {
    kopfSetzen(null);
    var t = zustand.tab, html = tabsHtml(), q = zustand.suche.toLowerCase();
    if (t === "personen") html += suchfeld("Name, Firma oder Position") + personenTabelle(alle.filter(function (k) { return treffer(k, q); }).sort(nachNachname));
    if (t === "firmen") html += suchfeld("Firma suchen") + firmenTabelle();
    if (t === "faellig") html += '<p class="kt3-hinweis">Laut Rhythmus wieder dran – wichtigste zuerst.</p>' + personenTabelle(alle.filter(faellig).sort(function (a, b) {
      return (a.prioritaet || "Z").localeCompare(b.prioritaet || "Z") || new Date(a.letzter_kontakt || 0) - new Date(b.letzter_kontakt || 0); }));
    if (t === "klaeren") html += klaerHtml();
    if (t === "todo") html += todoHtml();
    if (t === "marken") html += suchfeld("Name oder Firma") + markenHtml();
    if (t === "vorschlaege") html += vorschlaegeHtml();
    if (t === "xmas") html += xmasHtml();
    if (t === "budgetretter") html += suchfeld("Name, Firma oder Position") + budgetHtml(q);
    wurzel.innerHTML = html;
    var s = wurzel.querySelector("[data-suche]");
    if (s) s.oninput = function () { zustand.suche = s.value; var pos = s.selectionStart; uebersicht(); var n = wurzel.querySelector("[data-suche]"); n.focus(); n.setSelectionRange(pos, pos); };
    zeilenKlickbar();
    if (t === "todo") todoVerdrahten();
    if (t === "marken") markenVerdrahten();
    if (t === "vorschlaege") vorschlaegeVerdrahten();
    if (t === "xmas") xmasVerdrahten();
    if (t === "budgetretter") budgetVerdrahten();
  }

  /* ---------- Budgetretter (Daniel, 01.12.2026): je Person ja/nein, ob sie die Aktion bekommt ----------
     Schreibt in die Kampagne K-2026-02 (kampagnen_teilnehmer): ja = freigegeben, nein = ausgeschlossen (Zeile bleibt, mit ihrem individuellen Bezug).
     Bereits Versendete bleiben unverändert. Ausgewählte stehen oben und fett. */
  var BR_KAMPAGNE = 2, BR = {};
  function imBudget(id) { return BR[id] === "freigegeben" || BR[id] === "versendet"; }
  function budgetHtml(q) {
    var l = alle.filter(function (k) { return treffer(k, q); }).sort(function (a, b) {
      var fa = a.organisationen ? a.organisationen.name : "", fb = b.organisationen ? b.organisationen.name : "";
      return imBudget(b.id) - imBudget(a.id) || (!fa - !fb) || fa.localeCompare(fb, "de") || (a.nachname || "").localeCompare(b.nachname || "", "de");
    });
    var n = alle.filter(function (k) { return imBudget(k.id); }).length;
    return '<p class="kt3-hinweis" data-br-zahl>' + n + (n === 1 ? " Person bekommt" : " Personen bekommen") + ' den Budgetretter. Ja oder nein je Person – gespeichert wird sofort.</p>' +
      '<table class="kt3-tab kt-xmas kt-br"><thead><tr><th>Firma</th><th>Person</th><th>Budgetretter</th></tr></thead><tbody>' + l.map(function (k) {
        var ja = imBudget(k.id), vers = BR[k.id] === "versendet";
        return "<tr" + (ja ? ' class="kt-xmas-ja"' : "") + "><td>" + (k.organisationen ? '<a class="kt-xmas-link" href="#f=' + k.organisationen.id + '">' + esc(k.organisationen.name) + "</a>" : "–") + "</td>" +
          '<td><a class="kt-xmas-link" href="#k=' + k.id + '">' + esc([k.nachname, k.vorname].filter(Boolean).join(", ")) + "</a>" + (k.position ? '<small class="kt-br-pos">' + esc(k.position) + "</small>" : "") + "</td>" +
          "<td>" + (k.kontaktstopp ? '<small class="kt-stopp">Kontaktstopp</small>' : vers ? '<small class="kt-br-vers">versendet</small>' :
            '<span class="kt-xmas-wahl" role="group" data-br="' + k.id + '">' + [[true, "ja"], [false, "nein"]].map(function (x) {
              return '<button type="button" data-j="' + x[0] + '" aria-pressed="' + (ja === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span>") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }
  function budgetVerdrahten() {
    wurzel.querySelectorAll("[data-br] [data-j]").forEach(function (b) {
      b.onclick = function () {
        var box = b.parentNode, id = +box.getAttribute("data-br"), ja = b.getAttribute("data-j") === "true", status = ja ? "freigegeben" : "ausgeschlossen";
        box.classList.add("laedt");
        var fertig = function (r) {
          box.classList.remove("laedt");
          if (r.error) { alert("Nicht gespeichert: " + r.error.message); return; }
          BR[id] = status;
          box.querySelectorAll("[data-j]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          box.closest("tr").classList.toggle("kt-xmas-ja", ja);
          var n = alle.filter(function (k) { return imBudget(k.id); }).length, z = wurzel.querySelector("[data-br-zahl]");
          if (z) z.firstChild.nodeValue = n + (n === 1 ? " Person bekommt" : " Personen bekommen") + " den Budgetretter. Ja oder nein je Person – gespeichert wird sofort.";
        };
        // vorhandene Zeile ändern (behält den individuellen Bezug), sonst neu anlegen
        if (BR[id]) db.from("kampagnen_teilnehmer").update({ status: status }).eq("kampagne_id", BR_KAMPAGNE).eq("kontakt_id", id).then(fertig);
        else db.from("kampagnen_teilnehmer").insert({ kampagne_id: BR_KAMPAGNE, kontakt_id: id, status: status, zuordnungsgrund: "Daniel, Auswahl in Kontakte · Budgetretter" }).then(fertig);
      };
    });
  }

  /* ---------- Xmas (Daniel, 13.10.2026): Weihnachtsgeschenk je Person – XL, groß, klein oder keines. Die Weihnachtsmail bekommen alle. ---------- */
  var XMAS = [["xl", "XL"], ["gross", "groß"], ["klein", "klein"], ["keines", "keines"]];
  function geschenk(w) { return w === "xl" || w === "gross" || w === "klein"; }   // bekommt ein Geschenk → Zeile fett
  function xmasHtml() {
    var l = alle.slice().sort(function (a, b) {
      var fa = a.organisationen ? a.organisationen.name : "", fb = b.organisationen ? b.organisationen.name : "";
      if (!fa !== !fb) return fa ? -1 : 1;   // ohne Firma ans Ende
      return fa.localeCompare(fb, "de") || (a.nachname || "").localeCompare(b.nachname || "", "de") || (a.vorname || "").localeCompare(b.vorname || "", "de");
    });
    return '<table class="kt3-tab kt-xmas"><thead><tr><th>Firma</th><th>Person</th><th>E-Mail</th><th>Geschenk</th></tr></thead><tbody>' + summeZeile() + l.map(function (k) {
      return "<tr" + (geschenk(k.weihnachtsgeschenk) ? ' class="kt-xmas-ja"' : "") + "><td>" + (k.organisationen ? '<a class="kt-xmas-link" href="#f=' + k.organisationen.id + '">' + esc(k.organisationen.name) + "</a>" : "–") + "</td>" +
        '<td><a class="kt-xmas-link" href="#k=' + k.id + '">' + esc([k.nachname, k.vorname].filter(Boolean).join(", ")) + "</a></td>" +
        '<td><span class="kt-xmas-wahl kt-xmas-mail" role="group" data-xmas-mail="' + k.id + '">' + [[true, "ja"], [false, "nein"]].map(function (x) {
          return '<button type="button" data-m="' + x[0] + '" aria-pressed="' + (k.weihnachtsmail !== false ? x[0] : !x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span></td>" +
        '<td><span class="kt-xmas-wahl" role="group" data-xmas="' + k.id + '">' + XMAS.map(function (x) {
          return '<button type="button" data-g="' + x[0] + '" aria-pressed="' + (k.weihnachtsgeschenk === x[0]) + '">' + x[1] + "</button>"; }).join("") +
        (k.weihnachtsgeschenk ? "" : '<small class="kt-xmas-offen">offen</small>') + "</span></td></tr>";
    }).join("") + "</tbody></table>";
  }
  // Summe je Geschenkgröße (Daniel, 13.10.2026) – Zahlen stehen genau über XL, groß und klein
  function summeZeile() {
    var n = {}; alle.forEach(function (k) { n[k.weihnachtsgeschenk] = (n[k.weihnachtsgeschenk] || 0) + 1; });
    return '<tr class="kt-xmas-summe" data-xmas-summe><td></td><td></td><td></td><td><span class="kt-xmas-wahl kt-xmas-zahlen">' + XMAS.map(function (x) {
      return '<span data-n="' + x[0] + '">' + (x[0] === "keines" ? "" : (n[x[0]] || 0)) + "</span>"; }).join("") + "</span></td></tr>";
  }
  // Zahlen exakt über die Knöpfe setzen: Breiten aus der ersten Zeile übernehmen
  function summeAusrichten() {
    var knoepfe = wurzel.querySelectorAll("[data-xmas] [data-g]"), zahlen = wurzel.querySelectorAll("[data-xmas-summe] [data-n]");
    Array.prototype.forEach.call(zahlen, function (z, i) { if (knoepfe[i]) { z.style.width = knoepfe[i].offsetWidth + "px"; z.style.padding = "0"; } });
    var box = wurzel.querySelector(".kt-xmas-zahlen");
    if (box && knoepfe[0] && zahlen[0]) { box.style.marginLeft = "0px"; box.style.marginLeft = (knoepfe[0].getBoundingClientRect().left - zahlen[0].getBoundingClientRect().left) + "px"; }
  }
  function xmasVerdrahten() {
    summeAusrichten();
    if (!window.__xmasResize) { window.__xmasResize = 1; window.addEventListener("resize", function () { if (wurzel.querySelector("[data-xmas-summe]")) summeAusrichten(); }); }
    // E-Mail ja/nein – vorbelegt mit ja; Daniel nimmt raus, wer keine Weihnachtsmail bekommen soll
    wurzel.querySelectorAll("[data-xmas-mail] [data-m]").forEach(function (b) {
      b.onclick = function () {
        var box = b.parentNode, id = +box.getAttribute("data-xmas-mail"), wert = b.getAttribute("data-m") === "true", k = alle.filter(function (x) { return x.id === id; })[0];
        box.classList.add("laedt");
        db.from("kontakte").update({ weihnachtsmail: wert }).eq("id", id).then(function (r) {
          box.classList.remove("laedt");
          if (r.error) { alert("Nicht gespeichert: " + r.error.message); return; }
          if (k) k.weihnachtsmail = wert;
          box.querySelectorAll("[data-m]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        });
      };
    });
    wurzel.querySelectorAll("[data-xmas] [data-g]").forEach(function (b) {
      b.onclick = function () {
        var box = b.parentNode, id = +box.getAttribute("data-xmas"), wert = b.getAttribute("data-g"), k = alle.filter(function (x) { return x.id === id; })[0];
        box.classList.add("laedt");
        db.from("kontakte").update({ weihnachtsgeschenk: wert }).eq("id", id).then(function (r) {
          box.classList.remove("laedt");
          if (r.error) { alert("Nicht gespeichert: " + r.error.message); return; }
          if (k) k.weihnachtsgeschenk = wert;
          box.querySelectorAll("[data-g]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          box.closest("tr").classList.toggle("kt-xmas-ja", geschenk(wert));
          var s = wurzel.querySelector("[data-xmas-summe]"); if (s) { s.outerHTML = summeZeile(); summeAusrichten(); }
          var o = box.querySelector(".kt-xmas-offen"); if (o) o.remove();
        });
      };
    });
  }

  function personenTabelle(liste) {
    if (!liste.length) return '<p class="kb-leer">Nichts gefunden.</p>';
    return '<table class="kt3-tab kt3-tab--personen"><colgroup><col class="c-name"><col class="c-firma"><col class="c-pos"><col class="c-letzt"></colgroup>' +
      '<thead><tr><th>Name</th><th>Firma</th><th>Position</th><th>Letzter Kontakt</th></tr></thead><tbody>' +
      liste.slice(0, 300).map(function (k) {
        return '<tr data-href="#k=' + k.id + '"><td>' + lk(k) + (k.kontaktstopp ? ' <small class="kt-stopp">Stopp</small>' : "") +
          "</td><td>" + lf(k.organisationen) + '</td><td class="kt3-pos">' + esc(k.position || "") + '</td><td class="kt3-letzt">' + zuletzt(k.letzter_kontakt) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function firmenListe() {
    var je = {};
    alle.forEach(function (k) {
      if (!k.organisationen) return;
      var o = je[k.organisationen.id] = je[k.organisationen.id] || { org: k.organisationen, leute: [], letzt: null };
      o.leute.push(k);
      if (k.letzter_kontakt && (!o.letzt || k.letzter_kontakt > o.letzt)) o.letzt = k.letzter_kontakt;
    });
    return Object.keys(je).map(function (i) { return je[i]; });
  }
  function firmenTabelle() {
    var q = zustand.suche.toLowerCase();
    var liste = firmenListe().filter(function (f) { return !q || (f.org.name + " " + (f.org.gruppe || "")).toLowerCase().indexOf(q) > -1; })
      .sort(function (a, b) { return a.org.name.localeCompare(b.org.name, "de"); });
    return '<table class="kt3-tab kt3-tab--firmen"><colgroup><col class="c-firma"><col class="c-leute"><col class="c-letzt"></colgroup>' +
      '<thead><tr><th>Firma</th><th>Wichtigste Personen</th><th>Letzter Kontakt</th></tr></thead><tbody>' + liste.map(function (f) {
      var top = f.leute.slice().sort(function (a, b) { return ebeneRang(a) - ebeneRang(b) || (a.prioritaet || "Z").localeCompare(b.prioritaet || "Z"); }).slice(0, 3);
      return '<tr data-href="#f=' + f.org.id + '"><td>' + lf(f.org) + (f.org.gruppe && f.org.gruppe !== f.org.name ? '<small class="kt3-leise kt3-block">' + esc(f.org.gruppe) + "</small>" : "") +
        "</td><td>" + top.map(function (k) { return lk(k) + (k.position ? ' <span class="kt3-leise">· ' + esc(k.position) + "</span>" : ""); }).join("<br>") +
        '</td><td class="kt3-letzt">' + zuletzt(f.letzt) + "</td></tr>";
    }).join("") + "</tbody></table>";
  }

  function klaerHtml() {
    var p = alle.filter(function (k) { return k.klaeren; }).sort(nachNachname);
    if (!p.length) return '<p class="kb-leer">Keine Klärfälle.</p>';
    return '<table class="kt3-tab kt3-tab--klaer"><colgroup><col class="c-name"><col class="c-firma"><col class="c-text"></colgroup>' +
      '<thead><tr><th>Person</th><th>Firma</th><th>Zu klären</th></tr></thead><tbody>' + p.map(function (k) {
      return '<tr data-href="#k=' + k.id + '"><td>' + lk(k) + "</td><td>" + lf(k.organisationen) + '</td><td class="kt3-pos">' + esc(k.klaeren) + "</td></tr>";
    }).join("") + "</tbody></table>";
  }

  /* ---------- Firma ---------- */
  function firmaSeite(id) {
    var leute = alle.filter(function (k) { return k.organisationen && k.organisationen.id === id; });
    var ids = leute.map(function (k) { return k.id; });
    wurzel.innerHTML = '<div class="kb-laedt"><span></span><span></span></div>';
    Promise.all([
      db.from("organisationen").select("id, name, gruppe, marktumfeld, website, klaeren, sitz, rechtsform, groesse, konzern, fuehrung, themen, recherche_stand").eq("id", id).single(),
      db.from("firmen_meldungen").select("art, datum, titel, typ, quelle_name, quelle_url, relevanz, aufhaenger").eq("organisation_id", id).order("datum", { ascending: false }),
      ids.length ? db.from("kontakt_merkmale").select("kontakt_id, merkmale(kategorie, wert)").in("kontakt_id", ids) : Promise.resolve({ data: [] }),
      db.from("projekte").select("id, name, phase, status").eq("organisation_id", id),
      ids.length ? db.from("anschriften").select("kontakt_id, typ, strasse, plz, ort, land, status").in("kontakt_id", ids).eq("typ", "geschäftlich") : Promise.resolve({ data: [] })
    ]).then(function (r) {
      var org = r[0].data || { name: "Firma" }, meld = r[1].data || [], merk = r[2].data || [];
      var h = "";
      kopfSetzen(org.name, "#firmen");
      var web = org.website ? '<a href="' + esc(/^http/.test(org.website) ? org.website : "https://" + org.website) + '" target="_blank" rel="noopener">' + esc(org.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) + "</a>" : "";
      h += '<div class="kt-info"><p class="kt-info-sub">' +
        [web, esc(org.sitz || ""), esc(org.rechtsform || ""), esc(org.konzern || (org.gruppe && org.gruppe !== org.name ? "gehört zu " + org.gruppe : "")), esc(org.marktumfeld || "")].filter(Boolean).join(" · ") + "</p>" +
        (org.groesse ? '<p class="kt-info-tags">' + esc(org.groesse) + "</p>" : "") + "</div>";
      if (org.klaeren) h += '<p class="kt3-klaer">' + esc(org.klaeren) + "</p>";
      h += '<div class="kt3-raster">' + projekteBox(r[3].data || []);
      // Firmenanschrift: die geschäftlichen Anschriften ihrer Personen, gleiche zusammengefasst (häufigste zuerst)
      var adr = {};
      (r[4].data || []).filter(function (a) { return a.status !== "veraltet" && (a.strasse || a.ort); }).forEach(function (a) {
        var t = anschriftText(a), key = t.toLowerCase().replace(/\s+/g, " ");
        (adr[key] = adr[key] || { t: t, h: anschriftBrief(a), n: 0 }).n++;
      });
      var adrL = Object.keys(adr).map(function (k) { return adr[k]; }).sort(function (a, b) { return b.n - a.n; });
      h += box("Anschrift", adrL.map(function (a) { return '<p class="kt3-zeile kt-adr"><span>' + (adrL.length > 1 ? a.n + (a.n === 1 ? " Person" : " Personen") : "Firma") + "</span>" + a.h + "</p>"; }).join(""),
        "Noch keine Anschrift erfasst." + (org.sitz ? " Sitz laut Recherche: " + esc(org.sitz) + "." : ""));
      var ansatz = {};
      merk.forEach(function (m) { if (m.merkmale && (m.merkmale.kategorie === "Bedarf" || m.merkmale.kategorie === "Angebot")) (ansatz[m.merkmale.kategorie] = ansatz[m.merkmale.kategorie] || {})[m.merkmale.wert] = 1; });
      h += box("Ansatzpunkte", (ansatz.Bedarf ? '<p class="kt3-zeile"><span>Bedarf</span>' + esc(Object.keys(ansatz.Bedarf).join(", ")) + "</p>" : "") +
        (ansatz.Angebot ? '<p class="kt3-zeile"><span>Passt von uns</span>' + esc(Object.keys(ansatz.Angebot).join(", ")) + "</p>" : ""), "Noch keine Ansatzpunkte erfasst.");
      var td = aufgaben.filter(function (a) { return a.organisation_id === id || (a.kontakt_id && ids.indexOf(a.kontakt_id) > -1); });
      h += box("Nächste Schritte", td.length ? '<ul class="kt3-todo">' + td.map(function (a) {
          return '<li data-a="' + a.id + '"><button type="button" class="st-haken" aria-label="Erledigt"></button><span>' + esc(a.titel) + (a.kontakte ? ' <span class="kt3-leise">· ' + esc(name(a.kontakte)) + "</span>" : "") + "</span></li>"; }).join("") + "</ul>" : "",
        "Nichts offen.");
      var news = meld.filter(function (m) { return m.art === "Meldung"; }), anl = meld.filter(function (m) { return m.art === "Anlass"; });
      h += '<section class="kt3-box kt3-breit"><h3>Was gerade passiert</h3>' + (news.length ? '<ul class="kt3-news">' + news.map(function (m, i) {
          return "<li" + (i >= 3 ? " hidden data-mehr" : "") + '><span class="kt3-d">' + (/^\d{4}-\d{2}-\d{2}$/.test(m.datum || "") ? datum(m.datum) : esc(m.datum || "")) + "</span><div>" +
            (m.quelle_url ? '<a href="' + esc(m.quelle_url) + '" target="_blank" rel="noopener"><b>' + esc(m.titel) + "</b></a>" : "<b>" + esc(m.titel) + "</b>") +
            (m.quelle_name ? ' <span class="kt3-leise">· ' + esc(m.quelle_name) + "</span>" : "") +
            (m.relevanz ? "<p>" + esc(m.relevanz) + "</p>" : "") + (m.aufhaenger ? '<p class="kt3-aufh"><span>Aufhänger</span>' + esc(m.aufhaenger) + "</p>" : "") + "</div></li>";
        }).join("") + "</ul>" + (news.length > 3 ? '<button type="button" class="kt3-klapp" data-klapp-knopf aria-expanded="false">Alle zeigen</button>' : "")
        : '<p class="kt3-leise">Noch kein Pressespiegel – sag „Pressespiegel ' + esc(org.name) + ' aktualisieren“.</p>') +
        (org.recherche_stand ? '<p class="kt3-stand-klein">Stand ' + datum(org.recherche_stand) + "</p>" : "") + "</section>";
      // Führung und Zugang: wen kennst du an der Spitze – und wo fehlt der Draht?
      var fu = org.fuehrung || [];
      function finde(n) { var t = (n || "").toLowerCase(); return leute.filter(function (k) { return k.nachname && t.indexOf(k.nachname.toLowerCase()) > -1 && t.indexOf((k.vorname || "").toLowerCase()) > -1; })[0]; }
      var zugang = leute.slice().sort(function (a, b) { return ebeneRang(a) - ebeneRang(b); })[0];
      h += box("Führung und Zugang", fu.length ? '<ul class="kt3-fu">' + fu.map(function (f) {
          var k = finde(f.name);
          return "<li><b>" + esc(f.name) + '</b><span class="kt3-leise">' + esc(f.rolle || "") + "</span>" +
            (k ? '<span class="kt3-ok">direkt: ' + lk(k) + "</span>" : '<span class="kt3-luecke">kein direkter Draht' + (zugang ? " – Zugang über " + lk(zugang) : "") + "</span>") + "</li>";
        }).join("") + "</ul>" : "", "Führung noch nicht recherchiert.");
      h += box("Themen der Firma", (org.themen || []).length ? '<ul class="kt3-l">' + org.themen.map(function (t) { return "<li><b>" + esc(t.thema) + "</b>" + (t.beleg ? ' <span class="kt3-leise">– ' + esc(t.beleg.replace(/https?:\/\/\S+/g, "").trim()) + "</span>" : "") + "</li>"; }).join("") + "</ul>" : "", "Noch keine Themen erfasst.");
      h += box("Anlässe", anl.length ? '<ul class="kt3-v">' + anl.map(function (a) {
          return '<li><span class="kt3-d">' + esc(a.datum || "") + "</span>" + (a.quelle_url ? '<a href="' + esc(a.quelle_url) + '" target="_blank" rel="noopener">' + esc(a.titel) + "</a>" : "<span>" + esc(a.titel) + "</span>") + "</li>"; }).join("") + "</ul>" : "", "Keine Anlässe bekannt.");
      h += '<section class="kt3-box kt3-breit" data-klapp><h3>Personen</h3><table class="kt3-tab kt3-tab--eng"><tbody>' + leute.slice().sort(nachNachname).map(function (k, i) {
        return '<tr data-href="#k=' + k.id + '"' + (i >= KURZ ? ' class="kt3-mehr" hidden' : "") + '><td>' + lk(k) + '</td><td class="kt3-pos">' + esc(k.position || "") + "</td><td>" + esc(k.beziehungsstatus || "") + "</td><td>" + zuletzt(k.letzter_kontakt) + "</td></tr>";
      }).join("") + "</tbody></table>" + klappKnopf(leute.length) + "</section>";
      var wer = {}; leute.forEach(function (k) { wer[k.id] = k; });
      wurzel.innerHTML = h + "</div>";
      zeilenKlickbar(); neuTodoVerdrahten(); todoVerdrahten();
    });
  }

  /* ---------- Person (volle Breite) ---------- */
  function person(id) {
    wurzel.innerHTML = '<div class="kb-laedt"><span></span><span></span></div>';
    Promise.all([
      db.from("kontakte").select("*, organisationen(id, name, gruppe, klaeren), kontaktwege(art, wert, kontext, bevorzugt, status), anschriften(typ, strasse, plz, ort, land, status), kontakt_marken(marke), " +
        "kontakt_merkmale(merkmale(kategorie, wert)), kampagnen_teilnehmer(status, zuordnungsgrund, kampagnen(name, zeitraum)), " +
        "aktivitaeten(datum, kanal, richtung, anlass, inhalt, ergebnis, teilnehmer, ort, link)").eq("id", id).single(),
      db.from("aufgaben").select("id, titel, faellig_am").eq("kontakt_id", id).eq("status", "offen").order("angelegt_am"),
      db.from("projekt_beteiligte").select("rolle, projekte(id, name, phase, status)").eq("kontakt_id", id),
      db.from("kontakt_stand").select("kurz, themen, erstellt_am").eq("kontakt_id", id)
    ]).then(function (r) {
      if (r[0].error) { wurzel.innerHTML = '<p class="kb-leer">Fehler: ' + esc(r[0].error.message) + "</p>"; return; }
      var k = r[0].data, voll = [k.vorname, k.nachname].filter(Boolean).join(" ");
      // Termine aus dem Kalender (Daniel, 18.11.2026): auch geplante, Teilnehmer per Name
      db.from("termine").select("start, betreff, teilnehmer, abgesagt").contains("teilnehmer", [voll])
        .gte("start", new Date(Date.now() - 365 * 864e5).toISOString()).lte("start", new Date(Date.now() + 60 * 864e5).toISOString())
        .then(function (t) {
          var termine = (t.data || []).filter(function (x) { return !x.abgesagt && (x.teilnehmer || []).indexOf(voll) >= 0; })
            .map(function (x) { return { datum: x.start, kanal: "Termin", anlass: x.betreff }; });
          wurzel.innerHTML = personHtml(k, r[1].data || [], (r[2].data || []).filter(function (b) { return b.projekte; }), (r[3].data || [])[0], termine);
          neuTodoVerdrahten(); todoVerdrahten();
        });
    });
  }

  function projekteBox(liste) {
    if (!liste.length) return "";
    return '<section class="kt3-box kt3-breit kt3-proj"><h3>Projekte</h3><ul>' + liste.map(function (b) {
      var p = b.projekte || b;
      return '<li><a href="/strategie/projekte.html#p=' + p.id + '"><b>' + esc(p.name) + "</b></a>" + '<span class="kt3-leise">' + esc([b.rolle, p.phase, p.status].filter(Boolean).join(" · ")) + "</span></li>";
    }).join("") + "</ul></section>";
  }
  function personHtml(k, todos, projekte, stand, termine) {
    var o = k.organisationen, h = "";
    kopfSetzen([k.titel, k.vorname, k.nachname].filter(Boolean).join(" "), "#" + zustand.tab);
    var ART = { direkt: "direkter Kontakt", LinkedIn: "nur LinkedIn", "Sales Navigator": "aus Sales Navigator", recherchiert: "recherchiert" };
    h += '<div class="kt-info"><p class="kt-info-sub">' + esc(k.position || "") + (o ? (k.position ? " · " : "") + lf(o) : "") + "</p>" +
      '<p class="kt-info-tags">' + [ART[k.kontaktart], k.ansprache && "per " + k.ansprache, k.prioritaet && "Priorität " + k.prioritaet,
        (k.kontakt_marken || []).map(function (m) { return m.marke; }).join(", ")].filter(Boolean).map(esc).join(" · ") +
      (k.kontaktstopp ? ' · <b class="kt-stopp">Kontaktstopp</b>' : "") + "</p></div>";
    var akt = einmal((k.aktivitaeten || []).concat(termine || []).sort(function (a, b) { return new Date(b.datum) - new Date(a.datum); }));
    var kommt = akt.filter(function (a) { return istTermin(a) && new Date(a.datum) > Date.now(); }).pop();
    var naechst = kommt ? "Termin am " + datum(kommt.datum) + " · " + esc(kommt.anlass || "") : k.naechster_kontakt ? "Termin am " + datum(k.naechster_kontakt) : faellig(k) ? "<b>jetzt wieder dran</b>" :
      k.rhythmus_tage && k.letzter_kontakt ? datum(new Date(new Date(k.letzter_kontakt).getTime() + k.rhythmus_tage * 864e5)) : "–";
    // Zwei Spalten (Daniel, 18.11.2026: „Kontaktdaten kommen so weit unten … was ist eine gute Ansicht?“): links der Steckbrief zum Erreichen,
    // rechts, was gerade läuft – wie in guten CRM-Ansichten
    var stand2 = '<section class="kt3-box"><h3>Stand</h3><p class="kt3-zeile"><span>Letzter Kontakt</span>' + zuletzt(k.letzter_kontakt) + "</p>" +
      '<p class="kt3-zeile"><span>Nächster Kontakt</span>' + naechst + "</p>" + (k.beziehungsstatus ? '<p class="kt3-zeile"><span>Beziehung</span>' + esc(k.beziehungsstatus) + "</p>" : "") + "</section>";
    var klaer = [k.klaeren, o && o.klaeren && "Firma: " + o.klaeren].filter(Boolean);
    var m = {}; (k.kontakt_merkmale || []).forEach(function (x) { if (x.merkmale) (m[x.merkmale.kategorie] = m[x.merkmale.kategorie] || []).push(x.merkmale.wert); });
    var kamp = (k.kampagnen_teilnehmer || []).filter(function (t) { return t.status === "freigegeben" || t.status === "vorgeschlagen"; });
    var links = kontaktdatenBox(k.kontaktwege, k.anschriften, k.linkedin_url) + stand2 + projekteBox(projekte || []).replace("kt3-box kt3-breit", "kt3-box") +
      box("Ansatzpunkte",
        (k.kontaktbriefing ? briefingHtml(k.kontaktbriefing) : "") +
        (m.Bedarf ? '<p class="kt3-zeile"><span>Bedarf</span>' + esc(m.Bedarf.join(", ")) + "</p>" : "") +
        (m.Angebot ? '<p class="kt3-zeile"><span>Passt von uns</span>' + esc(m.Angebot.join(", ")) + "</p>" : "") +
        (kamp.length ? '<p class="kt3-zeile"><span>Kampagnen</span>' + kamp.map(function (t) { return esc(t.kampagnen.name) + (t.kampagnen.zeitraum ? " (" + esc(t.kampagnen.zeitraum) + ")" : ""); }).join(", ") + "</p>" : ""),
        "Noch keine Ansatzpunkte erfasst.") +
      (klaer.length ? '<section class="kt3-box"><h3>Zu klären</h3><p class="kt3-klaer">' + klaer.map(esc).join(" · ") + "</p></section>" : "");
    var rechts = standBox(stand).replace("kt3-box kt3-breit", "kt3-box") +
      box("Nächste Schritte", todos.length ? '<ul class="kt3-todo">' + todos.map(function (a) {
          return '<li data-a="' + a.id + '"><button type="button" class="st-haken" aria-label="Erledigt"></button><span>' + esc(a.titel) + "</span></li>"; }).join("") + "</ul>" : "",
        "Nichts offen.") +
      box("Termine", liste(akt.filter(istTermin)), "Keine Termine erfasst.") +
      box("Kommunikation", liste(akt.filter(function (a) { return !istTermin(a) && !RAUSCHEN.test(a.anlass || ""); })), "Noch nichts erfasst – einfach diktieren, z. B. „Habe heute mit " + esc(k.vorname || name(k)) + " telefoniert …“.");
    h += '<div class="kt-zwei"><div class="kt-steckbrief">' + links + '</div><div class="kt-verlauf">' + rechts + "</div>";
    return h + "</div>";
  }

  // Diskussionsstand (Daniel, 18.11.2026): ein Satz und bis zu drei Themen, täglich vom Stabschef aus Mails, Terminen und Projekten
  function standBox(s) {
    if (!s || !s.kurz) return "";
    var th = (s.themen || []).map(function (x) {
      return '<li><span class="kt3-d">' + (x.datum ? datum(x.datum) : "") + '</span><div><b>' + esc(x.thema) + "</b><p>" + esc(x.stand) + "</p>" +
        (x.offen ? '<p class="kt3-offen">' + esc(x.offen) + "</p>" : "") + "</div></li>";
    }).join("");
    return '<section class="kt3-box kt3-breit kt3-dstand"><h3>Diskussionsstand</h3><p class="kt3-kurz">' + esc(s.kurz) + "</p>" +
      (th ? '<ul class="kt3-v kt3-themen">' + th + "</ul>" : "") + '<p class="kt3-leise kt3-quelle">Stand ' + datum(s.erstellt_am) + " · aus Mails, Terminen und Projekten</p></section>";
  }

  /* ---------- Bausteine ---------- */
  // Abwesenheitsnotizen und Kalenderantworten sind kein Austausch (Daniel, 18.11.2026: „sehr kompakt“)
  var RAUSCHEN = /^(automatische antwort|abwesenheit|out of office|automatic reply|angenommen|abgelehnt|mit vorbehalt|akzeptiert|accepted|declined|tentative)\b/i;
  function istTermin(a) { return a.kanal === "Termin" || a.kanal === "Treffen"; }
  function einmal(akt) { var s = {}; return akt.filter(function (a) { var k = String(a.datum).slice(0, 10) + "|" + (a.anlass || "").toLowerCase(); if (s[k]) return false; s[k] = 1; return true; }); }
  var KURZ = 5;
  function klappKnopf(n) { return n > KURZ ? '<button type="button" class="kt3-klapp" data-klapp-knopf aria-expanded="false">Alle zeigen</button>' : ""; }
  // Auf- und Zuklappen: alles hinter den ersten KURZ Einträgen
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-klapp-knopf]"); if (!b) return;
    var auf = b.getAttribute("aria-expanded") !== "true", box = b.closest(".kt3-box");
    box.querySelectorAll("[data-mehr], .kt3-mehr").forEach(function (x) { x.hidden = !auf; });
    b.setAttribute("aria-expanded", String(auf)); b.textContent = auf ? "Weniger zeigen" : "Alle zeigen";
  });
  // Postanschrift einzeilig: „Straße · PLZ Ort“ (Land nur, wenn nicht Deutschland)
  function anschriftText(a) {
    return [a.strasse, [a.plz, a.ort].filter(Boolean).join(" "), a.land && !/^(de|deutschland|germany)$/i.test(a.land) ? a.land : ""].filter(Boolean).join(" · ");
  }
  function anschriftBrief(a) {
    return [esc(a.strasse || ""), esc([a.plz, a.ort].filter(Boolean).join(" ")), a.land && !/^(de|deutschland|germany)$/i.test(a.land) ? esc(a.land) : ""].filter(Boolean).join("<br>");
  }
  // Kontaktdaten und Anschriften (Daniel, 28.10.2026): alles, was im CRM steht – veraltete Einträge ausgeblendet
  function kontaktdatenBox(wege, anschr, linkedin) {
    var REIHE = ["E-Mail", "Mobil", "Telefon", "Fax", "Web"];
    var w = (wege || []).filter(function (x) { return x.status !== "veraltet" && x.wert; })
      .sort(function (a, b) { return REIHE.indexOf(a.art) - REIHE.indexOf(b.art) || (b.bevorzugt - a.bevorzugt); });
    var an = (anschr || []).filter(function (a) { return a.status !== "veraltet" && (a.strasse || a.ort); })
      .sort(function (a, b) { return (a.typ === "privat") - (b.typ === "privat"); });
    var h = w.map(function (x) {
      var v = x.art === "E-Mail" ? '<a href="mailto:' + esc(x.wert) + '">' + esc(x.wert) + "</a>"
        : x.art === "Web" ? '<a href="' + esc(/^http/.test(x.wert) ? x.wert : "https://" + x.wert) + '" target="_blank" rel="noopener">' + esc(x.wert.replace(/^https?:\/\/(www\.)?/, "")) + "</a>"
        : x.art === "Fax" ? esc(x.wert) : '<a href="tel:' + esc(x.wert.replace(/[^\d+]/g, "")) + '">' + esc(x.wert) + "</a>";
      return '<p class="kt3-zeile"><span>' + esc(x.art) + "</span>" + v + (x.kontext ? ' <span class="kt3-leise">· ' + esc(x.kontext) + "</span>" : "") + "</p>";
    }).join("") + an.map(function (a) {
      return '<p class="kt3-zeile kt-adr"><span>' + (a.typ === "privat" ? "Privat" : "Anschrift") + "</span>" + anschriftBrief(a) + "</p>";
    }).join("") + (linkedin ? '<p class="kt3-zeile"><span>LinkedIn</span><a href="' + esc(linkedin) + '" target="_blank" rel="noopener">Profil öffnen</a></p>' : "");
    return box("Kontaktdaten", h, "Noch keine Kontaktdaten erfasst.");
  }
  function box(titel, inhalt, leer, fuss) {
    return '<section class="kt3-box"><h3>' + titel + "</h3>" + (inhalt || '<p class="kt3-leise">' + leer + "</p>") + (fuss || "") + "</section>";
  }
  function liste(akt, wer) {
    if (!akt.length) return "";
    var jetzt = Date.now();
    return '<ul class="kt3-v">' + akt.slice(0, 40).map(function (a, i) {
      var zuk = new Date(a.datum) > jetzt, person = wer && wer[a.kontakt_id] ? " · " + esc(name(wer[a.kontakt_id])) : "";
      var titel = esc((a.kanal === "E-Mail" ? (a.richtung === "eingehend" ? "← " : "→ ") : "") + (a.anlass || a.kanal));
      return "<li" + (i >= KURZ ? ' hidden data-mehr' : "") + (zuk ? ' class="kt3-zuk"' : "") + '><span class="kt3-d">' + (zuk ? "geplant " + new Date(a.datum).toLocaleDateString("de-DE", { day: "numeric", month: "short" }) : datum(a.datum)) + "</span>" +
        (a.link ? '<a href="' + esc(a.link) + '" target="_blank" rel="noopener">' + titel + "</a>" : "<span>" + titel + "</span>") +
        (person || (a.kanal !== "Termin" && a.kanal !== "E-Mail") ? '<span class="kt3-leise">' + person + (a.kanal !== "Termin" && a.kanal !== "E-Mail" ? " · " + esc(a.kanal) : "") + "</span>" : "") + "</li>";
    }).join("") + "</ul>" + klappKnopf(Math.min(akt.length, 40));
  }
  function zeilenKlickbar() {
    wurzel.querySelectorAll("tr[data-href]").forEach(function (tr) {
      tr.addEventListener("click", function (e) { if (!e.target.closest("a")) location.hash = tr.getAttribute("data-href"); });
    });
  }
  function neuTodoVerdrahten() {
  }

  /* ---------- To-dos ---------- */
  function todoHtml() {
    if (!aufgaben.length) return '<p class="kb-leer">Keine offenen To-dos.</p>';
    return '<ul class="kt3-todo kt3-todo--gross">' + aufgaben.map(function (a) {
      var bezug = a.kontakte ? '<a href="#k=' + a.kontakte.id + '">' + esc(name(a.kontakte)) + "</a>" : a.organisationen ? '<a href="#f=' + a.organisationen.id + '">' + esc(a.organisationen.name) + "</a>" : "";
      return '<li data-a="' + a.id + '"><button type="button" class="st-haken" aria-label="Erledigt"></button><div><b>' + esc(a.titel) + "</b>" + (bezug ? '<span class="kt3-leise kt3-block">' + bezug + "</span>" : "") + "</div></li>";
    }).join("") + "</ul>";
  }
  function todoVerdrahten() {
    wurzel.querySelectorAll("[data-a] .st-haken").forEach(function (b) {
      b.onclick = function () {
        var li = b.closest("li"), id = +li.getAttribute("data-a"); li.classList.add("st-weg");
        db.from("aufgaben").update({ status: "erledigt", erledigt_am: new Date().toISOString() }).eq("id", id).then(function (r) {
          if (r.error) { li.classList.remove("st-weg"); alert("Nicht gespeichert: " + r.error.message); return; }
          aufgaben = aufgaben.filter(function (x) { return x.id !== id; }); setTimeout(function () { li.remove(); }, 400);
        });
      };
    });
  }

  /* ---------- Marken: alle Kontakte nach Firma, ein Klick setzt/entfernt ---------- */
  var MARKEN = ["empiria", "sofortsichtbar", "Müller&Ströbel.", "außerhalb Versicherung"];
  function markenHtml() {
    var q = zustand.suche.toLowerCase(), zuletztF = null;
    var l = alle.filter(function (k) { return treffer(k, q); }).sort(function (a, b) {
      return (firma(a) || "~").localeCompare(firma(b) || "~", "de") || (a.nachname || "").localeCompare(b.nachname || "", "de"); });
    var h = '<table class="kt-marken"><thead><tr><th>Kontakt</th>' + MARKEN.map(function (m) { return "<th>" + esc(m) + "</th>"; }).join("") + "</tr></thead><tbody>";
    l.forEach(function (k) {
      var f = firma(k) || "ohne Firma";
      if (f !== zuletztF) { h += '<tr class="kt-marken-firma"><td colspan="5">' + esc(f) + "</td></tr>"; zuletztF = f; }
      var hat = (k.kontakt_marken || []).map(function (m) { return m.marke; });
      h += "<tr><td>" + esc(nv(k)) + "</td>" + MARKEN.map(function (m) {
        return '<td><input type="checkbox" aria-label="' + esc(m) + '" data-k="' + k.id + '" data-m="' + esc(m) + '"' + (hat.indexOf(m) > -1 ? " checked" : "") + "></td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  function markenVerdrahten() {
    wurzel.querySelectorAll("[data-m]").forEach(function (c) {
      c.onchange = function () {
        var kid = +c.getAttribute("data-k"), m = c.getAttribute("data-m"), k = alle.filter(function (x) { return x.id === kid; })[0];
        c.disabled = true;
        (c.checked ? db.from("kontakt_marken").upsert({ kontakt_id: kid, marke: m, bestaetigt: true })
                   : db.from("kontakt_marken").delete().eq("kontakt_id", kid).eq("marke", m)).then(function (res) {
          c.disabled = false;
          if (res.error) { c.checked = !c.checked; alert("Nicht gespeichert: " + res.error.message); return; }
          k.kontakt_marken = (k.kontakt_marken || []).filter(function (x) { return x.marke !== m; });
          if (c.checked) k.kontakt_marken.push({ marke: m, bestaetigt: true });
        });
      };
    });
  }

  /* ---------- Vorschläge aus der Suche ---------- */
  var FELD = { linkedin_url: "LinkedIn", position: "Position", firma: "Firma", email: "E-Mail", telefon: "Telefon" };
  function vorschlaegeHtml() {
    if (!vorschlaege.length) return '<p class="kb-leer">Keine offenen Vorschläge.</p>';
    var sicher = vorschlaege.some(function (v) { return v.sicherheit === "hoch"; }), nachK = {};
    vorschlaege.forEach(function (v) { (nachK[v.kontakt_id] = nachK[v.kontakt_id] || []).push(v); });
    return '<div class="kt-vs-kopf"><p>Aus der Suche – bitte kurz prüfen: stimmen Person und Firma?</p>' +
      (sicher ? '<button type="button" class="kb-knopf" data-alle-sicher>Alle sicheren übernehmen</button>' : "") + "</div>" +
      '<ul class="kt-vs">' + Object.keys(nachK).map(function (kid) {
        var k = alle.filter(function (x) { return x.id === +kid; })[0] || {};
        return '<li><p class="kt-vs-name"><b>' + esc(name(k)) + "</b> · " + esc(firma(k) || "ohne Firma") + "</p>" + nachK[kid].map(function (v) {
          var wert = v.feld === "linkedin_url" ? '<a href="' + esc(v.wert) + '" target="_blank" rel="noopener">Profil öffnen ↗</a>' : esc(v.wert);
          return '<div class="kt-vs-zeile" data-v="' + v.id + '"><span class="kt-vs-feld">' + FELD[v.feld] + '</span><span class="kt-vs-wert">' + wert +
            (v.sicherheit === "mittel" ? " <small>unsicher</small>" : "") + (v.beleg ? '<small class="kt-vs-beleg">' + esc(v.beleg) + "</small>" : "") + "</span>" +
            '<span class="kt-vs-knoepfe"><button type="button" data-ja>Übernehmen</button><button type="button" data-nein>Verwerfen</button></span></div>';
        }).join("") + "</li>";
      }).join("") + "</ul>";
  }
  function entscheiden(id, ja) {
    return db.rpc("vorschlag_entscheiden", { p_id: id, p_annehmen: ja }).then(function (r) {
      if (r.error) { alert("Nicht gespeichert: " + r.error.message); return; }
      vorschlaege = vorschlaege.filter(function (v) { return v.id !== id; });
    });
  }
  function vorschlaegeVerdrahten() {
    wurzel.querySelectorAll("[data-v]").forEach(function (z) {
      var id = +z.getAttribute("data-v");
      z.querySelector("[data-ja]").onclick = function () { z.classList.add("laedt"); entscheiden(id, true).then(laden); };
      z.querySelector("[data-nein]").onclick = function () { z.classList.add("laedt"); entscheiden(id, false).then(uebersicht); };
    });
    var b = wurzel.querySelector("[data-alle-sicher]");
    if (b) b.onclick = function () {
      b.disabled = true; b.textContent = "Wird übernommen …";
      vorschlaege.filter(function (v) { return v.sicherheit === "hoch"; }).reduce(function (p, v) { return p.then(function () { return entscheiden(v.id, true); }); }, Promise.resolve()).then(laden);
    };
  }

  /* ---------- Start ---------- */
  db.auth.getSession().then(function (r) {
    var s = r.data && r.data.session;
    if (!s) return anmeldenZeigen();
    if (kopfKonto) {
      kopfKonto.innerHTML = "<span>Angemeldet als " + esc(s.user.email) + '</span><button type="button">Abmelden</button>';
      kopfKonto.querySelector("button").onclick = function () { db.auth.signOut().then(function () { location.reload(); }); };
    }
    laden();
  });
  db.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_IN" && wurzel.querySelector("[data-login]")) location.replace(location.pathname); });
})();
