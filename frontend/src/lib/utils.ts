import { type ClassValue, clsx } from "clsx";

export function cn(...inputs: ClassValue[]) {
    return clsx(inputs);
}

export function formatPhoneNumber(phone: string) {
    if (!phone) return phone;
    // Basic formatting for Indonesian/Generic numbers
    const clean = phone.replace(/\D/g, "");
    if (clean.length === 12 || clean.length === 13) {
        if (clean.startsWith("62")) {
            return `+62 ${clean.slice(2, 5)}-${clean.slice(5, 9)}-${clean.slice(9)}`;
        }
    }
    return phone.startsWith("+") ? phone : `+${phone}`;
}

export function getDisplayName(name: string, phone: string) {
    if (!name || name === phone) {
        return formatPhoneNumber(phone);
    }
    return name;
}
