"use client";

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import { SITE_SETTINGS_DEFAULTS, type SiteSettings } from "@/lib/site-settings";

/**
 * useSettings() — client hook for the public site identity.
 *
 * - SettingsProvider receives publicSiteSettings(settings) from RootLayout (SSR),
 *   so BOTH the initial server HTML and initial client hydration already have the
 *   real DB settings (siteMenu, footerCols, menuSideButtons, clubName, logo, ...).
 *   Disabled menu items never flash during page load.
 * - Module-level client cache is shared by every consumer and updated live via
 *   refreshSettings() + the «settings:updated» window event after Admin saves.
 */

const UPDATED_EVENT = "settings:updated";

const SettingsContext = createContext<SiteSettings | null>(null);

let cache: SiteSettings | null = null;
let inflight: Promise<SiteSettings> | null = null;
/** Generation guard — a forced refresh always supersedes an older fetch. */
let gen = 0;

function load(force = false): Promise<SiteSettings> {
  if (cache && !force) return Promise.resolve(cache);
  if (force) inflight = null;
  if (!inflight) {
    const current = ++gen;
    inflight = fetch("/api/settings", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<Partial<SiteSettings>>;
      })
      .then((data) => {
        const merged: SiteSettings = { ...SITE_SETTINGS_DEFAULTS, ...data };
        if (current === gen) cache = merged;
        return merged;
      })
      .catch(() => (cache ?? SITE_SETTINGS_DEFAULTS))
      .finally(() => {
        if (current === gen) inflight = null;
      });
  }
  return inflight;
}

export function SettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings?: SiteSettings;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!cache && initialSettings) {
      cache = initialSettings;
    }
  }, [initialSettings]);

  return createElement(SettingsContext.Provider, { value: initialSettings ?? null }, children);
}

/** Clear the client cache and tell every useSettings() consumer to refetch. */
export function refreshSettings(): void {
  cache = null;
  void load(true);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(UPDATED_EVENT));
  }
}

export function useSettings(): SiteSettings {
  const initial = useContext(SettingsContext);
  const [settings, setSettings] = useState<SiteSettings>(
    () => (typeof window !== "undefined" ? cache : null) ?? initial ?? SITE_SETTINGS_DEFAULTS
  );

  useEffect(() => {
    let alive = true;
    if (!cache && initial) {
      cache = initial;
    } else if (!cache) {
      void load().then((s) => {
        if (alive) setSettings(s);
      });
    } else {
      const current = cache;
      queueMicrotask(() => {
        if (alive) setSettings(current);
      });
    }
    const onUpdated = () => {
      void load().then((s) => {
        if (alive) setSettings(s);
      });
    };
    window.addEventListener(UPDATED_EVENT, onUpdated);
    return () => {
      alive = false;
      window.removeEventListener(UPDATED_EVENT, onUpdated);
    };
  }, [initial]);

  return settings;
}
