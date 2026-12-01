import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import RequireConsultant from './components/RequireConsultant'
import { AuthProvider } from './lib/AuthContext'
import { MetiersProvider } from './lib/MetiersContext'
import { SelectionProvider } from './lib/SelectionContext'
import About from './pages/About'
import Catalogue from './pages/Catalogue'
import Confidentialite from './pages/Confidentialite'
import Connexion from './pages/Connexion'
import DossierBeneficiaire from './pages/DossierBeneficiaire'
import EspaceConsultant from './pages/EspaceConsultant'
import Explorer from './pages/Explorer'
import Home from './pages/Home'
import MesDonnees from './pages/MesDonnees'
import MetierPage from './pages/MetierPage'
import MonCompte from './pages/MonCompte'
import NotFound from './pages/NotFound'
import Panier from './pages/Panier'
import Rejoindre from './pages/Rejoindre'

export default function App() {
  return (
    <AuthProvider>
    <MetiersProvider>
      <SelectionProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="a-propos" element={<About />} />
            <Route path="connexion" element={<Connexion />} />
            <Route path="mon-compte" element={<MonCompte />} />
            <Route path="rejoindre/:code" element={<Rejoindre />} />
            <Route path="confidentialite" element={<Confidentialite />} />
            {/* Pages de l'outil : réservées aux personnes connectées quand les comptes sont actifs. */}
            <Route element={<RequireAuth />}>
              <Route index element={<Home />} />
              <Route path="univers" element={<Catalogue />} />
              <Route path="ce-qui-m-anime" element={<Explorer />} />
              <Route path="metier/:code" element={<MetierPage />} />
              <Route path="panier" element={<Panier />} />
              <Route path="mes-donnees" element={<MesDonnees />} />
              <Route element={<RequireConsultant />}>
                <Route path="consultant" element={<EspaceConsultant />} />
                <Route path="consultant/:id" element={<DossierBeneficiaire />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
      </SelectionProvider>
    </MetiersProvider>
    </AuthProvider>
  )
}
