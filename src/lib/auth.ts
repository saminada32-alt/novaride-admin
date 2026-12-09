import type { Admin } from './types';

const USER_KEY = 'nr_admin_user';

/**
 * The session token lives only in the httpOnly cookie set by /api/auth/login,
 * so page scripts cannot read it (the API proxy attaches it server-side). The
 * browser only remembers who signed in. Looking for the token here sent every
 * successful login straight back to the login screen.
 */
export const auth = {
    setUser(user: Admin) {
        if (typeof window !== 'undefined') {
            localStorage.setItem(USER_KEY, JSON.stringify(user));
        }
    },

    getUser(): Admin | null {
        if (typeof window === 'undefined') return null;
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
    },

    clear() {
        if (typeof window === 'undefined') return;
        localStorage.removeItem(USER_KEY);
        // Only the server can delete an httpOnly cookie. keepalive lets the
        // request finish even though the page navigates away right after.
        void fetch('/api/auth/logout', { method: 'POST', keepalive: true }).catch(() => {});
    },

    isLoggedIn(): boolean {
        return this.getUser() !== null;
    },
};
