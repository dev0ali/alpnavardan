"use client";

import { useEffect, useState } from "react";
import { SITE_SETTINGS_DEFAULTS, type SiteSettings } from "@/lib/site-settings";

/**
 * useSettings() — client hook for the public site identity.
 *
 * - Module-level cache shared by every consumer → the whole app performs a
 *   single GET /api/settings regardless of how many components subscribe.
 * - Initial render always returns SITE_SETTINGS_DEFAULTS (deterministic on
 *   server AND client) → zero hydration mismatch; fetched overrides merge in
 *   right after mount.
 * - refreshSettings() drops the cache and notifies all live consumers via the
 *   «settings:updated» window event — called by Admin > تنظیمات سایت right
 *   after a successful save so the public site updates without a reload.
 */

const UPDATED_EVENT = "settings:updated";

let cache: SiteSettings | null = null;
let inflight: Promise<SiteSettings> | null = null;
/** Generation guard — a forced refresh always supersedes an older fetch. */
let gen = 0;

function load(force = false): Promise<SiteSettings> {
  if (cache) return Promise.resolve(cache);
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

/** Clear the client cache and tell every useSettings() consumer to refetch. */
export function refreshSettings(): void {
  cache = null;
  void load(true);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(UPDATED_EVENT));
  }
}

export function useSettings(): SiteSettings {
  const [settings, setSettings] = useState<SiteSettings>(SITE_SETTINGS_DEFAULTS);

  useEffect(() => {
    let alive = true;
    void load().then((s) => {
      if (alive) setSettings(s);
    });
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
  }, []);

  return settings;
}
