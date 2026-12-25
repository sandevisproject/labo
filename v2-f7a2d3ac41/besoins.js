// La suite du récit, à l'entrée de la salle graphisme : les autres besoins autour d'un son, puis la galerie s'ouvre.
// Les phrases sont dans index.html (section « graphisme »). Racontée une seule fois par visite ; un clic, la molette ou un glissé passe à la suite.
import { creerObjets } from './objets.js?v=1225a';
export function creerBesoins({ THREE, esc, mobile }) {
  const G = document.querySelector('#graphisme'), temps = [...G.querySelectorAll('.temps')], liste = [...G.querySelectorAll('.besoins li')], debut = G.querySelector('.mais');
  let n = -1, minuteurs = [], finir = null, deja = false, objets = null;
  const prets = fetch('objets.json').then(r => r.json()).then(modeles => { if (!deja || n === 0) objets = creerObjets({ THREE, modeles, mobile, toile: G.querySelector('#toileObjets'), piste: G.querySelector('.piste'), noms: liste }); }).catch(e => console.warn('objets indisponibles', e));
  G.querySelectorAll('[data-mots]').forEach(h => { let i = 0; h.innerHTML = h.textContent.trim().split(/\s+/).map(m => `<span class="mot" style="--i:${i++}">${esc(m)}</span>`).join(' '); });
  const vider = () => { minuteurs.forEach(clearTimeout); minuteurs = []; }, plus = (f, d) => minuteurs.push(setTimeout(f, d));
  function montrer(i) {
    vider(); n = i; temps.forEach((e, j) => e.classList.toggle('la', j === i)); if (i !== 0) { liste.forEach(l => l.classList.remove('dit')); if (objets) { const o = objets; objets = null; setTimeout(() => o.jeter(), 450); } }
    if (i === 0) plus(() => {
      const dire = j => { liste[j].classList.add('dit'); };
      const lancer = () => { if (n !== 0) return; if (objets) objets.tourner(dire, suivant); else { liste.forEach((l, j) => { l.style.cssText = `opacity:1;left:0;top:${j * 1.3 + 7}em`; plus(() => dire(j), j * 700); }); plus(suivant, 7000); } };
      Promise.race([prets, new Promise(o => setTimeout(o, 2500))]).then(lancer);
    }, 1700); else if (i > 0) plus(suivant, 2300);
  }
  function suivant() { if (n < temps.length - 1) montrer(n + 1); else arreter(true); }
  function arreter(ouvrir = false) { if (n < 0) return; montrer(-1); G.classList.remove('raconte'); const f = finir; finir = null; f && f(ouvrir); }
  return {
    get actif() { return n >= 0; }, arreter,
    pas(d) { if (n < 0 || d < 0) return false; suivant(); return true; },
    // vrai quand la galerie peut s'ouvrir, faux si l'on est reparti
    raconter(vientDuSon) {
      if (deja) return new Promise(o => setTimeout(() => o(true), 900)); deja = true;
      debut.textContent = vientDuSon ? 'Mais sortir' : 'Sortir'; G.classList.add('raconte'); return new Promise(o => { finir = o; montrer(0); });
    }
  };
}
