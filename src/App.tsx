import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';

import { ScrollToTop } from './components/layout/ScrollToTop';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { AuroraBackground } from './components/layout/AuroraBackground';

import { ThemeProvider } from './context/ThemeContext';
import { PlanningProvider, usePlanning } from './context/PlanningContext';
import { EditModeIndicator } from './components/common/EditModeIndicator';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { GuideFloatingTab } from './components/features/GuideFloatingTab';

// Pages publiques chargées immédiatement pour navigation 100% instantanée (sans flash blanc ni spinner)
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';

// Pages en lazy (code-splitting) : seul l'accueil est dans le premier chargement, le reste est préchargé à l'inactivité
const Association = lazy(() => import('./pages/Association').then(m => ({ default: m.Association })));
const Projects = lazy(() => import('./pages/Projects').then(m => ({ default: m.Projects })));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail').then(m => ({ default: m.ProjectDetail })));
const Events = lazy(() => import('./pages/Events').then(m => ({ default: m.Events })));
const EventDetail = lazy(() => import('./pages/EventDetail').then(m => ({ default: m.EventDetail })));
const Actualites = lazy(() => import('./pages/Actualites').then(m => ({ default: m.Actualites })));
const TuteurDuMois = lazy(() => import('./pages/TuteurDuMois').then(m => ({ default: m.TuteurDuMois })));
const Partners = lazy(() => import('./pages/Partners').then(m => ({ default: m.Partners })));
const Documents = lazy(() => import('./pages/Documents').then(m => ({ default: m.Documents })));
const LegalMentions = lazy(() => import('./pages/LegalMentions').then(m => ({ default: m.LegalMentions })));
const Transparency = lazy(() => import('./pages/Transparency').then(m => ({ default: m.Transparency })));
const Contact = lazy(() => import('./pages/Contact').then(m => ({ default: m.Contact })));
const SoutienScolaire = lazy(() => import('./pages/SoutienScolaire').then(m => ({ default: m.SoutienScolaire })));
const ProjectMap = lazy(() => import('./pages/ProjectMap').then(m => ({ default: m.ProjectMap })));
const VerifyAttestation = lazy(() => import('./pages/VerifyAttestation').then(m => ({ default: m.VerifyAttestation })));


// Planning module (lazy)
const PlanningLogin = lazy(() => import('./pages/planning/PlanningLogin').then(m => ({ default: m.PlanningLogin })));
const PlanningDashboard = lazy(() => import('./pages/planning/PlanningDashboard').then(m => ({ default: m.PlanningDashboard })));
const PlanningDisponibilites = lazy(() => import('./pages/planning/PlanningDisponibilites').then(m => ({ default: m.PlanningDisponibilites })));
const PlanningHoraire = lazy(() => import('./pages/planning/PlanningHoraire').then(m => ({ default: m.PlanningHoraire })));
const PlanningCompte = lazy(() => import('./pages/planning/PlanningCompte').then(m => ({ default: m.PlanningCompte })));
const PlanningValidation = lazy(() => import('./pages/planning/PlanningValidation').then(m => ({ default: m.PlanningValidation })));
const PlanningRecap = lazy(() => import('./pages/planning/PlanningRecap').then(m => ({ default: m.PlanningRecap })));
const PlanningEventValidation = lazy(() => import('./pages/planning/PlanningEventValidation').then(m => ({ default: m.PlanningEventValidation })));
const PlanningMesEvenements = lazy(() => import('./pages/planning/PlanningMesEvenements').then(m => ({ default: m.PlanningMesEvenements })));
const PlanningNotifications = lazy(() => import('./pages/planning/PlanningNotifications').then(m => ({ default: m.PlanningNotifications })));
const PlanningVote = lazy(() => import('./pages/planning/PlanningVote').then(m => ({ default: m.PlanningVote })));
const PlanningPresenceEnfants = lazy(() => import('./pages/planning/PlanningPresenceEnfants').then(m => ({ default: m.PlanningPresenceEnfants })));
const PlanningActualites = lazy(() => import('./pages/planning/PlanningActualites').then(m => ({ default: m.PlanningActualites })));
const PlanningEquipe = lazy(() => import('./pages/planning/PlanningEquipe').then(m => ({ default: m.PlanningEquipe })));
const PlanningGouters = lazy(() => import('./pages/planning/PlanningGouters').then(m => ({ default: m.PlanningGouters })));

// Précharge les pages publiques une fois le chargement terminé et le navigateur inactif :
// la navigation reste instantanée sans alourdir le premier affichage de l'accueil.
function usePrefetchPublicPages() {
  useEffect(() => {
    const prefetch = () => {
      void import('./pages/Association');
      void import('./pages/Projects');
      void import('./pages/ProjectDetail');
      void import('./pages/Events');
      void import('./pages/EventDetail');
      void import('./pages/Partners');
      void import('./pages/Documents');
      void import('./pages/Transparency');
      void import('./pages/Contact');
      void import('./pages/SoutienScolaire');
      void import('./pages/LegalMentions');
    };
    const whenIdle = () => {
      // Safari ne fournit pas requestIdleCallback
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      if (idle) idle(prefetch);
      else window.setTimeout(prefetch, 1500);
    };
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    return () => window.removeEventListener('load', whenIdle);
  }, []);
}

// Loader minimaliste pendant le chargement d'une page
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 rounded-full border-4 border-orange-500/30 border-t-orange-500 animate-spin" />
    </div>
  );
}

// Planning guard: redirects to /planning/login if not authenticated
function PlanningGuard({ children }: { children: React.ReactNode }) {
  const { currentUser } = usePlanning();
  const location = useLocation();
  if (!currentUser) {
    return <Navigate to="/planning/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

function App() {
  usePrefetchPublicPages();
  return (
    <ThemeProvider>
    <PlanningProvider>
      <Router>
        <ScrollToTop />
        <div className="flex flex-col min-h-screen font-sans bg-[#FFFBF4] bg-bird-pattern texture-grain">
          <AuroraBackground />
          <Header />
          <GuideFloatingTab />
            {/* Popups désactivés à la demande de l'utilisateur */}
            {/* <IOSInstallPrompt /> */}
            {/* <CrowdfundingBanner /> */}
            <main className="flex-grow">
              <ErrorBoundary>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/association" element={<Association />} />
                  <Route path="/projets" element={<Projects />} />
                  <Route path="/projets/:id" element={<ProjectDetail />} />
                  <Route path="/carte-des-projets" element={<ProjectMap />} />
                  <Route path="/evenements" element={<Events />} />
                  <Route path="/evenements/:id" element={<EventDetail />} />
                  <Route path="/actualites" element={<Actualites />} />
                  <Route path="/actualites/:slug" element={<Actualites />} />
                  <Route path="/tuteur-du-mois" element={<TuteurDuMois />} />
                  <Route path="/tuteur-du-mois/:slug" element={<TuteurDuMois />} />
                  <Route path="/partenaires" element={<Partners />} />
                  <Route path="/documents" element={<Documents />} />
                  <Route path="/mentions-legales" element={<LegalMentions />} />
                  <Route path="/transparence" element={<Transparency />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/soutien-scolaire-marseille" element={<SoutienScolaire />} />
                  <Route path="/verifier" element={<VerifyAttestation />} />
                  <Route path="/attestation/verifier" element={<VerifyAttestation />} />
                  {/* Alias / Redirections Association */}
                  <Route path="/qui-sommes-nous" element={<Navigate to="/association" replace />} />
                  <Route path="/histoire" element={<Navigate to="/association" replace />} />
                  <Route path="/valeurs" element={<Navigate to="/association" replace />} />
                  <Route path="/organigramme" element={<Navigate to="/association" replace />} />
                  {/* Redirections SEO / Anciens liens indexés (ex: Wix) */}
                  <Route path="/massa-13" element={<Navigate to="/projets/massa-13" replace />} />
                  <Route path="/massa" element={<Navigate to="/projets/massa-13" replace />} />
                  <Route path="/massa13" element={<Navigate to="/projets/massa-13" replace />} />
                  <Route path="/acse" element={<Navigate to="/projets/acse" replace />} />
                  <Route path="/a-chacun-son-excellence" element={<Navigate to="/projets/acse" replace />} />
                  <Route path="/saint-gabriel" element={<Navigate to="/projets/saint-gabriel" replace />} />
                  <Route path="/st-gabriel" element={<Navigate to="/projets/saint-gabriel" replace />} />
                  <Route path="/apprentis-d-auteuil" element={<Navigate to="/projets/apprentis-d-auteuil" replace />} />
                  <Route path="/apprentis-dauteuil" element={<Navigate to="/projets/apprentis-d-auteuil" replace />} />
                  <Route path="/apprentis" element={<Navigate to="/projets/apprentis-d-auteuil" replace />} />
                  <Route path="/arthur-rimbaud" element={<Navigate to="/projets/arthur-rimbaud" replace />} />
                  <Route path="/rimbaud" element={<Navigate to="/projets/arthur-rimbaud" replace />} />
                  <Route path="/izzo" element={<Navigate to="/projets/izzo" replace />} />
                  <Route path="/jean-claude-izzo" element={<Navigate to="/projets/izzo" replace />} />
                  <Route path="/jules-ferry" element={<Navigate to="/projets/jules-ferry" replace />} />
                  <Route path="/roy-despagne" element={<Navigate to="/projets/roy-despagne" replace />} />
                  <Route path="/roy-d-espagne" element={<Navigate to="/projets/roy-despagne" replace />} />
                  <Route path="/sup-d-om" element={<Navigate to="/projets/sup-d-om" replace />} />
                  <Route path="/supdom" element={<Navigate to="/projets/sup-d-om" replace />} />
                  <Route path="/massalia" element={<Navigate to="/projets" replace />} />
                  <Route path="/simonu" element={<Navigate to="/evenements/simonu" replace />} />
                  <Route path="/simonu-edc" element={<Navigate to="/evenements/simonu" replace />} />
                  <Route path="/olympiades" element={<Navigate to="/evenements/olympiades" replace />} />
                  <Route path="/les-olympiades" element={<Navigate to="/evenements/olympiades" replace />} />
                  <Route path="/jedc" element={<Navigate to="/evenements/jedc" replace />} />
                  <Route path="/journee-mec" element={<Navigate to="/evenements/jedc" replace />} />
                  <Route path="/journee-egalite-des-chances" element={<Navigate to="/evenements/jedc" replace />} />
                  <Route path="/donner" element={<Navigate to="/transparence" replace />} />
                  <Route path="/don" element={<Navigate to="/transparence" replace />} />
                  <Route path="/dons" element={<Navigate to="/transparence" replace />} />
                  <Route path="/soutenir" element={<Navigate to="/transparence" replace />} />
                  <Route path="/plan" element={<Navigate to="/carte-des-projets" replace />} />
                  <Route path="/carte" element={<Navigate to="/carte-des-projets" replace />} />
                  <Route path="/devenir-partenaire" element={<Navigate to="/contact" replace />} />

                  {/* Planning module */}
                  <Route path="/planning/login" element={<PlanningLogin />} />
                  <Route path="/planning" element={<PlanningGuard><PlanningDashboard /></PlanningGuard>} />
                  <Route path="/planning/disponibilites" element={<PlanningGuard><PlanningDisponibilites /></PlanningGuard>} />
                  <Route path="/planning/horaire" element={<PlanningGuard><PlanningHoraire /></PlanningGuard>} />
                  <Route path="/planning/compte" element={<PlanningGuard><PlanningCompte /></PlanningGuard>} />
                  <Route path="/planning/validation" element={<PlanningGuard><PlanningValidation /></PlanningGuard>} />
                  <Route path="/planning/recap" element={<PlanningGuard><PlanningRecap /></PlanningGuard>} />
                  <Route path="/planning/events" element={<PlanningGuard><PlanningEventValidation /></PlanningGuard>} />
                  <Route path="/planning/mes-evenements" element={<PlanningGuard><PlanningMesEvenements /></PlanningGuard>} />
                  <Route path="/planning/notifications" element={<PlanningGuard><PlanningNotifications /></PlanningGuard>} />
                  <Route path="/planning/vote" element={<PlanningGuard><PlanningVote /></PlanningGuard>} />
                  <Route path="/planning/vote/:slug" element={<PlanningGuard><PlanningVote /></PlanningGuard>} />
                  <Route path="/planning/presences-enfants" element={<PlanningGuard><PlanningPresenceEnfants /></PlanningGuard>} />
                  <Route path="/planning/equipe" element={<PlanningGuard><PlanningEquipe /></PlanningGuard>} />
                  <Route path="/planning/gouters" element={<PlanningGuard><PlanningGouters /></PlanningGuard>} />
                  <Route path="/planning/actualites" element={<PlanningGuard><PlanningActualites /></PlanningGuard>} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </Suspense>
              </ErrorBoundary>
            </main>
            <EditModeIndicator />
            <Footer />
          </div>
      </Router>
    </PlanningProvider>
    </ThemeProvider>
  );
}

export default App;
