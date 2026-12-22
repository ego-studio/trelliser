import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

export function SettingsPage() {
  const qc = useQueryClient();
  const { auth, user, unitSystem, activeLocation, activeLocationId } = useAppContext();

  // API key creation
  const [keyName, setKeyName] = useState('');
  const [keyScope, setKeyScope] = useState<'full' | 'read' | 'weather'>('full');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Vision LLM settings
  const [visionBaseUrl, setVisionBaseUrl] = useState('https://api.openai.com/v1');
  const [visionModel, setVisionModel] = useState('gpt-4o');
  const [visionApiKey, setVisionApiKey] = useState('');
  const [visionTestStatus, setVisionTestStatus] = useState<string | null>(null);

  // Location sharing
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<'editor' | 'viewer' | 'owner'>('editor');
  const [memberError, setMemberError] = useState<string | null>(null);

  const { data: keysData } = useQuery({
    queryKey: ['api-keys'],
    queryFn: api.listApiKeys,
  });

  const { data: visionData } = useQuery({
    queryKey: ['settings', 'vision'],
    queryFn: api.getVisionSettings,
  });

  const { data: locDetail } = useQuery({
    queryKey: ['location', activeLocationId],
    queryFn: () => api.getLocation(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  useEffect(() => {
    if (visionData) {
      setVisionBaseUrl(visionData.baseUrl);
      setVisionModel(visionData.model);
    }
  }, [visionData]);

  const updatePrefMutation = useMutation({
    mutationFn: (nextSystem: 'metric' | 'imperial') => api.updateMe({ unitSystem: nextSystem }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['auth', 'me'] }),
  });

  const createKeyMutation = useMutation({
    mutationFn: () => {
      const scopes =
        keyScope === 'read'
          ? ['read']
          : keyScope === 'weather'
            ? ['read', 'weather:write']
            : ['read', 'write', 'weather:write'];
      return api.createApiKey({ name: keyName.trim(), scopes });
    },
    onSuccess: async (res) => {
      setCreatedToken(res.token);
      setKeyName('');
      await qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });

  const revokeKeyMutation = useMutation({
    mutationFn: (id: string) => api.revokeApiKey(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['api-keys'] }),
  });

  const saveVisionMutation = useMutation({
    mutationFn: () =>
      api.updateVisionSettings({
        baseUrl: visionBaseUrl.trim(),
        model: visionModel.trim(),
        ...(visionApiKey.trim() ? { apiKey: visionApiKey.trim() } : {}),
      }),
    onSuccess: async () => {
      setVisionApiKey('');
      setVisionTestStatus('Saved Vision LLM configuration.');
      await qc.invalidateQueries({ queryKey: ['settings', 'vision'] });
    },
    onError: (err) =>
      setVisionTestStatus(err instanceof Error ? err.message : 'Failed to save Vision settings'),
  });

  const testVisionMutation = useMutation({
    mutationFn: api.testVisionSettings,
    onSuccess: (res) => setVisionTestStatus(`Connected (${res.model}): ${res.message}`),
    onError: (err) =>
      setVisionTestStatus(err instanceof Error ? `Test failed: ${err.message}` : 'Test failed'),
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      api.addLocationMember(activeLocationId!, { email: memberEmail.trim(), role: memberRole }),
    onSuccess: async () => {
      setMemberEmail('');
      setMemberError(null);
      await qc.invalidateQueries({ queryKey: ['location', activeLocationId] });
    },
    onError: (err) =>
      setMemberError(err instanceof Error ? err.message : 'Failed to share location'),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) => api.removeLocationMember(activeLocationId!, userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['location', activeLocationId] }),
  });

  const copyText = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreateKey = (e: FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    createKeyMutation.mutate();
  };

  const apiKeys = keysData?.apiKeys ?? [];
  const origin = window.location.origin;

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div>
          <h1 className="text-xl font-bold text-[var(--ink)]">Integrations &amp; Settings</h1>
          <p className="text-xs text-[var(--ink-secondary)]">
            REST API keys for Home Assistant &amp; n8n, OIDC-secured MCP server, Vision LLM growth
            analysis, and location sharing.
          </p>
        </div>
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
        >
          OpenAPI Reference <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </header>

      <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-2 lg:p-7">
        {/* 1. Scoped API Keys (Home Assistant & n8n) */}
        <section className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 border-b border-[var(--divider)] pb-3">
            <KeyRound className="h-4 w-4 text-[var(--growth)]" />
            <h2 className="text-base font-bold text-[var(--ink)]">
              REST API Keys (Home Assistant &amp; n8n)
            </h2>
          </div>

          <form onSubmit={handleCreateKey} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name (e.g. Home Assistant Weather Push)"
              className="min-w-[180px] flex-1 rounded border border-[var(--border)] px-3 py-2 text-xs"
            />
            <select
              value={keyScope}
              onChange={(e) => setKeyScope(e.target.value as 'full' | 'read' | 'weather')}
              className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-xs"
            >
              <option value="full">Read + Write</option>
              <option value="weather">Read + Weather Push</option>
              <option value="read">Read Only</option>
            </select>
            <button
              type="submit"
              disabled={createKeyMutation.isPending}
              className="inline-flex items-center gap-1 rounded bg-[var(--growth)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
            >
              <Plus className="h-3.5 w-3.5" /> Generate
            </button>
          </form>

          {createdToken && (
            <div className="rounded border border-[var(--growth)]/40 bg-[var(--growth-soft)] p-3 text-xs">
              <div className="font-semibold text-[var(--growth)]">
                Copy this API key now — it will not be shown again:
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="font-data break-all text-[11px] text-[var(--ink)]">
                  {createdToken}
                </code>
                <button
                  type="button"
                  onClick={() => copyText('new-token', createdToken)}
                  className="shrink-0 rounded bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)]"
                >
                  {copiedId === 'new-token' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-[var(--divider)]">
            {apiKeys.length === 0 ? (
              <p className="py-3 text-xs text-[var(--ink-secondary)]">
                No active API keys yet. Create one to connect Home Assistant or n8n workflows.
              </p>
            ) : (
              apiKeys.map((k) => (
                <div key={k.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{k.name}</div>
                    <div className="font-data text-[11px] text-[var(--ink-muted)]">
                      {k.keyPrefix}•••• · scopes: {k.scopes.join(', ')}
                      {k.lastUsedAt
                        ? ` · used ${new Date(k.lastUsedAt).toLocaleDateString()}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => revokeKeyMutation.mutate(k.id)}
                    className="rounded p-1.5 text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    aria-label={`Revoke ${k.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded bg-[var(--canvas)] p-3 text-[11px] text-[var(--ink-secondary)]">
            <div className="mb-1 font-semibold text-[var(--ink)]">
              Example: Home Assistant / n8n Weather Push
            </div>
            <pre className="font-data overflow-x-auto whitespace-pre-wrap text-[11px] text-[var(--ink)]">
{`curl -X POST ${origin}/api/v1/locations/${activeLocationId || '<locationId>'}/weather \\
  -H "X-API-Key: trl_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{"date":"2026-12-22","rainfallMm":6.4,"tempMinC":13.1,"tempMaxC":25.8}'`}
            </pre>
          </div>
        </section>

        {/* 2. MCP Server (OIDC OAuth 2.1) */}
        <section className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 border-b border-[var(--divider)] pb-3">
            <Bot className="h-4 w-4 text-[var(--water)]" />
            <h2 className="text-base font-bold text-[var(--ink)]">
              MCP Server (OIDC Authenticated)
            </h2>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
            Connect AI agents over Streamable HTTP. Trelliser publishes RFC 9728 OAuth Protected
            Resource Metadata pointing to your OIDC provider and scopes every MCP tool strictly to
            the authenticated user&apos;s accessible garden locations.
          </p>

          <div className="flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between rounded border border-[var(--divider)] bg-[var(--surface-subtle)] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                  Streamable HTTP MCP Endpoint
                </div>
                <div className="font-data truncate text-[var(--ink)]">
                  {auth?.oidc.mcpEndpoint ?? `${origin}/mcp`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('mcp', auth?.oidc.mcpEndpoint ?? `${origin}/mcp`)}
                className="ml-2 rounded p-1.5 text-[var(--ink-secondary)] hover:bg-white"
                aria-label="Copy MCP endpoint"
              >
                {copiedId === 'mcp' ? <Check className="h-3.5 w-3.5 text-[var(--growth)]" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>

            <div className="flex items-center justify-between rounded border border-[var(--divider)] bg-[var(--surface-subtle)] px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                  RFC 9728 Protected Resource Metadata
                </div>
                <div className="font-data truncate text-[var(--ink)]">
                  {auth?.oidc.protectedResourceMetadata ??
                    `${origin}/.well-known/oauth-protected-resource`}
                </div>
              </div>
              <a
                href="/.well-known/oauth-protected-resource"
                target="_blank"
                rel="noreferrer"
                className="ml-2 rounded p-1.5 text-[var(--ink-secondary)] hover:bg-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="rounded border border-[var(--divider)] bg-[var(--surface-subtle)] px-3 py-2">
              <div className="text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                OIDC Issuer
              </div>
              <div className="font-data truncate text-[var(--ink)]">{auth?.oidc.issuerUrl}</div>
            </div>
          </div>

          <div className="text-xs text-[var(--ink-secondary)]">
            <strong className="text-[var(--ink)]">Available MCP Tools:</strong>{' '}
            <span className="font-data text-[11px]">
              list_locations, get_weather_history, push_weather_reading, list_trees,
              get_tree_details, list_beds, get_bed_details, log_harvest, log_care_event,
              add_bed_plant, trigger_bed_growth_analysis
            </span>
          </div>
        </section>

        {/* 3. OpenAI-Compatible Vision LLM Configuration */}
        <section className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--growth)]" />
              <h2 className="text-base font-bold text-[var(--ink)]">
                Vision LLM (Bed Photo Growth Tracking)
              </h2>
            </div>
            <span className="font-data rounded bg-[var(--canvas)] px-2 py-0.5 text-[10px] uppercase text-[var(--ink-secondary)]">
              {visionData?.hasApiKey ? 'Key Set' : 'No Key'}
            </span>
          </div>

          <p className="text-xs text-[var(--ink-secondary)]">
            Connect any OpenAI-compatible vision endpoint (OpenAI, OpenRouter, Ollama, LiteLLM,
            vLLM). Bed photos are calibrated against your physical bed dimensions and transmitted as
            resized base64 payloads so private MinIO buckets work out of the box.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveVisionMutation.mutate();
            }}
            className="flex flex-col gap-3"
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              OpenAI-Compatible Base URL
              <input
                type="url"
                required
                value={visionBaseUrl}
                onChange={(e) => setVisionBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1 or http://ollama:11434/v1"
                className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Vision Model Name
              <input
                type="text"
                required
                value={visionModel}
                onChange={(e) => setVisionModel(e.target.value)}
                placeholder="gpt-4o / qwen2.5vl / claude-sonnet via LiteLLM"
                className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              API Key (leave blank to keep current; stored AES-256-GCM encrypted)
              <input
                type="password"
                value={visionApiKey}
                onChange={(e) => setVisionApiKey(e.target.value)}
                placeholder={visionData?.hasApiKey ? '•••••••• (configured)' : 'sk-...'}
                className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs text-[var(--ink)]"
              />
            </label>
            {visionTestStatus && (
              <div className="rounded bg-[var(--canvas)] px-3 py-2 text-xs text-[var(--ink)]">
                {visionTestStatus}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saveVisionMutation.isPending}
                className="rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
              >
                Save Vision Settings
              </button>
              <button
                type="button"
                disabled={testVisionMutation.isPending}
                onClick={() => testVisionMutation.mutate()}
                className="rounded border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--canvas)]"
              >
                {testVisionMutation.isPending ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
          </form>
        </section>

        {/* 4. Profile Units & Multi-User Location Sharing */}
        <section className="flex flex-col gap-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 border-b border-[var(--divider)] pb-3">
            <Users className="h-4 w-4 text-[var(--harvest)]" />
            <h2 className="text-base font-bold text-[var(--ink)]">
              Preferences &amp; Multi-User Sharing
            </h2>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[var(--ink)]">Display Units</div>
              <div className="text-xs text-[var(--ink-secondary)]">
                Canonical data is stored in metric; switch display units anytime.
              </div>
            </div>
            <div className="flex overflow-hidden rounded border border-[var(--border)]">
              {(['metric', 'imperial'] as const).map((sys) => (
                <button
                  key={sys}
                  type="button"
                  onClick={() => updatePrefMutation.mutate(sys)}
                  className={`px-3 py-1.5 text-xs font-semibold capitalize ${
                    unitSystem === sys
                      ? 'bg-[var(--ink)] text-white'
                      : 'bg-white text-[var(--ink-secondary)]'
                  }`}
                >
                  {sys}
                </button>
              ))}
            </div>
          </div>

          {activeLocation && (
            <div className="border-t border-[var(--divider)] pt-4">
              <div className="mb-2 text-xs font-semibold text-[var(--ink)]">
                Members with access to {activeLocation.name}
              </div>
              {activeLocation.role === 'owner' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!memberEmail.trim()) return;
                    addMemberMutation.mutate();
                  }}
                  className="mb-3 flex flex-wrap gap-2"
                >
                  <input
                    type="email"
                    required
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Collaborator OIDC email"
                    className="min-w-[180px] flex-1 rounded border border-[var(--border)] px-3 py-1.5 text-xs"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) =>
                      setMemberRole(e.target.value as 'editor' | 'viewer' | 'owner')
                    }
                    className="rounded border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                    <option value="owner">Owner</option>
                  </select>
                  <button
                    type="submit"
                    disabled={addMemberMutation.isPending}
                    className="rounded bg-[var(--growth)] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Share
                  </button>
                </form>
              )}
              {memberError && <p className="mb-2 text-xs text-[var(--danger)]">{memberError}</p>}

              <div className="divide-y divide-[var(--divider)]">
                {(locDetail?.members ?? []).map((m) => (
                  <div key={m.userId} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <span className="font-semibold text-[var(--ink)]">{m.displayName}</span>{' '}
                      <span className="text-[var(--ink-secondary)]">({m.email})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-data rounded bg-[var(--canvas)] px-2 py-0.5 text-[10px] uppercase">
                        {m.role}
                      </span>
                      {activeLocation.role === 'owner' && m.userId !== user?.id && (
                        <button
                          type="button"
                          onClick={() => removeMemberMutation.mutate(m.userId)}
                          className="text-[var(--danger)] hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
