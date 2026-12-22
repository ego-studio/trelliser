import { useState, type FormEvent, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CloudRain,
  Grid2x2,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Scale,
  Settings,
  Trees,
} from 'lucide-react';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/trees', label: 'Fruit Trees', icon: Trees },
  { to: '/beds', label: 'Plant Beds', icon: Grid2x2 },
  { to: '/weather', label: 'Weather', icon: CloudRain },
  { to: '/harvests', label: 'Harvests', icon: Scale },
  { to: '/settings', label: 'Integrations', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { auth, authLoading, user, locations, activeLocationId, setActiveLocationId } =
    useAppContext();
  const [showNewLoc, setShowNewLoc] = useState(false);
  const [locName, setLocName] = useState('');
  const [locLat, setLocLat] = useState('');
  const [locLng, setLocLng] = useState('');
  const [locTz, setLocTz] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [locError, setLocError] = useState<string | null>(null);

  const createLocMutation = useMutation({
    mutationFn: () =>
      api.createLocation({
        name: locName.trim(),
        latitude: locLat ? Number(locLat) : null,
        longitude: locLng ? Number(locLng) : null,
        timezone: locTz.trim() || 'UTC',
        weatherAutoSync: Boolean(locLat && locLng),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['locations'] });
      if (res.location?.id) setActiveLocationId(res.location.id);
      setLocName('');
      setLocLat('');
      setLocLng('');
      setShowNewLoc(false);
      setLocError(null);
    },
    onError: (err) => setLocError(err instanceof Error ? err.message : 'Failed to create location'),
  });

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.clear();
      window.location.reload();
    },
  });

  const handleCreateLoc = (e: FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) return;
    createLocMutation.mutate();
  };

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--canvas)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--growth)] border-t-transparent" />
          <p className="text-sm text-[var(--ink-secondary)]">Loading Trelliser...</p>
        </div>
      </div>
    );
  }

  if (!auth?.authenticated || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--canvas)] p-6">
        <div className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded bg-[var(--rail-bg)] text-white">
              <Trees className="h-4 w-4" strokeWidth={2} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">Trelliser</h1>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Self-hosted orchard, plant bed, weather, and growth tracking workspace. Sign in with your
            configured OpenID Connect provider to access your garden locations.
          </p>
          <a
            href="/api/auth/login"
            className="mt-6 flex w-full items-center justify-center gap-2 rounded bg-[var(--growth)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--growth-hover)]"
          >
            <LogIn className="h-4 w-4" />
            Sign in with OIDC
          </a>
          <div className="mt-6 border-t border-[var(--divider)] pt-4 text-xs text-[var(--ink-muted)]">
            <div>
              Issuer:{' '}
              <span className="font-data text-[var(--ink-secondary)]">
                {auth?.oidc.issuerUrl ?? 'Configured via OIDC_ISSUER_URL'}
              </span>
            </div>
            <div className="mt-1">
              MCP Endpoint:{' '}
              <span className="font-data text-[var(--ink-secondary)]">
                {auth?.oidc.mcpEndpoint ?? '/mcp'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--canvas)] lg:grid lg:grid-cols-[236px_1fr]">
      {/* Desktop Conservatory Slate-Iron Sidebar */}
      <aside className="hidden border-r border-[var(--rail-border)] bg-[var(--rail-bg)] text-[var(--rail-text)] lg:flex lg:flex-col">
        <div className="flex h-[68px] items-center justify-between border-b border-[var(--rail-border)] px-5">
          <div className="flex items-center gap-2.5">
            <Trees className="h-4 w-4 text-[#7fd1a1]" strokeWidth={2} />
            <span className="text-base font-bold tracking-wide text-white">TRELLISER</span>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3.5 py-5">
          {/* Locations Section */}
          <div>
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
                Locations
              </span>
              <button
                type="button"
                onClick={() => setShowNewLoc((v) => !v)}
                className="rounded p-1 text-[var(--rail-muted)] hover:bg-[var(--rail-surface)] hover:text-white"
                title="Add location"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {showNewLoc && (
              <form
                onSubmit={handleCreateLoc}
                className="mb-3 rounded border border-[var(--rail-border)] bg-[#16221e] p-2.5 text-xs"
              >
                <input
                  type="text"
                  required
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder="Location name"
                  className="mb-2 w-full rounded border border-[var(--rail-border)] bg-[var(--rail-bg)] px-2 py-1.5 text-white placeholder:text-[var(--rail-muted)]"
                />
                <div className="mb-2 grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    step="any"
                    value={locLat}
                    onChange={(e) => setLocLat(e.target.value)}
                    placeholder="Lat (-37.81)"
                    className="font-data w-full rounded border border-[var(--rail-border)] bg-[var(--rail-bg)] px-2 py-1 text-white placeholder:text-[var(--rail-muted)]"
                  />
                  <input
                    type="number"
                    step="any"
                    value={locLng}
                    onChange={(e) => setLocLng(e.target.value)}
                    placeholder="Lng (144.96)"
                    className="font-data w-full rounded border border-[var(--rail-border)] bg-[var(--rail-bg)] px-2 py-1 text-white placeholder:text-[var(--rail-muted)]"
                  />
                </div>
                <input
                  type="text"
                  value={locTz}
                  onChange={(e) => setLocTz(e.target.value)}
                  placeholder="Timezone"
                  className="font-data mb-2 w-full rounded border border-[var(--rail-border)] bg-[var(--rail-bg)] px-2 py-1 text-white"
                />
                {locError && <p className="mb-1.5 text-[#ffb4a9]">{locError}</p>}
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewLoc(false)}
                    className="rounded px-2 py-1 text-[var(--rail-muted)] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createLocMutation.isPending}
                    className="rounded bg-[var(--growth)] px-2.5 py-1 font-semibold text-white hover:bg-[var(--growth-hover)]"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-1">
              {locations.map((loc) => {
                const isActive = loc.id === activeLocationId;
                const count = (loc.stats?.treeCount ?? 0) + (loc.stats?.bedCount ?? 0);
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setActiveLocationId(loc.id)}
                    className={`flex items-center justify-between rounded px-2.5 py-2 text-left text-sm transition-colors ${
                      isActive
                        ? 'bg-[var(--rail-surface)] font-semibold text-white'
                        : 'text-[var(--rail-muted)] hover:bg-[var(--rail-surface)]/60 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{loc.name}</span>
                    </span>
                    <span className="font-data text-xs opacity-80">{count}</span>
                  </button>
                );
              })}
              {locations.length === 0 && !showNewLoc && (
                <button
                  type="button"
                  onClick={() => setShowNewLoc(true)}
                  className="rounded border border-dashed border-[var(--rail-border)] px-3 py-2 text-left text-xs text-[var(--rail-muted)] hover:border-[#7fd1a1] hover:text-white"
                >
                  + Create your first location
                </button>
              )}
            </div>
          </div>

          {/* Workspace Navigation */}
          <div>
            <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--rail-muted)]">
              Workspace
            </div>
            <nav className="flex flex-col gap-1" aria-label="Primary navigation">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded px-2.5 py-2 text-sm transition-colors ${
                      isActive
                        ? 'bg-[var(--rail-surface)] font-semibold text-white'
                        : 'text-[var(--rail-muted)] hover:bg-[var(--rail-surface)]/60 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>

        {/* User Footer */}
        <div className="border-t border-[var(--rail-border)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-white">{user.displayName}</div>
              <div className="truncate text-xs text-[var(--rail-muted)]">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              className="rounded p-1.5 text-[var(--rail-muted)] hover:bg-[var(--rail-surface)] hover:text-white"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--rail-border)] bg-[var(--rail-bg)] px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2">
          <Trees className="h-4 w-4 text-[#7fd1a1]" />
          <span className="text-sm font-bold tracking-wide">TRELLISER</span>
        </div>
        <div className="flex items-center gap-2">
          {locations.length > 0 && (
            <select
              aria-label="Active location"
              value={activeLocationId ?? ''}
              onChange={(e) => setActiveLocationId(e.target.value)}
              className="max-w-[165px] rounded border border-[var(--rail-border)] bg-[var(--rail-surface)] px-2 py-1 text-xs font-medium text-white"
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setShowNewLoc((v) => !v)}
            className="rounded bg-[var(--rail-surface)] p-1.5 text-white"
            aria-label="Add location"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Mobile Add Location Inline Drawer */}
      {showNewLoc && (
        <form
          onSubmit={handleCreateLoc}
          className="border-b border-[var(--border)] bg-white p-4 lg:hidden"
        >
          <div className="mb-2 text-sm font-semibold text-[var(--ink)]">Add Garden Location</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
              placeholder="Location name (e.g. Backyard Orchard)"
              className="rounded border border-[var(--border)] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="any"
              value={locLat}
              onChange={(e) => setLocLat(e.target.value)}
              placeholder="Latitude (optional)"
              className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="any"
              value={locLng}
              onChange={(e) => setLocLng(e.target.value)}
              placeholder="Longitude (optional)"
              className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
            />
          </div>
          {locError && <p className="mt-2 text-xs text-[var(--danger)]">{locError}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewLoc(false)}
              className="rounded border border-[var(--border)] px-3 py-1.5 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded bg-[var(--growth)] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Create Location
            </button>
          </div>
        </form>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-col pb-20 lg:pb-0">{children}</div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[var(--border)] bg-white lg:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium ${
                isActive ? 'text-[var(--growth)]' : 'text-[var(--ink-secondary)]'
              }`
            }
          >
            <Icon className="h-4 w-4" strokeWidth={1.8} />
            <span className="truncate">{label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
