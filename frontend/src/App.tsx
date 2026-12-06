import React from 'react';
import { AppShell } from './components/AppShell';
import { StudioProvider, useStudio } from './context/StudioContext';
import { AITesterTab } from './pages/AITesterTab';
import { AnalyticsMLTab } from './pages/AnalyticsMLTab';
import { GenAITab } from './pages/GenAITab';
import { LevelLabTab } from './pages/LevelLabTab';
import { PlayTab } from './pages/PlayTab';

const TabContent: React.FC = () => {
  const { activeTab } = useStudio();
  switch (activeTab) {
    case 'play':
      return <PlayTab />;
    case 'lab':
      return <LevelLabTab />;
    case 'ai':
      return <AITesterTab />;
    case 'analytics':
      return <AnalyticsMLTab />;
    case 'genai':
      return <GenAITab />;
  }
};

export const App: React.FC = () => (
  <StudioProvider>
    <AppShell>
      <TabContent />
    </AppShell>
  </StudioProvider>
);

export default App;
