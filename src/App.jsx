import { useEffect, useReducer } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { abonner, modeDonnees } from '../lib/accesDonnees.js';
import { demanderProtection } from '../lib/protectionDonnees.js';
import Verrou, { PremierLancement } from './pages/Verrou.jsx';
import { useUtilisateur } from './outils/useDonnees.js';
import Coque from './composants/Coque.jsx';
import Connexion from './pages/Connexion.jsx';
import TableauDeBord from './pages/TableauDeBord.jsx';
import Compte from './pages/Compte.jsx';
import ListeClasses from './pages/classes/ListeClasses.jsx';
import FicheClasse from './pages/classes/FicheClasse.jsx';
import FicheEleve from './pages/classes/FicheEleve.jsx';
import ImportEleves from './pages/classes/ImportEleves.jsx';
import EspaceEvaluations from './pages/evaluations/EspaceEvaluations.jsx';
import EditeurActivite from './pages/evaluations/EditeurActivite.jsx';
import NouvelleEvaluation from './pages/evaluations/NouvelleEvaluation.jsx';
import FicheEvaluation from './pages/evaluations/FicheEvaluation.jsx';
import ChoixObservation from './pages/observations/ChoixObservation.jsx';
import Saisie from './pages/observations/Saisie.jsx';
import PreparerModeEleve from './pages/observations/PreparerModeEleve.jsx';
import ModeEleve from './pages/eleve/ModeEleve.jsx';
import { useModeEleve } from './outils/useModeEleve.js';
import EspaceBilans from './pages/bilans/EspaceBilans.jsx';
import BilanEvaluation from './pages/bilans/BilanEvaluation.jsx';
import Utilisateurs from './pages/admin/Utilisateurs.jsx';
import ClassesAdmin from './pages/admin/ClassesAdmin.jsx';
import Journal from './pages/admin/Journal.jsx';
import Confidentialite from './pages/Confidentialite.jsx';
import Aide from './pages/Aide.jsx';
import Outils from './pages/outils/Outils.jsx';

export default function App() {
  const utilisateur = useUtilisateur();
  const modeEleve = useModeEleve();
  const [, rafraichir] = useReducer((x) => x + 1, 0);
  useEffect(() => abonner(rafraichir), []);
  // Dès que l'appareil garde des données (enseignant connecté ou tablette en séance), on demande au navigateur de les conserver.
  const aDesDonnees = !!utilisateur || !!modeEleve.actif;
  useEffect(() => { if (aDesDonnees) demanderProtection(); }, [aDesDonnees]);
  // Mode élève actif : l'appareil est verrouillé sur l'écran de saisie (sortie avec le code enseignant).
  if (modeEleve.actif) return <ModeEleve />;
  const mode = modeDonnees();
  if (!mode) return <PremierLancement />;
  if (!utilisateur) return mode === 'etablissement' ? <Verrou /> : <Connexion />;
  const admin = utilisateur.role === 'admin';
  return (
    <Coque utilisateur={utilisateur}>
      <Routes>
        <Route path="/" element={<TableauDeBord />} />
        <Route path="/classes" element={<ListeClasses />} />
        <Route path="/classes/:id" element={<FicheClasse />} />
        <Route path="/import" element={<ImportEleves />} />
        <Route path="/eleves/:id" element={<FicheEleve />} />
        <Route path="/evaluations" element={<EspaceEvaluations />} />
        <Route path="/evaluations/nouvelle" element={<NouvelleEvaluation />} />
        <Route path="/evaluations/:id" element={<FicheEvaluation />} />
        <Route path="/activites/:id" element={<EditeurActivite />} />
        <Route path="/observations" element={<ChoixObservation />} />
        <Route path="/observations/:id" element={<Saisie />} />
        <Route path="/observations/:id/eleves" element={<PreparerModeEleve />} />
        <Route path="/bilans" element={<EspaceBilans />} />
        <Route path="/bilans/:id" element={<BilanEvaluation />} />
        <Route path="/compte" element={<Compte />} />
        <Route path="/confidentialite" element={<Confidentialite />} />
        <Route path="/aide" element={<Aide />} />
        <Route path="/outils" element={<Outils />} />
        <Route path="/outils/:outil" element={<Outils />} />
        {admin && <Route path="/admin/utilisateurs" element={<Utilisateurs />} />}
        {admin && <Route path="/admin/classes" element={<ClassesAdmin />} />}
        {admin && <Route path="/admin/journal" element={<Journal />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Coque>
  );
}
