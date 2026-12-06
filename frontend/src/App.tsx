import React from 'react';
import { AppShell } from './components/AppShell';
import { StudioProvider, useStudio } from './context/StudioContext';
import { PlayTab } from './pages/PlayTab';

const TabContent: React.FC = () => {
  const { activeTab } = useStudio();
  if (activeTab === 'play') return <PlayTab />;
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-slate-400">
      Loading studio module ({activeTab})...
    </div>
  );
};

export const App: React.FC = () => (
  <StudioProvider>
    <AppShell>
      <TabContent />
    </AppShell>
  </StudioProvider>
);

export default App;
