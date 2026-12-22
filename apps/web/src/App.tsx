import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { AppProvider } from './context/LocationContext';
import { BedDetailPage } from './pages/BedDetailPage';
import { BedsPage } from './pages/BedsPage';
import { DashboardPage } from './pages/DashboardPage';
import { HarvestsPage } from './pages/HarvestsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TreeDetailPage } from './pages/TreeDetailPage';
import { TreesPage } from './pages/TreesPage';
import { WeatherPage } from './pages/WeatherPage';

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/trees" element={<TreesPage />} />
            <Route path="/trees/:treeId" element={<TreeDetailPage />} />
            <Route path="/beds" element={<BedsPage />} />
            <Route path="/beds/:bedId" element={<BedDetailPage />} />
            <Route path="/weather" element={<WeatherPage />} />
            <Route path="/harvests" element={<HarvestsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;
