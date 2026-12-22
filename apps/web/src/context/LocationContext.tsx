import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UnitSystem } from '@trelliser/shared';
import { api } from '../lib/api';
import type { AuthStateResponse, LocationItem, UserProfile } from '../lib/types';

interface AppContextValue {
  auth: AuthStateResponse | undefined;
  authLoading: boolean;
  user: UserProfile | null;
  unitSystem: UnitSystem;
  locations: LocationItem[];
  locationsLoading: boolean;
  activeLocationId: string | null;
  activeLocation: LocationItem | null;
  setActiveLocationId: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_KEY = 'trelliser_active_location_id';

export function AppProvider({ children }: { children: ReactNode }) {
  const { data: auth, isLoading: authLoading } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.getMe,
  });

  const isAuthenticated = Boolean(auth?.authenticated);

  const { data: locData, isLoading: locationsLoading } = useQuery({
    queryKey: ['locations'],
    queryFn: api.listLocations,
    enabled: isAuthenticated,
  });

  const locations = locData?.locations ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (locations.length === 0) return;
    const valid = selectedId && locations.some((l) => l.id === selectedId);
    if (!valid && locations[0]) {
      setSelectedId(locations[0].id);
    }
  }, [locations, selectedId]);

  const setActiveLocationId = (id: string) => {
    setSelectedId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const activeLocation = locations.find((l) => l.id === selectedId) ?? locations[0] ?? null;

  return (
    <AppContext.Provider
      value={{
        auth,
        authLoading,
        user: auth?.user ?? null,
        unitSystem: auth?.user?.unitSystem ?? 'metric',
        locations,
        locationsLoading,
        activeLocationId: activeLocation?.id ?? null,
        activeLocation,
        setActiveLocationId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
