import CryptoJS from 'crypto-js';

const ENCRYPTION_KEY = 'gemini-hub-secret'; // In a real app, this would be more secure

export const storage = {
    set: (key: string, value: any) => {
        try {
            const stringValue = JSON.stringify(value);
            const encrypted = CryptoJS.AES.encrypt(stringValue, ENCRYPTION_KEY).toString();
            localStorage.setItem(key, encrypted);
        } catch (e) {
            console.error('Error saving to local storage', e);
        }
    },
    get: (key: string) => {
        try {
            const encrypted = localStorage.getItem(key);
            if (!encrypted) return null;
            const bytes = CryptoJS.AES.decrypt(encrypted, ENCRYPTION_KEY);
            const decrypted = bytes.toString(CryptoJS.enc.Utf8);
            return JSON.parse(decrypted);
        } catch (e) {
            console.error('Error reading from local storage', e);
            return null;
        }
    },
    remove: (key: string) => {
        localStorage.removeItem(key);
    }
};
