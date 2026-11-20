"use client";

import { useCallback, useEffect, useState } from "react";

export interface RouteInfo {
  segments: string[];
  /** normalized path, e.g. "programs/damavand-south" */
  path: string;
}

function parsePath(): RouteInfo {
  if (typeof window === "undefined") return { segments: [], path: "" };
  let p = window.location.pathname;
  // Legacy hash-URL migration: «/#/programs/x» → «/programs/x» (replaceState, no reload)
  const rawHash = window.location.hash;
  if (rawHash.startsWith("#/") || rawHash === "#") {
    const h = rawHash.slice(1) || "/";
    try {
      window.history.replaceState(null, "", h);
    } catch {
      /* ignore */
    }
    p = h;
  }
  const clean = p.replace(/^\/+/, "").replace(/\/+$/, "");
  const segments = clean ? clean.split("/") : [];
  return { segments, path: segments.join("/") };
}

/**
 * Clean-URL router — the site is a single Next.js page («/») and the gateway
 * rewrites every non-API path back to it, so navigation happens through the
 * History API and the address bar shows real paths (/programs, /programs/slug…).
 *
 * initial (اختیاری): مسیر اولیهٔ سمت سرور برای مسیرهای SSR (articles/[slug] و
 * مشابه) تا اولین رندر سرور و کلاینت یکسان باشد و صفحهٔ اصلی وسط راه فلش نزند.
 */
export function useHashRoute(initial?: RouteInfo): RouteInfo {
  // روی سرور مقدار initial (یا خالی)؛ در اولین رندر کلاینت همان مسیر واقعی
  // پارس می‌شود — هر دو یکسان‌اند چون مسیر SSR همان URL درخواست است.
  const [route, setRoute] = useState<RouteInfo>(() =>
    typeof window === "undefined" ? (initial ?? { segments: [], path: "" }) : parsePath()
  );

  useEffect(() => {
    const onChange = () => setRoute(parsePath());
    onChange();
    window.addEventListener("popstate", onChange);
    window.addEventListener("app:navigate", onChange);
    // legacy typed/marked hash links still navigate
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("app:navigate", onChange);
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  return route;
}

/** Programmatic navigation helper — pushState (or replaceState with {replace}). */
export function navigate(to: string, opts?: { replace?: boolean }) {
  const clean = to.startsWith("/") ? to : `/${to}`;
  if (window.location.pathname !== clean) {
    if (opts?.replace) window.history.replaceState(null, "", clean);
    else window.history.pushState(null, "", clean);
  }
  window.dispatchEvent(new Event("app:navigate"));
}

/** Scroll to top on every route change (done in App component). */
export function useScrollTopOn(path: string) {
  useCallback(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [path])();
}
