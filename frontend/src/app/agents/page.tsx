'use client';

import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';
import api from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast, confirmDialog } from '@/lib/toast';
import { Bot, Plus, Trash2, Edit2, CheckCircle2, XCircle, Calendar, FileText, Upload, X, Loader2, Info, Globe, ChevronRight, ExternalLink, BookOpen, ImageIcon, Sparkles, Send, Paperclip } from 'lucide-react';
import { PROVIDERS, PROVIDER_BY_ID, applyCredTemplate, buildToolParameters, scopesForProvider, type ProviderDef, type ProviderAction } from '@/lib/integrationProviders';
import BrandLogo from '@/components/BrandLogo';
import ExpandableTextarea from '@/components/ExpandableTextarea';
import { FormattedText } from '@/lib/formatMessage';
import { INTEGRATIONS_ENABLED } from '@/lib/features';
import { useT, useI18n } from '@/lib/i18n/client';
import type { TKey } from '@/lib/i18n/types';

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

export default function Agents() {
    const t = useT('agents');
    const tc = useT('common');
    const { formatNumber } = useI18n();
    const formatKb = (bytes: number) =>
        t('upload.fileSize', { size: formatNumber(bytes / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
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
        if (!(await confirmDialog({ message: t('google.disconnectConfirm'), confirmLabel: tc('actions.disconnect'), danger: true }))) return;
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

    const handleDeleteDocument = async (docId: string) => {
        if (!(await confirmDialog({ message: t('documents.deleteConfirm'), danger: true }))) return;
        if (!currentAgent) return;

        try {
            await api.delete(`/agents/${currentAgent.id}/documents/${docId}`);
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

    const handleDeleteImage = async (imageId: string) => {
        if (!(await confirmDialog({ message: t('images.deleteConfirm'), danger: true }))) return;
        if (!currentAgent) return;
        try {
            await api.delete(`/agents/${currentAgent.id}/images/${imageId}`);
            fetchImages(currentAgent.id);
        } catch (err) {
            toast.error(t('images.deleteFailed'));
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        const confirmed = await confirmDialog({
            title: currentAgent ? t('save.confirmEditTitle') : t('save.confirmCreateTitle'),
            message: currentAgent
                ? t('save.confirmEditMessage')
                : t('save.confirmCreateMessage'),
            confirmLabel: currentAgent ? t('save.confirmEditLabel') : t('header.createAgent'),
        });
        if (!confirmed) return;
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

    const handleDeleteIntegration = async (integId: string) => {
        if (!(await confirmDialog({ message: t('tools.deleteConfirm'), danger: true }))) return;
        if (!currentAgent) return;
        try {
            await api.delete(`/agents/${currentAgent.id}/integrations/${integId}`);
            fetchIntegrations(currentAgent.id);
        } catch (err) {
            toast.error(t('tools.deleteFailed'));
        }
    };

    const handleDelete = async (id: string) => {
        if (!(await confirmDialog({ message: t('list.deleteConfirm'), danger: true }))) return;
        try {
            await api.delete(`/agents/${id}`);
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

    return (
        <div className="flex h-screen bg-surface-muted text-ink">
            <Sidebar />
            <div className="flex-1 overflow-auto p-8 custom-scrollbar">
                
                {!isEditing ? (
                    <>
                        <div className="flex justify-between items-center mb-8">
                            <div>
                                <h1 className="text-3xl font-bold text-ink mb-2 tracking-tight">{t('header.title')}</h1>
                                <p className="text-ink-soft font-medium">{t('header.subtitle')}</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={openWizard}
                                    className="px-5 py-3 bg-surface border border-brand-500/30 text-brand-700 hover:bg-brand-500/5 font-bold rounded-xl transition-all shadow-soft flex items-center active:scale-95"
                                >
                                    <Sparkles className="w-5 h-5 mr-2" />
                                    {t('header.buildWithAi')}
                                </button>
                                <button
                                    onClick={openCreateForm}
                                    className="px-5 py-3 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-brand-500/30 flex items-center active:scale-95"
                                >
                                    <Plus className="w-5 h-5 mr-2" />
                                    {t('header.createAgent')}
                                </button>
                            </div>
                        </div>

                        {loading ? (
                            <div className="text-center py-10 text-ink-soft font-bold tracking-widest uppercase">{t('list.loading')}</div>
                        ) : agents.length === 0 ? (
                            <div className="text-center py-16 bg-surface rounded-3xl border border-surface-border shadow-soft">
                                <Bot className="w-16 h-16 text-ink-faint mx-auto mb-6" />
                                <h3 className="text-xl font-bold text-ink mb-2">{t('empty.title')}</h3>
                                <p className="text-ink-soft mb-6 font-medium">{t('empty.body')}</p>
                                <div className="flex items-center justify-center gap-3">
                                    <button onClick={openWizard} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-brand-500/30 flex items-center active:scale-95">
                                        <Sparkles className="w-4 h-4 mr-2" /> {t('header.buildWithAi')}
                                    </button>
                                    <button onClick={openCreateForm} className="text-brand-600 font-bold hover:text-brand-700 transition-colors uppercase tracking-widest text-sm">
                                        {t('empty.createManually')} &rarr;
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {agents.map(agent => (
                                    <div key={agent.id} className="bg-surface border border-surface-border rounded-3xl shadow-soft p-6 hover:border-brand-500/50 hover:shadow-brand-500/10 transition-all group">
                                        <div className="flex justify-between items-start mb-6">
                                            <div className="w-14 h-14 bg-brand-500/10 text-brand-600 rounded-2xl flex items-center justify-center ring-1 ring-brand-500/20 shadow-lg shadow-brand-500/10">
                                                <Bot className="w-7 h-7" />
                                            </div>
                                            <div className="flex space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button onClick={() => openEditWithAI(agent)} title={t('list.editWithAi')} className="p-2 text-ink-soft hover:text-brand-600 hover:bg-brand-500/10 rounded-xl transition-all bg-surface-muted border border-surface-border">
                                                    <Sparkles className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => openEditForm(agent)} title={t('list.editManually')} className="p-2 text-ink-soft hover:text-brand-600 hover:bg-brand-500/10 rounded-xl transition-all bg-surface-muted border border-surface-border">
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => handleDelete(agent.id)} title={tc('actions.delete')} className="p-2 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-xl transition-all bg-surface-muted border border-surface-border">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-3 mb-2">
                                            <h3 className="text-xl font-bold text-ink tracking-tight">{agent.name}</h3>
                                            {agent.status ? (
                                                <span className="flex items-center text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 uppercase tracking-widest">
                                                    <CheckCircle2 className="w-3 h-3 mr-1" /> {tc('status.active')}
                                                </span>
                                            ) : (
                                                <span className="flex items-center text-[10px] font-bold text-ink-soft bg-surface-muted px-2.5 py-1 rounded-lg border border-surface-border uppercase tracking-widest">
                                                    <XCircle className="w-3 h-3 mr-1" /> {t('list.inactive')}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-ink-soft line-clamp-2 font-medium leading-relaxed">
                                            {agent.system_prompt}
                                        </p>
                                    </div>

                                ))}
                            </div>
                        )}
                    </>
                ) : (
                    // FORM VIEW
                    <div className="max-w-3xl mx-auto">
                        <div className="flex items-center justify-between mb-8">
                            <h1 className="text-3xl font-bold text-ink flex items-center tracking-tight">
                                <button onClick={() => setIsEditing(false)} className="mr-4 text-ink-soft hover:text-ink transition tracking-normal font-bold text-base flex items-center">
                                    <span className="mr-2">&larr;</span> {tc('actions.back')}
                                </button>
                                {currentAgent ? t('form.editTitle') : t('form.createTitle')}
                            </h1>
                        </div>

                        {(suggestedIntegrations.length > 0 || suggestedChannelHint) && (
                            <div className="mb-6 bg-brand-500/5 border border-brand-500/20 rounded-3xl p-6">
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 flex items-center justify-center ring-1 ring-brand-500/20 shrink-0">
                                        <Sparkles className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-sm font-bold text-ink">{t('suggestions.title')}</h3>

                                        {/* Only ever non-empty while INTEGRATIONS_ENABLED (see createAgentFromWizard). */}
                                        {suggestedIntegrations.length > 0 && (
                                            <>
                                                <p className="text-xs text-ink-soft font-medium mt-0.5">
                                                    {currentAgent
                                                        ? t('suggestions.connectSecurely')
                                                        : t('suggestions.saveFirst')}
                                                </p>
                                                <div className="flex flex-wrap gap-2 mt-4">
                                                    {suggestedIntegrations.map(id => (
                                                        <div key={id} className="flex items-center gap-1.5 bg-surface border border-surface-border rounded-xl pl-1.5 pr-1 py-1 shadow-soft">
                                                            <button
                                                                type="button"
                                                                disabled={!currentAgent}
                                                                onClick={() => openSuggestedIntegration(id)}
                                                                className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-bold text-ink hover:text-brand-600 disabled:text-ink-faint disabled:cursor-not-allowed transition-colors"
                                                            >
                                                                {id === 'HTTP_REQUEST'
                                                                    ? <Globe className="w-4 h-4" />
                                                                    : <BrandLogo providerId={id} className="w-4 h-4" />}
                                                                {t('suggestions.connect', {
                                                                    name: id === 'HTTP_REQUEST' ? t('suggestions.customApi') : INTEGRATION_LABELS[id] || id,
                                                                })}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => dismissSuggestion(id)}
                                                                title={tc('actions.dismiss')}
                                                                className="p-1 text-ink-faint hover:text-ink hover:bg-surface-muted rounded-lg transition-colors"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </>
                                        )}

                                        {suggestedChannelHint && (
                                            <div className={cn('flex items-center gap-2 text-xs text-ink-soft font-medium', suggestedIntegrations.length > 0 ? 'mt-4' : 'mt-1.5')}>
                                                <Info className="w-4 h-4 text-brand-600 shrink-0" />
                                                <span>
                                                    {t.rich('suggestions.channelHint', {
                                                        channel: suggestedChannelHint,
                                                        b: chunks => <span className="font-bold text-ink">{chunks}</span>,
                                                        link: chunks => <a href="/channels" className="text-brand-600 font-bold hover:text-brand-700 underline underline-offset-2">{chunks}</a>,
                                                    })}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleSave} className="space-y-6">
                            {/* Basic Info */}
                            <div className="bg-surface border border-surface-border rounded-3xl shadow-soft p-8 space-y-6">
                                <h2 className="text-xl font-bold text-ink border-b border-surface-border pb-4">{t('form.generalSettings')}</h2>
                                
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="col-span-2 sm:col-span-1">
                                        <label className="block text-xs font-bold text-ink-soft mb-2 uppercase tracking-widest">{t('form.nameLabel')} <span className="text-brand-500">*</span></label>
                                        <input
                                            required
                                            type="text"
                                            value={name}
                                            onChange={e => setName(e.target.value)}
                                            placeholder={t('form.namePlaceholder')}
                                            className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all"
                                        />
                                    </div>
                                    <div className="col-span-2 sm:col-span-1 flex items-end pb-2">
                                        <label className="flex items-center cursor-pointer group">
                                            <input
                                                type="checkbox"
                                                checked={status}
                                                onChange={e => setStatus(e.target.checked)}
                                                className="w-5 h-5 text-brand-600 bg-surface-muted border-surface-border rounded focus:ring-brand-500 focus:ring-offset-white"
                                            />
                                            <span className="ml-3 text-sm font-bold text-ink-muted group-hover:text-ink transition-colors">{t('form.activeLabel')}</span>
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-ink-soft mb-1 uppercase tracking-widest">{t('form.descriptionLabel')} <span className="text-brand-500/50">{t('form.descriptionHint')}</span></label>
                                    <p className="text-xs text-brand-600/60 mb-3 font-medium">{t('form.descriptionHelp')}</p>
                                    <input
                                        type="text"
                                        value={description}
                                        onChange={e => setDescription(e.target.value)}
                                        placeholder={t('form.descriptionPlaceholder')}
                                        className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-ink-soft mb-1 uppercase tracking-widest">{t('form.instructionsLabel')}</label>
                                    <p className="text-xs text-brand-600/60 mb-3 font-medium">{t('form.instructionsHelp')}</p>
                                    <ExpandableTextarea
                                        title={t('form.instructionsLabel')}
                                        value={systemPrompt}
                                        onChange={e => setSystemPrompt(e.target.value)}
                                        rows={4}
                                        placeholder={t('form.instructionsPlaceholder')}
                                        className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none resize-none text-ink font-medium placeholder:text-ink-faint transition-all custom-scrollbar"
                                    />
                                </div>
                            </div>

                            {/* Knowledge Base */}
                            <div className="bg-surface border border-surface-border rounded-3xl shadow-soft p-8 space-y-8">
                                <div className="border-b border-surface-border pb-4 flex justify-between items-center">
                                    <h2 className="text-xl font-bold text-ink">{t('knowledge.title')}</h2>
                                    <p className="text-[10px] text-brand-600 font-bold bg-brand-500/10 border border-brand-500/20 px-3 py-1.5 rounded-lg uppercase tracking-widest shadow-inner shadow-brand-500/30">{t('knowledge.badge')}</p>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-ink-soft mb-1 uppercase tracking-widest">{t('knowledge.factsLabel')}</label>
                                    <p className="text-xs text-brand-600/60 mb-3 font-medium">{t('knowledge.factsHelp')}</p>
                                    <ExpandableTextarea
                                        title={t('knowledge.title')}
                                        value={knowledgeBase}
                                        onChange={e => setKnowledgeBase(e.target.value)}
                                        rows={5}
                                        placeholder={t('knowledge.factsPlaceholder')}
                                        className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none resize-none text-ink font-medium placeholder:text-ink-faint transition-all custom-scrollbar"
                                    />
                                </div>

                                <div className="space-y-5 pt-4">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <h3 className="text-sm font-bold text-ink uppercase tracking-wider">{t('documents.title')}</h3>
                                            <p className="text-xs text-ink-soft font-medium mt-1">{t('documents.help')}</p>
                                        </div>
                                        {currentAgent ? (
                                            <button
                                                type="button"
                                                onClick={() => setIsUploadModalOpen(true)}
                                                className="px-4 py-2 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 hover:text-ink border border-brand-500/20 text-xs font-bold rounded-xl transition-all flex items-center shadow-lg shadow-brand-500/5 active:scale-95"
                                            >
                                                <Upload className="w-4 h-4 mr-2" />
                                                {t('documents.add')}
                                            </button>
                                        ) : (
                                            <label className="px-4 py-2 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 hover:text-ink border border-brand-500/20 text-xs font-bold rounded-xl transition-all flex items-center shadow-lg shadow-brand-500/5 active:scale-95 cursor-pointer">
                                                <Upload className="w-4 h-4 mr-2" />
                                                {t('documents.add')}
                                                <input
                                                    type="file"
                                                    multiple
                                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv"
                                                    className="hidden"
                                                    onChange={e => { addPendingFiles(e.target.files); e.target.value = ''; }}
                                                />
                                            </label>
                                        )}
                                    </div>

                                    {!currentAgent ? (
                                        pendingAttachments.filter(a => a.kind === 'document').length === 0 ? (
                                            <div className="p-10 border-2 border-dashed border-surface-border rounded-2xl text-center bg-surface-muted/50 hover:border-brand-500/30 transition-colors">
                                                <FileText className="w-10 h-10 text-ink-faint mx-auto mb-3" />
                                                <p className="text-sm text-ink-soft font-bold tracking-wide">{t('documents.emptyPending')}</p>
                                                <p className="text-xs text-ink-faint mt-1 font-medium">{t('documents.emptyPendingHelp')}</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                {pendingAttachments.filter(a => a.kind === 'document').map(att => (
                                                    <div key={att.id} className="p-4 border border-surface-border rounded-2xl flex items-center justify-between bg-surface-muted group">
                                                        <div className="flex items-center space-x-4 overflow-hidden">
                                                            <div className="w-11 h-11 bg-brand-500/10 text-brand-600 rounded-xl flex items-center justify-center flex-shrink-0 ring-1 ring-brand-500/20">
                                                                <FileText className="w-5 h-5" />
                                                            </div>
                                                            <div className="overflow-hidden">
                                                                <h4 className="text-sm font-bold text-ink truncate">{att.file.name}</h4>
                                                                <span className="text-[10px] text-amber-600 font-bold uppercase tracking-widest">{t('documents.uploadsOnSave')}</span>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => removePendingAttachment(att.id)}
                                                            className="p-3 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )
                                    ) : documents.length === 0 ? (
                                        <div className="p-10 border-2 border-dashed border-surface-border rounded-2xl text-center bg-surface-muted/50 hover:border-brand-500/30 transition-colors">
                                            <FileText className="w-10 h-10 text-ink-faint mx-auto mb-3" />
                                            <p className="text-sm text-ink-soft font-bold tracking-wide">{t('documents.empty')}</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-4">
                                            {documents.map(doc => (
                                                <div key={doc.id} className="p-5 border border-surface-border rounded-2xl flex items-center justify-between hover:border-brand-500/50 hover:shadow-lg hover:shadow-brand-500/10 transition-all bg-surface-muted group">
                                                    <div className="flex items-center space-x-4 overflow-hidden">
                                                        <div className="w-12 h-12 bg-brand-500/10 text-brand-600 rounded-xl flex items-center justify-center flex-shrink-0 ring-1 ring-brand-500/20 shadow-inner">
                                                            <FileText className="w-6 h-6" />
                                                        </div>
                                                        <div className="overflow-hidden">
                                                            <h4 className="text-base font-bold text-ink truncate mb-1">{doc.title}</h4>
                                                            <div className="flex items-center space-x-3">
                                                                <span className="text-[10px] text-ink-soft font-bold uppercase tracking-widest">{doc.purpose || t('documents.generalPurpose')}</span>
                                                                <span className="text-[10px] text-ink-faint">•</span>
                                                                {doc.status === 'PROCESSING' ? (
                                                                    <span className="flex items-center text-[10px] font-bold text-amber-600 tracking-widest uppercase">
                                                                        <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
                                                                        {t('documents.analyzing', { progress: doc.progress || 0 })}
                                                                    </span>
                                                                ) : doc.status === 'FAILED' ? (
                                                                    <span className="flex items-center text-[10px] font-bold text-red-600 tracking-widest uppercase">
                                                                        <XCircle className="w-3 h-3 mr-1.5" />
                                                                        {t('documents.failed')}
                                                                    </span>
                                                                ) : (
                                                                    <span className="flex items-center text-[10px] font-bold text-emerald-700 tracking-widest uppercase">
                                                                        <CheckCircle2 className="w-3 h-3 mr-1.5" />
                                                                        {t('documents.ready')}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteDocument(doc.id)}
                                                        className="p-3 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Images — agent can send these in WhatsApp replies when caption matches */}
                                <div className="space-y-5 pt-4">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <h3 className="text-sm font-bold text-ink uppercase tracking-wider">{t('images.title')}</h3>
                                            <p className="text-xs text-ink-soft font-medium mt-1">{t('images.help')}</p>
                                        </div>
                                        {currentAgent ? (
                                            <button
                                                type="button"
                                                onClick={() => setIsImageModalOpen(true)}
                                                className="px-4 py-2 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 hover:text-ink border border-brand-500/20 text-xs font-bold rounded-xl transition-all flex items-center shadow-lg shadow-brand-500/5 active:scale-95"
                                            >
                                                <Upload className="w-4 h-4 mr-2" />
                                                {t('images.add')}
                                            </button>
                                        ) : (
                                            <label className="px-4 py-2 bg-brand-500/10 text-brand-600 hover:bg-brand-500/20 hover:text-ink border border-brand-500/20 text-xs font-bold rounded-xl transition-all flex items-center shadow-lg shadow-brand-500/5 active:scale-95 cursor-pointer">
                                                <Upload className="w-4 h-4 mr-2" />
                                                {t('images.add')}
                                                <input
                                                    type="file"
                                                    multiple
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={e => { addPendingFiles(e.target.files); e.target.value = ''; }}
                                                />
                                            </label>
                                        )}
                                    </div>

                                    {!currentAgent ? (
                                        pendingAttachments.filter(a => a.kind === 'image').length === 0 ? (
                                            <div className="p-10 border-2 border-dashed border-surface-border rounded-2xl text-center bg-surface-muted/50 hover:border-brand-500/30 transition-colors">
                                                <ImageIcon className="w-10 h-10 text-ink-faint mx-auto mb-3" />
                                                <p className="text-sm text-ink-soft font-bold tracking-wide">{t('images.emptyPending')}</p>
                                                <p className="text-xs text-ink-faint mt-1 font-medium">{t('images.emptyPendingHelp')}</p>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                {pendingAttachments.filter(a => a.kind === 'image').map(att => (
                                                    <div key={att.id} className="p-4 border border-surface-border rounded-2xl flex items-center gap-4 bg-surface-muted group">
                                                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-ink/5 flex-shrink-0">
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img src={URL.createObjectURL(att.file)} alt={att.file.name} className="w-full h-full object-cover" />
                                                        </div>
                                                        <div className="flex-1 overflow-hidden">
                                                            <input
                                                                type="text"
                                                                value={att.caption}
                                                                onChange={e => setPendingCaption(att.id, e.target.value)}
                                                                placeholder={t('images.captionPlaceholder')}
                                                                className="w-full px-3 py-2 bg-surface border border-surface-border rounded-lg text-sm focus:ring-2 focus:ring-brand-200 focus:border-brand-500 focus:outline-none"
                                                            />
                                                            <span className="text-[10px] text-amber-600 font-bold uppercase tracking-widest">{t('documents.uploadsOnSave')}</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => removePendingAttachment(att.id)}
                                                            className="p-2 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )
                                    ) : images.length === 0 ? (
                                        <div className="p-10 border-2 border-dashed border-surface-border rounded-2xl text-center bg-surface-muted/50 hover:border-brand-500/30 transition-colors">
                                            <ImageIcon className="w-10 h-10 text-ink-faint mx-auto mb-3" />
                                            <p className="text-sm text-ink-soft font-bold tracking-wide">{t('images.empty')}</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            {images.map(img => (
                                                <div key={img.id} className="border border-surface-border rounded-2xl overflow-hidden bg-surface-muted hover:border-brand-500/50 hover:shadow-lg hover:shadow-brand-500/10 transition-all group flex flex-col">
                                                    <div className="aspect-video bg-ink/5 overflow-hidden">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={imageUrl(img.file_path)}
                                                            alt={img.caption}
                                                            className="w-full h-full object-cover"
                                                            loading="lazy"
                                                        />
                                                    </div>
                                                    <div className="p-4 flex items-start justify-between gap-3">
                                                        <p className="text-sm text-ink font-medium leading-snug flex-1">{img.caption}</p>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteImage(img.id)}
                                                            className="p-2 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                                                            title={t('images.delete')}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Integrations — HTTP Request Tools */}
                            <div className="bg-surface border border-surface-border rounded-3xl shadow-soft p-8 space-y-6">
                                <div className="flex items-center justify-between border-b border-surface-border pb-4">
                                    <h2 className="text-xl font-bold text-ink">{t('tools.title')}</h2>
                                    {/* While integrations are off, adding new tools is paused.
                                        Tools an agent already has stay listed and keep working. */}
                                    {INTEGRATIONS_ENABLED ? (
                                        <button type="button" onClick={openProviderGallery} className="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold rounded-xl transition-all active:scale-95 flex items-center">
                                            <Plus className="w-4 h-4 mr-1" /> {t('tools.add')}
                                        </button>
                                    ) : (
                                        <span className="px-3 py-1.5 bg-surface-muted border border-surface-border text-ink-soft text-xs font-bold rounded-xl">
                                            {tc('status.comingSoon')}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-ink-soft font-medium">
                                    {INTEGRATIONS_ENABLED ? t('tools.help') : t('tools.helpComingSoon')}
                                </p>

                                {integrations.length === 0 ? (
                                    <div className="text-center py-8 text-ink-soft">
                                        <Globe className="w-12 h-12 mx-auto mb-3 opacity-30" />
                                        <p className="font-medium">{INTEGRATIONS_ENABLED ? t('tools.empty') : t('tools.emptyComingSoon')}</p>
                                        <p className="text-xs mt-1">
                                            {INTEGRATIONS_ENABLED ? t('tools.emptyHelp') : t('tools.emptyHelpComingSoon')}
                                        </p>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {integrations.map(integ => {
                                            const provider = PROVIDER_BY_ID[integ.type];
                                            const isHttp = integ.type === 'HTTP_REQUEST' || !provider;
                                            const subtitle = provider
                                                ? `${provider.name} · ${integ.config?.method || 'GET'}`
                                                : `${integ.config?.method || 'GET'} ${integ.config?.url || ''}`;
                                            return (
                                                <div key={integ.id} className="p-4 border border-surface-border rounded-2xl bg-surface-muted flex items-center justify-between hover:border-surface-border transition-colors">
                                                    <div className="flex items-center min-w-0">
                                                        <div className="w-10 h-10 rounded-xl bg-white ring-1 ring-surface-border flex items-center justify-center mr-4 flex-shrink-0">
                                                            {isHttp ? <Globe className="w-5 h-5 text-brand-600" /> : <BrandLogo providerId={integ.type} className="w-5 h-5" />}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <h4 className="font-bold text-ink text-sm truncate">{integ.name}</h4>
                                                            <p className="text-[10px] text-ink-soft font-medium truncate">
                                                                <span className="font-mono text-brand-600">{integ.tool_name}</span>
                                                                <span className="mx-1">·</span>
                                                                {subtitle}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1 flex-shrink-0">
                                                        {provider?.docsUrl && (
                                                            <a
                                                                href={provider.docsUrl}
                                                                target="_blank"
                                                                rel="noreferrer noopener"
                                                                title={t('tools.docsTitle', { name: provider.name })}
                                                                className="p-2 text-ink-soft hover:text-brand-600 hover:bg-brand-500/10 rounded-lg transition-colors"
                                                            >
                                                                <BookOpen className="w-4 h-4" />
                                                            </a>
                                                        )}
                                                        <button type="button" onClick={() => handleDeleteIntegration(integ.id)} className="p-2 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Submit */}
                            <div className="flex justify-end pt-6 pb-12">
                                <button
                                    type="button"
                                    onClick={() => setIsEditing(false)}
                                    className="px-8 py-3.5 mr-4 text-ink-soft font-bold hover:text-ink hover:bg-surface-muted rounded-xl transition-all"
                                >
                                    {tc('actions.cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="px-8 py-3.5 bg-brand-600 hover:bg-brand-500 text-white font-bold rounded-xl shadow-lg shadow-brand-500/30 transition-all active:scale-95"
                                >
                                    {t('form.save')}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>

            {/* UPLOAD MODAL */}
            {isUploadModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-surface-border rounded-3xl shadow-soft w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-8 py-6 border-b border-surface-border flex justify-between items-center bg-surface-muted/50">
                            <h3 className="text-xl font-bold text-ink tracking-tight">{t('upload.title')}</h3>
                            <button onClick={() => setIsUploadModalOpen(false)} className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={uploadMode === 'url' ? handleAddWebsite : handleUpload} className="p-8 space-y-6">
                            <div className="flex gap-2 p-1 bg-surface-muted rounded-xl">
                                <button type="button" onClick={() => setUploadMode('file')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${uploadMode === 'file' ? 'bg-surface text-ink shadow-soft' : 'text-ink-soft hover:text-ink'}`}>
                                    <Upload className="w-4 h-4 inline mr-1.5 -mt-0.5" />{t('upload.modeFile')}
                                </button>
                                <button type="button" onClick={() => setUploadMode('url')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${uploadMode === 'url' ? 'bg-surface text-ink shadow-soft' : 'text-ink-soft hover:text-ink'}`}>
                                    <Globe className="w-4 h-4 inline mr-1.5 -mt-0.5" />{t('upload.modeWebsite')}
                                </button>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">
                                    {uploadMode === 'url' ? t('upload.titleOptional') : t('upload.titleLabel')} {uploadMode === 'file' && <span className="text-brand-500">*</span>}
                                </label>
                                <input
                                    required={uploadMode === 'file'}
                                    type="text"
                                    value={uploadTitle}
                                    onChange={e => setUploadTitle(e.target.value)}
                                    placeholder={t('upload.titlePlaceholder')}
                                    className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('upload.purposeLabel')}</label>
                                <input
                                    type="text"
                                    value={uploadPurpose}
                                    onChange={e => setUploadPurpose(e.target.value)}
                                    placeholder={t('upload.purposePlaceholder')}
                                    className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('upload.descriptionLabel')}</label>
                                <textarea
                                    value={uploadDescription}
                                    onChange={e => setUploadDescription(e.target.value)}
                                    rows={3}
                                    placeholder={t('upload.descriptionPlaceholder')}
                                    className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all resize-none custom-scrollbar"
                                />
                            </div>
                            
                            {uploadMode === 'url' ? (
                                <div className="pt-2">
                                    <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-3">{t('upload.urlLabel')} <span className="text-brand-500">*</span></label>
                                    <input
                                        type="url"
                                        value={uploadUrl}
                                        onChange={e => setUploadUrl(e.target.value)}
                                        placeholder={t('upload.urlPlaceholder')}
                                        className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all"
                                    />
                                    <p className="text-[11px] text-ink-soft mt-2">{t('upload.urlHelp')}</p>
                                </div>
                            ) : (
                            <div className="pt-2">
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-3">{t('upload.fileLabel')} <span className="text-brand-500">*</span></label>
                                <div className="border-2 border-dashed border-surface-border rounded-2xl p-10 text-center hover:border-brand-500/50 hover:bg-brand-500/5 transition-all cursor-pointer group relative bg-surface-muted">
                                    <input
                                        type="file"
                                        required
                                        onChange={e => setUploadFile(e.target.files?.[0] || null)}
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        accept=".pdf,.docx,.txt,.pptx"
                                    />
                                    {uploadFile ? (
                                        <div className="flex flex-col items-center">
                                            <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center mb-3 ring-1 ring-emerald-500/20">
                                                <CheckCircle2 className="w-6 h-6" />
                                            </div>
                                            <p className="text-base font-bold text-ink truncate max-w-[200px] tracking-wide mb-1">{uploadFile.name}</p>
                                            <p className="text-[10px] text-brand-600 font-bold tracking-widest uppercase">{formatKb(uploadFile.size)}</p>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center">
                                            <div className="w-12 h-12 bg-surface-muted text-ink-soft rounded-xl flex items-center justify-center mb-3 group-hover:text-brand-600 group-hover:bg-brand-500/10 transition-colors">
                                                <Upload className="w-6 h-6" />
                                            </div>
                                            <p className="text-sm font-bold text-ink tracking-wide">{t('upload.dropHint')}</p>
                                            <p className="text-[10px] text-ink-soft font-bold uppercase tracking-widest mt-2">{t('upload.maxSize')}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                            )}

                            <div className="pt-6 flex space-x-4">
                                <button
                                    type="button"
                                    onClick={() => setIsUploadModalOpen(false)}
                                    className="flex-1 px-5 py-3.5 text-sm font-bold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-all"
                                >
                                    {tc('actions.cancel')}
                                </button>
                                <button
                                    disabled={isUploading || (uploadMode === 'file' ? !uploadFile : !uploadUrl.trim())}
                                    type="submit"
                                    className="flex-1 px-5 py-3.5 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white text-sm font-bold rounded-xl shadow-lg shadow-brand-500/30 disabled:shadow-none transition-all flex items-center justify-center active:scale-95"
                                >
                                    {isUploading ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            {t('upload.uploading')}
                                        </>
                                    ) : t('upload.start')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* IMAGE UPLOAD MODAL */}
            {isImageModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-surface-border rounded-3xl shadow-soft w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-8 py-6 border-b border-surface-border flex justify-between items-center bg-surface-muted/50">
                            <h3 className="text-xl font-bold text-ink tracking-tight">{t('images.add')}</h3>
                            <button onClick={() => setIsImageModalOpen(false)} className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <form onSubmit={handleImageUpload} className="p-8 space-y-6">
                            <div>
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('images.modal.captionLabel')} <span className="text-brand-500">*</span></label>
                                <textarea
                                    required
                                    value={imageCaption}
                                    onChange={e => setImageCaption(e.target.value)}
                                    rows={3}
                                    maxLength={500}
                                    placeholder={t('images.modal.captionPlaceholder')}
                                    className="w-full px-5 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium placeholder:text-ink-faint transition-all resize-none custom-scrollbar"
                                />
                                <p className="text-[10px] text-ink-soft font-medium mt-2">{t('images.modal.captionHelp')}</p>
                            </div>

                            <div className="pt-2">
                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-3">{t('images.modal.fileLabel')} <span className="text-brand-500">*</span></label>
                                <div className="border-2 border-dashed border-surface-border rounded-2xl p-10 text-center hover:border-brand-500/50 hover:bg-brand-500/5 transition-all cursor-pointer group relative bg-surface-muted">
                                    <input
                                        type="file"
                                        required
                                        onChange={e => setImageFile(e.target.files?.[0] || null)}
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                                    />
                                    {imageFile ? (
                                        <div className="flex flex-col items-center">
                                            <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center mb-3 ring-1 ring-emerald-500/20">
                                                <CheckCircle2 className="w-6 h-6" />
                                            </div>
                                            <p className="text-base font-bold text-ink truncate max-w-[200px] tracking-wide mb-1">{imageFile.name}</p>
                                            <p className="text-[10px] text-brand-600 font-bold tracking-widest uppercase">{formatKb(imageFile.size)}</p>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center">
                                            <div className="w-12 h-12 bg-surface-muted text-ink-soft rounded-xl flex items-center justify-center mb-3 group-hover:text-brand-600 group-hover:bg-brand-500/10 transition-colors">
                                                <ImageIcon className="w-6 h-6" />
                                            </div>
                                            <p className="text-sm font-bold text-ink tracking-wide">{t('images.modal.fileTypes')}</p>
                                            <p className="text-[10px] text-ink-soft font-bold uppercase tracking-widest mt-2">{t('images.modal.maxSize')}</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="pt-6 flex space-x-4">
                                <button
                                    type="button"
                                    onClick={() => setIsImageModalOpen(false)}
                                    className="flex-1 px-5 py-3.5 text-sm font-bold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-all"
                                >
                                    {tc('actions.cancel')}
                                </button>
                                <button
                                    disabled={isImageUploading || !imageFile || !imageCaption.trim()}
                                    type="submit"
                                    className="flex-1 px-5 py-3.5 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white text-sm font-bold rounded-xl shadow-lg shadow-brand-500/30 disabled:shadow-none transition-all flex items-center justify-center active:scale-95"
                                >
                                    {isImageUploading ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                            {t('upload.uploading')}
                                        </>
                                    ) : t('images.modal.save')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* TOOL MODAL */}
            {isToolModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-surface-border rounded-3xl shadow-soft w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto custom-scrollbar">
                        <div className="px-8 py-6 border-b border-surface-border flex justify-between items-center bg-surface-muted/50 sticky top-0 z-10">
                            <h3 className="text-xl font-bold text-ink tracking-tight">{t('httpTool.title')}</h3>
                            <button onClick={() => setIsToolModalOpen(false)} className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-8 space-y-6">
                            {/* === IDENTITY === */}
                            <section className="space-y-4">
                                <h4 className="text-[11px] font-bold text-brand-600 uppercase tracking-widest">{t('httpTool.identity')}</h4>
                                <div>
                                    <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('httpTool.nameLabel')} <span className="text-brand-500">*</span></label>
                                    <input value={toolName} onChange={e => setToolName(e.target.value.replace(/[^a-z0-9_]/gi, '_').toLowerCase())} placeholder={t('httpTool.namePlaceholder')} className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('httpTool.displayNameLabel')}</label>
                                    <input value={toolDisplayName} onChange={e => setToolDisplayName(e.target.value)} placeholder={t('httpTool.displayNamePlaceholder')} className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium text-sm placeholder:text-ink-faint" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('httpTool.descriptionLabel')} <span className="text-brand-500">*</span></label>
                                    <textarea value={toolDescription} onChange={e => setToolDescription(e.target.value)} rows={2} placeholder={t('httpTool.descriptionPlaceholder')} className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-medium text-sm placeholder:text-ink-faint resize-none" />
                                </div>
                            </section>

                            {/* === cURL IMPORT === */}
                            <section className="pt-2 border-t border-surface-border">
                                <label className="block text-[11px] font-bold text-brand-600 uppercase tracking-widest mb-2 pt-4 flex justify-between">
                                    <span>{t('httpTool.curlLabel')}</span>
                                    <span className="text-ink-soft font-normal normal-case">{t('httpTool.optional')}</span>
                                </label>
                                <textarea
                                    value={curlString}
                                    onChange={handleCurlPaste}
                                    rows={2}
                                    placeholder={t('httpTool.curlPlaceholder')}
                                    className="w-full px-4 py-3 bg-surface-muted border border-surface-border border-dashed rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink-muted font-mono text-xs placeholder:text-ink-faint resize-none custom-scrollbar"
                                />
                            </section>

                            {/* === METHOD + URL === */}
                            <section className="pt-2 border-t border-surface-border space-y-4">
                                <h4 className="text-[11px] font-bold text-brand-600 uppercase tracking-widest pt-4">{t('httpTool.request')}</h4>
                                <div className="grid grid-cols-4 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('httpTool.method')}</label>
                                        <select value={toolMethod} onChange={e => setToolMethod(e.target.value)} className="w-full px-3 py-3 bg-surface-muted border border-surface-border rounded-xl text-ink font-bold text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                            <option value="GET">GET</option>
                                            <option value="POST">POST</option>
                                            <option value="PUT">PUT</option>
                                            <option value="PATCH">PATCH</option>
                                            <option value="DELETE">DELETE</option>
                                        </select>
                                    </div>
                                    <div className="col-span-3">
                                        <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">URL <span className="text-brand-500">*</span></label>
                                        <input value={toolUrl} onChange={e => setToolUrl(e.target.value)} placeholder="https://api.example.com/endpoint" className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                    </div>
                                </div>
                                <p className="text-[11px] text-ink-soft font-medium">{t.rich('httpTool.urlHelp', {
                                    token: '{{param}}',
                                    code: chunks => <code className="font-mono bg-surface-muted px-1.5 py-0.5 rounded text-brand-600">{chunks}</code>,
                                })}</p>
                            </section>

                            {/* === AUTHENTICATION === */}
                            <section className="pt-2 border-t border-surface-border space-y-4">
                                <h4 className="text-[11px] font-bold text-brand-600 uppercase tracking-widest pt-4">{t('httpTool.auth')}</h4>
                                <select value={toolAuthType} onChange={e => setToolAuthType(e.target.value)} className="w-full px-3 py-3 bg-surface-muted border border-surface-border rounded-xl text-ink font-medium text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                    <option value="none">{t('httpTool.authNone')}</option>
                                    <option value="basic">{t('httpTool.authBasic')}</option>
                                    <option value="bearer">{t('httpTool.authBearer')}</option>
                                    <option value="api_key">{t('httpTool.authHeader')}</option>
                                    <option value="query">{t('httpTool.authQuery')}</option>
                                </select>
                                {toolAuthType === 'basic' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <input value={toolAuthUsername} onChange={e => setToolAuthUsername(e.target.value)} placeholder={t('httpTool.username')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                        <input type="password" value={toolAuthPassword} onChange={e => setToolAuthPassword(e.target.value)} placeholder={t('httpTool.password')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                    </div>
                                )}
                                {toolAuthType === 'bearer' && (
                                    <input type="password" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} placeholder={t('httpTool.bearerToken')} className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                )}
                                {toolAuthType === 'api_key' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <input value={toolAuthHeaderName} onChange={e => setToolAuthHeaderName(e.target.value)} placeholder={t('httpTool.headerNamePlaceholder')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                        <input type="password" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} placeholder={t('httpTool.headerValuePlaceholder')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                    </div>
                                )}
                                {toolAuthType === 'query' && (
                                    <div className="grid grid-cols-2 gap-3">
                                        <input value={toolAuthQueryName} onChange={e => setToolAuthQueryName(e.target.value)} placeholder={t('httpTool.paramNamePlaceholder')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                        <input type="password" value={toolAuthToken} onChange={e => setToolAuthToken(e.target.value)} placeholder={t('httpTool.paramValuePlaceholder')} className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint" />
                                    </div>
                                )}
                            </section>

                            {/* === SEND QUERY PARAMETERS === */}
                            <section className="pt-2 border-t border-surface-border">
                                <label className="flex items-center justify-between pt-4 cursor-pointer">
                                    <span className="text-[11px] font-bold text-brand-600 uppercase tracking-widest">{t('httpTool.sendQuery')}</span>
                                    <input type="checkbox" checked={toolSendQueryParams} onChange={e => setToolSendQueryParams(e.target.checked)} className="w-5 h-5 text-brand-600 bg-surface-muted border-surface-border rounded focus:ring-brand-500" />
                                </label>
                                {toolSendQueryParams && (
                                    <div className="space-y-2 mt-3">
                                        <p className="text-[11px] text-ink-soft font-medium">{t.rich('httpTool.queryHelp', {
                                            token: '{{param}}',
                                            code: chunks => <code className="font-mono bg-surface-muted px-1 rounded">{chunks}</code>,
                                        })}</p>
                                        {toolQueryParams.map((q, i) => (
                                            <div key={i} className="flex gap-2">
                                                <input value={q.key} onChange={e => { const n = [...toolQueryParams]; n[i].key = e.target.value; setToolQueryParams(n); }} placeholder={t('httpTool.name')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                <input value={q.value} onChange={e => { const n = [...toolQueryParams]; n[i].value = e.target.value; setToolQueryParams(n); }} placeholder={t('httpTool.value')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                <button type="button" onClick={() => setToolQueryParams(toolQueryParams.filter((_, j) => j !== i))} className="flex items-center justify-center px-2 text-ink-soft hover:text-red-600 transition-colors">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => setToolQueryParams([...toolQueryParams, {key: '', value: ''}])} className="text-brand-600 text-xs font-bold hover:text-brand-700 transition-colors">
                                            + {t('httpTool.addQuery')}
                                        </button>
                                    </div>
                                )}
                            </section>

                            {/* === SEND HEADERS === */}
                            <section className="pt-2 border-t border-surface-border">
                                <label className="flex items-center justify-between pt-4 cursor-pointer">
                                    <span className="text-[11px] font-bold text-brand-600 uppercase tracking-widest">{t('httpTool.sendHeaders')}</span>
                                    <input type="checkbox" checked={toolSendHeaders} onChange={e => setToolSendHeaders(e.target.checked)} className="w-5 h-5 text-brand-600 bg-surface-muted border-surface-border rounded focus:ring-brand-500" />
                                </label>
                                {toolSendHeaders && (
                                    <div className="space-y-2 mt-3">
                                        {toolHeaders.map((h, i) => (
                                            <div key={i} className="flex gap-2">
                                                <input value={h.key} onChange={e => { const n = [...toolHeaders]; n[i].key = e.target.value; setToolHeaders(n); }} placeholder={t('httpTool.headerName')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                <input value={h.value} onChange={e => { const n = [...toolHeaders]; n[i].value = e.target.value; setToolHeaders(n); }} placeholder={t('httpTool.value')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                <button type="button" onClick={() => setToolHeaders(toolHeaders.filter((_, j) => j !== i))} className="flex items-center justify-center px-2 text-ink-soft hover:text-red-600 transition-colors">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => setToolHeaders([...toolHeaders, {key: '', value: ''}])} className="text-brand-600 text-xs font-bold hover:text-brand-700 transition-colors">
                                            + {t('httpTool.addHeader')}
                                        </button>
                                    </div>
                                )}
                            </section>

                            {/* === SEND BODY === (only for POST/PUT/PATCH) */}
                            {['POST', 'PUT', 'PATCH'].includes(toolMethod) && (
                                <section className="pt-2 border-t border-surface-border">
                                    <label className="flex items-center justify-between pt-4 cursor-pointer">
                                        <span className="text-[11px] font-bold text-brand-600 uppercase tracking-widest">{t('httpTool.sendBody')}</span>
                                        <input type="checkbox" checked={toolSendBody} onChange={e => setToolSendBody(e.target.checked)} className="w-5 h-5 text-brand-600 bg-surface-muted border-surface-border rounded focus:ring-brand-500" />
                                    </label>
                                    {toolSendBody && (
                                        <div className="space-y-3 mt-3">
                                            <div>
                                                <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">{t('httpTool.bodyType')}</label>
                                                <select value={toolBodyType} onChange={e => setToolBodyType(e.target.value as any)} className="w-full px-3 py-3 bg-surface-muted border border-surface-border rounded-xl text-ink font-medium text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                                    <option value="json">JSON</option>
                                                    <option value="form">Form-Urlencoded</option>
                                                    <option value="raw">{t('httpTool.bodyRaw')}</option>
                                                </select>
                                            </div>

                                            {(toolBodyType === 'json' || toolBodyType === 'form') && (
                                                <div className="space-y-2">
                                                    <p className="text-[11px] text-ink-soft font-medium">
                                                        {t('httpTool.bodyFieldsHelp')}
                                                    </p>
                                                    {toolBodyFields.map((f, i) => (
                                                        <div key={i} className="flex gap-2">
                                                            <input value={f.key} onChange={e => { const n = [...toolBodyFields]; n[i].key = e.target.value; setToolBodyFields(n); }} placeholder={t('httpTool.name')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                            <input value={f.value} onChange={e => { const n = [...toolBodyFields]; n[i].value = e.target.value; setToolBodyFields(n); }} placeholder={t('httpTool.value')} className="flex-1 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                                            <button type="button" onClick={() => setToolBodyFields(toolBodyFields.filter((_, j) => j !== i))} className="flex items-center justify-center px-2 text-ink-soft hover:text-red-600 transition-colors">
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                    <button type="button" onClick={() => setToolBodyFields([...toolBodyFields, {key: '', value: ''}])} className="text-brand-600 text-xs font-bold hover:text-brand-700 transition-colors">
                                                        + {t('httpTool.addField')}
                                                    </button>
                                                </div>
                                            )}

                                            {toolBodyType === 'raw' && (
                                                <div className="space-y-2">
                                                    <select value={toolBodyRawContentType} onChange={e => setToolBodyRawContentType(e.target.value)} className="w-full px-3 py-3 bg-surface-muted border border-surface-border rounded-xl text-ink font-medium text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                                        <option value="text/plain">text/plain</option>
                                                        <option value="application/json">application/json</option>
                                                        <option value="application/xml">application/xml</option>
                                                        <option value="text/html">text/html</option>
                                                        <option value="text/csv">text/csv</option>
                                                    </select>
                                                    <textarea value={toolBodyRaw} onChange={e => setToolBodyRaw(e.target.value)} rows={5} placeholder={t('httpTool.rawPlaceholder', { token: '{{param}}' })} className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-xs placeholder:text-ink-faint resize-none custom-scrollbar" />
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>
                            )}

                            {/* === AI PARAMETERS === */}
                            <section className="pt-2 border-t border-surface-border">
                                <h4 className="text-[11px] font-bold text-brand-600 uppercase tracking-widest pt-4 mb-2">{t('httpTool.aiParams')}</h4>
                                <p className="text-[11px] text-ink-soft font-medium mb-3">
                                    {t.rich('httpTool.aiParamsHelp', {
                                        token: '{{name}}',
                                        code: chunks => <code className="font-mono bg-surface-muted px-1 rounded text-brand-600">{chunks}</code>,
                                    })}
                                </p>
                                <div className="space-y-2">
                                    {toolParams.map((p, i) => (
                                        <div key={i} className="grid grid-cols-12 gap-2">
                                            <input value={p.name} onChange={e => { const n = [...toolParams]; n[i].name = e.target.value; setToolParams(n); }} placeholder={t('httpTool.paramName')} className="col-span-3 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink font-mono text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                            <select value={p.type} onChange={e => { const n = [...toolParams]; n[i].type = e.target.value; setToolParams(n); }} className="col-span-3 px-2 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink text-xs focus:ring-1 focus:ring-brand-500 focus:outline-none cursor-pointer">
                                                <option value="string">string</option>
                                                <option value="number">number</option>
                                                <option value="boolean">boolean</option>
                                            </select>
                                            <input value={p.description} onChange={e => { const n = [...toolParams]; n[i].description = e.target.value; setToolParams(n); }} placeholder={t('httpTool.paramDescription')} className="col-span-5 px-3 py-2.5 bg-surface-muted border border-surface-border rounded-lg text-ink text-xs placeholder:text-ink-faint focus:ring-1 focus:ring-brand-500 focus:outline-none" />
                                            <button type="button" onClick={() => setToolParams(toolParams.filter((_, j) => j !== i))} className="col-span-1 flex items-center justify-center text-ink-soft hover:text-red-600 transition-colors">
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                    <button type="button" onClick={() => setToolParams([...toolParams, {name: '', type: 'string', description: ''}])} className="text-brand-600 text-xs font-bold hover:text-brand-700 transition-colors">
                                        + {t('httpTool.addParam')}
                                    </button>
                                </div>
                            </section>

                            {/* === FOOTER === */}
                            <div className="pt-4 flex space-x-4 border-t border-surface-border">
                                <button type="button" onClick={() => { setIsToolModalOpen(false); resetToolForm(); }} className="flex-1 px-5 py-3.5 text-sm font-bold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-all">{tc('actions.cancel')}</button>
                                <button type="button" onClick={handleCreateTool} disabled={!toolName || !toolUrl || !toolDescription} className="flex-1 px-5 py-3.5 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white text-sm font-bold rounded-xl shadow-lg shadow-brand-500/30 disabled:shadow-none transition-all active:scale-95">
                                    {t('tools.save')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* PROVIDER GALLERY MODAL */}
            {isProviderGalleryOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-surface-border rounded-3xl shadow-soft w-full max-w-3xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
                        <div className="px-8 py-6 border-b border-surface-border flex justify-between items-center bg-surface-muted/50">
                            <div>
                                <h3 className="text-xl font-bold text-ink tracking-tight">{t('gallery.title')}</h3>
                                <p className="text-xs text-ink-soft font-medium mt-1">{t('gallery.subtitle')}</p>
                            </div>
                            <button onClick={() => setIsProviderGalleryOpen(false)} className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto custom-scrollbar">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {PROVIDERS.map(p => {
                                    return (
                                        <div key={p.id} className="relative group">
                                            <button
                                                type="button"
                                                onClick={() => handlePickProvider(p)}
                                                className="w-full text-left p-5 border border-surface-border rounded-2xl bg-surface-muted hover:border-brand-500/50 hover:bg-brand-500/5 hover:shadow-lg hover:shadow-brand-500/10 transition-all active:scale-[0.98]"
                                            >
                                                <div className="w-11 h-11 rounded-xl bg-white ring-1 ring-surface-border flex items-center justify-center mb-3">
                                                    <BrandLogo providerId={p.id} className="w-6 h-6" />
                                                </div>
                                                <h4 className="font-bold text-ink text-sm mb-1">{p.name}</h4>
                                                <p className="text-[11px] text-ink-soft font-medium leading-snug line-clamp-2">{providerDescription(p)}</p>
                                                <div className="mt-3 text-[10px] text-brand-600 font-bold uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity flex items-center">
                                                    {t('gallery.configure')} <ChevronRight className="w-3 h-3 ml-0.5" />
                                                </div>
                                            </button>
                                            {p.docsUrl && (
                                                <a
                                                    href={p.docsUrl}
                                                    target="_blank"
                                                    rel="noreferrer noopener"
                                                    onClick={e => e.stopPropagation()}
                                                    title={t('tools.docsTitle', { name: p.name })}
                                                    className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-surface text-ink-soft hover:text-brand-600 hover:bg-brand-500/10 border border-surface-border opacity-0 group-hover:opacity-100 transition-all"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                            )}
                                        </div>
                                    );
                                })}
                                {/* HTTP Request as the trailing tile */}
                                <button
                                    type="button"
                                    onClick={() => handlePickProvider({
                                        id: 'HTTP_REQUEST',
                                        name: 'HTTP Request',
                                        color: 'text-brand-600',
                                        bgColor: 'bg-brand-500/10',
                                        description: 'Custom HTTP API. Paste a cURL to auto-fill.',
                                        credentialFields: [],
                                        actions: [],
                                    })}
                                    className="text-left p-5 border border-dashed border-surface-border rounded-2xl bg-surface-muted hover:border-brand-500 hover:bg-brand-500/5 transition-all group active:scale-[0.98]"
                                >
                                    <div className="w-11 h-11 rounded-xl bg-brand-500/10 text-brand-600 ring-1 ring-brand-500/20 flex items-center justify-center mb-3">
                                        <Globe className="w-5 h-5" />
                                    </div>
                                    <h4 className="font-bold text-ink text-sm mb-1">{t('httpTool.title')}</h4>
                                    <p className="text-[11px] text-ink-soft font-medium leading-snug line-clamp-2">{t('gallery.httpDescription')}</p>
                                    <div className="mt-3 text-[10px] text-brand-600 font-bold uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity flex items-center">
                                        {t('gallery.configure')} <ChevronRight className="w-3 h-3 ml-0.5" />
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* PROVIDER CONFIGURE MODAL */}
            {activeProvider && activeAction && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-surface border border-surface-border rounded-3xl shadow-soft w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
                        <div className="px-8 py-6 border-b border-surface-border flex justify-between items-center bg-surface-muted/50">
                            <div className="flex items-center min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-white ring-1 ring-surface-border flex items-center justify-center mr-3 flex-shrink-0">
                                    <BrandLogo providerId={activeProvider.id} className="w-6 h-6" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className="text-lg font-bold text-ink tracking-tight truncate">{activeProvider.name}</h3>
                                    <p className="text-[11px] text-ink-soft font-medium truncate">{providerDescription(activeProvider)}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                                {activeProvider.docsUrl && (
                                    <a
                                        href={activeProvider.docsUrl}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        title={t('tools.docsTitle', { name: activeProvider.name })}
                                        className="px-3 py-2 text-[11px] font-bold text-brand-600 hover:text-white hover:bg-brand-600 border border-brand-500/30 hover:border-brand-600 rounded-xl uppercase tracking-widest transition-all flex items-center"
                                    >
                                        <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                                        {t('provider.docs')}
                                    </a>
                                )}
                                <button onClick={closeProviderConfig} className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="p-8 space-y-5 overflow-y-auto custom-scrollbar">
                            {/* Action picker */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest">{t('provider.action')}</label>
                                    {activeAction.docsUrl && (
                                        <a
                                            href={activeAction.docsUrl}
                                            target="_blank"
                                            rel="noreferrer noopener"
                                            className="text-[10px] font-bold text-brand-600 hover:text-brand-700 uppercase tracking-widest transition-colors flex items-center"
                                        >
                                            <ExternalLink className="w-3 h-3 mr-1" />
                                            {t('provider.endpointDocs')}
                                        </a>
                                    )}
                                </div>
                                <select
                                    value={activeAction.id}
                                    onChange={e => handleChangeAction(e.target.value)}
                                    className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl text-ink font-medium text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none cursor-pointer"
                                >
                                    {activeProvider.actions.map(a => (
                                        <option key={a.id} value={a.id}>{actionCopy(activeProvider, a, 'name')}</option>
                                    ))}
                                </select>
                                <p className="text-[11px] text-ink-soft font-medium mt-2 leading-snug">{actionCopy(activeProvider, activeAction, 'description')}</p>
                            </div>

                            {/* Connection — OAuth providers use a workspace-level account.
                                Non-OAuth providers fall through to the static credential inputs. */}
                            {activeProvider.oauthProvider === 'google' ? (
                                <div className="space-y-3 pt-2 border-t border-surface-border">
                                    <h4 className="text-xs font-bold text-brand-600 uppercase tracking-widest pt-3">{t('google.heading')}</h4>
                                    {!googleConn ? (
                                        <div className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl text-xs text-ink-soft font-medium">{t('google.checking')}</div>
                                    ) : !googleConn.connected ? (
                                        <div className="space-y-3">
                                            <div className="px-4 py-3 bg-surface-muted border border-surface-border rounded-xl text-xs text-ink-soft leading-relaxed">
                                                {t('google.notConnected', { action: actionCopy(activeProvider, activeAction, 'name'), count: (activeAction.scopes || []).length })}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => startGoogleAuth(activeAction.scopes || [])}
                                                disabled={googleAuthLoading}
                                                className="w-full px-4 py-3 bg-white hover:bg-surface-muted disabled:bg-surface-sunken border border-surface-border rounded-xl text-sm font-bold text-ink active:scale-[0.99] transition-all flex items-center justify-center gap-3 shadow-soft"
                                            >
                                                {googleAuthLoading ? (
                                                    <><Loader2 className="w-4 h-4 animate-spin" /> {t('google.opening')}</>
                                                ) : (
                                                    <>{t('google.connectAccount')}</>
                                                )}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
                                                <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 flex-shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-bold text-emerald-700 uppercase tracking-widest">{tc('status.connected')}</div>
                                                    <div className="text-sm font-semibold text-ink truncate">{googleConn.email}</div>
                                                    <div className="text-[11px] text-ink-soft font-medium mt-0.5">
                                                        {t('google.permissionsGranted', { count: googleConn.scopes?.length || 0 })}
                                                    </div>
                                                </div>
                                            </div>

                                            {(() => {
                                                const required = activeAction.scopes || [];
                                                const missing = required.filter(s => !(googleConn.scopes || []).includes(s));
                                                if (missing.length === 0) {
                                                    return (
                                                        <div className="px-4 py-2.5 bg-surface-muted border border-surface-border rounded-xl text-[11px] text-ink-soft font-medium">
                                                            {t('google.permissionReady')}
                                                        </div>
                                                    );
                                                }
                                                return (
                                                    <div className="space-y-2">
                                                        <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                                                            <div className="flex items-start gap-2">
                                                                <Info className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
                                                                <div className="text-[11px] text-amber-900 font-medium leading-relaxed">
                                                                    <span className="font-bold">{t('google.needsPermissions', { count: missing.length, action: actionCopy(activeProvider, activeAction, 'name') })}</span>
                                                                    <ul className="mt-1 ml-3 list-disc font-mono text-[10px]">
                                                                        {missing.map(s => <li key={s}>{s.replace('https://www.googleapis.com/auth/', '')}</li>)}
                                                                    </ul>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => startGoogleAuth(required)}
                                                            disabled={googleAuthLoading}
                                                            className="w-full px-4 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken text-white text-sm font-bold rounded-xl transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                                                        >
                                                            {googleAuthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                                            {t('google.grant')}
                                                        </button>
                                                    </div>
                                                );
                                            })()}

                                            <div className="flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => startGoogleAuth(scopesForProvider(activeProvider))}
                                                    disabled={googleAuthLoading}
                                                    className="flex-1 px-3 py-2 text-[11px] font-bold text-ink-soft hover:text-ink hover:bg-surface-muted border border-surface-border rounded-lg transition-all uppercase tracking-widest"
                                                >
                                                    {t('google.reauthorize')}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={disconnectGoogle}
                                                    className="flex-1 px-3 py-2 text-[11px] font-bold text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition-all uppercase tracking-widest"
                                                >
                                                    {tc('actions.disconnect')}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : activeProvider.credentialFields.length > 0 ? (
                                <div className="space-y-4 pt-2 border-t border-surface-border">
                                    <h4 className="text-xs font-bold text-brand-600 uppercase tracking-widest pt-3">{t('provider.credentials')}</h4>
                                    {activeProvider.credentialFields.map(f => (
                                        <div key={f.key}>
                                            <label className="block text-xs font-bold text-ink-soft uppercase tracking-widest mb-2">
                                                {f.label} <span className="text-brand-500">*</span>
                                            </label>
                                            <input
                                                type={f.secret ? 'password' : 'text'}
                                                value={providerCreds[f.key] || ''}
                                                onChange={e => setProviderCreds({ ...providerCreds, [f.key]: e.target.value })}
                                                placeholder={f.placeholder || ''}
                                                className="w-full px-4 py-3 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink font-mono text-sm placeholder:text-ink-faint"
                                            />
                                            {f.helper && (
                                                <p className="text-[11px] text-ink-soft mt-1.5 font-medium">{f.helper}</p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : null}

                            {/* Resource picker — only shown for actions that declare a `resource` binding
                                (Sheets/Docs). The picked file's ID gets baked into the URL on save and
                                that parameter is hidden from the AI's tool schema. */}
                            {activeAction.resource && activeProvider.oauthProvider === 'google' && googleConn?.connected && (() => {
                                const hasDrive = (googleConn.scopes || []).includes('https://www.googleapis.com/auth/drive.metadata.readonly');
                                const kind = activeAction.resource.kind;
                                return (
                                    <div className="space-y-3 pt-2 border-t border-surface-border">
                                        <div className="flex items-center justify-between pt-3">
                                            <h4 className="text-xs font-bold text-brand-600 uppercase tracking-widest">{t(`resource.${kind}.heading`)} <span className="text-brand-500">*</span></h4>
                                            {hasDrive && (
                                                <button
                                                    type="button"
                                                    onClick={() => fetchResources(kind, resourceSearch)}
                                                    className="text-[10px] font-bold text-ink-soft hover:text-ink uppercase tracking-widest"
                                                    title={t('resource.refreshTitle')}
                                                >
                                                    {t('resource.refresh')}
                                                </button>
                                            )}
                                        </div>
                                        {!hasDrive ? (
                                            <div className="space-y-2">
                                                <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
                                                    <Info className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
                                                    <div className="text-[11px] text-amber-900 font-medium leading-relaxed">
                                                        {t.rich(`resource.${kind}.grantHint`, {
                                                            scope: 'drive.metadata.readonly',
                                                            mono: chunks => <span className="font-mono">{chunks}</span>,
                                                        })}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => startGoogleAuth(activeAction.scopes || [])}
                                                    disabled={googleAuthLoading}
                                                    className="w-full px-4 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken text-white text-sm font-bold rounded-xl transition-all active:scale-[0.99] flex items-center justify-center gap-2"
                                                >
                                                    {googleAuthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                                    {t('resource.grantDrive')}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="space-y-2">
                                                {pickedResource && (
                                                    <div className="px-3 py-2.5 bg-brand-50 border border-brand-200 rounded-xl flex items-center justify-between gap-2">
                                                        <div className="min-w-0 flex-1">
                                                            <div className="text-[10px] font-bold text-brand-700 uppercase tracking-widest">{t('resource.selected')}</div>
                                                            <div className="text-sm font-semibold text-ink truncate">{pickedResource.name}</div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPickedResource(null)}
                                                            className="text-[10px] font-bold text-ink-soft hover:text-red-600 uppercase tracking-widest"
                                                        >
                                                            {t('resource.clear')}
                                                        </button>
                                                    </div>
                                                )}
                                                <input
                                                    type="text"
                                                    placeholder={t(`resource.${kind}.search`)}
                                                    value={resourceSearch}
                                                    onChange={e => {
                                                        const v = e.target.value;
                                                        setResourceSearch(v);
                                                        fetchResources(kind, v);
                                                    }}
                                                    className="w-full px-4 py-2.5 bg-surface-muted border border-surface-border rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none text-ink text-sm placeholder:text-ink-faint"
                                                />
                                                <div className="max-h-48 overflow-y-auto custom-scrollbar border border-surface-border rounded-xl divide-y divide-surface-border">
                                                    {resourceLoading ? (
                                                        <div className="px-3 py-3 text-[11px] text-ink-soft font-medium flex items-center gap-2">
                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> {tc('status.loading')}
                                                        </div>
                                                    ) : !resourceFiles || resourceFiles.length === 0 ? (
                                                        <div className="px-3 py-3 text-[11px] text-ink-soft font-medium">
                                                            {t(`resource.${kind}.empty`)}
                                                        </div>
                                                    ) : (
                                                        resourceFiles.map(f => (
                                                            <button
                                                                key={f.id}
                                                                type="button"
                                                                onClick={() => setPickedResource(f)}
                                                                className={cn(
                                                                    "w-full text-left px-3 py-2.5 hover:bg-surface-muted transition-colors flex items-center justify-between gap-3",
                                                                    pickedResource?.id === f.id && "bg-brand-50"
                                                                )}
                                                            >
                                                                <span className="text-sm font-medium text-ink truncate">{f.name}</span>
                                                                {pickedResource?.id === f.id && <CheckCircle2 className="w-4 h-4 text-brand-600 flex-shrink-0" />}
                                                            </button>
                                                        ))
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}

                        </div>

                        <div className="px-8 py-5 border-t border-surface-border flex space-x-3 bg-surface-muted/30">
                            <button type="button" onClick={closeProviderConfig} className="flex-1 px-5 py-3 text-sm font-bold text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-all">{tc('actions.cancel')}</button>
                            <button
                                type="button"
                                onClick={handleSaveProviderTool}
                                disabled={providerSaving}
                                className="flex-1 px-5 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white text-sm font-bold rounded-xl shadow-lg shadow-brand-500/30 disabled:shadow-none transition-all active:scale-95 flex items-center justify-center"
                            >
                                {providerSaving ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {t('tools.saving')}</> : t('tools.save')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isWizardOpen && (
                <div className="fixed inset-0 bg-ink/60 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
                    <div className="bg-surface rounded-3xl border border-surface-border shadow-soft w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between bg-surface-muted/50">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-brand-500/10 text-brand-600 flex items-center justify-center ring-1 ring-brand-500/20">
                                    <Sparkles className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-ink tracking-tight">{wizardEditingAgent ? t('wizard.editTitle', { name: wizardEditingAgent.name }) : t('wizard.title')}</h2>
                                    <p className="text-xs text-ink-soft font-medium">{wizardEditingAgent ? t('wizard.editSubtitle') : t('wizard.subtitle')}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsWizardOpen(false)}
                                className="p-2 text-ink-soft hover:text-ink hover:bg-surface-muted rounded-xl transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 custom-scrollbar">
                            {wizardMessages.map((m, i) => (
                                <div key={i} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                                    <div
                                        className={cn(
                                            'max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed',
                                            m.role === 'user'
                                                ? 'bg-brand-600 text-white rounded-br-md whitespace-pre-wrap [overflow-wrap:anywhere]'
                                                : 'bg-surface-muted text-ink border border-surface-border rounded-bl-md'
                                        )}
                                    >
                                        {/* The model answers in Markdown; what the operator typed stays literal. */}
                                        {m.role === 'assistant'
                                            ? <FormattedText syntax="markdown" text={m.display ?? m.content} />
                                            : m.display ?? m.content}
                                    </div>
                                </div>
                            ))}
                            {wizardSending && (
                                <div className="flex justify-start">
                                    <div className="px-4 py-3 rounded-2xl bg-surface-muted text-ink-soft border border-surface-border flex items-center gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span className="text-sm font-medium">{wizardReadingDoc ? t('wizard.reading') : t('wizard.thinking')}</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="px-6 py-4 border-t border-surface-border bg-surface-muted/30">
                            {wizardAttachments.length > 0 && (
                                <div className="mb-3 space-y-2">
                                    {wizardAttachments.map(att => (
                                        <div key={att.id} className="flex items-center gap-2 bg-surface border border-surface-border rounded-xl px-3 py-2">
                                            {att.kind === 'image' ? (
                                                <ImageIcon className="w-4 h-4 text-brand-600 shrink-0" />
                                            ) : (
                                                <FileText className="w-4 h-4 text-brand-600 shrink-0" />
                                            )}
                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-semibold text-ink truncate">{att.file.name}</p>
                                                {att.kind === 'image' && (
                                                    <input
                                                        value={att.caption}
                                                        onChange={e => setAttachmentCaption(att.id, e.target.value)}
                                                        placeholder={t('wizard.captionPlaceholder')}
                                                        className="mt-1 w-full text-[11px] px-2 py-1 bg-surface-muted border border-surface-border rounded-lg text-ink placeholder:text-ink-faint focus:outline-none focus:ring-1 focus:ring-brand-500/30"
                                                    />
                                                )}
                                            </div>
                                            <button
                                                onClick={() => removeWizardAttachment(att.id)}
                                                className="p-1 text-ink-faint hover:text-ink hover:bg-surface-muted rounded-lg transition-colors shrink-0"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {wizardDraft && (
                                <button
                                    type="button"
                                    onClick={createAgentFromWizard}
                                    disabled={wizardSending}
                                    className="mb-3 w-full px-4 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white font-bold rounded-xl shadow-lg shadow-emerald-500/30 disabled:shadow-none transition-all active:scale-95 flex items-center justify-center gap-2"
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                    {wizardEditingAgent ? t('wizard.applyChanges') : t('wizard.createFromDraft')}
                                </button>
                            )}
                            <div className="flex items-end gap-2">
                                <label className="px-3 py-3 bg-surface border border-surface-border hover:bg-surface-muted text-ink-soft hover:text-ink rounded-xl transition-colors cursor-pointer flex items-center shrink-0" title={t('wizard.attachTitle')}>
                                    <Paperclip className="w-4 h-4" />
                                    <input
                                        type="file"
                                        multiple
                                        accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.ppt,.pptx"
                                        className="hidden"
                                        onChange={e => {
                                            addWizardFiles(e.target.files);
                                            e.target.value = '';
                                        }}
                                    />
                                </label>
                                <textarea
                                    value={wizardInput}
                                    onChange={e => setWizardInput(e.target.value)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            sendWizardMessage();
                                        }
                                    }}
                                    placeholder={t('wizard.inputPlaceholder')}
                                    rows={1}
                                    className="flex-1 px-4 py-3 bg-surface border border-surface-border rounded-xl text-sm text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 resize-none"
                                    disabled={wizardSending}
                                />
                                <button
                                    onClick={sendWizardMessage}
                                    disabled={wizardSending || (!wizardInput.trim() && wizardAttachments.every(a => announcedAttachmentIds.includes(a.id)))}
                                    className="px-4 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-surface-sunken disabled:text-ink-soft text-white font-bold rounded-xl shadow-lg shadow-brand-500/30 disabled:shadow-none transition-all active:scale-95 flex items-center"
                                >
                                    <Send className="w-4 h-4" />
                                </button>
                            </div>
                            <p className="text-[10px] text-ink-faint mt-2 text-center font-medium">
                                {wizardDraft
                                    ? t(wizardEditingAgent ? 'wizard.footerDraftEdit' : 'wizard.footerDraftCreate')
                                    : t(INTEGRATIONS_ENABLED ? 'wizard.footerIntegrations' : 'wizard.footer')}
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
