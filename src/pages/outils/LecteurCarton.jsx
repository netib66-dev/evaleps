import { useEffect, useRef, useState } from 'react';
import Icone from '../../composants/Icone.jsx';
import { chargerLecteurQr, chercherCarton, enGris, lireFiche } from '../../../lib/cartonOrientation.js';

const PAUSE = 150; // ms entre deux images : laisse l'écran réagir aux touchers

/**
 * Caméra qui lit en continu les fiches d'équipe. Appelle `lu(fiche)` à chaque image où une fiche est reconnue :
 * { equipe, nb, empreinte, noircis, trous } (trous seulement si `avecTrous`) ou { …, probleme: 'cadrage' | 'loin' }. `photo` est vrai pour une photo choisie.
 * Les images restent en mémoire le temps de la lecture : rien n'est enregistré ni envoyé.
 */
export default function LecteurCarton({ lu, avecTrous = false, children }) {
  const video = useRef(null);
  const outils = useRef({ canvas: null, lecteur: null });
  const [avant, setAvant] = useState(false);
  const [etat, setEtat] = useState('demarrage');
  const [erreur, setErreur] = useState(null);
  const [photoEnCours, setPhotoEnCours] = useState(false);
  const luRef = useRef(lu);
  luRef.current = lu;
  const trousRef = useRef(avecTrous);
  trousRef.current = avecTrous;

  const analyser = async (source, w, h, photo) => {
    const o = outils.current;
    o.canvas = o.canvas || document.createElement('canvas');
    o.lecteur = o.lecteur || await chargerLecteurQr();
    o.canvas.width = w; o.canvas.height = h;
    const ctx = o.canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);
    const gris = enGris(ctx.getImageData(0, 0, w, h).data);
    const carton = chercherCarton(o.lecteur, gris, w, h);
    if (carton) luRef.current({ ...carton, ...lireFiche(gris, w, h, carton.points, carton.nb, trousRef.current), photo });
    return !!carton;
  };

  useEffect(() => {
    let flux = null;
    let minuterie = null;
    let fini = false;
    const arreter = () => { clearTimeout(minuterie); flux?.getTracks().forEach((t) => t.stop()); };
    const boucle = async () => {
      const v = video.current;
      if (fini) return;
      try {
        if (v?.videoWidth && !document.hidden) await analyser(v, v.videoWidth, v.videoHeight, false);
      } catch { if (!fini) { setErreur('La lecture des fiches n’a pas pu démarrer sur cet appareil. Contrôlez les balises à la main.'); setEtat('indisponible'); arreter(); } return; }
      if (!fini) minuterie = setTimeout(boucle, PAUSE);
    };
    setEtat('demarrage'); setErreur(null);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('sans caméra');
        flux = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: avant ? 'user' : 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (fini) { arreter(); return; }
        video.current.srcObject = flux;
        await video.current.play();
        if (fini) return;
        setEtat('pret');
        boucle();
      } catch (e) {
        if (fini) return;
        setEtat('indisponible');
        setErreur(e?.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorisez la caméra pour ÉvalEPS, ou photographiez la fiche.' : 'Caméra indisponible sur cet appareil : photographiez la fiche.');
      }
    })();
    return () => { fini = true; arreter(); };
  }, [avant]);

  const depuisPhoto = async (fichier) => {
    setErreur(null); setPhotoEnCours(true);
    const url = URL.createObjectURL(fichier);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const k = Math.min(1, 3200 / Math.max(image.naturalWidth, image.naturalHeight));
      if (!await analyser(image, Math.round(image.naturalWidth * k), Math.round(image.naturalHeight * k), true)) setErreur('Aucune fiche reconnue sur cette photo. Reprenez-la bien à plat, avec le QR code et les quatre carrés noirs visibles.');
    } catch { setErreur('Cette photo n’a pas pu être lue. Reprenez-la.'); } finally { URL.revokeObjectURL(url); setPhotoEnCours(false); }
  };

  return (
    <div className="pile" data-lecteur-carton={etat}>
      {children}
      <div className="scanner co-scanner" hidden={etat === 'indisponible'}>
        <video ref={video} muted playsInline aria-label="Image de la caméra" className={avant ? 'co-miroir' : ''} />
        {etat === 'demarrage' && <span className="scanner-info">Ouverture de la caméra…</span>}
      </div>
      {erreur && <div className="message alerte" role="alert">{erreur}</div>}
      <div className="ligne">
        <button type="button" className="btn" onClick={() => setAvant((x) => !x)}><Icone nom="camera" /> {avant ? 'Caméra arrière' : 'Caméra avant'}</button>
        <label className="btn" style={{ cursor: 'pointer' }} aria-disabled={photoEnCours}>
          <Icone nom="photo" /> {photoEnCours ? 'Lecture…' : 'Lire une photo'}
          <input type="file" accept="image/*" hidden disabled={photoEnCours} onChange={(e) => { if (e.target.files[0]) depuisPhoto(e.target.files[0]); e.target.value = ''; }} />
        </label>
      </div>
    </div>
  );
}
