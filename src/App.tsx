import { setTheme as applyTheme } from '@ui5/webcomponents-base/dist/config/Theme.js';
import { useEffect } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { CheatSheetPage } from './learning/CheatSheetPage';
import { InterviewPage } from './learning/InterviewPage';
import { LearnPage } from './learning/LearnPage';
import { PlanPage } from './learning/PlanPage';
import { Launchpad } from './shell/Launchpad';
import { Shell } from './shell/Shell';
import { bindNavigate } from './shell/ui';
import { useApp } from './store/store';
import { SCREENS } from './transactions/screens';

function Transaction() {
  const { tcode = '' } = useParams();
  const [query] = useSearchParams();
  const location = useLocation();
  const Screen = SCREENS[tcode.toUpperCase()];
  if (!Screen) return <Navigate to="/" replace />;
  return <Screen key={location.key} tcode={tcode.toUpperCase()} params={Object.fromEntries(query)} />;
}

export function App() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme } = useApp();
  useEffect(() => bindNavigate((path) => void navigate(path)), [navigate]);
  useEffect(() => void applyTheme(theme), [theme]);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup function.
    void window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Launchpad />} />
        <Route path="/t/:tcode" element={<Transaction />} />
        <Route path="/learn" element={<LearnPage />} />
        <Route path="/plan" element={<PlanPage />} />
        <Route path="/cheat" element={<CheatSheetPage />} />
        <Route path="/interview" element={<InterviewPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
