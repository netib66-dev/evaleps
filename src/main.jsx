import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import BandeauMiseAJour from './composants/BandeauMiseAJour.jsx';
import './styles.css';
import { demarrerSynchro } from '../lib/serviceResultats.js';

demarrerSynchro();

createRoot(document.getElementById('racine')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
      <BandeauMiseAJour />
    </HashRouter>
  </React.StrictMode>,
);
