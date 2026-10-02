import type { MessageTree } from '@/lib/i18n/types';

// Shared strings used across many screens. Owned by the i18n foundation pass;
// page agents read from it but add their own keys to their own namespace.
export const common = {
    meta: {
        title: 'Relay - AI Customer Conversations',
        description: 'AI-powered omnichannel inbox for WhatsApp, Instagram, and more',
    },
    actions: {
        save: 'Save',
        cancel: 'Cancel',
        delete: 'Delete',
        edit: 'Edit',
        create: 'Create',
        close: 'Close',
        back: 'Back',
        next: 'Next',
        continue: 'Continue',
        retry: 'Retry',
        search: 'Search',
        upload: 'Upload',
        copy: 'Copy',
        copied: 'Copied',
        confirm: 'Confirm',
        dismiss: 'Dismiss',
        connect: 'Connect',
        disconnect: 'Disconnect',
        upgrade: 'Upgrade',
    },
    status: {
        loading: 'Loading…',
        active: 'Active',
        draft: 'Draft',
        connected: 'Connected',
        disconnected: 'Disconnected',
        comingSoon: 'Coming soon',
        unlimited: 'Unlimited',
    },
    units: {
        perMonth: '/month',
    },
    errors: {
        generic: 'Something went wrong. Please try again.',
        network: "Can't reach the server. Check your connection and try again.",
    },
    theme: {
        toggle: 'Toggle theme',
        switchToLight: 'Switch to light mode',
        switchToDark: 'Switch to dark mode',
        light: 'Light mode',
        dark: 'Dark mode',
    },
    language: {
        label: 'Language',
        change: 'Change language',
        description: 'Choose the language Relay is shown in.',
    },
    planGate: {
        generic: "Your current plan doesn't allow this. Upgrade to continue.",
        limitReached: "You've reached your plan's limit. Upgrade to add more.",
        featureLocked: 'This feature is available on the {plan} plan and above.',
    },
    googleSignIn: {
        continue: 'Continue with Google',
        busy: 'Signing in…',
        cancelled: 'Sign-in cancelled.',
        popupBlocked: 'Popup was blocked — allow popups for this site and try again.',
        accountExists: 'That email is already registered with a password. Sign in with your password instead.',
        failed: 'Google sign-in failed. Please try again.',
    },
    editor: {
        expand: 'Expand to fullscreen',
        expandHint: 'Expand (Esc to close)',
        defaultTitle: 'Edit',
        collapse: 'Collapse',
    },
    legalPage: {
        lastUpdated: 'Last updated: {date}',
    },
    links: {
        home: 'Home',
        privacy: 'Privacy Policy',
        terms: 'Terms of Service',
        refund: 'Refund Policy',
        faq: 'FAQ',
        contact: 'Contact',
    },
} satisfies MessageTree;
