import { Capacitor } from '@capacitor/core';

/** Vrai dans l'application iOS (Capacitor), faux dans un navigateur ou une PWA installée. */
export const estNatif = () => Capacitor.isNativePlatform();
