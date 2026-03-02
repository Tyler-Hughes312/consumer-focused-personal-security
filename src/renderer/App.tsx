import { useState } from 'react';
import Layout from './components/Layout';
import Dashboard from './views/Dashboard';
import Connections from './views/Connections';
import CheckLink from './views/CheckLink';
import Settings from './views/Settings';

export type ViewId = 'dashboard' | 'connections' | 'check-link' | 'settings';

export default function App() {
  const [view, setView] = useState<ViewId>('dashboard');

  return (
    <Layout currentView={view} onNavigate={setView}>
      {view === 'dashboard' && <Dashboard onNavigate={setView} />}
      {view === 'connections' && <Connections />}
      {view === 'check-link' && <CheckLink />}
      {view === 'settings' && <Settings />}
    </Layout>
  );
}
