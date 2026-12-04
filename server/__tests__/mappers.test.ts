import { describe, expect, test } from 'bun:test';
import { workspaceToResponse, templateToResponse } from '../k8s/mappers';
import type { K8sWorkspace, K8sWorkspaceTemplate } from '../types';

const OWNER_ANNOTATION = 'workspace.jupyter.org/created-by';

describe('workspaceToResponse', () => {
  test('passes through all fields when workspace is fully populated', () => {
    const ws: K8sWorkspace = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'Workspace',
      metadata: {
        name: 'my-ws',
        namespace: 'default',
        annotations: { [OWNER_ANNOTATION]: 'alice' },
        creationTimestamp: '2024-01-01T00:00:00Z',
      },
      spec: { displayName: 'My WS', image: 'jupyter:latest', desiredStatus: 'Running' },
      status: {
        accessURL: 'https://ws.example.com',
        conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: 'ok', lastTransitionTime: '2024-01-01T00:05:00Z' }],
      },
    };
    const res = workspaceToResponse(ws);
    expect(res).toEqual({
      metadata: {
        name: 'my-ws',
        namespace: 'default',
        annotations: { [OWNER_ANNOTATION]: 'alice' },
        creationTimestamp: '2024-01-01T00:00:00Z',
      },
      spec: ws.spec,
      status: {
        accessURL: 'https://ws.example.com',
        conditions: [{ type: 'Available', status: 'True', reason: 'Ready', message: 'ok', lastTransitionTime: '2024-01-01T00:05:00Z' }],
      },
    });
  });

  // Defensive defaults matter: the frontend calls .map on conditions and reads
  // annotations as a dict. undefined → TypeError.
  test('defaults the required metadata and status fields when they are missing', () => {
    const ws = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'Workspace',
      metadata: {},
      spec: {},
      status: { conditions: [{ type: 'Available', status: 'True' }] },
    } as unknown as K8sWorkspace;
    const res = workspaceToResponse(ws);
    expect(res.metadata).toEqual({ name: '', namespace: '', annotations: {}, creationTimestamp: '' });
    expect(res.status?.accessURL).toBe('');
    expect(res.status?.conditions[0]).toEqual({ type: 'Available', status: 'True', reason: '', message: '' });
  });

  test('passes status.connectionTypes through verbatim', () => {
    const ws: K8sWorkspace = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'Workspace',
      metadata: { name: 'x', namespace: 'y' },
      spec: {},
      status: { accessURL: 'https://ws.example.com', conditions: [], connectionTypes: ['web-ui', 'ssh-over-websocket'] },
    };
    expect(workspaceToResponse(ws).status?.connectionTypes).toEqual(['web-ui', 'ssh-over-websocket']);
  });

  // Operators from before the field never set it; the frontend reads its absence as a browser route only,
  // so the mapper must not default it to an empty list.
  test('leaves connectionTypes absent when the status has none', () => {
    const ws: K8sWorkspace = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'Workspace',
      metadata: { name: 'x', namespace: 'y' },
      spec: {},
      status: { accessURL: 'https://ws.example.com', conditions: [] },
    };
    expect('connectionTypes' in (workspaceToResponse(ws).status ?? {})).toBe(false);
  });

  test('omits status when workspace has none', () => {
    const ws: K8sWorkspace = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'Workspace',
      metadata: { name: 'x', namespace: 'y' },
      spec: {},
    };
    expect(workspaceToResponse(ws).status).toBeUndefined();
  });
});

describe('templateToResponse', () => {
  test('passes through metadata (incl. labels) and spec', () => {
    const tmpl: K8sWorkspaceTemplate = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'WorkspaceTemplate',
      metadata: { name: 'gpu', namespace: 'jupyter', labels: { 'workspace.jupyter.org/default-template': 'true' } },
      spec: { displayName: 'GPU', defaultImage: 'jupyter:scipy' },
    };
    const res = templateToResponse(tmpl);
    expect(res.metadata).toEqual({ name: 'gpu', namespace: 'jupyter', labels: { 'workspace.jupyter.org/default-template': 'true' } });
    expect(res.spec).toEqual({ displayName: 'GPU', defaultImage: 'jupyter:scipy' });
  });

  // The preselection matrix reads metadata.labels; a dropped label would break
  // default-template detection. The frontend also reads it as a dict (undefined → TypeError).
  test('defaults missing metadata (incl. labels) so frontend never sees undefined', () => {
    const tmpl = {
      apiVersion: 'workspace.jupyter.org/v1alpha1',
      kind: 'WorkspaceTemplate',
      metadata: {},
      spec: {},
    } as unknown as K8sWorkspaceTemplate;
    const res = templateToResponse(tmpl);
    expect(res.metadata).toEqual({ name: '', namespace: '', labels: {} });
  });
});
