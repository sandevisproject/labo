(function () {
  const C = window.GP_CONFIG;
  const $ = (s) => document.querySelector(s);
  const JOURS = ["DIM.", "LUN.", "MAR.", "MER.", "JEU.", "VEN.", "SAM."];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const state = { step: 1, concert: null, photo: null, signature: null, appreciation: pick(C.appreciations) };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem("gp:" + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem("gp:" + k, JSON.stringify(v)); } catch (e) {} }
  };

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const estPasse = (c) => new Date(c.date + "T00:00:00") <= today;
  const photoUrl = (c, f) => `assets/photos/${c.id}/${f}`;
  const villeJolie = (v) => v.charAt(0) + v.slice(1).toLowerCase();

  function toast(msg) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }
  function loadImg(src) {
    return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  }
  document.querySelectorAll(".photographe").forEach((e) => (e.textContent = C.photographe));

  /* ======== navigation entre les étapes ======== */
  const onEnter = {};
  function go(n) {
    state.step = n;
    document.querySelectorAll(".screen").forEach((s) => (s.hidden = Number(s.dataset.step) !== n));
    document.querySelectorAll("#progress li").forEach((li, i) => {
      li.className = i + 1 < n ? "fait" : i + 1 === n ? "ici" : "";
    });
    $("#back").hidden = n === 1;
    window.scrollTo(0, 0);
    if (onEnter[n]) onEnter[n]();
  }
  // depuis l'accueil, si la date est déjà connue (QR code ?concert=…), on saute le choix
  document.querySelectorAll("[data-next]").forEach((b) => b.addEventListener("click", () =>
    go(state.step === 1 && state.concert ? 3 : state.step + 1)));
  $("#back").addEventListener("click", () => go(Math.max(1, state.step - 1)));

  /* ======== 2. choix de la date ======== */
  function renderConcerts() {
    const ol = $("#concerts");
    ol.innerHTML = "";
    C.concerts.forEach((c) => {
      const d = new Date(c.date + "T00:00:00");
      const passe = estPasse(c);
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cours" + (passe ? "" : " futur");
      b.innerHTML = `<span class="scotch"></span>
        <span class="jour">${JOURS[d.getDay()]} ${d.toLocaleDateString("fr-FR")}</span>
        <span class="ville">${c.ville}</span>
        <span class="salle">${c.salle}</span>
        <span class="etat">${passe ? "Présent·e ! →" : "Pas encore eu cours"}</span>`;
      if (passe) b.addEventListener("click", () => choisir(c));
      else b.disabled = true;
      li.appendChild(b);
      ol.appendChild(li);
    });
  }
  function choisir(c) {
    state.concert = c;
    state.photo = null;
    store.set("concert", c.id);
    go(3);
  }

  /* ======== 3. bulletin de la mauvaise élève ======== */
  onEnter[3] = () => {
    const c = state.concert;
    $("#bulletin-classe").textContent = `CLASSE DE ${c.ville} · ${c.salle}`;
    const lignes = [...C.bulletin].sort(() => Math.random() - .5).slice(0, 4);
    $("#bulletin-lignes").innerHTML = lignes.map(([m, n, a], i) =>
      `<tr style="animation-delay:${0.3 + i * 0.45}s"><td>${m}</td><td class="note">${n}/20</td><td class="appr">${a}</td></tr>`).join("");
    const t = $("#tampon"), mais = $("#mais"), btn = $("#prendre");
    [t, mais, btn].forEach((e) => e.classList.remove("clac", "vu"));
    const d = 0.3 + lignes.length * 0.45;
    setTimeout(() => t.classList.add("clac"), (d + 0.9) * 1000);
    setTimeout(() => mais.classList.add("vu"), (d + 1.7) * 1000);
    setTimeout(() => btn.classList.add("vu"), (d + 2.3) * 1000);
  };

  /* ======== 4. remplir le diplôme ======== */
  const nomInput = $("#nom");
  nomInput.value = store.get("nom") || "";

  let assets = null;
  async function getAssets() {
    if (!assets) {
      const [face, sceau, signature] = await Promise.all(["assets/gp-face.png", "assets/sceau.png", "assets/signature.png"].map(loadImg));
      assets = { face, sceau, signature };
    }
    return assets;
  }
  function data() {
    return {
      concert: state.concert,
      nom: nomInput.value.trim(),
      serie: C.serie,
      mention: C.mention,
      appreciation: state.appreciation,
      accord: document.querySelector("input[name=accord]:checked").value,
      signature: state.signature,
      photo: state.photo ? state.photo.img : null
    };
  }
  let pending = null;
  function apercu() {
    clearTimeout(pending);
    pending = setTimeout(async () => GPDiplome.draw($("#apercu"), data(), await getAssets(), 1.5), 80);
  }
  onEnter[4] = apercu;
  nomInput.addEventListener("input", apercu);
  document.querySelectorAll("input[name=accord]").forEach((r) => r.addEventListener("change", apercu));

  // signature au doigt
  const pad = $("#pad"), pctx = pad.getContext("2d");
  pctx.lineCap = "round"; pctx.lineJoin = "round"; pctx.strokeStyle = "#1f2a6e"; pctx.lineWidth = 4;
  let dessine = false, signe = false, last = null;
  const pos = (e) => {
    const r = pad.getBoundingClientRect();
    return [(e.clientX - r.left) * (pad.width / r.width), (e.clientY - r.top) * (pad.height / r.height)];
  };
  pad.addEventListener("pointerdown", (e) => { dessine = true; last = pos(e); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener("pointermove", (e) => {
    if (!dessine) return;
    const p = pos(e);
    pctx.beginPath(); pctx.moveTo(...last); pctx.lineTo(...p); pctx.stroke();
    last = p; signe = true;
  });
  ["pointerup", "pointercancel"].forEach((ev) => pad.addEventListener(ev, () => {
    if (!dessine) return;
    dessine = false;
    state.signature = signatureCanvas();
    apercu();
  }));
  $("#pad-clear").addEventListener("click", () => {
    pctx.clearRect(0, 0, pad.width, pad.height); signe = false; state.signature = null; apercu();
  });
  function signatureCanvas() {
    if (!signe) return null;
    const { width: w, height: h } = pad;
    const px = pctx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 <= x0) return null;
    const c = document.createElement("canvas");
    c.width = x1 - x0 + 8; c.height = y1 - y0 + 8;
    c.getContext("2d").drawImage(pad, x0 - 4, y0 - 4, c.width, c.height, 0, 0, c.width, c.height);
    return c;
  }

  $("#form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!nomInput.value.trim()) { nomInput.focus(); return toast("Ton nom ! Même un faux."); }
    if (!state.signature) toast("Pas de signature ? Tant pis, rebelle.");
    store.set("nom", nomInput.value.trim());
    go(5);
  });

  /* ======== 5. récupérer diplôme + photo ======== */
  async function final() { await GPDiplome.draw($("#diplome"), data(), await getAssets(), 2); }

  onEnter[5] = () => {
    final();
    renderGalerie();
  };

  function renderGalerie() {
    const c = state.concert, g = $("#galerie");
    g.innerHTML = "";
    if (!c.photos.length) {
      g.innerHTML = `<div class="chambre-noire"><div class="big-emoji">🎞️</div>
        <p>${C.photographe} est encore dans la chambre noire en train de développer les photos de ${villeJolie(c.ville)}.<br>Reviens après la récré (même lien) !</p></div>`;
      return;
    }
    c.photos.forEach((f, i) => {
      const fig = document.createElement("figure");
      fig.className = "polaroid" + (state.photo && state.photo.f === f ? " agrafee" : "");
      fig.innerHTML = `<img loading="lazy" src="${photoUrl(c, f)}" alt="Photo du concert à ${villeJolie(c.ville)}, n°${i + 1}">
        <figcaption>${c.salle.toLowerCase()} · n°${i + 1}</figcaption>
        <div class="boutons">
          <a class="btn btn-red small" href="${photoUrl(c, f)}" download="garcon-printemps-${c.id}-${i + 1}.${f.split(".").pop()}">Télécharger la photo</a>
          <button class="btn btn-chalk small" type="button">📎 ${state.photo && state.photo.f === f ? "Décrocher du diplôme" : "Agrafer sur le diplôme"}</button>
        </div>`;
      fig.querySelector("button").addEventListener("click", async () => {
        if (state.photo && state.photo.f === f) { state.photo = null; toast("Photo décrochée."); }
        else { state.photo = { f, img: await loadImg(photoUrl(c, f)) }; toast("📎 Clac ! Photo agrafée sur ton diplôme."); }
        await final();
        renderGalerie();
      });
      g.appendChild(fig);
    });
  }

  function nomFichier() {
    const n = nomInput.value.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    return `diplome-garcon-printemps-${state.concert.ville.toLowerCase()}-${n}.png`;
  }
  const blob = () => new Promise((r) => $("#diplome").toBlob(r, "image/png"));

  $("#dl").addEventListener("click", async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await blob()); a.download = nomFichier();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Diplôme téléchargé. Encadre-le.");
  });

  if (navigator.canShare) $("#share").hidden = false;
  $("#share").addEventListener("click", async () => {
    const file = new File([await blob()], nomFichier(), { type: "image/png" });
    const payload = { files: [file], title: "Mon diplôme de mocheté", text: "J'ai eu mon diplôme au Dark School Musical Tour de Garçon Printemps 🎓" };
    if (navigator.canShare(payload)) { try { await navigator.share(payload); } catch (e) {} }
    else toast("Partage impossible ici. Télécharge-le !");
  });

  $("#recommencer").addEventListener("click", () => { state.appreciation = pick(C.appreciations); go(2); });

  /* ======== démarrage ======== */
  renderConcerts();
  // Lien direct depuis un QR code : ?concert=<id> saute le choix de la date
  const voulu = C.concerts.find((c) => c.id === new URLSearchParams(location.search).get("concert"));
  if (voulu && estPasse(voulu)) state.concert = voulu;
  go(1);
})();
