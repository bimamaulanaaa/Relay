import type { MessageTree } from '@/lib/i18n/types';

// Settings screen (src/app/settings). English is the source of truth: add keys
// here first, then mirror them in ../id/settings.ts.
export const settings = {
    loading: 'Loading settings…',
    header: {
        title: 'Settings',
        subtitle: 'Manage your profile, workspace, and data.',
    },
    tabs: {
        profile: 'Profile',
        workspace: 'Workspace',
        security: 'Data & Security',
    },
    actions: {
        saveChanges: 'Save changes',
    },
    toast: {
        loadFailed: 'Failed to load settings',
    },
    profile: {
        title: 'Profile',
        subtitle: 'Your personal account details.',
        nameLabel: 'Full name',
        emailLabel: 'Email',
        emailHint: 'Managed by your sign-in account. Contact support to change.',
        toast: {
            saved: 'Profile updated',
            saveFailed: 'Could not update profile',
            resetSent: 'Password reset email sent',
            resetFailed: 'Could not send reset email',
        },
    },
    appLanguage: {
        title: 'App language',
        subtitle: 'Choose the language Relay is shown in on this browser.',
        hint: "This doesn't change the language your AI agents reply in. Set that in the Workspace tab.",
    },
    account: {
        title: 'Security',
        subtitle: 'Password and session.',
        passwordTitle: 'Change password',
        passwordHint: "We'll email you a secure reset link.",
        sendReset: 'Send reset link',
        resetSent: 'Email sent',
        signOutTitle: 'Sign out',
        signOutHint: "You'll be redirected to the sign-in page.",
        signOut: 'Sign out',
    },
    workspace: {
        title: 'Workspace',
        subtitle: 'Settings shared by everyone in this workspace.',
        nameLabel: 'Workspace name',
        aiLanguageLabel: 'Default AI language',
        aiLanguageHint: 'Language your AI agents default to when replying.',
        aiLanguages: {
            en: 'English',
            id: 'Bahasa Indonesia',
            auto: 'Match customer',
        },
        timezoneLabel: 'Timezone',
        timezoneHint: 'Used for working hours and daily summaries.',
        timezones: {
            jakarta: 'Jakarta (WIB, UTC+7)',
            makassar: 'Makassar (WITA, UTC+8)',
            jayapura: 'Jayapura (WIT, UTC+9)',
            singapore: 'Singapore (UTC+8)',
            kualaLumpur: 'Kuala Lumpur (UTC+8)',
            utc: 'UTC',
        },
        toast: {
            saved: 'Workspace updated',
            saveFailed: 'Could not update workspace',
        },
    },
    data: {
        title: 'What Relay stores',
        subtitle: 'Full transparency on your data.',
        weStore: 'We store',
        weDontStore: "We don't store",
        stored: {
            messages: 'WhatsApp messages sent to your business number after pairing',
            contacts: 'Contact numbers + names of people who message you',
            replies: 'AI-generated replies and operator replies',
            documents: 'Documents you upload to train your agents',
        },
        notStored: {
            personalChats: 'Your personal WhatsApp chats',
            profilePhotos: 'Contact profile photos',
            oldHistory: 'Message history from before pairing',
            credentials: 'Your WhatsApp password or credentials',
        },
        isolation: 'Your data is stored separately — no other Relay workspace can see it.',
    },
    reset: {
        title: 'Reset conversations',
        subtitle: 'Erase message history but keep your setup.',
        description: 'Deletes every conversation + message. Your agents, documents, and paired WhatsApp stay.',
        deleteAll: 'Delete all messages',
        confirmTitle: 'Delete all conversations?',
        confirmMessage:
            'Every conversation and message in this workspace will be permanently deleted. Your AI agents, documents, and WhatsApp linking stay.',
        toast: {
            done: 'All conversations deleted',
            failed: 'Could not wipe conversations',
        },
    },
    danger: {
        title: 'Danger zone',
        description: 'Permanently delete your workspace, all data, and your Relay account. This cannot be undone.',
        deleteWorkspace: 'Delete workspace permanently',
        confirmTitle: 'Delete this workspace?',
        confirmMessage:
            'This permanently deletes your workspace, agents, conversations, documents, uploaded files, and your sign-in account. This cannot be undone.',
        finalTitle: 'Are you absolutely sure?',
        finalMessage:
            'This is the point of no return. You will be signed out. To use Relay again you would have to register from scratch.',
        finalConfirm: 'Yes, delete everything',
        toast: {
            done: 'Workspace deleted',
            failed: 'Could not delete workspace',
        },
    },
} satisfies MessageTree;
