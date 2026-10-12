"use client";

import * as React from "react";
import { navigate } from "@/hooks/use-hash-route";

type AppLinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement>;

/**
 * Drop-in replacement for next/link inside the single-page app.
 * Internal hrefs («/programs/…») navigate via History API instead of a full
 * reload; external URLs and modifier-clicks keep native behavior.
 */
export function AppLink({ href, onClick, children, ...rest }: AppLinkProps) {
  const handle = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    const h = typeof href === "string" ? href : "";
    if (!h.startsWith("/")) return; // external / mail / tel — native behavior
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(h);
  };
  return (
    <a href={href} onClick={handle} {...rest}>
      {children}
    </a>
  );
}
