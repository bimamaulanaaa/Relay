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
        label: 'Settings sections',
        profile: 'Profile',
        workspace: 'Workspace',
        security: 'Data',
    },
    actions: {
        saveChanges: 'Save changes',
        saving: 'Saving…',
        noChanges: 'No changes to save yet.',
    },
    toast: {
        loadFailed: 'Settings could not be loaded. Check your connection, then try again.',
    },
    profile: {
        title: 'Profile',
        subtitle: 'Your personal account details.',
        nameLabel: 'Full name',
        namePlaceholder: 'e.g. Budi Santoso',
        nameRequired: 'Enter your name to save.',
        emailLabel: 'Email',
        emailHint: 'Managed by the account you sign in with. Contact support to change it.',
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
        title: 'Account',
        subtitle: 'Password and sign-in on this browser.',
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
        namePlaceholder: 'e.g. Toko Sinar Jaya',
        nameRequired: 'Enter a workspace name to save.',
        aiLanguageLabel: 'Default AI language',
        aiLanguageHint: 'Language your AI agents default to when replying.',
        aiLanguages: {
            en: 'English',
            id: 'Bahasa Indonesia',
            auto: 'Match customer',
        },
        timezoneLabel: 'Timezone',
        timezoneHint: 'Your workspace time zone.',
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
        subtitle: 'For every WhatsApp number you connect to Relay.',
        weStore: 'We store',
        weDontStore: "We don't store",
        stored: {
            messages: 'One-to-one chats on the connected number: the chat history copied from WhatsApp when you connect, and every new message after that',
            contacts: 'Names, numbers, and WhatsApp profile photo links of the people in those chats',
            replies: 'Replies sent by the AI and by your team',
            documents: 'Documents you upload as business knowledge for your agents',
        },
        notStored: {
            otherNumbers: "Chats on WhatsApp numbers you haven't connected",
            groups: 'Group chats',
            credentials: 'Your WhatsApp PIN or verification codes',
        },
        isolation: 'Your data is kept separate from other workspaces. No other Relay workspace can see it.',
    },
    reset: {
        title: 'Clear conversations',
        description: 'Deletes every conversation and message in Relay. Your agents, documents, and connected WhatsApp stay, and the chats on your phone are not touched.',
        deleteAll: 'Delete all messages',
        deleting: 'Deleting messages…',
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
        notice: 'Actions here permanently delete data from Relay and cannot be undone.',
        workspaceTitle: 'Delete workspace and account',
        description: 'Deletes this workspace, all its data, and your Relay account.',
        deleteWorkspace: 'Delete workspace',
        deleting: 'Deleting workspace…',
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
