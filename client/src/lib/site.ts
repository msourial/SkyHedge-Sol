const raw = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
export const SITE_URL = (raw ? raw.replace(/\/$/, '') : 'https://skyhedge.app');
export const IS_DEMO_HOST = import.meta.env.VITE_DEMO_HOST === 'true';
export const LANDING_TITLE = 'SkyHedge — Weather on your plans? Get paid.';
export const APP_TITLE = 'SkyHedge — Devnet app';
