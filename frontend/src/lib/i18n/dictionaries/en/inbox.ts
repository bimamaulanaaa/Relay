import type { MessageTree } from '@/lib/i18n/types';

// Inbox (src/app/inbox) and the contact panel beside it (components/ContactPanel).
// English is the source of truth: add keys here first, then mirror them in ../id/inbox.ts.
export const inbox = {
    header: {
        channelSettings: 'Channel Settings',
        allChannels: 'All Channels',
        searchPlaceholder: 'Find a contact...',
    },
    list: {
        loading: 'Loading conversations...',
        empty: 'Your inbox is empty.',
        noResults: 'No contacts found.',
        aiTyping: 'AI is typing...',
        attachment: 'Attachment',
        photo: 'Photo',
        video: 'Video',
    },
    chat: {
        renameContact: 'Rename contact',
        today: 'Today',
        yesterday: 'Yesterday',
        mediaAlt: 'media',
        thinking: '{name} is thinking',
    },
    composer: {
        placeholder: 'Write your message...',
        uploading: 'Uploading file...',
        previewAlt: 'preview',
        fileSize: '{size} MB',
    },
    empty: {
        title: 'Welcome to your Smart Inbox',
        description: 'Select a conversation from the sidebar to start automating with AI.',
    },
    excluded: {
        title: 'Excluded from AI',
        description: 'Check contacts the AI should ignore.',
        selected: '{count} selected',
        searchPlaceholder: 'Search contacts...',
        selectAll: 'Select all ({total})',
        selectAllPartial: 'Select all ({checked}/{total})',
        deselectAll: 'Deselect all ({total})',
        noConversations: 'No synced conversations yet for this channel. Connect or re-sync the channel, then come back.',
        noMatches: 'No contacts match your search.',
    },
    newChat: {
        title: 'Start New Chat',
        manualNumber: 'Manual Number',
        phonePlaceholder: 'e.g. 6281234...',
        start: 'Start',
        loadingContacts: 'Loading contacts from WhatsApp...',
        syncedContacts: 'WhatsApp Contacts',
        unknownContact: 'Unknown',
    },
    contact: {
        title: 'Profile',
        phone: 'Phone Number',
        platform: 'Platform',
        channel: 'Channel name',
        lastSeen: 'Last Seen',
        unknownPhone: 'Unknown',
        primaryChannel: 'Primary',
        noMessagesYet: 'No messages yet',
    },
    status: {
        open: 'Open',
        resolved: 'Resolved',
        humanTakeover: 'Handled by team',
        unknown: 'Unknown',
    },
    channelType: {
        whatsappWeb: 'WhatsApp Web',
        whatsappBusiness: 'WhatsApp Business',
        instagram: 'Instagram',
        other: 'Other channel',
    },
    toast: {
        selectChannelFirst: 'Please select a channel to edit its settings.',
        settingsLoadFailed: 'Failed to load settings.',
        settingsSaved: 'Settings saved.',
        settingsSaveFailed: 'Failed to save settings.',
        needWhatsAppChannel: 'Please connect or select a WhatsApp channel first.',
        startChatFailed: 'Failed to start chat with {phone}',
        startChatCheckNumber: "Couldn't start a chat with {phone}. Check the number and try again.",
    },
} satisfies MessageTree;
