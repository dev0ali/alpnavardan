"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { cn } from "@/lib/utils";

/**
 * QR کد پیگیری — rendered client-side from the tracking code.
 * White plate with brand-green modules so it scans from any screen.
 */
export function TrackingQr({
  value,
  size = 96,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, {
      width: size * 2, // 2x for retina sharpness
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#14284a", light: "#ffffff" },
    })
      .then((url) => {
        if (alive) setSrc(url);
      })
      .catch(() => {
        /* keep skeleton */
      });
    return () => {
      alive = false;
    };
  }, [value, size]);

  return (
    <span
      className={cn(
        "inline-grid place-items-center rounded-xl bg-white p-1.5 shadow-card ring-1 ring-line",
        className
      )}
      style={{ width: size + 12, height: size + 12 }}
      role="img"
      aria-label={`کد QR پیگیری ${value}`}
    >
      {src ? (
        <img src={src} alt="" width={size} height={size} className="rounded-sm" />
      ) : (
        <span className="skeleton-fa rounded-sm block" style={{ width: size, height: size }} aria-hidden="true" />
      )}
    </span>
  );
}
