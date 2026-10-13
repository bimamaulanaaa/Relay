'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast, confirmDialog } from '@/lib/toast';
import { ArrowLeft, CheckCircle2, ExternalLink, FileText, Globe, Paperclip, Pen, Plus, RotateCw, Search, Trash2, Upload, X } from 'lucide-react';
import { PROVIDERS, PROVIDER_BY_ID, applyCredTemplate, buildToolParameters, scopesForProvider, type ProviderDef, type ProviderAction } from '@/lib/integrationProviders';
import BrandLogo from '@/components/BrandLogo';
import ExpandableTextarea from '@/components/ExpandableTextarea';
import { FormattedText } from '@/lib/formatMessage';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { useT, useI18n } from '@/lib/i18n/client';
import type { TKey, Translator } from '@/lib/i18n/types';
import {
    Badge,
    Button,
    Card,
    CardBody,
    CardHeader,
    ChatBubble,
    ChatComposer,
    ChatTyping,
    Checkbox,
    ComposerAttachment,
    EmptyState,
    Field,
    FileButton,
    IconButton,
    Input,
    ListRow,
    Modal,
    Notice,
    PageHeader,
    SegmentedControl,
    Select,
    Skeleton,
    Spinner,
    Textarea,
    buttonClasses,
    linkClasses,
} from '@/components/ui';

interface Agent {
    id: string;
    name: string;
    description: string;
    system_prompt: string;
    knowledge_base: string;
    status: boolean;
}

interface Document {
    id: string;
    title: string;
    description: string;
    purpose: string;
    status: string;
    progress: number;
    created_at: string;
}

interface AgentImage {
    id: string;
    file_path: string;
    caption: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
}

interface Integration {
    id: string;
    type: string;
    name: string;
    config: any;
    credentials: any;
    tool_name: string;
    tool_description: string;
    tool_parameters: any;
    permissions: string;
    status: boolean;
}

// Friendly labels for integration IDs the wizard can suggest. Mirrors the
// provider catalog; the custom HTTP tile has no brand name, so its label is
// translated where it is rendered.
const INTEGRATION_LABELS: Record<string, string> = {
    GMAIL: 'Gmail',
    GOOGLE_SHEETS: 'Google Sheets',
    GOOGLE_DOCS: 'Google Docs',
};

// Translated display copy for the provider catalog, keyed by its provider and
// action ids. The catalog itself stays English because an action's description
// is also the default tool description sent to the model; unknown ids fall
// back to the catalog text.
type ActionCopy = { name: TKey<'agents'>; description: TKey<'agents'> };
const PROVIDER_COPY: Record<string, { description: TKey<'agents'>; actions: Record<string, ActionCopy> }> = {
    GMAIL: {
        description: 'providers.gmail.description',
        actions: {
            send_email: { name: 'providers.gmail.actions.sendEmail.name', description: 'providers.gmail.actions.sendEmail.description' },
            search_messages: { name: 'providers.gmail.actions.searchMessages.name', description: 'providers.gmail.actions.searchMessages.description' },
            get_message: { name: 'providers.gmail.actions.getMessage.name', description: 'providers.gmail.actions.getMessage.description' },
        },
    },
    GOOGLE_SHEETS: {
        description: 'providers.sheets.description',
        actions: {
            read_range: { name: 'providers.sheets.actions.readRange.name', description: 'providers.sheets.actions.readRange.description' },
            append_row: { name: 'providers.sheets.actions.appendRow.name', description: 'providers.sheets.actions.appendRow.description' },
        },
    },
    GOOGLE_DOCS: {
        description: 'providers.docs.description',
        actions: {
            get_document: { name: 'providers.docs.actions.getDocument.name', description: 'providers.docs.actions.getDocument.description' },
            create_document: { name: 'providers.docs.actions.createDocument.name', description: 'providers.docs.actions.createDocument.description' },
            append_text: { name: 'providers.docs.actions.appendText.name', description: 'providers.docs.actions.appendText.description' },
        },
    },
};

// The Google OAuth callback reports raw codes in ?error=. Only the ones the
// operator can act on get their own message; the rest share a generic one.
const GOOGLE_ERROR_KEYS: Record<string, TKey<'agents'>> = {
    access_denied: 'google.accessDenied',
    no_refresh_token_grant_again: 'google.grantAgain',
};

// The file pickers' accept lists. The copy next to each one names the same types.
const DOC_ACCEPT_PENDING = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv';
const DOC_ACCEPT_UPLOAD = '.pdf,.docx,.txt,.pptx';
const IMAGE_ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';
const WIZARD_ACCEPT = 'image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.ppt,.pptx';

// A local preview of a picked file. The object URL is created after mount and
// revoked on unmount, so re-renders don't leak one per keystroke.
function useObjectUrl(file: File | null | undefined) {
    const [url, setUrl] = useState<string | undefined>(undefined);
    useEffect(() => {
        if (!file) { setUrl(undefined); return; }
        const next = URL.createObjectURL(file);
        setUrl(next);
        return () => URL.revokeObjectURL(next);
    }, [file]);
    return url;
}

function FileThumb({ file }: { file: File }) {
    const url = useObjectUrl(file);
    return (
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-control border bg-surface-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url && <img src={url} alt="" className="size-full object-cover" />}
        </span>
    );
}

// A file picker with the chosen file next to it: name on one line, size under
// it. On a phone the details wrap under the button instead of being cut down
// to a few letters.
function PickedFile({ thumb, picker, file, meta, empty }: {
    thumb?: ReactNode;
    picker: ReactNode;
    file: File | null;
    meta?: string;
    empty: string;
}) {
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            {thumb}
            {picker}
            <div className="min-w-0 flex-1 basis-40">
                {file ? (
                    <>
                        <p className="truncate text-sm text-ink">{file.name}</p>
                        <p className="text-xs tabular-nums text-ink-soft">{meta}</p>
                    </>
                ) : (
                    <p className="text-sm text-ink-soft">{empty}</p>
                )}
            </div>
        </div>
    );
}

// Icon + text inside a SegmentedControl option.
function OptionLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
    return (
        <span className="inline-flex items-center gap-1.5 [&_svg]:size-4 [&_svg]:shrink-0">
            {icon}
            {children}
        </span>
    );
}

// One file waiting in the AI builder's composer. Images get a caption field,
// because the agent uses the caption to decide when to send the image.
function WizardAttachmentChip({
    att,
    meta,
    t,
    onCaption,
    onRemove,
}: {
    att: { id: string; file: File; kind: 'document' | 'image'; caption: string };
    meta: string;
    t: Translator<'agents'>;
    onCaption: (caption: string) => void;
    onRemove: () => void;
}) {
    const preview = useObjectUrl(att.kind === 'image' ? att.file : null);
    return (
        <ComposerAttachment
            kind={att.kind === 'image' ? 'image' : 'file'}
            previewSrc={preview}
            name={att.file.name}
            meta={meta}
            removeLabel={t('wizard.removeAttachment', { name: att.file.name })}
            onRemove={onRemove}
        >
            {/* A compact visible label: the chip is too small for a Field, and an
                unlabelled box holding the file name reads as the name, not a caption. */}
            {att.kind === 'image' && (
                <label className="mt-1.5 block">
                    <span className="block text-xs text-ink-soft">{t('images.captionLabel')}</span>
                    <Input
                        size="sm"
                        className="mt-1"
                        value={att.caption}
                        onChange={e => onCaption(e.target.value)}
                        aria-label={t('wizard.captionFor', { name: att.file.name })}
                        placeholder={t('wizard.captionPlaceholder')}
                    />
                </label>
            )}
        </ComposerAttachment>
    );
}

export default function Agents() {
    const t = useT('agents');
    const tc = useT('common');
    const tn = useT('nav');
    const { formatNumber } = useI18n();
    const formatPercent = (value: number) => formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 });
    // "820,5 KB" below 1 MB, "1,8 MB" from there on.
    const formatKb = (bytes: number) => {
        const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
        return bytes < 1024 * 1024
            ? t('upload.fileSize', { size: formatNumber(bytes / 1024, oneDecimal) })
            : t('upload.fileSizeMb', { size: formatNumber(bytes / (1024 * 1024), oneDecimal) });
    };
    const providerDescription = (p: ProviderDef) => {
        const key = PROVIDER_COPY[p.id]?.description;
        return key ? t(key) : p.description;
    };
    const actionCopy = (p: ProviderDef, a: ProviderAction, field: keyof ActionCopy) => {
        const key = PROVIDER_COPY[p.id]?.actions[a.id]?.[field];
        return key ? t(key) : a[field];
    };

    const [agents, setAgents] = useState<Agent[]>([]);
    const [loading, setLoading] = useState(true);
    
    // Form state
    const [isEditing, setIsEditing] = useState(false);
    const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [systemPrompt, setSystemPrompt] = useState('');
    const [knowledgeBase, setKnowledgeBase] = useState('');
    const [status, setStatus] = useState(true);
    const [saving, setSaving] = useState(false);

    // Integrations
    const [integrations, setIntegrations] = useState<Integration[]>([]);
    const [isToolModalOpen, setIsToolModalOpen] = useState(false);
    const [toolName, setToolName] = useState('');
    const [toolDisplayName, setToolDisplayName] = useState('');
    const [toolDescription, setToolDescription] = useState('');
    const [toolMethod, setToolMethod] = useState('GET');
    const [toolUrl, setToolUrl] = useState('');
    const [toolAuthType, setToolAuthType] = useState('none');
    const [toolAuthToken, setToolAuthToken] = useState('');
    const [toolHeaders, setToolHeaders] = useState<{key: string, value: string}[]>([{key: '', value: ''}]);
    const [toolParams, setToolParams] = useState<{name: string, type: string, description: string}[]>([{name: '', type: 'string', description: ''}]);
    const [curlString, setCurlString] = useState('');
    // n8n-style: expanded auth + per-section toggles + body type picker
    const [toolAuthUsername, setToolAuthUsername] = useState('');
    const [toolAuthPassword, setToolAuthPassword] = useState('');
    const [toolAuthHeaderName, setToolAuthHeaderName] = useState('');
    const [toolAuthQueryName, setToolAuthQueryName] = useState('');
    const [toolSendQueryParams, setToolSendQueryParams] = useState(false);
    const [toolQueryParams, setToolQueryParams] = useState<{key: string, value: string}[]>([{key: '', value: ''}]);
    const [toolSendHeaders, setToolSendHeaders] = useState(false);
    const [toolSendBody, setToolSendBody] = useState(false);
    const [toolBodyType, setToolBodyType] = useState<'json' | 'form' | 'raw'>('json');
    const [toolBodyFields, setToolBodyFields] = useState<{key: string, value: string}[]>([{key: '', value: ''}]);
    const [toolBodyRaw, setToolBodyRaw] = useState('');
    const [toolBodyRawContentType, setToolBodyRawContentType] = useState('text/plain');

    // Provider gallery (n8n-style preset integrations)
    const [isProviderGalleryOpen, setIsProviderGalleryOpen] = useState(false);
    const [activeProvider, setActiveProvider] = useState<ProviderDef | null>(null);
    const [activeAction, setActiveAction] = useState<ProviderAction | null>(null);
    const [providerCreds, setProviderCreds] = useState<Record<string, string>>({});
    const [providerToolName, setProviderToolName] = useState('');
    const [providerToolDescription, setProviderToolDescription] = useState('');
    const [providerSaving, setProviderSaving] = useState(false);

    // Workspace-level Google OAuth connection, shared across all Google
    // providers (Gmail/Sheets/Docs). Fetched when a Google provider modal
    // opens and refreshed after the user returns from the OAuth callback.
    const [googleConn, setGoogleConn] = useState<{ connected: boolean; email?: string; scopes?: string[] } | null>(null);
    const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
    // After returning from the Google OAuth callback we reopen the edit form of
    // the agent the operator was configuring, instead of dumping them on the list.
    const [reopenAgentId, setReopenAgentId] = useState<string | null>(null);

    // Resource picker (Sheets/Docs) — when the active action declares a
    // `resource` binding, the operator picks a single Drive file here and its
    // ID gets baked into the saved integration's URL.
    type DriveFile = { id: string; name: string; modifiedTime?: string };
    const [resourceFiles, setResourceFiles] = useState<DriveFile[] | null>(null);
    const [resourceLoading, setResourceLoading] = useState(false);
    const [resourceSearch, setResourceSearch] = useState('');
    const [pickedResource, setPickedResource] = useState<DriveFile | null>(null);

    // Knowledge Base Documents
    const [documents, setDocuments] = useState<Document[]>([]);
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    
    // Upload Form State
    const [uploadTitle, setUploadTitle] = useState('');
    const [uploadDescription, setUploadDescription] = useState('');
    const [uploadPurpose, setUploadPurpose] = useState('');
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadUrl, setUploadUrl] = useState('');
    const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');

    // Knowledge Base Images — the agent can send these in WhatsApp replies when
    // the LLM decides a caption matches what the customer is asking for.
    const [images, setImages] = useState<AgentImage[]>([]);
    const [isImageModalOpen, setIsImageModalOpen] = useState(false);
    const [isImageUploading, setIsImageUploading] = useState(false);
    const [imageCaption, setImageCaption] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);

    // The API serves uploads at <apiBase>/uploads/...; the DB stores paths
    // like "uploads/agent-images/<file>". Just prefix with the base origin.
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    const imageUrl = (filePath: string) => `${apiBase}/${filePath}`;

    // Chatbot-driven agent creation — the conversational alternative to the form.
    // `content` is sent to the AI; `display` (when set) is what we show in the
    // bubble — used to keep extracted document text out of the visible chat.
    type WizardMsg = { role: 'user' | 'assistant'; content: string; display?: string };
    const [isWizardOpen, setIsWizardOpen] = useState(false);
    const [wizardMessages, setWizardMessages] = useState<WizardMsg[]>([]);
    const [wizardInput, setWizardInput] = useState('');
    const [wizardSending, setWizardSending] = useState(false);
    const [wizardReadingDoc, setWizardReadingDoc] = useState(false);
    // When the assistant has gathered enough to draft an agent, we stash the
    // draft here and surface an explicit "Create Agent" button. The operator
    // stays in control — nothing is created until they click it, so they can
    // keep refining in the chat as long as they want.
    type WizardDraft = {
        name?: string;
        description?: string;
        system_prompt?: string;
        knowledge_base?: string;
        suggested_integrations?: string[];
        suggested_channel_hint?: string;
    };
    const [wizardDraft, setWizardDraft] = useState<WizardDraft | null>(null);
    // When set, the wizard is refining an EXISTING agent ("Edit with AI") rather
    // than creating a new one. On hand-off we update this agent instead of
    // creating a fresh row.
    const [wizardEditingAgent, setWizardEditingAgent] = useState<Agent | null>(null);
    // Carried from the wizard draft into the edit form: which integrations the
    // operator said they want, and which channel they described. Surfaced as a
    // "recommended next steps" banner after the agent is saved. No credentials
    // ever flow through here.
    const [suggestedIntegrations, setSuggestedIntegrations] = useState<string[]>([]);
    const [suggestedChannelHint, setSuggestedChannelHint] = useState('');
    // Files the user attaches inside the wizard chat. The AI never reads them;
    // they're stashed here and auto-uploaded to the agent's documents/images
    // after the agent is saved (uploading needs an agent id). Images carry a
    // caption (defaults to the filename) since the agent uses it to decide when
    // to send the image.
    type WizardAttachment = { id: string; file: File; kind: 'document' | 'image'; caption: string };
    const [wizardAttachments, setWizardAttachments] = useState<WizardAttachment[]>([]);
    const [announcedAttachmentIds, setAnnouncedAttachmentIds] = useState<string[]>([]);
    // Documents that have already been sent into the chat leave the composer
    // (item: attachment disappears after submit) but are still carried here so
    // they get uploaded to the agent on save. Images stay in the composer so the
    // operator can keep editing their caption until save.
    const [carriedAttachments, setCarriedAttachments] = useState<WizardAttachment[]>([]);
    const [pendingAttachments, setPendingAttachments] = useState<WizardAttachment[]>([]);

    // Keep the newest message (or the typing line) in view as the builder chat grows.
    // The end marker's scroll margin keeps the body's bottom padding visible. The
    // dialog body also shrinks after a reply when the footer grows (draft notice,
    // composer), so it is re-aligned whenever the scrolling body changes size;
    // otherwise the last bubble ends up cut off under the footer.
    const wizardEndRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const end = wizardEndRef.current;
        if (!isWizardOpen || !end) return;
        const toEnd = () => end.scrollIntoView({ block: 'end' });
        const frame = requestAnimationFrame(toEnd);
        let scroller = end.parentElement;
        while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        const observer = scroller ? new ResizeObserver(toEnd) : null;
        if (scroller) observer?.observe(scroller);
        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [isWizardOpen, wizardMessages, wizardSending, wizardDraft]);

    const addWizardFiles = (files: FileList | null) => {
        if (!files) return;
        const added: WizardAttachment[] = Array.from(files).map(f => ({
            id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
            file: f,
            kind: f.type.startsWith('image/') ? 'image' : 'document',
            caption: f.name.replace(/\.[^.]+$/, ''),
        }));
        setWizardAttachments(prev => [...prev, ...added]);
    };
    const removeWizardAttachment = (id: string) =>
        setWizardAttachments(prev => prev.filter(a => a.id !== id));
    const setAttachmentCaption = (id: string, caption: string) =>
        setWizardAttachments(prev => prev.map(a => (a.id === id ? { ...a, caption } : a)));

    // Files attached directly in the create form (before the agent has an id).
    // Stashed in pendingAttachments and uploaded on save, same as the wizard's.
    const addPendingFiles = (files: FileList | null) => {
        if (!files) return;
        const added: WizardAttachment[] = Array.from(files).map(f => ({
            id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
            file: f,
            kind: f.type.startsWith('image/') ? 'image' : 'document',
            caption: f.name.replace(/\.[^.]+$/, ''),
        }));
        setPendingAttachments(prev => [...prev, ...added]);
    };
    const removePendingAttachment = (id: string) =>
        setPendingAttachments(prev => prev.filter(a => a.id !== id));
    const setPendingCaption = (id: string, caption: string) =>
        setPendingAttachments(prev => prev.map(a => (a.id === id ? { ...a, caption } : a)));

    // Upload everything the wizard stashed to a freshly-created agent. Failures
    // are surfaced per-file but don't abort the rest.
    const uploadPendingAttachments = async (agentId: string, atts: WizardAttachment[]) => {
        for (const att of atts) {
            try {
                const fd = new FormData();
                fd.append('file', att.file);
                if (att.kind === 'image') {
                    fd.append('caption', att.caption.trim() || att.file.name);
                    await api.post(`/agents/${agentId}/images`, fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    });
                } else {
                    fd.append('title', att.caption.trim() || att.file.name);
                    fd.append('description', '');
                    fd.append('purpose', '');
                    await api.post(`/agents/${agentId}/documents`, fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    });
                }
            } catch (e) {
                console.error('Failed to upload attachment', att.file.name, e);
                toast.error(t('save.attachmentFailed', { name: att.file.name }));
            }
        }
    };

    useEffect(() => {
        fetchAgents();
    }, []);

    // Handle return from Google OAuth callback: ?connected=google&email=... or ?error=...
    // Backend redirects here after the consent flow finishes.
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('connected') === 'google') {
            const email = params.get('email') || '';
            toast.success(email ? t('google.connectedAs', { email }) : t('google.connected'));
            fetchGoogleConn();
            const agentId = params.get('agent');
            if (agentId) setReopenAgentId(agentId);
            const url = new URL(window.location.href);
            url.searchParams.delete('connected');
            url.searchParams.delete('email');
            url.searchParams.delete('agent');
            window.history.replaceState({}, '', url.toString());
        } else if (params.get('error')) {
            toast.error(t(GOOGLE_ERROR_KEYS[params.get('error') || ''] || 'google.connectFailed'));
            const url = new URL(window.location.href);
            url.searchParams.delete('error');
            window.history.replaceState({}, '', url.toString());
        }
    }, []);

    // Refresh Google connection status whenever a Google provider modal opens.
    useEffect(() => {
        if (activeProvider?.oauthProvider === 'google') {
            fetchGoogleConn();
        }
    }, [activeProvider]);

    // Once agents have loaded after an OAuth return, reopen the edit form for
    // the agent the operator was configuring.
    useEffect(() => {
        if (!reopenAgentId || agents.length === 0) return;
        const agent = agents.find(a => a.id === reopenAgentId);
        if (agent) {
            openEditForm(agent);
            setReopenAgentId(null);
        }
    }, [reopenAgentId, agents]);

    const fetchGoogleConn = async () => {
        try {
            const res = await api.get('/api/integrations/oauth/google/status');
            setGoogleConn(res.data);
        } catch {
            setGoogleConn({ connected: false });
        }
    };

    const startGoogleAuth = async (scopes: string[]) => {
        setGoogleAuthLoading(true);
        try {
            const res = await api.post('/api/integrations/oauth/google/start', { scopes, agent_id: currentAgent?.id || '' });
            if (res.data?.auth_url) {
                window.location.href = res.data.auth_url;
                return;
            }
            toast.error(t('google.startFailed'));
        } catch (err: any) {
            // Plan limits are already toasted by the api client.
            if (err?.__handled) return;
            toast.error(t('google.startFailed'));
        } finally {
            setGoogleAuthLoading(false);
        }
    };

    const disconnectGoogle = async () => {
        if (!(await confirmDialog({ title: t('google.disconnectTitle'), message: t('google.disconnectConfirm'), confirmLabel: tc('actions.disconnect'), danger: true }))) return;
        try {
            await api.delete('/api/integrations/oauth/google/disconnect');
            setGoogleConn({ connected: false });
            toast.success(t('google.disconnected'));
        } catch {
            toast.error(t('google.disconnectFailed'));
        }
    };

    // Drive resource picker — fetches the operator's spreadsheets / docs when
    // the active action declares a `resource` binding.
    const fetchResources = async (kind: 'spreadsheet' | 'document', q?: string) => {
        setResourceLoading(true);
        try {
            const endpoint = kind === 'spreadsheet' ? 'spreadsheets' : 'documents';
            const res = await api.get(`/api/integrations/google/drive/${endpoint}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
            setResourceFiles(res.data?.files || []);
        } catch (err: any) {
            // 403 with error=drive_scope_missing → render the Grant button
            // instead of a list. Other errors fall back to empty list.
            if (err?.response?.status === 403 && err?.response?.data?.error === 'drive_scope_missing') {
                setResourceFiles(null);
            } else {
                setResourceFiles([]);
                toast.error(t('resource.loadFailed'));
            }
        } finally {
            setResourceLoading(false);
        }
    };

    // Reset + refetch resources whenever the active action changes to one
    // that needs a picker, and we have a Google connection with Drive scope.
    useEffect(() => {
        if (!activeAction?.resource) {
            setResourceFiles(null);
            setPickedResource(null);
            setResourceSearch('');
            return;
        }
        if (googleConn?.connected && (googleConn.scopes || []).includes('https://www.googleapis.com/auth/drive.metadata.readonly')) {
            fetchResources(activeAction.resource.kind);
        }
        setPickedResource(null);
        setResourceSearch('');
    }, [activeAction, googleConn]);

    useEffect(() => {
        let interval: any;
        if (isEditing && currentAgent) {
            fetchDocuments(currentAgent.id);
            fetchIntegrations(currentAgent.id);
            fetchImages(currentAgent.id);
            interval = setInterval(() => {
                fetchDocuments(currentAgent.id);
            }, 5000);
        }
        return () => clearInterval(interval);
    }, [isEditing, currentAgent]);

    const fetchAgents = async () => {
        try {
            const res = await api.get('/agents/');
            setAgents(res.data || []);
        } catch (err) {
            console.error('Failed to fetch AI agents', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchDocuments = async (agentId: string) => {
        try {
            const res = await api.get(`/agents/${agentId}/documents`);
            setDocuments(res.data || []);
        } catch (err) {
            console.error('Failed to fetch documents', err);
        }
    };

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentAgent || !uploadFile) return;

        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append('title', uploadTitle);
            formData.append('description', uploadDescription);
            formData.append('purpose', uploadPurpose);
            formData.append('file', uploadFile);

            await api.post(`/agents/${currentAgent.id}/documents`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            setUploadTitle('');
            setUploadDescription('');
            setUploadPurpose('');
            setUploadFile(null);
            setIsUploadModalOpen(false);
            fetchDocuments(currentAgent.id);
        } catch (err) {
            toast.error(t('documents.uploadFailed'));
        } finally {
            setIsUploading(false);
        }
    };

    const handleAddWebsite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentAgent || !uploadUrl.trim()) return;

        setIsUploading(true);
        try {
            await api.post(`/agents/${currentAgent.id}/documents/url`, {
                url: uploadUrl.trim(),
                title: uploadTitle,
                description: uploadDescription,
                purpose: uploadPurpose,
            });

            setUploadTitle('');
            setUploadDescription('');
            setUploadPurpose('');
            setUploadUrl('');
            setUploadMode('file');
            setIsUploadModalOpen(false);
            fetchDocuments(currentAgent.id);
        } catch (err: any) {
            if (err?.__handled || err?.response?.status === 402) return;
            // The backend explains rejections in English only; a 400 here means
            // the address itself was refused (malformed or not a public page).
            toast.error(t(err?.response?.status === 400 ? 'upload.websiteInvalid' : 'upload.websiteFailed'));
        } finally {
            setIsUploading(false);
        }
    };

    const handleDeleteDocument = async (doc: Document) => {
        if (!(await confirmDialog({
            title: t('documents.deleteTitle'),
            message: t('documents.deleteMessage', { name: doc.title }),
            confirmLabel: tc('actions.delete'),
            danger: true,
        }))) return;
        if (!currentAgent) return;

        try {
            await api.delete(`/agents/${currentAgent.id}/documents/${doc.id}`);
            fetchDocuments(currentAgent.id);
        } catch (err) {
            toast.error(t('documents.deleteFailed'));
        }
    };

    const fetchImages = async (agentId: string) => {
        try {
            const res = await api.get(`/agents/${agentId}/images`);
            setImages(res.data || []);
        } catch (err) {
            console.error('Failed to fetch images', err);
        }
    };

    const handleImageUpload = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentAgent || !imageFile) return;
        const caption = imageCaption.trim();
        if (!caption) {
            toast.error(t('images.captionRequired'));
            return;
        }
        setIsImageUploading(true);
        try {
            const formData = new FormData();
            formData.append('file', imageFile);
            formData.append('caption', caption);
            await api.post(`/agents/${currentAgent.id}/images`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            setImageCaption('');
            setImageFile(null);
            setIsImageModalOpen(false);
            fetchImages(currentAgent.id);
        } catch (err: any) {
            if (err?.__handled) return;
            // The backend's reasons are English-only, so map the ones a user can
            // fix (size, file type) to our own copy.
            const status = err?.response?.status;
            const reason: string = err?.response?.data?.error || '';
            toast.error(t(
                status === 413 ? 'images.tooLarge'
                    : /unsupported image type/i.test(reason) ? 'images.unsupportedType'
                    : 'images.uploadFailed',
            ));
        } finally {
            setIsImageUploading(false);
        }
    };

    const handleDeleteImage = async (img: AgentImage) => {
        if (!(await confirmDialog({
            title: t('images.deleteTitle'),
            message: t('images.deleteMessage', { name: img.caption }),
            confirmLabel: tc('actions.delete'),
            danger: true,
        }))) return;
        if (!currentAgent) return;
        try {
            await api.delete(`/agents/${currentAgent.id}/images/${img.id}`);
            fetchImages(currentAgent.id);
        } catch (err) {
            toast.error(t('images.deleteFailed'));
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        // A save isn't destructive, so it isn't confirmed (DESIGN.md: no
        // "Save your changes?" dialogs); the toast reports what happened.
        setSaving(true);
        try {
            const payload = {
                name,
                description,
                system_prompt: systemPrompt,
                knowledge_base: knowledgeBase,
                status
            };

            if (currentAgent) {
                await api.put(`/agents/${currentAgent.id}`, payload);
                if (pendingAttachments.length) {
                    await uploadPendingAttachments(currentAgent.id, pendingAttachments);
                }
                toast.success(t('save.updated'));
            } else {
                const res = await api.post('/agents/', payload);
                const newId: string | undefined = res.data?.id;
                if (newId && pendingAttachments.length) {
                    await uploadPendingAttachments(newId, pendingAttachments);
                }
                toast.success(t('save.created'));
            }
            setPendingAttachments([]);
            setIsEditing(false);
            fetchAgents();
        } catch (err) {
            toast.error(t('save.failed'));
            console.error(err);
        } finally {
            setSaving(false);
        }
    };

    const fetchIntegrations = async (agentId: string) => {
        try {
            const res = await api.get(`/agents/${agentId}/integrations`);
            setIntegrations(res.data || []);
        } catch (err) {
            console.error('Failed to fetch integrations', err);
        }
    };

    const resetToolForm = () => {
        setToolName(''); setToolDisplayName(''); setToolDescription(''); setToolUrl('');
        setToolMethod('GET'); setToolAuthType('none'); setToolAuthToken('');
        setToolAuthUsername(''); setToolAuthPassword('');
        setToolAuthHeaderName(''); setToolAuthQueryName('');
        setToolParams([{name: '', type: 'string', description: ''}]);
        setToolHeaders([{key: '', value: ''}]);
        setToolQueryParams([{key: '', value: ''}]);
        setToolBodyFields([{key: '', value: ''}]);
        setToolBodyRaw(''); setToolBodyRawContentType('text/plain'); setToolBodyType('json');
        setToolSendHeaders(false); setToolSendQueryParams(false); setToolSendBody(false);
        setCurlString('');
    };

    const handleCreateTool = async () => {
        if (!currentAgent || !toolName || !toolUrl || !toolDescription) return;
        try {
            const params: any = { type: 'object', properties: {} as any, required: [] as string[] };
            toolParams.filter(p => p.name).forEach(p => {
                params.properties[p.name] = { type: p.type, description: p.description };
            });

            const hasBody = ['POST', 'PUT', 'PATCH'].includes(toolMethod);

            // Build config — only include sections the user enabled
            const config: any = { url: toolUrl, method: toolMethod };

            if (toolSendHeaders) {
                const headersObj: any = {};
                toolHeaders.filter(h => h.key).forEach(h => { headersObj[h.key] = h.value; });
                if (Object.keys(headersObj).length > 0) config.headers = headersObj;
            }

            if (toolSendQueryParams) {
                const qpObj: any = {};
                toolQueryParams.filter(q => q.key).forEach(q => { qpObj[q.key] = q.value; });
                if (Object.keys(qpObj).length > 0) config.query_params = qpObj;
            }

            if (hasBody && toolSendBody) {
                config.body_type = toolBodyType;
                if (toolBodyType === 'json' || toolBodyType === 'form') {
                    const fieldsObj: any = {};
                    toolBodyFields.filter(f => f.key).forEach(f => { fieldsObj[f.key] = f.value; });
                    if (Object.keys(fieldsObj).length > 0) config.body_fields = fieldsObj;
                } else if (toolBodyType === 'raw') {
                    config.body_raw = toolBodyRaw;
                    config.body_raw_content_type = toolBodyRawContentType;
                }
            } else if (hasBody && !toolSendBody) {
                config.body_type = 'none';
            }

            // Build credentials based on auth type
            let credentials: any = {};
            switch (toolAuthType) {
                case 'bearer':
                    credentials = { auth_type: 'bearer', token: toolAuthToken };
                    break;
                case 'api_key':
                    credentials = { auth_type: 'api_key', header_name: toolAuthHeaderName || 'X-API-Key', header_value: toolAuthToken };
                    break;
                case 'basic':
                    credentials = { auth_type: 'basic', username: toolAuthUsername, password: toolAuthPassword };
                    break;
                case 'query':
                    credentials = { auth_type: 'query', param_name: toolAuthQueryName || 'api_key', param_value: toolAuthToken };
                    break;
            }

            await api.post(`/agents/${currentAgent.id}/integrations`, {
                type: 'HTTP_REQUEST',
                name: toolDisplayName || toolName,
                config,
                credentials,
                tool_name: toolName,
                tool_description: toolDescription,
                tool_parameters: params,
                permissions: 'read_write',
            });
            setIsToolModalOpen(false);
            resetToolForm();
            fetchIntegrations(currentAgent.id);
        } catch (err) {
            toast.error(t('tools.createFailed'));
        }
    };

    const handleCurlPaste = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const val = e.target.value;
        setCurlString(val);
        if (!val.trim().startsWith('curl')) return;

        let method = 'GET';
        if (val.includes('-X POST') || val.match(/--request\s+POST/i)) method = 'POST';
        if (val.includes('-X PUT') || val.match(/--request\s+PUT/i)) method = 'PUT';
        if (val.includes('-X PATCH') || val.match(/--request\s+PATCH/i)) method = 'PATCH';
        if (val.includes('-X DELETE') || val.match(/--request\s+DELETE/i)) method = 'DELETE';
        if (val.match(/-d\s+/) || val.match(/--data(-raw)?\s+/) || val.match(/--data-urlencode\s+/)) {
            if (method === 'GET') method = 'POST'; // infer POST if data is present and method not specified
        }

        const urlMatch = val.match(/'(https?:\/\/[^']+)'/) || val.match(/"(https?:\/\/[^"]+)"/) || val.match(/ (https?:\/\/[^\s]+)/);
        let url = urlMatch ? urlMatch[1] : '';

        // Static URL query params → toolQueryParams (n8n-style)
        let extractedQuery: {key: string, value: string}[] = [];
        if (url.includes('?')) {
            const [baseUrl, queryStr] = url.split('?');
            url = baseUrl;
            const urlParams = new URLSearchParams(queryStr);
            urlParams.forEach((v, k) => extractedQuery.push({ key: k, value: v }));
        }

        // Body detection: prefer urlencoded if --data-urlencode appears anywhere;
        // else if body parses as JSON, treat as JSON fields; else raw.
        let detectedBodyType: 'json' | 'form' | 'raw' = 'json';
        let extractedBodyFields: {key: string, value: string}[] = [];
        let rawBody = '';

        const urlencodeMatches = Array.from(val.matchAll(/--data-urlencode\s+['"]([^'"=]+)=([^'"]*)['"]/gi));
        if (urlencodeMatches.length > 0) {
            detectedBodyType = 'form';
            urlencodeMatches.forEach(m => extractedBodyFields.push({ key: m[1], value: m[2] }));
        } else {
            const bodyMatch = val.match(/--data(?:-raw)?\s+'([^']+)'/i) || val.match(/-d\s+'([^']+)'/i);
            if (bodyMatch) {
                const raw = bodyMatch[1];
                try {
                    const bodyJson = JSON.parse(raw);
                    detectedBodyType = 'json';
                    for (const k of Object.keys(bodyJson)) {
                        const v = bodyJson[k];
                        extractedBodyFields.push({ key: k, value: typeof v === 'object' ? JSON.stringify(v) : String(v) });
                    }
                } catch {
                    // k1=v1&k2=v2 form syntax?
                    if (/^[^=&]+=[^&]*(&[^=&]+=[^&]*)*$/.test(raw)) {
                        detectedBodyType = 'form';
                        new URLSearchParams(raw).forEach((v, k) => extractedBodyFields.push({ key: k, value: v }));
                    } else {
                        detectedBodyType = 'raw';
                        rawBody = raw;
                    }
                }
            }
        }

        // Headers + auth detection
        let authType: 'none' | 'bearer' | 'api_key' | 'basic' | 'query' = 'none';
        let authToken = '';
        let authUser = '';
        let authPass = '';
        let extractedHeaders: {key: string, value: string}[] = [];

        const headerRegex = /-H\s+'([^:]+):\s*([^']+)'/gi;
        let match;
        while ((match = headerRegex.exec(val)) !== null) {
            const key = match[1].trim();
            const value = match[2].trim();
            if (key.toLowerCase() === 'authorization' && value.toLowerCase().startsWith('bearer ')) {
                authType = 'bearer';
                authToken = value.substring(7).trim();
            } else if (key.toLowerCase() === 'content-type') {
                // Don't surface — backend sets this based on body_type
            } else {
                extractedHeaders.push({ key, value });
            }
        }

        // --user user:pass → basic auth
        const basicMatch = val.match(/--user\s+['"]([^:'"]+):([^'"]+)['"]/i) || val.match(/-u\s+['"]([^:'"]+):([^'"]+)['"]/i);
        if (basicMatch) {
            authType = 'basic';
            authUser = basicMatch[1];
            authPass = basicMatch[2];
        }

        // Apply everything
        setToolMethod(method);
        if (url) setToolUrl(url);
        if (authType !== 'none') {
            setToolAuthType(authType);
            if (authType === 'bearer') setToolAuthToken(authToken);
            if (authType === 'basic') { setToolAuthUsername(authUser); setToolAuthPassword(authPass); }
        }
        if (extractedHeaders.length > 0) {
            setToolHeaders(extractedHeaders);
            setToolSendHeaders(true);
        }
        if (extractedQuery.length > 0) {
            setToolQueryParams(extractedQuery);
            setToolSendQueryParams(true);
        }
        if (['POST', 'PUT', 'PATCH'].includes(method) && (extractedBodyFields.length > 0 || rawBody)) {
            setToolBodyType(detectedBodyType);
            if (detectedBodyType === 'raw') setToolBodyRaw(rawBody);
            else setToolBodyFields(extractedBodyFields.length > 0 ? extractedBodyFields : [{key: '', value: ''}]);
            setToolSendBody(true);
        }

        // Auto-generate tool name based on method and URL path
        if (!toolName && url) {
            try {
                const parsedUrl = new URL(url);
                const paths = parsedUrl.pathname.split('/').filter(p => p.length > 0);
                const lastPath = paths.length > 0 ? paths[paths.length - 1].replace(/[^a-zA-Z0-9]/g, '') : 'endpoint';
                setToolName(`${method.toLowerCase()}_${lastPath}`);
                setToolDisplayName(`${method} ${lastPath}`);
            } catch(e) {}
        }
    };

    const openProviderGallery = () => {
        setIsProviderGalleryOpen(true);
    };

    const handlePickProvider = (p: ProviderDef) => {
        if (p.id === 'HTTP_REQUEST') {
            setIsProviderGalleryOpen(false);
            setIsToolModalOpen(true);
            return;
        }
        setActiveProvider(p);
        setActiveAction(p.actions[0]);
        const initialCreds: Record<string, string> = {};
        p.credentialFields.forEach(f => { initialCreds[f.key] = ''; });
        setProviderCreds(initialCreds);
        setProviderToolName(p.actions[0]?.defaultToolName || '');
        setProviderToolDescription(p.actions[0]?.description || '');
        setIsProviderGalleryOpen(false);
    };

    const handleChangeAction = (actionId: string) => {
        if (!activeProvider) return;
        const next = activeProvider.actions.find(a => a.id === actionId);
        if (!next) return;
        setActiveAction(next);
        setProviderToolName(next.defaultToolName || `${activeProvider.id.toLowerCase()}_${next.id}`);
        setProviderToolDescription(next.description);
    };

    const closeProviderConfig = () => {
        setActiveProvider(null);
        setActiveAction(null);
        setProviderCreds({});
        setProviderToolName('');
        setProviderToolDescription('');
    };

    const handleSaveProviderTool = async () => {
        if (!currentAgent || !activeProvider || !activeAction) return;

        // Validate required credentials
        for (const f of activeProvider.credentialFields) {
            if (!providerCreds[f.key]?.trim()) {
                toast.error(t('tools.missingCredential', { field: f.label }));
                return;
            }
        }
        if (!providerToolName.trim()) {
            toast.info(t('tools.nameRequired'));
            return;
        }

        // Bake credential placeholders into the URL/headers at save time so the
        // backend only has to handle runtime LLM-arg templating.
        const url = applyCredTemplate(activeAction.url, providerCreds);
        const headers: Record<string, string> = {};
        if (activeAction.headers) {
            for (const k of Object.keys(activeAction.headers)) {
                headers[k] = applyCredTemplate(activeAction.headers[k], providerCreds);
            }
        }
        if (activeAction.header_auth) {
            headers[activeAction.header_auth.header] = applyCredTemplate(activeAction.header_auth.value, providerCreds);
        }

        const config: Record<string, any> = {
            url,
            method: activeAction.method,
            headers,
        };
        if (activeAction.body_template) config.body_template = activeAction.body_template;
        if (activeAction.body_transform) config.body_transform = activeAction.body_transform;

        const credentials: Record<string, any> = {};
        if (activeProvider.oauthProvider === 'google') {
            // Static credentials aren't used for Google providers — the broker
            // resolves a fresh access token from the workspace's OAuth
            // connection at runtime. Record auth_type so executeHTTPTool's
            // preprocessing knows to do the swap.
            if (!googleConn?.connected) {
                toast.error(t('google.connectFirst'));
                return;
            }
            const required = activeAction.scopes || [];
            const missing = required.filter(s => !(googleConn.scopes || []).includes(s));
            if (missing.length > 0) {
                toast.error(t('google.missingPermissions', { count: missing.length, scopes: missing.join(', ') }));
                return;
            }
            credentials.auth_type = 'google_oauth';
        } else if (activeAction.bearer_from) {
            credentials.auth_type = 'bearer';
            credentials.token = providerCreds[activeAction.bearer_from] || '';
        }

        // Resource picker: bake the chosen resource ID into the URL as a
        // literal (replacing the {{spreadsheetId}}/{{documentId}} placeholder)
        // and strip that parameter out of the AI-facing schema. The AI never
        // sees the ID; the tool is permanently scoped to this resource.
        let toolParams = activeAction.parameters;
        let displayName = `${activeProvider.name} · ${activeAction.name}`;
        if (activeAction.resource) {
            if (!pickedResource) {
                toast.error(t(`resource.${activeAction.resource.kind}.pickFirst`));
                setProviderSaving(false);
                return;
            }
            const paramName = activeAction.resource.parameterFromPicker;
            config.url = (config.url as string).replace(`{{${paramName}}}`, encodeURIComponent(pickedResource.id));
            toolParams = activeAction.parameters.filter(p => p.name !== paramName);
            displayName = `${activeProvider.name} · ${activeAction.name} · ${pickedResource.name}`;
        }

        setProviderSaving(true);
        try {
            await api.post(`/agents/${currentAgent.id}/integrations`, {
                type: activeProvider.id,
                name: displayName,
                config,
                credentials,
                tool_name: providerToolName.trim().replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase(),
                tool_description: providerToolDescription.trim() || activeAction.description,
                tool_parameters: buildToolParameters(toolParams),
                permissions: 'read_write',
            });
            closeProviderConfig();
            fetchIntegrations(currentAgent.id);
        } catch (err) {
            toast.error(t('tools.saveFailed'));
        } finally {
            setProviderSaving(false);
        }
    };

    const handleDeleteIntegration = async (integ: Integration) => {
        if (!(await confirmDialog({
            title: t('tools.deleteTitle'),
            message: t('tools.deleteMessage', { name: integ.name }),
            confirmLabel: tc('actions.delete'),
            danger: true,
        }))) return;
        if (!currentAgent) return;
        try {
            await api.delete(`/agents/${currentAgent.id}/integrations/${integ.id}`);
            fetchIntegrations(currentAgent.id);
        } catch (err) {
            toast.error(t('tools.deleteFailed'));
        }
    };

    const handleDelete = async (agent: Agent) => {
        if (!(await confirmDialog({
            title: t('list.deleteTitle'),
            message: t('list.deleteMessage', { name: agent.name }),
            confirmLabel: t('list.deleteConfirm'),
            danger: true,
        }))) return;
        try {
            await api.delete(`/agents/${agent.id}`);
            fetchAgents();
        } catch (err) {
            toast.error(t('list.deleteFailed'));
        }
    };

    const openCreateForm = () => {
        setCurrentAgent(null);
        setName('');
        setDescription('');
        // A starter the operator edits, so it follows the UI language. The
        // model still replies in the customer's language either way.
        setSystemPrompt(t('form.defaultInstructions'));
        setKnowledgeBase('');
        setStatus(true);
        setSuggestedIntegrations([]);
        setSuggestedChannelHint('');
        setPendingAttachments([]);
        setIsEditing(true);
    };

    const openEditForm = (agent: Agent) => {
        setCurrentAgent(agent);
        setName(agent.name);
        setDescription(agent.description || '');
        setSystemPrompt(agent.system_prompt || '');
        setKnowledgeBase(agent.knowledge_base || '');
        setStatus(agent.status);
        setSuggestedIntegrations([]);
        setSuggestedChannelHint('');
        setPendingAttachments([]);
        setIsEditing(true);
    };

    // Launch the existing secure setup UI for an integration the wizard
    // suggested. OAuth/credentials are entered there, never in the chat.
    const openSuggestedIntegration = (id: string) => {
        if (id === 'HTTP_REQUEST') {
            setIsToolModalOpen(true);
            return;
        }
        const provider = PROVIDER_BY_ID[id];
        if (provider) handlePickProvider(provider);
    };

    const dismissSuggestion = (id: string) => {
        setSuggestedIntegrations(prev => prev.filter(s => s !== id));
    };

    const openWizard = () => {
        setWizardMessages([
            {
                role: 'assistant',
                // Sent to the model as the opening turn too, so it sees the
                // same greeting (and language) the operator does.
                content: t('wizard.greeting'),
            },
        ]);
        setWizardInput('');
        setWizardAttachments([]);
        setAnnouncedAttachmentIds([]);
        setCarriedAttachments([]);
        setWizardDraft(null);
        setWizardEditingAgent(null);
        setIsWizardOpen(true);
    };

    // "Edit with AI" for an existing agent: open the same chat wizard, but seed
    // it with the agent's current configuration so the AI can refine it. The
    // config lives in the first assistant message's `content` (fed to the LLM)
    // while `display` shows the operator a clean greeting. On hand-off we PUT to
    // update this agent rather than creating a new one.
    const openEditWithAI = (agent: Agent) => {
        const configSummary =
            `I'm helping you edit your existing WhatsApp AI agent. Here is its current configuration:\n\n` +
            `Name: ${agent.name}\n` +
            `Description: ${agent.description || '(none)'}\n` +
            `Instructions:\n${agent.system_prompt || '(none)'}\n\n` +
            `Knowledge:\n${agent.knowledge_base || '(none)'}\n\n` +
            `Keep everything the operator doesn't ask to change. When they request a change, re-emit an updated draft reflecting it. What would they like to adjust?`;
        setWizardMessages([
            {
                role: 'assistant',
                content: configSummary,
                display: t('wizard.editGreeting', { name: agent.name }),
            },
        ]);
        setWizardInput('');
        setWizardAttachments([]);
        setAnnouncedAttachmentIds([]);
        setCarriedAttachments([]);
        setWizardDraft(null);
        setWizardEditingAgent(agent);
        setIsWizardOpen(true);
    };

    // Explicit hand-off: the operator clicked "Create Agent". Prefill the form
    // from the current draft, carry attachments over, and switch to the edit
    // view where they review and save.
    const createAgentFromWizard = () => {
        if (!wizardDraft) return;
        const editing = wizardEditingAgent;
        // When editing, keep currentAgent set so Save issues a PUT (update) and
        // the existing docs/integrations/images stay attached. Fall back to the
        // agent's own values for any field the draft left blank.
        setCurrentAgent(editing);
        setName(wizardDraft.name || editing?.name || t('defaults.agentName'));
        setDescription(wizardDraft.description ?? editing?.description ?? '');
        setSystemPrompt(wizardDraft.system_prompt || editing?.system_prompt || '');
        setKnowledgeBase(wizardDraft.knowledge_base ?? editing?.knowledge_base ?? '');
        setStatus(editing ? editing.status : true);
        // Drafts can still name integrations while they're switched off (older
        // drafts, or a model ignoring its prompt) — never offer what can't be connected.
        setSuggestedIntegrations(INTEGRATIONS_ENABLED ? wizardDraft.suggested_integrations || [] : []);
        setSuggestedChannelHint(wizardDraft.suggested_channel_hint || '');
        setPendingAttachments([...carriedAttachments, ...wizardAttachments]);
        setIsWizardOpen(false);
        setIsEditing(true);
        toast.success(editing ? t('wizard.changesReady') : t('wizard.draftReady'));
    };

    const sendWizardMessage = async () => {
        if (wizardSending) return;
        const text = wizardInput.trim();
        // New (un-announced) attachments since the last turn. Documents get their
        // text extracted server-side and fed to the AI inline so it can actually
        // read them; images can't be read here, so we only announce their names.
        const newAtts = wizardAttachments.filter(a => !announcedAttachmentIds.includes(a.id));
        if (!text && newAtts.length === 0) return;

        setWizardInput('');
        if (newAtts.length > 0) setAnnouncedAttachmentIds(prev => [...prev, ...newAtts.map(a => a.id)]);
        setWizardSending(true);

        const blocks: string[] = [];
        const hasDocs = newAtts.some(a => a.kind === 'document');
        if (hasDocs) setWizardReadingDoc(true);
        for (const att of newAtts) {
            if (att.kind === 'image') {
                blocks.push(`[Attached image: ${att.file.name}]`);
                continue;
            }
            try {
                const fd = new FormData();
                fd.append('file', att.file);
                const pr = await api.post('/agents/wizard/parse', fd, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                const docText: string = (pr.data?.text || '').trim();
                const trunc = pr.data?.truncated ? '\n[...document truncated...]' : '';
                blocks.push(docText
                    ? `[Attached document: ${att.file.name}]\n${docText}${trunc}`
                    : `[Attached document: ${att.file.name}] (no readable text found)`);
            } catch (e) {
                console.error('Failed to parse wizard document', att.file.name, e);
                blocks.push(`[Attached document: ${att.file.name}] (could not be read automatically)`);
            }
        }

        if (hasDocs) setWizardReadingDoc(false);

        const content = [text, ...blocks].filter(Boolean).join('\n\n');
        // Short bubble text: never dump the extracted document body into the chat.
        let display = content;
        if (newAtts.length > 0) {
            const names = newAtts.map(a => a.file.name).join(', ');
            const note = t('wizard.attachedNote', { count: newAtts.length, names });
            display = text ? `${text}\n\n${note}` : note;
        }
        const nextHistory: WizardMsg[] = [...wizardMessages, { role: 'user', content, display }];
        setWizardMessages(nextHistory);
        // Sent documents leave the composer but are kept for upload-on-save.
        const sentDocs = newAtts.filter(a => a.kind === 'document');
        if (sentDocs.length > 0) {
            setCarriedAttachments(prev => [...prev, ...sentDocs]);
            setWizardAttachments(prev => prev.filter(a => !sentDocs.some(d => d.id === a.id)));
        }
        try {
            const res = await api.post('/agents/wizard/chat', {
                messages: nextHistory.map(m => ({ role: m.role, content: m.content })),
            });
            const reply: string = res.data?.reply || '';
            const draft = res.data?.draft as {
                name?: string;
                description?: string;
                system_prompt?: string;
                knowledge_base?: string;
                suggested_integrations?: string[];
                suggested_channel_hint?: string;
            } | null;
            if (reply) setWizardMessages(prev => [...prev, { role: 'assistant', content: reply }]);
            // When the assistant signals it has enough, keep the draft ready but
            // DON'T create the agent — the operator decides when via the button.
            if (draft && draft.system_prompt) {
                setWizardDraft(draft);
            }
        } catch (err) {
            toast.error(t('wizard.unreachable'));
            console.error(err);
        } finally {
            setWizardSending(false);
            setWizardReadingDoc(false);
        }
    };

    // ── Render ──────────────────────────────────────────────────────────────

    const pendingDocs = pendingAttachments.filter(a => a.kind === 'document');
    const pendingImages = pendingAttachments.filter(a => a.kind === 'image');
    const hasNewWizardAttachments = wizardAttachments.some(a => !announcedAttachmentIds.includes(a.id));
    const googleMissing =
        activeAction && googleConn?.connected
            ? (activeAction.scopes || []).filter(s => !(googleConn.scopes || []).includes(s))
            : [];
    const hasDriveScope = (googleConn?.scopes || []).includes('https://www.googleapis.com/auth/drive.metadata.readonly');

    const sectionTitle = 'text-base font-semibold text-ink';
    const codeClass = 'rounded-badge bg-surface-sunken px-1 font-mono text-xs text-ink';
    // Card headers with a button: on phones the button goes under the title and
    // description instead of squeezing them into a narrow column.
    const stackOnPhone = 'flex-col sm:flex-row';

    const docStatus = (doc: Document) =>
        doc.status === 'PROCESSING' ? (
            <Badge icon={<Spinner />}>{t('documents.processing', { progress: formatPercent(doc.progress || 0) })}</Badge>
        ) : doc.status === 'FAILED' ? (
            <Badge tone="danger">{t('documents.failed')}</Badge>
        ) : (
            <Badge tone="success">{t('documents.ready')}</Badge>
        );

    // Key/value rows of the custom API form (query parameters, headers, body fields).
    type KV = { key: string; value: string };
    const keyValueRows = (rows: KV[], setRows: (rows: KV[]) => void, keyLabel: string, addLabel: string) => (
        <div className="space-y-2">
            <div aria-hidden className="grid grid-cols-[1fr_1fr_2.75rem] gap-2 text-xs text-ink-soft sm:grid-cols-[1fr_1fr_2rem]">
                <span>{keyLabel}</span>
                <span>{t('httpTool.value')}</span>
            </div>
            {rows.map((row, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_2.75rem] items-center gap-2 sm:grid-cols-[1fr_1fr_2rem]">
                    <Input size="sm" aria-label={keyLabel} value={row.key} onChange={e => { const n = [...rows]; n[i].key = e.target.value; setRows(n); }} />
                    <Input size="sm" aria-label={t('httpTool.value')} value={row.value} onChange={e => { const n = [...rows]; n[i].value = e.target.value; setRows(n); }} />
                    <IconButton size="sm" aria-label={t('httpTool.removeRow')} icon={<X />} onClick={() => setRows(rows.filter((_, j) => j !== i))} />
                </div>
            ))}
            <Button variant="ghost" size="sm" leadingIcon={<Plus />} onClick={() => setRows([...rows, { key: '', value: '' }])}>
                {addLabel}
            </Button>
        </div>
    );

    return (
        <div className="flex h-screen bg-surface-muted">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto">
                {!isEditing ? (
                    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
                        <PageHeader
                            title={tn('agents')}
                            description={t('header.subtitle')}
                            actions={
                                !loading && agents.length === 0 ? (
                                    // The empty state below carries the main action (build with AI).
                                    <Button leadingIcon={<Plus />} onClick={openCreateForm}>
                                        {t('header.createAgent')}
                                    </Button>
                                ) : (
                                    <>
                                        <Button onClick={openWizard}>{t('header.buildWithAi')}</Button>
                                        <Button variant="primary" leadingIcon={<Plus />} onClick={openCreateForm}>
                                            {t('header.createAgent')}
                                        </Button>
                                    </>
                                )
                            }
                        />

                        {loading ? (
                            <ul aria-busy="true" aria-label={t('list.loading')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {[0, 1, 2].map(i => (
                                    <li key={i}>
                                        <Card>
                                            <div className="space-y-3 p-5">
                                                <Skeleton className="w-32" />
                                                <Skeleton className="w-16" />
                                                <Skeleton className="w-full" />
                                                <Skeleton className="w-3/4" />
                                            </div>
                                        </Card>
                                    </li>
                                ))}
                            </ul>
                        ) : agents.length === 0 ? (
                            <EmptyState
                                framed
                                action={
                                    <Button variant="primary" onClick={openWizard}>
                                        {t('empty.cta')}
                                    </Button>
                                }
                                example={
                                    <div className="space-y-4" aria-hidden>
                                        <ChatBubble direction="in" sender={{ kind: 'contact', label: t('empty.exampleCustomer') }}>
                                            {t('empty.exampleQuestion')}
                                        </ChatBubble>
                                        <ChatBubble direction="out" sender={{ kind: 'ai', agent: t('empty.exampleAgent') }}>
                                            {t('empty.exampleReply')}
                                        </ChatBubble>
                                    </div>
                                }
                            >
                                {t('empty.body')}
                            </EmptyState>
                        ) : (
                            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {agents.map(agent => {
                                    const nameId = `agent-name-${agent.id}`;
                                    return (
                                        <li key={agent.id}>
                                            <Card className="flex h-full flex-col">
                                                <div className="flex flex-1 flex-col p-5">
                                                    <div className="flex items-start gap-3">
                                                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                                                            <h2 id={nameId} className="min-w-0 break-words text-lg font-semibold text-ink">
                                                                {agent.name}
                                                            </h2>
                                                            <Badge tone={agent.status ? 'success' : 'neutral'}>
                                                                {agent.status ? tc('status.active') : t('list.inactive')}
                                                            </Badge>
                                                        </div>
                                                        <IconButton
                                                            size="sm"
                                                            className="-mr-2 -mt-1"
                                                            aria-label={t('list.deleteAgent', { name: agent.name })}
                                                            icon={<Trash2 />}
                                                            onClick={() => handleDelete(agent)}
                                                        />
                                                    </div>
                                                    <p className="mt-2 line-clamp-2 text-sm text-ink-soft">
                                                        {agent.description || t('list.noDescription')}
                                                    </p>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
                                                    <Button size="sm" leadingIcon={<Pen />} aria-describedby={nameId} onClick={() => openEditForm(agent)}>
                                                        {tc('actions.edit')}
                                                    </Button>
                                                    <Button size="sm" variant="ghost" aria-describedby={nameId} onClick={() => openEditWithAI(agent)}>
                                                        {t('list.editWithAi')}
                                                    </Button>
                                                </div>
                                            </Card>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                ) : (
                    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
                        <PageHeader
                            back={
                                <Button variant="ghost" size="sm" leadingIcon={<ArrowLeft />} onClick={() => setIsEditing(false)}>
                                    {tc('actions.back')}
                                </Button>
                            }
                            title={currentAgent ? t('form.editTitle') : t('form.createTitle')}
                            description={
                                currentAgent ? t('form.editDescription', { name: currentAgent.name }) : t('form.createDescription')
                            }
                        />

                        {(suggestedIntegrations.length > 0 || suggestedChannelHint) && (
                            <Notice tone="info" title={t('suggestions.title')} className="mb-6">
                                {/* Only ever non-empty while INTEGRATIONS_ENABLED (see createAgentFromWizard). */}
                                {suggestedIntegrations.length > 0 && (
                                    <>
                                        <p>{currentAgent ? t('suggestions.connectSecurely') : t('suggestions.saveFirst')}</p>
                                        <ul className="flex flex-wrap gap-2 pt-2">
                                            {suggestedIntegrations.map(id => {
                                                const label = id === 'HTTP_REQUEST' ? t('suggestions.customApi') : INTEGRATION_LABELS[id] || id;
                                                return (
                                                    <li key={id} className="flex items-center gap-1">
                                                        <Button
                                                            size="sm"
                                                            disabled={!currentAgent}
                                                            leadingIcon={id === 'HTTP_REQUEST' ? <Globe /> : <BrandLogo providerId={id} className="size-4" />}
                                                            onClick={() => openSuggestedIntegration(id)}
                                                        >
                                                            {t('suggestions.connect', { name: label })}
                                                        </Button>
                                                        <IconButton
                                                            size="sm"
                                                            aria-label={t('suggestions.dismiss', { name: label })}
                                                            icon={<X />}
                                                            onClick={() => dismissSuggestion(id)}
                                                        />
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </>
                                )}
                                {suggestedChannelHint && (
                                    <p className={cn(suggestedIntegrations.length > 0 && 'pt-2')}>
                                        {t.rich('suggestions.channelHint', {
                                            channel: suggestedChannelHint,
                                            b: chunks => <span className="font-semibold">{chunks}</span>,
                                            link: chunks => <a href="/channels" className={linkClasses}>{chunks}</a>,
                                        })}
                                    </p>
                                )}
                            </Notice>
                        )}

                        <form onSubmit={handleSave} className="space-y-6">
                            <Card>
                                <CardHeader title={t('form.generalSettings')} />
                                <CardBody className="space-y-4">
                                    <Field label={t('form.nameLabel')} required>
                                        <Input value={name} onChange={e => setName(e.target.value)} placeholder={t('form.namePlaceholder')} />
                                    </Field>
                                    <Field label={t('form.descriptionLabel')} labelSuffix={t('form.optional')} hint={t('form.descriptionHelp')}>
                                        <Input
                                            value={description}
                                            onChange={e => setDescription(e.target.value)}
                                            placeholder={t('form.descriptionPlaceholder')}
                                        />
                                    </Field>
                                    <Field label={t('form.instructionsLabel')} hint={t('form.instructionsHelp')}>
                                        <ExpandableTextarea
                                            title={t('form.instructionsLabel')}
                                            value={systemPrompt}
                                            onChange={e => setSystemPrompt(e.target.value)}
                                            rows={6}
                                            placeholder={t('form.instructionsPlaceholder')}
                                        />
                                    </Field>
                                    <Checkbox
                                        checked={status}
                                        onChange={e => setStatus(e.target.checked)}
                                        label={t('form.activeLabel')}
                                        description={t('form.activeHint')}
                                    />
                                </CardBody>
                            </Card>

                            <Card>
                                <CardHeader title={t('knowledge.title')} description={t('knowledge.description')} />
                                <CardBody>
                                    <Field label={t('knowledge.factsLabel')} hint={t('knowledge.factsHelp')}>
                                        <ExpandableTextarea
                                            title={t('knowledge.factsLabel')}
                                            value={knowledgeBase}
                                            onChange={e => setKnowledgeBase(e.target.value)}
                                            rows={5}
                                            placeholder={t('knowledge.factsPlaceholder')}
                                        />
                                    </Field>
                                </CardBody>
                            </Card>

                            <Card className="overflow-hidden">
                                <CardHeader
                                    className={stackOnPhone}
                                    title={t('documents.title')}
                                    description={t('documents.help')}
                                    actions={
                                        currentAgent ? (
                                            <Button size="sm" leadingIcon={<Upload />} onClick={() => setIsUploadModalOpen(true)}>
                                                {t('documents.add')}
                                            </Button>
                                        ) : (
                                            <FileButton size="sm" multiple accept={DOC_ACCEPT_PENDING} leadingIcon={<Upload />} onFiles={addPendingFiles}>
                                                {t('documents.add')}
                                            </FileButton>
                                        )
                                    }
                                />
                                {!currentAgent ? (
                                    pendingDocs.length === 0 ? (
                                        <EmptyState>{t('documents.emptyPending')}</EmptyState>
                                    ) : (
                                        <ul className="mt-4 divide-y border-t">
                                            {pendingDocs.map(att => (
                                                <li key={att.id}>
                                                    <ListRow
                                                        leading={<FileText aria-hidden className="size-4 shrink-0 text-ink-soft" />}
                                                        title={att.file.name}
                                                        description={t('documents.uploadsOnSave')}
                                                        trailing={
                                                            <IconButton
                                                                size="sm"
                                                                aria-label={t('documents.remove', { name: att.file.name })}
                                                                icon={<X />}
                                                                onClick={() => removePendingAttachment(att.id)}
                                                            />
                                                        }
                                                    />
                                                </li>
                                            ))}
                                        </ul>
                                    )
                                ) : documents.length === 0 ? (
                                    <EmptyState>{t('documents.empty')}</EmptyState>
                                ) : (
                                    <ul className="mt-4 divide-y border-t">
                                        {documents.map(doc => (
                                            <li key={doc.id}>
                                                <ListRow
                                                    leading={<FileText aria-hidden className="size-4 shrink-0 text-ink-soft" />}
                                                    title={doc.title}
                                                    description={docStatus(doc)}
                                                    trailing={
                                                        <IconButton
                                                            size="sm"
                                                            aria-label={t('documents.delete', { name: doc.title })}
                                                            icon={<Trash2 />}
                                                            onClick={() => handleDeleteDocument(doc)}
                                                        />
                                                    }
                                                />
                                                {/* ListRow's description is one truncated line, so the fix for a
                                                    failed file (and the purpose) gets its own wrapping line,
                                                    inset to the text column (16px icon + 12px gap + 16px padding). */}
                                                <p
                                                    className={`-mt-2 break-words pb-3 pl-11 pr-4 text-sm ${
                                                        doc.status === 'FAILED' ? 'text-ink' : 'text-ink-soft'
                                                    }`}
                                                >
                                                    {doc.status === 'FAILED'
                                                        ? t('documents.failedHint')
                                                        : doc.purpose || t('documents.generalPurpose')}
                                                </p>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Card>

                            <Card className="overflow-hidden">
                                <CardHeader
                                    className={stackOnPhone}
                                    title={t('images.title')}
                                    description={t('images.help')}
                                    actions={
                                        currentAgent ? (
                                            <Button size="sm" leadingIcon={<Upload />} onClick={() => setIsImageModalOpen(true)}>
                                                {t('images.add')}
                                            </Button>
                                        ) : (
                                            <FileButton size="sm" multiple accept={IMAGE_ACCEPT} leadingIcon={<Upload />} onFiles={addPendingFiles}>
                                                {t('images.add')}
                                            </FileButton>
                                        )
                                    }
                                />
                                {!currentAgent ? (
                                    pendingImages.length === 0 ? (
                                        <EmptyState>{t('images.emptyPending')}</EmptyState>
                                    ) : (
                                        <ul className="mt-4 divide-y border-t">
                                            {pendingImages.map(att => (
                                                <li key={att.id} className="flex items-start gap-3 px-4 py-3">
                                                    <FileThumb file={att.file} />
                                                    <div className="min-w-0 flex-1 space-y-3">
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-medium text-ink">{att.file.name}</p>
                                                            <p className="truncate text-sm text-ink-soft">{t('documents.uploadsOnSave')}</p>
                                                        </div>
                                                        <Field label={t('images.captionLabel')}>
                                                            <Input
                                                                size="sm"
                                                                value={att.caption}
                                                                onChange={e => setPendingCaption(att.id, e.target.value)}
                                                                // Several rows share the visible label, so the name adds the file.
                                                                aria-label={t('images.captionFor', { name: att.file.name })}
                                                                placeholder={t('images.modal.captionPlaceholder')}
                                                            />
                                                        </Field>
                                                    </div>
                                                    <IconButton
                                                        size="sm"
                                                        aria-label={t('documents.remove', { name: att.file.name })}
                                                        icon={<X />}
                                                        onClick={() => removePendingAttachment(att.id)}
                                                    />
                                                </li>
                                            ))}
                                        </ul>
                                    )
                                ) : images.length === 0 ? (
                                    <EmptyState>{t('images.empty')}</EmptyState>
                                ) : (
                                    <CardBody>
                                        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                            {images.map(img => (
                                                <li key={img.id} className="flex flex-col overflow-hidden rounded-card border bg-surface">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={imageUrl(img.file_path)}
                                                        alt={img.caption}
                                                        loading="lazy"
                                                        className="aspect-square w-full border-b object-cover"
                                                    />
                                                    <div className="flex flex-1 items-start justify-between gap-1 p-2">
                                                        <p className="line-clamp-2 min-w-0 text-xs text-ink-soft">{img.caption}</p>
                                                        <IconButton
                                                            size="sm"
                                                            className="-mr-1 -mt-1"
                                                            aria-label={t('images.delete', { name: img.caption })}
                                                            icon={<Trash2 />}
                                                            onClick={() => handleDeleteImage(img)}
                                                        />
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </CardBody>
                                )}
                            </Card>

                            {/* Integrations are switched off for now: new ones can't be added, so
                                they get one muted line. Integrations an agent already has stay
                                listed and keep working. */}
                            {INTEGRATIONS_ENABLED || integrations.length > 0 ? (
                                <Card className="overflow-hidden">
                                    <CardHeader
                                        className={stackOnPhone}
                                        title={t('tools.title')}
                                        description={INTEGRATIONS_ENABLED ? t('tools.help') : t('tools.helpPaused')}
                                        actions={
                                            INTEGRATIONS_ENABLED ? (
                                                <Button size="sm" leadingIcon={<Plus />} onClick={openProviderGallery}>
                                                    {t('tools.add')}
                                                </Button>
                                            ) : undefined
                                        }
                                    />
                                    {integrations.length === 0 ? (
                                        <EmptyState>{t('tools.empty')}</EmptyState>
                                    ) : (
                                        <ul className="mt-4 divide-y border-t">
                                            {integrations.map(integ => {
                                                const provider = PROVIDER_BY_ID[integ.type];
                                                const isHttp = integ.type === 'HTTP_REQUEST' || !provider;
                                                // A service says what it does; a custom API is identified by the
                                                // address the owner entered for it.
                                                const subtitle = provider
                                                    ? providerDescription(provider)
                                                    : `${integ.config?.method || 'GET'} ${integ.config?.url || ''}`;
                                                return (
                                                    <li key={integ.id}>
                                                        <ListRow
                                                            leading={
                                                                isHttp
                                                                    ? <Globe aria-hidden className="size-4 shrink-0 text-ink-soft" />
                                                                    : <BrandLogo providerId={integ.type} className="size-4 shrink-0" />
                                                            }
                                                            title={integ.name}
                                                            description={subtitle}
                                                            trailing={
                                                                <>
                                                                    {provider?.docsUrl && (
                                                                        <a
                                                                            href={provider.docsUrl}
                                                                            target="_blank"
                                                                            rel="noreferrer noopener"
                                                                            aria-label={t('tools.docs', { name: provider.name })}
                                                                            title={t('tools.docs', { name: provider.name })}
                                                                            className={buttonClasses({ variant: 'ghost', size: 'sm', iconOnly: true })}
                                                                        >
                                                                            <ExternalLink aria-hidden />
                                                                        </a>
                                                                    )}
                                                                    <IconButton
                                                                        size="sm"
                                                                        aria-label={t('tools.delete', { name: integ.name })}
                                                                        icon={<Trash2 />}
                                                                        onClick={() => handleDeleteIntegration(integ)}
                                                                    />
                                                                </>
                                                            }
                                                        />
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </Card>
                            ) : (
                                <p className="text-sm text-ink-soft">{t('tools.comingSoon')}</p>
                            )}

                            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                <Button onClick={() => setIsEditing(false)}>{tc('actions.cancel')}</Button>
                                <Button variant="primary" type="submit" loading={saving}>
                                    {saving ? t('form.saving') : t('form.save')}
                                </Button>
                            </div>
                        </form>
                    </div>
                )}
            </main>

            {/* Dialogs live outside the agent <form>: React events bubble through
                portals, so a submit inside a dialog must not reach handleSave. */}

            {/* ADD DOCUMENT */}
            <Modal
                open={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                dismissible={!isUploading}
                title={t('upload.title')}
                description={t('upload.description')}
                footer={
                    <>
                        <Button onClick={() => setIsUploadModalOpen(false)} disabled={isUploading}>
                            {tc('actions.cancel')}
                        </Button>
                        <Button
                            variant="primary"
                            type="submit"
                            form="agent-upload-form"
                            loading={isUploading}
                            disabled={!isUploading && (uploadMode === 'file' ? !uploadFile : !uploadUrl.trim())}
                        >
                            {isUploading
                                ? uploadMode === 'url' ? t('upload.adding') : t('upload.uploading')
                                : uploadMode === 'url' ? t('upload.submitWebsite') : t('upload.submitFile')}
                        </Button>
                    </>
                }
            >
                <form id="agent-upload-form" onSubmit={uploadMode === 'url' ? handleAddWebsite : handleUpload} className="space-y-4">
                    <SegmentedControl
                        aria-label={t('upload.modeLabel')}
                        value={uploadMode}
                        onValueChange={setUploadMode}
                        options={[
                            { value: 'file', label: <OptionLabel icon={<FileText />}>{t('upload.modeFile')}</OptionLabel> },
                            { value: 'url', label: <OptionLabel icon={<Globe />}>{t('upload.modeWebsite')}</OptionLabel> },
                        ]}
                    />
                    {uploadMode === 'url' ? (
                        <Field label={t('upload.urlLabel')} hint={t('upload.urlHelp')} required>
                            <Input
                                type="url"
                                inputMode="url"
                                value={uploadUrl}
                                onChange={e => setUploadUrl(e.target.value)}
                                placeholder={t('upload.urlPlaceholder')}
                            />
                        </Field>
                    ) : (
                        <Field label={t('upload.fileLabel')} hint={t('upload.fileHint')} group>
                            <PickedFile
                                picker={
                                    <FileButton accept={DOC_ACCEPT_UPLOAD} leadingIcon={<Upload />} onFiles={files => setUploadFile(files[0] || null)}>
                                        {uploadFile ? t('upload.changeFile') : t('upload.chooseFile')}
                                    </FileButton>
                                }
                                file={uploadFile}
                                meta={uploadFile ? formatKb(uploadFile.size) : undefined}
                                empty={t('upload.noFile')}
                            />
                        </Field>
                    )}
                    <Field
                        label={t('upload.titleLabel')}
                        labelSuffix={uploadMode === 'url' ? t('form.optional') : undefined}
                        required={uploadMode === 'file'}
                    >
                        <Input value={uploadTitle} onChange={e => setUploadTitle(e.target.value)} placeholder={t('upload.titlePlaceholder')} />
                    </Field>
                    <Field label={t('upload.purposeLabel')} labelSuffix={t('form.optional')} hint={t('upload.purposeHint')}>
                        <Input value={uploadPurpose} onChange={e => setUploadPurpose(e.target.value)} placeholder={t('upload.purposePlaceholder')} />
                    </Field>
                    <Field label={t('upload.descriptionLabel')} labelSuffix={t('form.optional')}>
                        <Textarea
                            rows={3}
                            value={uploadDescription}
                            onChange={e => setUploadDescription(e.target.value)}
                            placeholder={t('upload.descriptionPlaceholder')}
                        />
                    </Field>
                </form>
            </Modal>

            {/* ADD IMAGE */}
            <Modal
                open={isImageModalOpen}
                onClose={() => setIsImageModalOpen(false)}
                dismissible={!isImageUploading}
                title={t('images.add')}
                description={t('images.modal.description')}
                footer={
                    <>
                        <Button onClick={() => setIsImageModalOpen(false)} disabled={isImageUploading}>
                            {tc('actions.cancel')}
                        </Button>
                        <Button
                            variant="primary"
                            type="submit"
                            form="agent-image-form"
                            loading={isImageUploading}
                            disabled={!isImageUploading && (!imageFile || !imageCaption.trim())}
                        >
                            {isImageUploading ? t('images.modal.saving') : t('images.modal.save')}
                        </Button>
                    </>
                }
            >
                <form id="agent-image-form" onSubmit={handleImageUpload} className="space-y-4">
                    <Field label={t('images.modal.fileLabel')} hint={t('images.modal.fileHint')} group>
                        <PickedFile
                            thumb={imageFile ? <FileThumb file={imageFile} /> : undefined}
                            picker={
                                <FileButton accept={IMAGE_ACCEPT} leadingIcon={<Upload />} onFiles={files => setImageFile(files[0] || null)}>
                                    {imageFile ? t('images.modal.changeFile') : t('images.modal.chooseFile')}
                                </FileButton>
                            }
                            file={imageFile}
                            meta={imageFile ? formatKb(imageFile.size) : undefined}
                            empty={t('images.modal.noFile')}
                        />
                    </Field>
                    <Field label={t('images.modal.captionLabel')} hint={t('images.modal.captionHelp')} required>
                        <Textarea
                            rows={3}
                            maxLength={500}
                            value={imageCaption}
                            onChange={e => setImageCaption(e.target.value)}
                            placeholder={t('images.modal.captionPlaceholder')}
                        />
                    </Field>
                </form>
            </Modal>

            {/* CUSTOM API (only reachable while INTEGRATIONS_ENABLED) */}
            <Modal
                open={isToolModalOpen}
                onClose={() => setIsToolModalOpen(false)}
                size="lg"
                title={t('httpTool.title')}
                description={t('httpTool.description')}
                footer={
                    <>
                        <Button onClick={() => { setIsToolModalOpen(false); resetToolForm(); }}>{tc('actions.cancel')}</Button>
                        <Button variant="primary" onClick={handleCreateTool} disabled={!toolName || !toolUrl || !toolDescription}>
                            {t('tools.save')}
                        </Button>
                    </>
                }
            >
                <div className="space-y-6">
                    <section className="space-y-4">
                        <h3 className={sectionTitle}>{t('httpTool.identity')}</h3>
                        <Field label={t('httpTool.nameLabel')} hint={t('httpTool.nameHint')} required>
                            <Input
                                value={toolName}
                                onChange={e => setToolName(e.target.value.replace(/[^a-z0-9_]/gi, '_').toLowerCase())}
                                placeholder={t('httpTool.namePlaceholder')}
                            />
                        </Field>
                        <Field label={t('httpTool.displayNameLabel')} labelSuffix={t('form.optional')}>
                            <Input value={toolDisplayName} onChange={e => setToolDisplayName(e.target.value)} placeholder={t('httpTool.displayNamePlaceholder')} />
                        </Field>
                        <Field label={t('httpTool.descriptionLabel')} hint={t('httpTool.descriptionHint')} required>
                            <Textarea rows={2} value={toolDescription} onChange={e => setToolDescription(e.target.value)} placeholder={t('httpTool.descriptionPlaceholder')} />
                        </Field>
                    </section>

                    <section className="border-t pt-6">
                        <Field label={t('httpTool.curlLabel')} labelSuffix={t('form.optional')} hint={t('httpTool.curlHint')}>
                            <Textarea rows={2} value={curlString} onChange={handleCurlPaste} placeholder={t('httpTool.curlPlaceholder')} />
                        </Field>
                    </section>

                    <section className="space-y-4 border-t pt-6">
                        <h3 className={sectionTitle}>{t('httpTool.request')}</h3>
                        <div className="grid gap-4 sm:grid-cols-4">
                            <Field label={t('httpTool.method')}>
                                <Select value={toolMethod} onChange={e => setToolMethod(e.target.value)}>
                                    {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(m => (
                                        <option key={m} value={m}>{m}</option>
                                    ))}
                                </Select>
                            </Field>
                            <Field
                                className="sm:col-span-3"
                                label={t('httpTool.url')}
                                required
                                hint={t.rich('httpTool.urlHelp', { token: '{{param}}', code: chunks => <code className={codeClass}>{chunks}</code> })}
                            >
                                <Input value={toolUrl} onChange={e => setToolUrl(e.target.value)} placeholder={t('httpTool.urlPlaceholder')} />
                            </Field>
                        </div>
                        <Field label={t('httpTool.auth')}>
                            <Select value={toolAuthType} onChange={e => setToolAuthType(e.target.value)}>
                                <option value="none">{t('httpTool.authNone')}</option>
                                <option value="basic">{t('httpTool.authBasic')}</option>
                                <option value="bearer">{t('httpTool.authBearer')}</option>
                                <option value="api_key">{t('httpTool.authHeader')}</option>
                                <option value="query">{t('httpTool.authQuery')}</option>
                            </Select>
                        </Field>
                        {toolAuthType === 'basic' && (
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('httpTool.username')}>
                                    <Input autoComplete="off" value={toolAuthUsername} onChange={e => setToolAuthUsername(e.target.value)} />
                                </Field>
                                <Field label={t('httpTool.password')}>
                                    <Input type="password" autoComplete="new-password" value={toolAuthPassword} onChange={e => setToolAuthPassword(e.target.value)} />
                                </Field>
                            </div>
                        )}
                        {toolAuthType === 'bearer' && (
                            <Field label={t('httpTool.bearerToken')}>
                                <Input type="password" autoComplete="off" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} />
                            </Field>
                        )}
                        {toolAuthType === 'api_key' && (
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('httpTool.headerNameLabel')}>
                                    <Input value={toolAuthHeaderName} onChange={e => setToolAuthHeaderName(e.target.value)} placeholder={t('httpTool.headerNamePlaceholder')} />
                                </Field>
                                <Field label={t('httpTool.headerValueLabel')}>
                                    <Input type="password" autoComplete="off" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} />
                                </Field>
                            </div>
                        )}
                        {toolAuthType === 'query' && (
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('httpTool.paramNameLabel')}>
                                    <Input value={toolAuthQueryName} onChange={e => setToolAuthQueryName(e.target.value)} placeholder={t('httpTool.paramNamePlaceholder')} />
                                </Field>
                                <Field label={t('httpTool.paramValueLabel')}>
                                    <Input type="password" autoComplete="off" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} />
                                </Field>
                            </div>
                        )}
                    </section>

                    <section className="space-y-3 border-t pt-6">
                        <Checkbox checked={toolSendQueryParams} onChange={e => setToolSendQueryParams(e.target.checked)} label={t('httpTool.sendQuery')} />
                        {toolSendQueryParams && (
                            <div className="space-y-3 sm:pl-7">
                                <p className="text-sm text-ink-soft">
                                    {t.rich('httpTool.queryHelp', { token: '{{param}}', code: chunks => <code className={codeClass}>{chunks}</code> })}
                                </p>
                                {keyValueRows(toolQueryParams, setToolQueryParams, t('httpTool.name'), t('httpTool.addQuery'))}
                            </div>
                        )}
                        <Checkbox checked={toolSendHeaders} onChange={e => setToolSendHeaders(e.target.checked)} label={t('httpTool.sendHeaders')} />
                        {toolSendHeaders && (
                            <div className="sm:pl-7">{keyValueRows(toolHeaders, setToolHeaders, t('httpTool.headerName'), t('httpTool.addHeader'))}</div>
                        )}
                        {['POST', 'PUT', 'PATCH'].includes(toolMethod) && (
                            <>
                                <Checkbox checked={toolSendBody} onChange={e => setToolSendBody(e.target.checked)} label={t('httpTool.sendBody')} />
                                {toolSendBody && (
                                    <div className="space-y-3 sm:pl-7">
                                        <Field label={t('httpTool.bodyType')}>
                                            <Select value={toolBodyType} onChange={e => setToolBodyType(e.target.value as 'json' | 'form' | 'raw')}>
                                                <option value="json">{t('httpTool.bodyJson')}</option>
                                                <option value="form">{t('httpTool.bodyForm')}</option>
                                                <option value="raw">{t('httpTool.bodyRaw')}</option>
                                            </Select>
                                        </Field>
                                        {(toolBodyType === 'json' || toolBodyType === 'form') && (
                                            <>
                                                <p className="text-sm text-ink-soft">{t('httpTool.bodyFieldsHelp')}</p>
                                                {keyValueRows(toolBodyFields, setToolBodyFields, t('httpTool.name'), t('httpTool.addField'))}
                                            </>
                                        )}
                                        {toolBodyType === 'raw' && (
                                            <>
                                                <Field label={t('httpTool.rawContentType')}>
                                                    <Select value={toolBodyRawContentType} onChange={e => setToolBodyRawContentType(e.target.value)}>
                                                        {['text/plain', 'application/json', 'application/xml', 'text/html', 'text/csv'].map(ct => (
                                                            <option key={ct} value={ct}>{ct}</option>
                                                        ))}
                                                    </Select>
                                                </Field>
                                                <Field label={t('httpTool.rawLabel')}>
                                                    <Textarea
                                                        rows={5}
                                                        value={toolBodyRaw}
                                                        onChange={e => setToolBodyRaw(e.target.value)}
                                                        placeholder={t('httpTool.rawPlaceholder', { token: '{{param}}' })}
                                                    />
                                                </Field>
                                            </>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    <section className="space-y-3 border-t pt-6">
                        <h3 className={sectionTitle}>{t('httpTool.aiParams')}</h3>
                        <p className="text-sm text-ink-soft">
                            {t.rich('httpTool.aiParamsHelp', { token: '{{name}}', code: chunks => <code className={codeClass}>{chunks}</code> })}
                        </p>
                        <ul className="space-y-3">
                            {toolParams.map((p, i) => (
                                <li key={i} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_8rem_1.5fr_2rem] sm:items-center">
                                    <Input
                                        size="sm"
                                        aria-label={t('httpTool.paramName')}
                                        placeholder={t('httpTool.paramName')}
                                        value={p.name}
                                        onChange={e => { const n = [...toolParams]; n[i].name = e.target.value; setToolParams(n); }}
                                    />
                                    <Select
                                        size="sm"
                                        aria-label={t('httpTool.paramType')}
                                        value={p.type}
                                        onChange={e => { const n = [...toolParams]; n[i].type = e.target.value; setToolParams(n); }}
                                    >
                                        <option value="string">{t('httpTool.typeText')}</option>
                                        <option value="number">{t('httpTool.typeNumber')}</option>
                                        <option value="boolean">{t('httpTool.typeYesNo')}</option>
                                    </Select>
                                    <Input
                                        size="sm"
                                        className="col-span-2 sm:col-span-1"
                                        aria-label={t('httpTool.paramDescription')}
                                        placeholder={t('httpTool.paramDescription')}
                                        value={p.description}
                                        onChange={e => { const n = [...toolParams]; n[i].description = e.target.value; setToolParams(n); }}
                                    />
                                    <IconButton
                                        size="sm"
                                        className="col-span-2 justify-self-end sm:col-span-1"
                                        aria-label={t('httpTool.removeRow')}
                                        icon={<X />}
                                        onClick={() => setToolParams(toolParams.filter((_, j) => j !== i))}
                                    />
                                </li>
                            ))}
                        </ul>
                        <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={<Plus />}
                            onClick={() => setToolParams([...toolParams, { name: '', type: 'string', description: '' }])}
                        >
                            {t('httpTool.addParam')}
                        </Button>
                    </section>
                </div>
            </Modal>

            {/* PICK A SERVICE (only reachable while INTEGRATIONS_ENABLED) */}
            <Modal
                open={isProviderGalleryOpen}
                onClose={() => setIsProviderGalleryOpen(false)}
                size="lg"
                title={t('gallery.title')}
                description={t('gallery.subtitle')}
            >
                <ul className="grid gap-3 sm:grid-cols-2">
                    {PROVIDERS.map(p => (
                        <li key={p.id}>
                            <Card className="flex h-full flex-col">
                                <div className="flex-1 p-4">
                                    <div className="flex items-center gap-2">
                                        <BrandLogo providerId={p.id} className="size-4 shrink-0" />
                                        <h3 className="text-sm font-semibold text-ink">{p.name}</h3>
                                    </div>
                                    <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{providerDescription(p)}</p>
                                </div>
                                <div className="flex items-center gap-2 border-t px-4 py-3">
                                    <Button size="sm" onClick={() => handlePickProvider(p)}>{t('gallery.configure')}</Button>
                                    {p.docsUrl && (
                                        <a
                                            href={p.docsUrl}
                                            target="_blank"
                                            rel="noreferrer noopener"
                                            aria-label={t('tools.docs', { name: p.name })}
                                            title={t('tools.docs', { name: p.name })}
                                            className={buttonClasses({ variant: 'ghost', size: 'sm', iconOnly: true })}
                                        >
                                            <ExternalLink aria-hidden />
                                        </a>
                                    )}
                                </div>
                            </Card>
                        </li>
                    ))}
                    <li>
                        <Card className="flex h-full flex-col">
                            <div className="flex-1 p-4">
                                <div className="flex items-center gap-2">
                                    <Globe aria-hidden className="size-4 shrink-0 text-ink-soft" />
                                    <h3 className="text-sm font-semibold text-ink">{t('httpTool.title')}</h3>
                                </div>
                                <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{t('gallery.httpDescription')}</p>
                            </div>
                            <div className="flex items-center gap-2 border-t px-4 py-3">
                                <Button
                                    size="sm"
                                    onClick={() => handlePickProvider({
                                        id: 'HTTP_REQUEST',
                                        name: 'HTTP Request',
                                        description: 'Custom HTTP API. Paste a cURL to auto-fill.',
                                        credentialFields: [],
                                        actions: [],
                                    })}
                                >
                                    {t('gallery.configure')}
                                </Button>
                            </div>
                        </Card>
                    </li>
                </ul>
            </Modal>

            {/* SET UP A SERVICE (only reachable while INTEGRATIONS_ENABLED) */}
            {activeProvider && activeAction && (
                <Modal
                    open
                    onClose={closeProviderConfig}
                    title={activeProvider.name}
                    description={providerDescription(activeProvider)}
                    footer={
                        <>
                            <Button onClick={closeProviderConfig}>{tc('actions.cancel')}</Button>
                            <Button variant="primary" loading={providerSaving} onClick={handleSaveProviderTool}>
                                {providerSaving ? t('tools.saving') : t('tools.save')}
                            </Button>
                        </>
                    }
                >
                    <div className="space-y-6">
                        {activeProvider.docsUrl && (
                            <a
                                href={activeProvider.docsUrl}
                                target="_blank"
                                rel="noreferrer noopener"
                                className={cn(linkClasses, 'inline-flex items-center gap-1.5 text-sm')}
                            >
                                {t('provider.docs', { name: activeProvider.name })}
                                <ExternalLink aria-hidden className="size-4" />
                            </a>
                        )}

                        <Field
                            label={t('provider.action')}
                            hint={actionCopy(activeProvider, activeAction, 'description')}
                            labelAction={
                                activeAction.docsUrl ? (
                                    <a href={activeAction.docsUrl} target="_blank" rel="noreferrer noopener" className={cn(linkClasses, 'text-sm')}>
                                        {t('provider.endpointDocs')}
                                    </a>
                                ) : undefined
                            }
                        >
                            <Select value={activeAction.id} onChange={e => handleChangeAction(e.target.value)}>
                                {activeProvider.actions.map(a => (
                                    <option key={a.id} value={a.id}>{actionCopy(activeProvider, a, 'name')}</option>
                                ))}
                            </Select>
                        </Field>

                        {/* OAuth providers use one workspace-level account; the others take static credentials. */}
                        {activeProvider.oauthProvider === 'google' ? (
                            <section className="space-y-3 border-t pt-6">
                                <h3 className={sectionTitle}>{t('google.heading')}</h3>
                                {!googleConn ? (
                                    <Spinner label={t('google.checking')} />
                                ) : !googleConn.connected ? (
                                    <>
                                        <p className="text-sm text-ink-muted">
                                            {t('google.notConnected', {
                                                action: actionCopy(activeProvider, activeAction, 'name'),
                                                count: (activeAction.scopes || []).length,
                                            })}
                                        </p>
                                        <Button loading={googleAuthLoading} onClick={() => startGoogleAuth(activeAction.scopes || [])}>
                                            {googleAuthLoading ? t('google.opening') : t('google.connectAccount')}
                                        </Button>
                                    </>
                                ) : (
                                    <>
                                        <Notice tone="success" title={tc('status.connected')}>
                                            <p className="truncate">{googleConn.email}</p>
                                            <p>{t('google.permissionsGranted', { count: googleConn.scopes?.length || 0 })}</p>
                                        </Notice>
                                        {googleMissing.length === 0 ? (
                                            <p className="text-sm text-ink-soft">{t('google.permissionReady')}</p>
                                        ) : (
                                            <Notice
                                                tone="warning"
                                                title={t('google.needsPermissions', {
                                                    count: googleMissing.length,
                                                    action: actionCopy(activeProvider, activeAction, 'name'),
                                                })}
                                                action={
                                                    <Button size="sm" loading={googleAuthLoading} onClick={() => startGoogleAuth(activeAction.scopes || [])}>
                                                        {t('google.grant')}
                                                    </Button>
                                                }
                                            >
                                                <ul className="list-disc space-y-1 pl-5">
                                                    {googleMissing.map(s => (
                                                        <li key={s} className="break-all">{s.replace('https://www.googleapis.com/auth/', '')}</li>
                                                    ))}
                                                </ul>
                                            </Notice>
                                        )}
                                        <div className="flex flex-wrap gap-2">
                                            <Button size="sm" disabled={googleAuthLoading} onClick={() => startGoogleAuth(scopesForProvider(activeProvider))}>
                                                {t('google.reauthorize')}
                                            </Button>
                                            <Button size="sm" onClick={disconnectGoogle}>{tc('actions.disconnect')}</Button>
                                        </div>
                                    </>
                                )}
                            </section>
                        ) : activeProvider.credentialFields.length > 0 ? (
                            <section className="space-y-4 border-t pt-6">
                                <h3 className={sectionTitle}>{t('provider.credentials')}</h3>
                                {activeProvider.credentialFields.map(f => (
                                    <Field key={f.key} label={f.label} hint={f.helper} required>
                                        <Input
                                            type={f.secret ? 'password' : 'text'}
                                            autoComplete="off"
                                            value={providerCreds[f.key] || ''}
                                            onChange={e => setProviderCreds({ ...providerCreds, [f.key]: e.target.value })}
                                            placeholder={f.placeholder || ''}
                                        />
                                    </Field>
                                ))}
                            </section>
                        ) : null}

                        {/* Resource picker for actions bound to one Drive file (Sheets/Docs). The
                            picked file's ID is baked into the URL on save and hidden from the AI. */}
                        {activeAction.resource && activeProvider.oauthProvider === 'google' && googleConn?.connected && (() => {
                            const kind = activeAction.resource.kind;
                            return (
                                <section className="space-y-3 border-t pt-6">
                                    <div className="flex items-center justify-between gap-3">
                                        <h3 className={sectionTitle}>{t(`resource.${kind}.heading`)}</h3>
                                        {hasDriveScope && (
                                            <Button variant="ghost" size="sm" leadingIcon={<RotateCw />} onClick={() => fetchResources(kind, resourceSearch)}>
                                                {t('resource.refresh')}
                                            </Button>
                                        )}
                                    </div>
                                    {!hasDriveScope ? (
                                        <Notice
                                            tone="warning"
                                            action={
                                                <Button size="sm" loading={googleAuthLoading} onClick={() => startGoogleAuth(activeAction.scopes || [])}>
                                                    {t('resource.grantDrive')}
                                                </Button>
                                            }
                                        >
                                            {t.rich(`resource.${kind}.grantHint`, {
                                                scope: 'drive.metadata.readonly',
                                                mono: chunks => <code className={codeClass}>{chunks}</code>,
                                            })}
                                        </Notice>
                                    ) : (
                                        <div className="space-y-2">
                                            {pickedResource && (
                                                <div className="flex items-center justify-between gap-3">
                                                    <p className="min-w-0 truncate text-sm text-ink-muted">
                                                        {t.rich('resource.selectedName', {
                                                            name: pickedResource.name,
                                                            b: chunks => <span className="font-medium text-ink">{chunks}</span>,
                                                        })}
                                                    </p>
                                                    <Button variant="ghost" size="sm" onClick={() => setPickedResource(null)}>
                                                        {t('resource.clear')}
                                                    </Button>
                                                </div>
                                            )}
                                            <Input
                                                size="sm"
                                                leadingIcon={<Search />}
                                                aria-label={t(`resource.${kind}.search`)}
                                                placeholder={t(`resource.${kind}.search`)}
                                                value={resourceSearch}
                                                onChange={e => {
                                                    const v = e.target.value;
                                                    setResourceSearch(v);
                                                    fetchResources(kind, v);
                                                }}
                                            />
                                            <div className="max-h-48 overflow-y-auto rounded-card border">
                                                {resourceLoading ? (
                                                    <div className="px-4 py-3">
                                                        <Spinner label={tc('status.loading')} />
                                                    </div>
                                                ) : !resourceFiles || resourceFiles.length === 0 ? (
                                                    <p className="px-4 py-3 text-sm text-ink-soft">{t(`resource.${kind}.empty`)}</p>
                                                ) : (
                                                    <ul className="divide-y">
                                                        {resourceFiles.map(f => (
                                                            <li key={f.id}>
                                                                <ListRow
                                                                    title={f.name}
                                                                    selected={pickedResource?.id === f.id}
                                                                    onClick={() => setPickedResource(f)}
                                                                    trailing={
                                                                        pickedResource?.id === f.id
                                                                            ? <CheckCircle2 aria-hidden className="size-4 text-brand" />
                                                                            : undefined
                                                                    }
                                                                />
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </section>
                            );
                        })()}
                    </div>
                </Modal>
            )}

            {/* AI BUILDER: the owner's messages are outgoing, the assistant's incoming. */}
            <Modal
                open={isWizardOpen}
                onClose={() => setIsWizardOpen(false)}
                size="lg"
                // Phones get the full height, so the conversation isn't squeezed by the composer.
                className="h-[calc(100dvh-2rem)] sm:h-[80vh]"
                title={wizardEditingAgent ? t('wizard.editTitle', { name: wizardEditingAgent.name }) : t('wizard.title')}
                description={wizardEditingAgent ? t('wizard.editSubtitle') : t('wizard.subtitle')}
                footer={
                    <div className="min-w-0 flex-1 space-y-3">
                        {/* Info, not success: nothing is saved until the owner reviews the form. */}
                        {wizardDraft && (
                            <Notice
                                tone="info"
                                action={
                                    <Button variant="primary" size="sm" disabled={wizardSending} onClick={createAgentFromWizard}>
                                        {wizardEditingAgent ? t('wizard.applyChanges') : t('wizard.createFromDraft')}
                                    </Button>
                                }
                            >
                                {wizardEditingAgent ? t('wizard.draftBodyEdit') : t('wizard.draftBodyCreate')}
                            </Notice>
                        )}
                        <ChatComposer
                            value={wizardInput}
                            onValueChange={setWizardInput}
                            onSend={sendWizardMessage}
                            aria-label={t('wizard.inputLabel')}
                            placeholder={t('wizard.inputPlaceholder')}
                            sendLabel={t('wizard.send')}
                            attach={
                                <FileButton
                                    iconOnly
                                    variant="ghost"
                                    multiple
                                    accept={WIZARD_ACCEPT}
                                    aria-label={t('wizard.attachTitle')}
                                    leadingIcon={<Paperclip />}
                                    onFiles={addWizardFiles}
                                />
                            }
                            attachments={
                                wizardAttachments.length > 0
                                    ? wizardAttachments.map(att => (
                                          <WizardAttachmentChip
                                              key={att.id}
                                              att={att}
                                              meta={formatKb(att.file.size)}
                                              t={t}
                                              onCaption={caption => setAttachmentCaption(att.id, caption)}
                                              onRemove={() => removeWizardAttachment(att.id)}
                                          />
                                      ))
                                    : undefined
                            }
                            canSend={wizardInput.trim() !== '' || hasNewWizardAttachments}
                            sending={wizardSending}
                            hint={t(INTEGRATIONS_ENABLED ? 'wizard.footerIntegrations' : 'wizard.footer')}
                        />
                    </div>
                }
            >
                <div>
                    {wizardMessages.map((m, i) => {
                        const prev = wizardMessages[i - 1];
                        const newRun = !prev || prev.role !== m.role;
                        return (
                            <ChatBubble
                                key={i}
                                direction={m.role === 'user' ? 'out' : 'in'}
                                sender={m.role === 'assistant' && newRun ? { kind: 'ai' } : undefined}
                                className={i === 0 ? undefined : newRun ? 'mt-4' : 'mt-1'}
                            >
                                {/* The model answers in Markdown; what the owner typed stays literal. */}
                                {m.role === 'assistant' ? (
                                    <FormattedText syntax="markdown" text={m.display ?? m.content} />
                                ) : (
                                    <span className="whitespace-pre-wrap">{m.display ?? m.content}</span>
                                )}
                            </ChatBubble>
                        );
                    })}
                    {wizardSending && (
                        <ChatTyping className="mt-4" label={wizardReadingDoc ? t('wizard.reading') : t('wizard.thinking')} />
                    )}
                    <div ref={wizardEndRef} className="scroll-mb-4" />
                </div>
            </Modal>
        </div>
    );
}
