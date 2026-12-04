// Workspace domain types

// --- Domain Value Types ---
export type DesiredStatus = 'Running' | 'Stopped';
export type AccessType = 'Public' | 'OwnerOnly';
export type OwnershipType = 'OwnerOnly' | 'Public';

export interface WorkspaceMetadata {
  name: string;
  namespace: string;
  annotations?: Record<string, string>;
  creationTimestamp?: string;
}

export interface ResourceRequirements {
  limits?: Record<string, string>;
  requests?: Record<string, string>;
}

export interface StorageSpec {
  size?: string;
  mountPath?: string;
  storageClassName?: string;
}

// Idle detection is app-specific and opaque to the UI — we only relay it verbatim
// (never parse or author it). Mirrors the server's IdleDetection passthrough.
export type IdleDetection = Record<string, unknown>;

export interface WorkspaceSpec {
  displayName?: string;
  image?: string;
  appType?: string;
  desiredStatus?: DesiredStatus;
  accessType?: AccessType;
  ownershipType?: OwnershipType;
  resources?: ResourceRequirements;
  storage?: StorageSpec;
  templateRef?: { name: string; namespace?: string };
  idleShutdown?: { enabled: boolean; idleTimeoutInMinutes?: number; detection?: IdleDetection };
  podSecurityContext?: Record<string, unknown>;
  accessStrategy?: { name: string; namespace?: string };
}

export interface WorkspaceCondition {
  type: string;
  status: string;
  lastTransitionTime?: string;
  reason: string;
  message: string;
}

export interface WorkspaceStatus {
  accessURL?: string;
  conditions?: WorkspaceCondition[];
  // The WorkspaceConnection types the operator derives from the access strategy (jupyter-k8s#509). Absent
  // while the workspace is stopped, without an access strategy, and on operators before v0.5.0.
  connectionTypes?: string[];
}

export interface Workspace {
  metadata: WorkspaceMetadata;
  spec: WorkspaceSpec;
  status?: WorkspaceStatus;
}

export interface WorkspaceTemplateSpec {
  displayName?: string;
  description?: string;
  defaultImage?: string;
  allowedImages?: string[];
  allowCustomImages?: boolean;
  defaultAccessType?: string;
  defaultOwnershipType?: string;
  // false pins a workspace's accessType / ownershipType to the default above (the
  // operator rejects any other value); absent or true leaves it free.
  allowCustomAccessType?: boolean;
  allowCustomOwnershipType?: boolean;
  baseEnv?: Array<{ name: string; value?: string }>;
  // Keyed by Kubernetes resource name; extended-resource keys (nvidia.com/gpu, MIG
  // profiles, any vendor.domain/resource) are first-class alongside cpu/memory.
  resourceBounds?: {
    resources?: Record<string, { min?: string; max?: string } | undefined>;
  };
  defaultResources?: {
    requests?: Record<string, string | undefined>;
    limits?: Record<string, string | undefined>;
  };
  primaryStorage?: {
    defaultSize?: string;
    minSize?: string;
    maxSize?: string;
    defaultMountPath?: string;
    defaultStorageClassName?: string;
  };
  defaultIdleShutdown?: {
    enabled?: boolean;
    idleTimeoutInMinutes?: number;
    detection?: IdleDetection;
  };
  idleShutdownOverrides?: {
    allow?: boolean;
    minIdleTimeoutInMinutes?: number;
    maxIdleTimeoutInMinutes?: number;
  };
  appType?: string;
  defaultAccessStrategy?: { name: string; namespace?: string };
}

export interface WorkspaceTemplate {
  metadata: { name: string; namespace: string; labels?: Record<string, string> };
  spec: WorkspaceTemplateSpec;
}

// Complete idleShutdown block the client sends when idle is present — echoes `detection`
// verbatim, never a partial block.
export interface IdleShutdownRequest {
  enabled: boolean;
  timeoutInMinutes?: number;
  detection?: IdleDetection;
}

export interface CreateWorkspaceRequest {
  name: string;
  displayName: string;
  image?: string;
  resources?: ResourceRequirements;
  storage?: { size: string };
  accessType?: AccessType;
  ownershipType?: OwnershipType;
  templateRef?: { name: string; namespace?: string };
  idleShutdown?: IdleShutdownRequest;
}

export interface UpdateWorkspaceRequest {
  displayName?: string;
  image?: string;
  desiredStatus?: DesiredStatus;
  accessType?: AccessType;
  ownershipType?: OwnershipType;
  resources?: ResourceRequirements;
  storage?: Record<string, unknown>;
  templateRef?: { name: string; namespace?: string };
  idleShutdown?: IdleShutdownRequest;
  podSecurityContext?: Record<string, unknown>;
  accessStrategy?: { name: string; namespace?: string };
}

// --- Advanced YAML editor ---

// The advanced editor submits a raw spec object (a full-spec replace on update) plus a
// name and optional templateRef — the latter two are edited via structured controls
// above the editor, not in the YAML buffer.
export interface AdvancedWorkspacePayload {
  name: string;
  templateRef?: { name: string; namespace?: string };
  spec: WorkspaceSpec;
}

// Discovery (templates / access strategies) fans out to the user's namespace and the
// shared namespace. `access` reports which sources the user's RBAC could list, so the
// UI can show a graceful-degradation notice without treating denial as an error.
export interface DiscoveryAccess {
  user: 'ok' | 'denied';
  shared: 'ok' | 'denied';
}

export interface DiscoveredTemplate extends WorkspaceTemplate {
  sourceNamespace: string;
}

export interface DiscoveredAccessStrategy {
  name: string;
  sourceNamespace: string;
  displayName?: string;
  description?: string;
}

export interface DiscoveryResponse<T> {
  items: T[];
  access: DiscoveryAccess;
  // Present on the templates response: which namespace is the user's own vs. the shared
  // one, so the picker can mirror the operator's own-ns-beats-shared default precedence (A8).
  namespaces?: { own: string; shared: string };
}

// --- Namespace selection ---

// Cheap bootstrap (GET /api/v1/my-namespace): the fully-resolved active namespace
// (cookie-remembered else configured default), no RBAC check. Never null.
export interface MyNamespaceResponse {
  active: string;
}

// Expensive fan-out (GET /api/v1/namespaces?offset=): one page of the RBAC-gated switcher
// list. Paged over a stable ordering; each page SSARs its own slice.
export interface NamespaceListResponse {
  items: Array<{ namespace: string }>;
  // Configured default, only if the user can see it (SSAR-confirmed); else null.
  default: string | null;
  // Echoed page offset into the ordered universe.
  offset: number;
  // Page size (candidates SSAR'd per page).
  limit: number;
  // Ordered-universe size (total candidates, pre-RBAC).
  total: number;
  // True when there are more candidates past what's been scanned — fetch the next page.
  hasMore: boolean;
}

// Find-by-name escape hatch (GET /api/v1/namespaces/:ns/access).
export interface NamespaceAccessResponse {
  namespace: string;
  allowed: boolean;
}

export interface ClusterAccessInfo {
  clusterName: string;
  apiServer: string;
  caCertBase64: string;
  oidcIssuerUrl: string;
  oidcClientId: string;
  oidcClientSecret: string;
  oidcCallbackPort: number;
}
