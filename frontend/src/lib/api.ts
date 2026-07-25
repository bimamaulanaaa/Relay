import axios from 'axios';
import { auth } from './firebase';
import { signOut } from 'firebase/auth';
import { toast } from './toast';

const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000',
});

// Every request carries a fresh Firebase ID token. `getIdToken(false)` returns
// the cached token when it's still valid (usually ~1 hour) and silently
// refreshes when it's about to expire — much better than juggling tokens in
// localStorage the way the old JWT flow did.
api.interceptors.request.use(async (config) => {
    if (typeof window === 'undefined') return config;
    const user = auth.currentUser;
    if (user) {
        try {
            const token = await user.getIdToken();
            config.headers['Authorization'] = `Bearer ${token}`;
        } catch {
            // If the refresh fails (e.g. account deleted server-side), let the
            // request go without a token — the backend will return 401 and the
            // response interceptor below will route to /login.
        }
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        if (typeof window === 'undefined') return Promise.reject(error);
        const status = error.response?.status;
        const code = error.response?.data?.error;
        if (status === 401) {
            // Firebase session is gone or expired — sign out fully and bounce
            // to /login so the user re-authenticates.
            try { await signOut(auth); } catch { /* ignore */ }
            window.location.href = '/login';
        } else if (status === 403 && code === 'email_not_verified') {
            // Hard gate from the backend middleware: user is signed in via
            // Firebase but hasn't clicked the verification link. Send them to
            // a dedicated screen that offers to resend the email.
            window.location.href = '/verify-email?reason=required';
        } else if (status === 402) {
            // Plan gate — the backend refused because the caller's plan doesn't
            // allow this. Surface the backend's own upgrade message (rather than
            // letting callers fall through to a generic "backend might be down"),
            // and mark the error handled so callers can skip their own toast.
            const msg = error.response?.data?.message
                || "Your current plan doesn't allow this. Upgrade to continue.";
            toast.error(msg);
            error.__handled = true;
        }
        return Promise.reject(error);
    }
);

export default api;
