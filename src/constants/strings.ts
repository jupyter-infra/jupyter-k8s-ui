// UI Strings - centralized for easy updates and i18n readiness

export const strings = {
  app: {
    name: 'Jupyter Workspaces',
    logo: 'J',
  },

  common: {
    loading: 'Loading...',
    cancel: 'Cancel',
    confirm: 'Confirm',
    delete: 'Delete',
    deleting: 'Deleting...',
    back: 'Back',
    close: 'Close',
    copied: 'Copied!',
    copyFailed: 'Copy failed',
    copyCommand: (command: string) => `Copy ${command}`,
    private: 'Private',
    public: 'Public',
    cores: 'cores',
    gb: 'GiB',
    min: 'min',
  },

  workspace: {
    // List page
    listTitle: 'Workspaces',
    listDescription: 'Create and manage your Jupyter development environments',
    searchPlaceholder: 'Search workspaces...',
    filterAll: 'All',
    filterMine: 'My Workspaces',
    newWorkspace: 'New Workspace',
    refresh: 'Refresh',
    createWorkspace: 'Create Workspace',
    noWorkspacesYet: 'No workspaces yet',
    noWorkspacesFound: 'No workspaces found',
    noWorkspacesDescription: 'Create your first workspace to get started',
    noWorkspacesSearchDescription: 'Try adjusting your search or filters',
    sessionExpired: 'Session expired',
    sessionExpiredDescription: 'Your session has expired. Please sign in again to continue.',
    signInAgain: 'Sign in again',

    // Card
    moreOptions: 'More options',
    openWorkspace: 'Open workspace',
    open: 'Open',
    details: 'Details',
    start: 'Start',
    stop: 'Stop',
    edit: 'Edit',
    viewOnly: 'View only',
    viewDetails: 'View details',

    // Detail page
    detailConditions: 'Conditions',
    detailInfo: 'Information',

    // Status
    statusRunning: 'Running',
    statusStarting: 'Starting',
    statusStopped: 'Stopped',
    // The status chip's text when the operator recorded a start step or a failure reason.
    statusDetail: (status: string, detail: string) => `${status} (${detail})`,
    startStepWaitingForNode: 'provisioning node',
    startStepPullingImage: 'pulling image',
    startStepStartingContainer: 'starting container',

    // Create page
    createTitle: 'Create Workspace',
    createDescription: 'Configure your new development environment',

    // Template picker
    templatePickerTitle: 'Template',
    templateNoTemplateName: 'No template',
    templateNoTemplateDescription: 'Bare workspace: choose the image and resources within static bounds.',
    templateSharedDenied: "Some shared templates couldn't be loaded. You may be missing access to the shared namespace.",
    templateLoadError: "Couldn't load templates; continuing with static bounds.",
    // Lock tooltips state what sets a value and give no instructions: whether the user can change
    // it (another template, no template) depends on what the cluster allows, which the form can't know.
    // The template lock on edit is the exception: the YAML editor can change templateRef.
    templateLockedTooltipEdit: 'This workspace references a template. Use the YAML editor to change this setting.',
    templateLockedTooltipCreate: 'Your environment enforces a template.',
    imageLockedTooltip: 'This template sets the application image.',
    nameLockedTooltip: 'The workspace name is its primary identifier and cannot be changed after creation.',
    storageLockedTooltip: 'Storage size can only be set at the time of creation.',
    templateCustomUnresolved: (name: string) => `Custom: ${name}`,
    templateNotAccessible: "This workspace references a template you can't access. The server enforces its bounds and may reject changes.",

    // Form sections
    sectionWorkspace: 'Workspace',
    sectionTemplate: 'Template',
    sectionBasicInfo: 'Basic Information',
    sectionEnvironment: 'Application',
    sectionResources: 'Resources',
    sectionAccess: 'Access',
    sectionIdleShutdown: 'Idle Shutdown',
    sectionSettings: 'Settings',

    // Idle shutdown
    idleShutdownEnable: 'Enable automatic shutdown when idle',
    idleShutdownTimeout: 'Idle timeout',
    idleShutdownLockedTooltip: 'This template requires idle shutdown to be enabled.',

    // Form fields
    fieldName: 'Name',
    fieldNamePlaceholder: 'my-workspace',
    fieldNameHelper: 'Lowercase letters, numbers, and hyphens',
    fieldDisplayName: 'Display Name',
    fieldTemplate: 'Template (optional)',
    fieldTemplatePlaceholder: 'Select a template...',
    fieldImage: 'Image',
    fieldImagePlaceholder: 'Select or enter a custom image...',
    fieldImageHelper: 'You can enter any container image URL',
    imageRequiredNoTemplate: 'Specify an application image when not referencing a template.',
    fieldMountPath: 'Storage Mount Path',
    fieldMountPathHelper: 'Directory where persistent storage will be mounted',

    // Resources
    resourceCpu: 'CPU',
    resourceMemory: 'Memory',
    resourceStorage: 'Storage',

    // Access
    accessQuestion: 'Who can access this workspace?',
    accessPublicTitle: 'Public',
    accessPublicDescription: 'Anyone can connect',
    accessPrivateTitle: 'Private',
    accessPrivateDescription: 'Only you can connect',
    // Shown beside the locked toggle when the template pins accessType.
    accessPinnedHint: (template: string, accessType: 'Public' | 'OwnerOnly') =>
      `The ${template} template creates ${accessType === 'OwnerOnly' ? 'private' : 'public'} workspaces.`,
    // Hover text on the locked toggle and its lock icon.
    accessLockedTooltip: 'This template sets who can access the workspace.',
    // Template card line when the template pins accessType.
    templatePinnedAccess: (accessType: 'Public' | 'OwnerOnly') => (accessType === 'OwnerOnly' ? 'Private workspaces' : 'Public workspaces'),

    // CRD reference docs (used by the advanced box + the editor's doc link)
    advancedHintDocsUrl: 'https://jupyter-k8s.readthedocs.io/en/latest/reference/custom-resources/workspace.html',

    // Advanced create box (create page). The description is assembled with inline
    // links in the component: "{intro} {kubectl link} or read the {CRD reference link}."
    advancedBoxTitle: 'Advanced',
    advancedBoxIntro: 'Need more knobs? Edit the workspace spec in a YAML editor,',
    advancedBoxKubectl: 'use kubectl',
    advancedBoxDocsMid: 'or read the',
    advancedBoxDocsLink: 'CRD reference',
    advancedBoxButton: 'YAML editor',
    // Inline form <-> YAML toggle on the create page.
    advancedSwitchToYaml: 'YAML editor',
    advancedSwitchToForm: 'Simple form',
    advancedDiscardTitle: 'Discard YAML edits?',
    advancedDiscardMessage: 'Switching back to the simple form will discard your YAML changes. Continue?',
    advancedDiscardConfirm: 'Discard & switch',

    // Delete dialog
    deleteTitle: 'Delete Workspace',
    deleteMessage: (name: string, namespace?: string) =>
      namespace
        ? `Are you sure you want to delete "${name}" in ${namespace}? This action cannot be undone.`
        : `Are you sure you want to delete "${name}"? This action cannot be undone.`,

    // Simple edit page
    editTitle: 'Edit Workspace',
    editSave: 'Save Changes',
    editConformTitle: 'This workspace was adjusted to fit its template:',
    editConformDismiss: 'Dismiss',
    editConformCpu: (from: string, to: string) => `CPU reduced from ${from} to ${to} (template limit).`,
    editConformMemory: (from: string, to: string) => `Memory reduced from ${from} to ${to} (template limit).`,
    editConformStorage: (from: string, to: string) => `Storage adjusted from ${from} to ${to} (template limit).`,
    editConformImage: (from: string, to: string) => `Image changed from "${from}" to "${to}" (not allowed by template).`,
    editConformIdleTimeout: (from: string, to: string) => `Idle timeout adjusted from ${from} to ${to} (template bounds).`,
    editConformIdleEnabled: 'Idle shutdown was enabled as required by the template.',
    editConformAccessType: (from: string, to: string) => `Access changed from ${from} to ${to} (set by the template).`,
    editConformAccelerator: (label: string, from: string, to: string) => `${label} adjusted from ${from} to ${to} (template bounds).`,

    // Advanced YAML editor
    advancedCreateTitle: 'Create Workspace (Advanced)',
    advancedEditTitle: 'Edit Workspace (Advanced)',
    advancedEditLink: 'Advanced YAML editor',
    advancedSpecLabel: 'Workspace spec',
    advancedSpecDocsPrefix: 'Refer to the',
    advancedSpecDocsLink: 'documentation',
    advancedSpecDocsSuffix: 'for details about field shapes.',
    advancedTemplateLabel: 'Template',
    advancedTemplateNone: '(none — use namespace default)',
    advancedTemplateFreeText: 'Enter template name manually',
    advancedResolvedBanner: 'This shows the current resolved configuration, including values applied by the template.',
    advancedTemplateSwitchCaution:
      "Changing the template may request resources that can't be applied to an existing workspace. For example, a storage volume may not shrink, and only certain types of storage support scaling up in place. Incompatible changes may cause the workspace to fail to restart.",
    advancedTemplateSwitchTitle: 'Regenerate scaffold?',
    advancedTemplateSwitchMessage: (tmpl: string) =>
      `Apply "${tmpl}"'s defaults to the editor? This regenerates the scaffold and discards your current YAML edits.`,
    advancedTemplateSwitchConfirm: 'Regenerate',
    advancedTemplateSwitchKeep: 'Keep my edits',
    advancedTemplatesUnavailable: "Couldn't load available templates — you can still enter a template reference manually; validation will confirm it on save.",
    advancedValidate: 'Validate',
    advancedValidating: 'Validating…',
    advancedValidationPassed: 'Validation passed — the cluster accepts this manifest.',
    advancedValidateRequestFailed: 'Validation request failed — the server may be unreachable.',
    advancedSyntaxOk: 'YAML syntax',
    advancedSchemaOk: 'Schema',
    advancedSharingTypePinned: (tmpl: string, field: 'accessType' | 'ownershipType', pinned: 'Public' | 'OwnerOnly') =>
      `Template "${tmpl}" fixes ${field} to ${pinned}. Set it to ${pinned} or remove the line, or validation will reject it.`,
    advancedImageNotAllowed: (tmpl: string) => `Current image isn't in template "${tmpl}"'s allowed list — pick from the list or validation may reject it.`,
    advancedSaveCreate: 'Create Workspace',
    advancedSaveEdit: 'Save Changes',
    advancedLoadError: 'Could not load this workspace.',
    advancedEditNotAllowedTitle: 'This workspace cannot be edited right now',
    advancedEditNotOwner: 'Only the workspace owner can edit it.',
    advancedEditNotStopped: 'Stop the workspace before editing — editing a running workspace would restart it and interrupt any active session.',
    advancedBack: 'Back to workspaces',

    // Advanced editor — template guidance panel
    guidanceBoundsHeader: 'Bounds',
    guidanceImages: 'Images',
    guidanceAnyImage: 'Any image allowed',
    guidanceAnyImagePlus: 'Suggested (custom images also allowed):',
    guidanceDefaultImageOnly: 'Default image only',
    guidanceResources: 'Resources',
    guidanceCpu: 'CPU',
    guidanceMemory: 'Memory',
    guidanceStorage: 'Storage',
    guidanceStorageSize: 'Size',
    guidanceIdleShutdown: 'Idle shutdown',
    guidanceIdleRequired: 'Required',
    guidanceIdleOptional: 'Optional',
    guidanceIdleTimeout: 'Timeout (minutes)',
    guidanceSharing: 'Sharing',
    guidanceAccessType: 'Access',
    guidanceOwnershipType: 'Ownership',
    // e.g. "OwnerOnly (fixed)" when the template pins it, "Public (default)" otherwise.
    guidanceSharingValue: (value: string, pinned: boolean) => `${value} (${pinned ? 'fixed' : 'default'})`,
  },

  kubectl: {
    navTooltip: 'Kubectl Access',
    navAriaLabel: 'Kubectl access',
    title: 'Kubectl Access',
    description: 'Connect to this cluster from your terminal.',
    instruction: 'Copy the script below and paste it into your terminal. It will configure kubectl to connect to this cluster.',
    infoCaption: 'These values are pre-configured in the script below.',
    verifyHint: 'After running, verify with:',
    verifyCommand: 'kubectl get workspaces',
    copy: 'Copy',
    download: 'Download',
    copied: 'Copied!',
    unavailable: 'Cluster access configuration is not available. An administrator needs to configure the OIDC environment variables on the server.',
    osMac: 'macOS',
    osLinux: 'Linux',
    osWindows: 'Windows',
    clusterLabel: 'Cluster',
    issuerLabel: 'Issuer',
    clientLabel: 'Client ID',
    bannerTitle: 'Prefer the terminal?',
    bannerDescription: 'Run a one-time script to configure kubectl for this cluster.',
    bannerAction: 'Get script',
    bannerHint: 'Always available via the',
    bannerHintIcon: 'in the toolbar.',
  },

  // The open controls for a workspace over SSH and their setup dialog. Sentences with an inline link are assembled
  // in the component from the fragments around the link text.
  remote: {
    openIn: (editor: string) => `Open in ${editor}`,
    openInCaption: 'Open in',
    terminalCaption: 'From a terminal',
    copySsh: 'Copy SSH command',
    sshCopied: 'SSH command copied',
    sshCopyFailed: 'Could not copy the SSH command',
    setup: 'Setup instructions',
    setupTitle: 'Remote access setup',
    remoteAccess: 'Remote access',
    remoteAccessOwnerOnly: 'Available to the owner only',
    remoteAccessPlatform: "Through the platform's own tools",
    remoteAccessDisabled: 'Not enabled',
    dialogIntro: (editor: string) =>
      `${editor} opens this workspace over SSH through the kubectl-workspace plugin. If ${editor} did not open, set up this computer once, then use Open in ${editor} below.`,
    setupIntro:
      'Desktop editors open this workspace over SSH through the kubectl-workspace plugin. Set up this computer once, then open the workspace with one of the editors below.',
    stepEditorBefore: 'Install',
    stepEditorLast: 'or',
    stepExtensionBefore: 'Each needs its Remote-SSH extension:',
    stepExtensionFor: 'for',
    stepKubectlBefore: 'Configure kubectl for this cluster from the',
    stepKubectlLink: 'Kubectl Access page',
    stepPluginBefore: 'Install the kubectl-workspace plugin by following its',
    stepPluginLink: 'install instructions',
    stepPluginAfter: ', which put the kubectl-workspace binary on your PATH.',
    stepSshConfig: 'Once per cluster, install the SSH configuration entry:',
    stepConnect: (editor?: string) =>
      editor ? `Then open the workspace with Open in ${editor}, or from a terminal:` : 'Then open the workspace in your editor, or from a terminal:',
    stepOpenCommand: 'If the editor cannot connect, this command signs you in and opens it:',
    stepOpenCommandAnyEditor: (opened: string, flags: string) =>
      `If the editor cannot connect, this command signs you in and opens ${opened}. Add ${flags} for another editor:`,
    aliasNote: (cluster: string) =>
      `The alias uses the cluster name "${cluster}", the name the command above installs the SSH entry under. An entry kept under another name is reached with kubectl workspace open.`,
    pluginInstallUrl: 'https://github.com/jupyter-infra/kubectl-workspace#install',
  },

  error: {
    title: 'Something went wrong',
    description: 'An unexpected error occurred. Please try refreshing the page or go back to the home page.',
    goHome: 'Go to Home',
  },

  theme: {
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    toggle: 'Toggle theme',
  },

  namespace: {
    label: 'Namespace',
    switcherAriaLabel: 'Select namespace',
    searchPlaceholder: 'Find a namespace by name…',
    loadMore: 'Load more',
    loadingMore: 'Loading…',
    moreHint: 'More namespaces available.',
    refresh: 'Refresh namespaces',
    // Find-by-name results
    findNotAllowed: (ns: string) => `You don't have access to "${ns}".`,
    findChecking: 'Checking access…',
    // Shown when the access check itself failed (after one retry) — NOT a denial: access is
    // unknown, so we don't tell the user they lack access when they may well have it.
    findCheckFailed: "Couldn't check access — please try again.",
    // "Which namespace am I in" restatements at cost points
    creatingIn: (ns: string) => `Creating in ${ns}`,
    // Empty states — two distinct screens (see plan)
    selectPromptTitle: 'Select a namespace to get started',
    selectPromptDescription: "You don't have access to the default namespace. Choose one you can use.",
    selectPromptAction: 'Select a namespace',
    noneTitle: 'No namespaces available',
    noneDescription: 'Ask your admin to grant you access to a workspace namespace, or to label one for discovery.',
    // List/detail scope reinforcers
    noWorkspacesIn: (ns: string) => `No workspaces in ${ns}`,
    // Shown when the namespace lookup failed after retries. The namespace is unknown, not empty,
    // so the empty states above would mislead.
    loadErrorTitle: "Couldn't load your namespace",
    loadErrorDescription: 'The namespace lookup failed. Retry, or reload the page if it keeps failing.',
    loadErrorAction: 'Retry',
  },

  a11y: {
    searchWorkspaces: 'Search workspaces',
    filterWorkspaces: 'Filter workspaces',
    homeLink: 'Jupyter Workspaces Home',
    userMenu: (username: string) => `User: ${username}`,
    workspaceCard: (name: string, status: string) => `${name} workspace, ${status}`,
    resourceSlider: (resource: string, value: number, unit: string) => `${resource}: ${value} ${unit}`,
    templateCard: (name: string) => `Select ${name} template`,
  },
} as const;

// Image options - using short names that map to built-in images in the controller
export const imageOptions = [
  {
    value: 'uv',
    label: 'Python UV',
    description: 'Fast Python with UV package manager',
  },
  {
    value: 'jupyter/base-notebook:latest',
    label: 'JupyterLab',
    description: 'Classic Jupyter notebook environment',
  },
] as const;

// Resource configuration
export const resourceBounds = {
  cpu: { min: 0.5, max: 8, step: 0.5, unit: 'cores' },
  memory: { min: 1, max: 16, step: 1, unit: 'GiB' },
  storage: { min: 5, max: 100, step: 5, unit: 'GiB' },
} as const;

// Friendly display labels for well-known extended-resource keys; any key not listed
// here renders raw (the raw key stays visible either way, as slider sublabel or tooltip).
export const ACCELERATOR_LABELS: Record<string, string> = {
  'nvidia.com/gpu': 'GPU',
  'amd.com/gpu': 'GPU (AMD)',
  'intel.com/gpu': 'GPU (Intel)',
};
