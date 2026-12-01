import { BrowserRouter, Route, Routes } from 'react-router'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import { AuthProvider } from './lib/AuthContext'
import { MetiersProvider } from './lib/MetiersContext'
import { SelectionProvider } from './lib/SelectionContext'
import About from './pages/About'
import Catalogue from './pages/Catalogue'
import Connexion from './pages/Connexion'
import Explorer from './pages/Explorer'
import Home from './pages/Home'
import MetierPage from './pages/MetierPage'
import MonCompte from './pages/MonCompte'
import NotFound from './pages/NotFound'
import Panier from './pages/Panier'

export default function App() {
  return (
    <AuthProvider>
    <MetiersProvider>
      <SelectionProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="a-propos" element={<About />} />
            <Route path="connexion" element={<Connexion />} />
            <Route path="mon-compte" element={<MonCompte />} />
            {/* Pages de l'outil : réservées aux personnes connectées quand les comptes sont actifs. */}
            <Route element={<RequireAuth />}>
              <Route path="univers" element={<Catalogue />} />
              <Route path="ce-qui-m-anime" element={<Explorer />} />
              <Route path="metier/:code" element={<MetierPage />} />
              <Route path="panier" element={<Panier />} />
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
