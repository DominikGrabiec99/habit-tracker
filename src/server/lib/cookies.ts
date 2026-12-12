import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { AppEnv } from '../env'
import { isLocalHostname } from './origin'

/** Nazwa bazowa; na https (produkcja) i lokalnie na localhost ciasteczko ma prefiks `__Host-`. */
export const SESSION_COOKIE = 'ht_session'
export const SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60

/**
 * Prefiks `__Host-` wymaga `Secure`, `Path=/` i braku `Domain` — zabezpiecza przed nadpisaniem ciasteczka
 * z poddomeny / przez http. Przeglądarki traktują `http://localhost` jako bezpieczny kontekst, więc
 * działa też lokalnie (sprawdzone w Chromium/Playwright). Inne adresy po zwykłym http (np. IP w sieci
 * lokalnej) dostają zwykłe ciasteczko bez prefiksu i bez `Secure` — inaczej przeglądarka by go nie zapisała.
 */
function useHostPrefix(c: Context<AppEnv>): boolean {
  // Produkcja (PUBLIC_ORIGIN na https): zawsze `__Host-` + `Secure`, także gdy żądanie przyszło po http —
  // ciasteczko nigdy nie wróci do serwera nieszyfrowanym kanałem.
  if (c.env.PUBLIC_ORIGIN?.trim().startsWith('https://')) return true
  const url = new URL(c.req.url)
  return url.protocol === 'https:' || isLocalHostname(url.hostname)
}

export function readSessionCookie(c: Context<AppEnv>): string | undefined {
  return getCookie(c, SESSION_COOKIE, useHostPrefix(c) ? 'host' : undefined)
}

export function setSessionCookie(c: Context<AppEnv>, token: string): void {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: false,
    ...(useHostPrefix(c) ? { prefix: 'host' as const } : {}),
  })
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  if (useHostPrefix(c)) {
    deleteCookie(c, SESSION_COOKIE, { path: '/', prefix: 'host' })
    // Stare ciasteczko sprzed wprowadzenia prefiksu — sprzątamy, żeby nie zostało w przeglądarce.
    deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true })
  } else {
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
  }
}
