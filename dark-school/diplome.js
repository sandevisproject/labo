/* ==========================================================
   Rendu du DIPLÔME DE MOCHETÉ sur un <canvas>.
   Espace de dessin : 1200 x 850, multiplié par SCALE pour l'export.
   ========================================================== */
(function () {
  const W = 1200, H = 850;
  const GOLD = "rgba(196,154,62,";
  const INK = "#1d1a14";
  const NAVY = "#1f2a6e";
  const MOIS = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];

  function dateLongue(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return `${d} ${MOIS[m - 1]} ${y}`;
  }

  function numero(concert, nom) {
    const [y, m, d] = concert.date.split("-");
    let h = 7;
    for (const c of nom) h = (h * 31 + c.charCodeAt(0)) % 9973;
    return `${d}${m}${y.slice(2)}${concert.dept}-${String(h).padStart(4, "0")}`;
  }

  /* --- utilitaires ----------------------------------------- */
  function fit(ctx, text, font, size, maxW) {
    let s = size;
    ctx.font = font.replace("{s}", s);
    while (ctx.measureText(text).width > maxW && s > 8) {
      s -= 0.5;
      ctx.font = font.replace("{s}", s);
    }
    return s;
  }

  function rand(seed) {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  }

  /* --- fond : papier + guilloches ---------------------------- */
  function fond(ctx) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 800);
    g.addColorStop(0, "#fcf6e4");
    g.addColorStop(1, "#f3e8c8");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // grandes rosaces concentriques ondulées
    function rosace(cx, cy, r0, r1, n, ondes, amp, alpha) {
      ctx.strokeStyle = GOLD + alpha + ")";
      ctx.lineWidth = 0.6;
      for (let k = 0; k < n; k++) {
        const R = r0 + ((r1 - r0) * k) / n;
        ctx.beginPath();
        for (let t = 0; t <= 361; t++) {
          const a = (t * Math.PI) / 180;
          const rr = R + amp * Math.sin(ondes * a + k * 0.35);
          const x = cx + rr * Math.cos(a), y = cy + rr * Math.sin(a);
          t ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
    rosace(W / 2, H / 2 + 20, 30, 520, 70, 12, 5, 0.16);
    rosace(130, 130, 10, 160, 22, 9, 6, 0.2);
    rosace(W - 130, 130, 10, 160, 22, 9, 6, 0.2);
    rosace(130, H - 130, 10, 160, 22, 9, 6, 0.2);
    rosace(W - 130, H - 130, 10, 160, 22, 9, 6, 0.2);

    // spirographes dans les coins
    function spiro(cx, cy, R, r, d, alpha) {
      ctx.strokeStyle = GOLD + alpha + ")";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 2 * 7; t += 0.02) {
        const x = cx + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
        const y = cy + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
        t ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    spiro(95, 95, 70, 21, 40, 0.35);
    spiro(W - 95, 95, 70, 21, 40, 0.35);
    spiro(95, H - 95, 70, 21, 40, 0.35);
    spiro(W - 95, H - 95, 70, 21, 40, 0.35);

    // lettres en filigrane
    ctx.fillStyle = GOLD + "0.32)";
    ctx.font = '400 17px "Archivo", sans-serif';
    ctx.textAlign = "center";
    const mots = ["G A R Ç O N", "P R I N T E M P S"];
    for (let row = 0; row < 7; row++) {
      const mot = mots[row % 2].split(" ");
      const y = 75 + row * 118;
      const x0 = 230 + (row % 2) * 40, x1 = 1000 - (row % 2) * 40;
      mot.forEach((l, i) => {
        ctx.fillText(l, x0 + ((x1 - x0) * i) / (mot.length - 1), y);
      });
    }
  }

  /* --- cadre ---------------------------------------------- */
  function cadre(ctx) {
    ctx.strokeStyle = GOLD + "0.95)";
    ctx.lineWidth = 2.2;
    ctx.strokeRect(22, 22, W - 44, H - 44);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(30, 30, W - 60, H - 60);
    ctx.strokeRect(44, 44, W - 88, H - 88);
    // frise de petits losanges entre les deux cadres
    ctx.fillStyle = GOLD + "0.7)";
    const frise = (x0, y0, x1, y1) => {
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(len / 9);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
        ctx.fillRect(-1.6, -1.6, 3.2, 3.2); ctx.restore();
      }
    };
    frise(37, 37, W - 37, 37); frise(37, H - 37, W - 37, H - 37);
    frise(37, 37, 37, H - 37); frise(W - 37, 37, W - 37, H - 37);
    // rosettes d'angle
    [[37, 37], [W - 37, 37], [37, H - 37], [W - 37, H - 37]].forEach(([x, y]) => {
      ctx.fillStyle = "#f7eed3";
      ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill();
      ctx.strokeStyle = GOLD + "0.95)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(x + 6 * Math.cos(a), y + 6 * Math.sin(a));
        ctx.lineTo(x + 11 * Math.cos(a), y + 11 * Math.sin(a)); ctx.stroke();
      }
    });
  }

  /* --- couronne de laurier ----------------------------------- */
  function laurier(ctx) {
    const cx = W / 2, cy = 420, R = 205;
    ctx.save();
    ctx.globalAlpha = 0.4;
    for (const side of [-1, 1]) {
      const a0 = Math.PI / 2 + side * 0.32, a1 = Math.PI / 2 + side * 2.55;
      const steps = 15;
      // tige
      ctx.strokeStyle = "#c79a3e"; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R, Math.min(a0, a1), Math.max(a0, a1));
      ctx.stroke();
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const a = a0 + (a1 - a0) * t;
        const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
        const taille = 30 - t * 12;
        const tangente = a + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
        for (const dir of [-1, 1]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(tangente + dir * 0.6 * side);
          const grad = ctx.createLinearGradient(0, 0, taille, 0);
          grad.addColorStop(0, "#b8892f"); grad.addColorStop(1, "#e2bd68");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(taille * 0.55 * -side * -1, 0, taille * 0.6, taille * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      // ruban en bas
    }
    ctx.fillStyle = "#c79a3e";
    ctx.beginPath(); ctx.arc(cx, cy + R + 2, 8, 0, 7); ctx.fill();
    ctx.restore();

    // logo "Garçon Printemps" en filigrane au centre
    ctx.save();
    ctx.translate(cx, cy + 20);
    ctx.rotate(-0.12);
    ctx.textAlign = "center";
    ctx.font = '400 62px "Bagel Fat One", sans-serif';
    ctx.fillStyle = "rgba(208,168,84,0.2)";
    ctx.strokeStyle = "rgba(208,168,84,0.3)";
    ctx.lineWidth = 2;
    ctx.fillText("Garçon", 0, -18);
    ctx.strokeText("Garçon", 0, -18);
    ctx.fillText("Printemps", 0, 46);
    ctx.strokeText("Printemps", 0, 46);
    ctx.restore();
  }

  /* --- textes officiels -------------------------------------- */
  function textes(ctx, d) {
    const { concert, nom, accord, mention, serie } = d;
    const date = dateLongue(concert.date);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.font = '400 15px "Tinos", serif';
    ctx.fillText("MINISTÈRE DU PRINTEMPS,", 600, 112);
    ctx.fillText("ACADÉMIE GARÇON PRINTEMPS", 600, 135);
    ctx.font = '400 58px "Tinos", serif';
    ctx.fillText("DIPLÔME", 600, 210);
    ctx.fillText("DE MOCHETÉ", 600, 272);

    ctx.textAlign = "left";
    const corps = '400 {s}px "Tinos", serif';
    ctx.font = corps.replace("{s}", 15);
    ctx.fillText(`Vu le procès-verbal du concert établi le  ${date}  par le président du jury,`, 272, 322);
    ctx.fillText("Le diplôme Garçon Printemps", 182, 356);
    const ligneSerie = `en  Série ${serie} AVEC LA MENTION ${mention}`;
    fit(ctx, ligneSerie, corps, 15, 600);
    ctx.fillText(ligneSerie, 182, 388);

    // "est conféré à ......  NOM"
    ctx.font = 'italic 400 15px "Tinos", serif';
    ctx.fillText("est conféré à", 182, 422);
    ctx.save();
    ctx.fillStyle = "#5c5440";
    ctx.font = '400 10px "Tinos", serif';
    let dots = "";
    while (ctx.measureText(dots).width < 470) dots += ".";
    ctx.fillText(dots, 272, 422);
    ctx.restore();
    const nomMaj = nom.toUpperCase();
    fit(ctx, nomMaj, '700 {s}px "Tinos", serif', 26, 460);
    ctx.fillStyle = INK;
    ctx.fillText(nomMaj, 282, 417);

    ctx.font = 'italic 400 15px "Tinos", serif';
    const present = accord === "f" ? "présente" : accord === "m" ? "présent" : "présent(e)";
    ctx.fillText(`${present} le`, 182, 456);
    const debut = ctx.measureText(`${present} le`).width;
    ctx.font = '400 15px "Tinos", serif';
    const lieu = `  ${date} ,  à  ${concert.ville} (${concert.dept}), ${concert.salle}`;
    fit(ctx, lieu, '400 {s}px "Tinos", serif', 15, 560 - debut);
    ctx.fillText(lieu, 182 + debut, 456);

    ctx.font = 'italic 400 15px "Tinos", serif';
    ctx.fillText("pour en jouir avec les droits et prérogatives qui y sont attachés.", 380, 488);

    // bloc droit : Fait à...
    ctx.font = '400 15px "Tinos", serif';
    ctx.fillText(`Fait à  ${concert.ville} ,  le  ${date}`, 760, 535);
    ctx.font = '400 12.5px "Tinos", serif';
    ctx.fillText("Pour le ministre du Printemps :", 760, 558);
    ctx.font = 'italic 700 12.5px "Tinos", serif';
    ctx.fillText("Le recteur de l'académie Garçon Printemps", 760, 578);
    ctx.font = '400 14px "Tinos", serif';
    ctx.fillText(`Signé :  GARÇON PRINTEMPS  N°  ${numero(concert, nom)}`, 760, 700);

    ctx.textAlign = "center";
    ctx.font = '400 12px "Tinos", serif';
    ctx.fillText("Signature du titulaire :", 627, 668);

    // pied de page
    ctx.fillStyle = GOLD + "0.95)";
    ctx.font = '400 13px "Archivo", sans-serif';
    ctx.fillText("G A R Ç O N    P R I N T E M P S   ·   D A R K    S C H O O L    M U S I C A L    T O U R    2 0 2 6 – 2 0 2 7", 600, 805);
  }

  /* --- images : visage, sceau, signatures --------------------- */
  function images(ctx, d, img) {
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(img.face, 812, 98, 280, 327);
    ctx.drawImage(img.face, 812, 98, 280, 327); // 2e passe : gravure plus dense
    ctx.restore();
    ctx.drawImage(img.sceau, 572, 522, 111, 118);
    ctx.drawImage(img.signature, 755, 590, 290, 70);

    if (d.signature) {
      const s = d.signature;
      const maxW = 200, maxH = 62;
      const k = Math.min(maxW / s.width, maxH / s.height);
      ctx.drawImage(s, 627 - (s.width * k) / 2, 678, s.width * k, s.height * k);
    }
  }

  /* --- bloc bas gauche : tampon / photo agrafée -------------- */
  function tampon(ctx, x, y, rot, texte, sous) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "#d8342a";
    ctx.fillStyle = "#d8342a";
    ctx.lineWidth = 4;
    ctx.font = '900 30px "Archivo", sans-serif';
    ctx.textAlign = "center";
    let w = ctx.measureText(texte).width + 34;
    if (sous) {
      ctx.font = '700 13px "Archivo", sans-serif';
      w = Math.max(w, ctx.measureText(sous).width + 34);
      ctx.font = '900 30px "Archivo", sans-serif';
    }
    ctx.strokeRect(-w / 2, -32, w, sous ? 74 : 52);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-w / 2 + 5, -27, w - 10, sous ? 64 : 42);
    ctx.fillText(texte, 0, 2);
    if (sous) {
      ctx.font = '700 13px "Archivo", sans-serif';
      ctx.fillText(sous, 0, 28);
    }
    // usure du tampon
    ctx.globalCompositeOperation = "destination-out";
    const r = rand(42);
    for (let i = 0; i < 140; i++) {
      ctx.globalAlpha = r() * 0.8;
      ctx.beginPath();
      ctx.arc(-w / 2 + r() * w, -32 + r() * 74, r() * 2.2, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  function blocBas(ctx, d) {
    const notes = d.appreciation;
    if (d.photo) {
      // polaroid agrafé
      const p = d.photo;
      ctx.save();
      ctx.translate(205, 612);
      ctx.rotate(-0.06);
      ctx.shadowColor = "rgba(60,40,10,0.35)";
      ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#fff";
      ctx.fillRect(-92, -108, 184, 212);
      ctx.shadowColor = "transparent";
      const cw = 166, ch = 166;
      const k = Math.max(cw / p.width, ch / p.height);
      const sw = cw / k, sh = ch / k;
      ctx.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, -83, -99, cw, ch);
      ctx.fillStyle = NAVY;
      ctx.font = '400 17px "Caveat", cursive';
      ctx.textAlign = "center";
      ctx.fillText(`photo de classe · ${d.concert.ville.toLowerCase()}`, 0, 92);
      ctx.restore();
      // trombone
      ctx.save();
      ctx.translate(160, 498); ctx.rotate(0.25);
      ctx.strokeStyle = "#8a8f96"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 50); ctx.lineTo(0, 6); ctx.arc(9, 6, 9, Math.PI, 0); ctx.lineTo(18, 58);
      ctx.arc(9, 58, 9, 0, Math.PI); ctx.lineTo(0, 16);
      ctx.stroke();
      ctx.restore();
      tampon(ctx, 400, 690, -0.18, "ADMIS·E", null);
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      ctx.font = '700 19px "Tinos", serif';
      ctx.fillText("Année validée !", 330, 560);
      ctx.fillStyle = NAVY;
      ctx.font = '400 19px "Caveat", cursive';
      wrap(ctx, `(${notes})`, 330, 586, 200, 20);
    } else {
      tampon(ctx, 210, 610, -0.12, "ANNÉE VALIDÉE", `DARK SCHOOL MUSICAL TOUR · ${d.concert.ville}`);
      ctx.fillStyle = INK;
      ctx.textAlign = "left";
      ctx.font = '700 19px "Tinos", serif';
      ctx.fillText("Appréciation", 100, 690);
      ctx.fillText("du jury :", 100, 712);
      ctx.fillStyle = NAVY;
      ctx.font = '400 21px "Caveat", cursive';
      wrap(ctx, notes, 215, 692, 300, 22);
    }
  }

  function wrap(ctx, text, x, y, maxW, lh) {
    const mots = text.split(" ");
    let ligne = "";
    for (const m of mots) {
      const test = ligne ? ligne + " " + m : m;
      if (ctx.measureText(test).width > maxW && ligne) {
        ctx.fillText(ligne, x, y); y += lh; ligne = m;
      } else ligne = test;
    }
    ctx.fillText(ligne, x, y);
  }

  /* --- API ---------------------------------------------------- */
  window.GPDiplome = {
    W, H, numero, dateLongue,
    async draw(canvas, data, img, scale = 2) {
      await Promise.all([
        '400 15px "Tinos"', 'italic 400 15px "Tinos"', '700 15px "Tinos"', 'italic 700 15px "Tinos"',
        '400 20px "Caveat"', '400 40px "Bagel Fat One"', '400 15px "Archivo"', '900 15px "Archivo"', '700 15px "Archivo"'
      ].map(f => document.fonts.load(f, "AÉÇé")));
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext("2d");
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      fond(ctx);
      laurier(ctx);
      cadre(ctx);
      images(ctx, data, img);
      textes(ctx, data);
      blocBas(ctx, data);
    }
  };
})();
