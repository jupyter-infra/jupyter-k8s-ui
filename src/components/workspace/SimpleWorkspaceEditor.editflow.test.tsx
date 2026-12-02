import { describe, test, expect, mock, beforeEach, afterEach } from 'bun:test';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { DiscoveredTemplate, DiscoveryResponse, UpdateWorkspaceRequest, Workspace } from '../../types';
import { strings } from '../../constants';

const updateSpy = mock(async (): Promise<unknown> => ({}));
let templatesResponse: DiscoveryResponse<DiscoveredTemplate> = {
  items: [],
  access: { user: 'ok', shared: 'ok' },
  namespaces: { own: 'user-ns', shared: 'shared-ns' },
};

mock.module('../../api/client', () => ({
  apiClient: {
    listTemplates: mock(async () => templatesResponse),
    updateWorkspace: (name: string, data: UpdateWorkspaceRequest) => updateSpy(name, data),
  },
  ApiError: class ApiError extends Error {},
}));

const { SimpleWorkspaceEditor } = await import('./SimpleWorkspaceEditor');
const { AuthProvider } = await import('../../context/AuthContext');
const { NamespaceProvider, namespaceKeys } = await import('../../context/NamespaceContext');

const realFetch = globalThis.fetch;

// Drain pending async state updates (the auth /me fetch + templates query resolving into the
// template resolver/re-seed) inside act(), so a trailing update doesn't leak into the next
// test's teardown and trip React's "not wrapped in act(...)" warning.
const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

async function renderEditor(workspace: Workspace) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  // Seed the namespace bootstrap so NamespaceProvider resolves synchronously (the client
  // mock has no getMyNamespace). The workspace's own namespace is the active one.
  client.setQueryData(namespaceKeys.active, { active: workspace.metadata.namespace });
  let result!: ReturnType<typeof render>;
  // Render AND settle the initial async effects (auth /me, templates query → template
  // resolution + re-seed) inside one act(), so first-mount updates don't land outside act.
  await act(async () => {
    result = render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <MemoryRouter initialEntries={[`/workspace/${workspace.metadata.name}/edit`]}>
            <NamespaceProvider>
              <SimpleWorkspaceEditor
                workspace={workspace}
                displayName={workspace.spec.displayName ?? workspace.metadata.name}
                onDisplayNameChange={() => {}}
                onSwitchToYaml={() => {}}
              />
            </NamespaceProvider>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );
    await new Promise((r) => setTimeout(r, 0));
  });
  return result;
}

function tmpl(spec: DiscoveredTemplate['spec'], name = 'eks-oidc', sourceNamespace = 'shared-ns'): DiscoveredTemplate {
  return { metadata: { name, namespace: sourceNamespace }, spec, sourceNamespace };
}

function baseWorkspace(overrides: Partial<Workspace['spec']> = {}): Workspace {
  return {
    metadata: { name: 'my-ws', namespace: 'user-ns', annotations: { 'workspace.jupyter.org/created-by': 'alice' } },
    spec: {
      displayName: 'My WS',
      image: 'jupyter:1',
      desiredStatus: 'Stopped',
      resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      storage: { size: '20Gi' },
      accessType: 'Public',
      ...overrides,
    },
  };
}

const lastPayload = () => updateSpy.mock.calls.at(-1)![1] as unknown as UpdateWorkspaceRequest;
const save = () => fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

describe('SimpleWorkspaceEditor', () => {
  beforeEach(() => {
    updateSpy.mockClear();
    templatesResponse = { items: [], access: { user: 'ok', shared: 'ok' }, namespaces: { own: 'user-ns', shared: 'shared-ns' } };
    globalThis.fetch = mock(
      async () => new Response(JSON.stringify({ authenticated: true, user: { displayUser: 'alice', k8sUser: 'alice' } }), { status: 200 }),
    ) as typeof fetch;
  });
  // Flush under act before the synchronous cleanup(), so trailing updates don't leak.
  afterEach(async () => {
    await flush();
    cleanup();
    globalThis.fetch = realFetch;
  });

  test('untouched save omits resources (preserves stored requests) and never sends desiredStatus', async () => {
    await renderEditor(baseWorkspace());
    await screen.findByText(/edit workspace|resources/i);
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources).toBeUndefined(); // untouched → don't touch resources
    expect(p).not.toHaveProperty('desiredStatus'); // stay Stopped, no auto-start
    expect(p.displayName).toBe('My WS');
  });

  test('touching a CPU slider sends a complete resources block preserving the stored request', async () => {
    await renderEditor(baseWorkspace());
    await screen.findByText(/^resources$/i);
    // Move the CPU slider.
    const cpuSlider = screen.getByRole('slider', { name: /cpu/i });
    fireEvent.change(cpuSlider, { target: { value: '3' } });
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits?.cpu).toBe('3');
    // Stored request (500m) preserved verbatim — NOT recomputed from the ratio.
    expect(p.resources?.requests?.cpu).toBe('500m');
    expect(p.resources?.requests?.memory).toBe('1Gi');
  });

  test('resource keys the form does not model survive a slider save (limits and requests)', async () => {
    // Extended resources set outside the form (advanced editor) are invisible to it when
    // the template declares no such axis; the server replaces spec.resources wholesale,
    // so the rebuilt block must carry them verbatim (#55).
    await renderEditor(
      baseWorkspace({
        resources: {
          limits: { cpu: '2', memory: '4Gi', 'nvidia.com/gpu': '1' },
          requests: { cpu: '500m', memory: '1Gi', 'nvidia.com/gpu': '1' },
        },
      }),
    );
    await screen.findByText(/^resources$/i);
    const cpuSlider = screen.getByRole('slider', { name: /cpu/i });
    fireEvent.change(cpuSlider, { target: { value: '3' } });
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits?.['nvidia.com/gpu']).toBe('1');
    expect(p.resources?.requests?.['nvidia.com/gpu']).toBe('1');
    expect(p.resources?.limits?.cpu).toBe('3'); // modeled keys still rebuilt from the sliders
  });

  test('storage is read-only on edit (no storage slider, storage never in payload)', async () => {
    await renderEditor(baseWorkspace());
    await screen.findByText(/^resources$/i);
    // No storage slider is rendered (read-only display only).
    expect(screen.queryByRole('slider', { name: /storage/i })).toBeNull();
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload()).not.toHaveProperty('storage');
  });

  test('re-sends the existing templateRef unchanged (template locked)', async () => {
    templatesResponse = {
      items: [tmpl({ displayName: 'EKS', resourceBounds: { resources: { cpu: { min: '1', max: '8' } } } })],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(baseWorkspace({ templateRef: { name: 'eks-oidc', namespace: 'shared-ns' } }));
    await screen.findByText(/^resources$/i);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().templateRef).toEqual({ name: 'eks-oidc', namespace: 'shared-ns' });
  });

  test('conform-on-load clamps an over-max stored limit and shows the banner; conformed value is sent', async () => {
    // Template caps CPU at 4; workspace stored 6 → conform to 4 + banner + resources sent.
    templatesResponse = {
      items: [tmpl({ displayName: 'EKS', resourceBounds: { resources: { cpu: { min: '1', max: '4' } } }, defaultResources: { limits: { cpu: '2' } } })],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '6', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    // Banner enumerates the adjustment.
    expect(await screen.findByText(/adjusted to fit its template/i)).toBeDefined();
    expect(screen.getByText(/CPU reduced from 6 cores to 4 cores/i)).toBeDefined();

    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    // Drifted → resources sent, conformed to 4.
    expect(lastPayload().resources?.limits?.cpu).toBe('4');
  });

  test('unresolvable templateRef shows the not-accessible note and seeds from stored spec', async () => {
    // Ref set but not in the discoverable list → treat as unresolvable.
    await renderEditor(baseWorkspace({ templateRef: { name: 'ghost', namespace: 'other-ns' } }));
    expect(await screen.findByText(/template you can't access/i)).toBeDefined();
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    // Ref preserved on the payload even though unresolvable.
    expect(lastPayload().templateRef).toEqual({ name: 'ghost', namespace: 'other-ns' });
  });

  test('idle block on the workspace → idle controls render and echo detection on save', async () => {
    const detection = { httpGet: { port: 8888 } };
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'EKS',
          defaultIdleShutdown: { enabled: true, idleTimeoutInMinutes: 30, detection },
          idleShutdownOverrides: { allow: true, minIdleTimeoutInMinutes: 5, maxIdleTimeoutInMinutes: 120 },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        idleShutdown: { enabled: true, idleTimeoutInMinutes: 60, detection },
      }),
    );
    await screen.findByText(/^resources$/i);
    // Touch nothing but idle is present → save should send the idle block echoing detection.
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().idleShutdown).toEqual({ enabled: true, timeoutInMinutes: 60, detection });
  });

  test('no stored idle block under an idle-capable template: toggle shows OFF, save authors a block from the template default', async () => {
    // A workspace with no idleShutdown block under an idle-capable template DOES show the
    // idle toggle (seeded OFF). Turning it on authors a complete block from the template's
    // default detection — the UI never invents detection itself.
    const detection = { httpGet: { port: 8888 } };
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'EKS',
          defaultIdleShutdown: { enabled: true, idleTimeoutInMinutes: 30, detection },
          idleShutdownOverrides: { allow: true, minIdleTimeoutInMinutes: 5, maxIdleTimeoutInMinutes: 120 },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    // Workspace has NO idleShutdown block.
    await renderEditor(baseWorkspace({ templateRef: { name: 'eks-oidc', namespace: 'shared-ns' } }));
    await screen.findByText(/^resources$/i);
    // The toggle is visible and seeded OFF.
    const toggle = screen.getByRole('switch', { name: /idle/i });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    // Turn idle on and save.
    fireEvent.click(toggle);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    // Block authored from the template default: enabled true, detection from the template.
    expect(lastPayload().idleShutdown).toEqual({ enabled: true, timeoutInMinutes: 30, detection });
  });

  test('no stored idle block, toggle left OFF: save sends an explicit {enabled:false} block (not omitted)', async () => {
    // Even with the toggle left off, save must send an explicit disabled block so the
    // operator's defaulter can't re-enable idle from the (enabled) template default.
    const detection = { httpGet: { port: 8888 } };
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'EKS',
          defaultIdleShutdown: { enabled: true, idleTimeoutInMinutes: 30, detection },
          idleShutdownOverrides: { allow: true, minIdleTimeoutInMinutes: 5, maxIdleTimeoutInMinutes: 120 },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(baseWorkspace({ templateRef: { name: 'eks-oidc', namespace: 'shared-ns' } }));
    await screen.findByText(/^resources$/i);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().idleShutdown).toEqual({ enabled: false, timeoutInMinutes: 30, detection });
  });

  test('template drifted to REQUIRE idle: conform forces enabled on, banner discloses it, save sends enabled block', async () => {
    // Template now locks idle (allow:false) with an enabled default, but the workspace's
    // stored block is disabled — reachable only via drift. The operator's structural lock
    // rejects a disabled block under this template, and the toggle is frozen, so the editor
    // must conform enabled→true, disclose it, and send the enabled block (from the template
    // default detection) so the save is admitted.
    const detection = { httpGet: { port: 8888 } };
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'EKS',
          defaultIdleShutdown: { enabled: true, idleTimeoutInMinutes: 30, detection },
          idleShutdownOverrides: { allow: false, minIdleTimeoutInMinutes: 30, maxIdleTimeoutInMinutes: 120 },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    // Workspace stored idle DISABLED (the drift-created state).
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        idleShutdown: { enabled: false, idleTimeoutInMinutes: 30, detection },
      }),
    );
    await screen.findByText(/^resources$/i);
    // Banner discloses the forced enable (assert via strings, not a hardcoded literal).
    expect(screen.getByText(strings.workspace.editConformIdleEnabled)).toBeTruthy();
    // The frozen toggle is disabled + checked, with a lock icon whose tooltip carries the
    // locked-idle copy (asserted via strings, not a hardcoded literal).
    const idleToggle = screen.getByRole('switch', { name: strings.workspace.idleShutdownEnable });
    expect((idleToggle as HTMLInputElement).disabled).toBe(true);
    expect((idleToggle as HTMLInputElement).checked).toBe(true);
    const lockIcon = screen.getByTestId('idle-locked-icon');
    expect(lockIcon.closest('[aria-label]')?.getAttribute('aria-label')).toBe(strings.workspace.idleShutdownLockedTooltip);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().idleShutdown).toEqual({ enabled: true, timeoutInMinutes: 30, detection });
  });

  test('template pinned to OwnerOnly after creation: conform sets Private, banner discloses it, save sends it', async () => {
    // The operator re-checks the pin on update and the toggle is locked, so a stored Public
    // workspace could never save under this template without the conform.
    templatesResponse = {
      items: [tmpl({ displayName: 'EKS', defaultAccessType: 'OwnerOnly', allowCustomAccessType: false })],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(baseWorkspace({ templateRef: { name: 'eks-oidc', namespace: 'shared-ns' }, accessType: 'Public' }));
    await screen.findByText(/^resources$/i);
    expect(screen.getByText(strings.workspace.editConformAccessType('Public', 'Private'))).toBeTruthy();
    expect((screen.getByRole('button', { name: /^public$/i }) as HTMLButtonElement).disabled).toBe(true);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().accessType).toBe('OwnerOnly');
  });

  test('fixed-image conform-on-load sends the conformed image on save', async () => {
    // Template pins a fixed image (no allowedImages, no custom) whose defaultImage drifted
    // from what the workspace stores. conform-on-load rewrites the stored image to the
    // template default; save must SEND that image or the operator's revalidation rejects it.
    templatesResponse = {
      items: [tmpl({ displayName: 'EKS', defaultImage: 'nginx:1.27' })],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(baseWorkspace({ templateRef: { name: 'eks-oidc', namespace: 'shared-ns' }, image: 'nginx:latest' }));
    await screen.findByText(/^resources$/i);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().image).toBe('nginx:1.27');
  });
});

describe('SimpleWorkspaceEditor accelerator axes', () => {
  beforeEach(() => {
    updateSpy.mockClear();
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'GPU',
          resourceBounds: { resources: { 'nvidia.com/gpu': { min: '0', max: '2' } } },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    globalThis.fetch = mock(
      async () => new Response(JSON.stringify({ authenticated: true, user: { displayUser: 'alice', k8sUser: 'alice' } }), { status: 200 }),
    ) as typeof fetch;
  });
  afterEach(async () => {
    await flush();
    cleanup();
    globalThis.fetch = realFetch;
  });

  const gpuWorkspace = (gpuLimit: string, extra: Partial<Workspace['spec']> = {}) =>
    baseWorkspace({
      templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
      resources: {
        limits: { cpu: '2', memory: '4Gi', 'nvidia.com/gpu': gpuLimit },
        requests: { cpu: '500m', memory: '1Gi', 'nvidia.com/gpu': gpuLimit },
      },
      ...extra,
    });

  test('modeled accelerator: the limit follows the slider and the stored request is dropped', async () => {
    await renderEditor(gpuWorkspace('2'));
    await screen.findByText(/^resources$/i);
    fireEvent.change(screen.getByRole('slider', { name: 'GPU' }), { target: { value: '1' } });
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits?.['nvidia.com/gpu']).toBe('1');
    expect(p.resources?.requests && 'nvidia.com/gpu' in p.resources.requests).toBe(false);
  });

  test('a drifted stored value clamps with a banner and forces a resend untouched', async () => {
    await renderEditor(gpuWorkspace('8'));
    expect(await screen.findByText('GPU adjusted from 8 to 2 (template bounds).')).toBeDefined();
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().resources?.limits?.['nvidia.com/gpu']).toBe('2');
  });

  test('sliding to 0 removes the key on save', async () => {
    await renderEditor(gpuWorkspace('1'));
    await screen.findByText(/^resources$/i);
    fireEvent.change(screen.getByRole('slider', { name: 'GPU' }), { target: { value: '0' } });
    save();

    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits && 'nvidia.com/gpu' in p.resources.limits).toBe(false);
    expect(p.resources?.limits?.cpu).toBe('2');
  });

  test('an in-bounds stored value untouched keeps the untouched-save-omits invariant', async () => {
    await renderEditor(gpuWorkspace('1'));
    await screen.findByText(/^resources$/i);
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().resources).toBeUndefined();
  });

  test('absent stored accelerator key seeds 0 (not the template default), no banner, untouched save omits', async () => {
    // Template default is 1 so this fails if absence wrongly adopts the default.
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'GPU',
          resourceBounds: { resources: { 'nvidia.com/gpu': { min: '0', max: '2' } } },
          defaultResources: { limits: { 'nvidia.com/gpu': '1' } },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    await screen.findByText(/^resources$/i);
    expect((screen.getByRole('slider', { name: 'GPU' }) as HTMLInputElement).value).toBe('0');
    expect(screen.queryByText(/adjusted from/)).toBeNull();
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().resources).toBeUndefined();
  });

  test('editing another resource never adds a missing optional GPU', async () => {
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    await screen.findByText(/^resources$/i);
    fireEvent.change(screen.getByRole('slider', { name: /cpu/i }), { target: { value: '1' } });
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits?.cpu).toBe('1');
    expect(p.resources?.limits && 'nvidia.com/gpu' in p.resources.limits).toBe(false);
  });

  test('a missing required GPU saves at its template minimum with a banner', async () => {
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'GPU',
          resourceBounds: { resources: { 'nvidia.com/gpu': { min: '1', max: '2' } } },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    await screen.findByText(/^resources$/i);
    expect((screen.getByRole('slider', { name: 'GPU' }) as HTMLInputElement).value).toBe('1');
    expect(screen.getByText('GPU adjusted from 0 to 1 (template bounds).')).toBeDefined();

    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    const p = lastPayload();
    expect(p.resources?.limits?.['nvidia.com/gpu']).toBe('1');
    expect(p.resources?.limits?.cpu).toBe('2');
    expect(p.resources?.requests?.cpu).toBe('500m');
  });

  test('a missing pinned GPU saves at the pin despite its disabled slider', async () => {
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'GPU',
          resourceBounds: { resources: { 'nvidia.com/gpu': { min: '2', max: '2' } } },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    await screen.findByText(/^resources$/i);
    const slider = screen.getByRole('slider', { name: 'GPU' }) as HTMLInputElement;
    expect(slider.value).toBe('2');
    expect(slider.disabled).toBe(true);
    expect(screen.getByText('GPU adjusted from 0 to 2 (template bounds).')).toBeDefined();

    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().resources?.limits?.['nvidia.com/gpu']).toBe('2');
  });

  test('sliding a required GPU above its seeded minimum saves the slid value', async () => {
    templatesResponse = {
      items: [
        tmpl({
          displayName: 'GPU',
          resourceBounds: { resources: { 'nvidia.com/gpu': { min: '1', max: '2' } } },
        }),
      ],
      access: { user: 'ok', shared: 'ok' },
      namespaces: { own: 'user-ns', shared: 'shared-ns' },
    };
    await renderEditor(
      baseWorkspace({
        templateRef: { name: 'eks-oidc', namespace: 'shared-ns' },
        resources: { limits: { cpu: '2', memory: '4Gi' }, requests: { cpu: '500m', memory: '1Gi' } },
      }),
    );
    await screen.findByText(/^resources$/i);
    fireEvent.change(screen.getByRole('slider', { name: 'GPU' }), { target: { value: '2' } });
    save();
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(lastPayload().resources?.limits?.['nvidia.com/gpu']).toBe('2');
  });
});
