"use client";

import { useEffect } from "react";
import {
  parseSeoPolicy,
  effectiveSeo,
  buildArticleJsonLd,
  buildWebPageJsonLd,
  buildEventJsonLd,
  buildBreadcrumbJsonLd,
  programEventEligible,
  PAGE_JSONLD_ID,
  type SeoContentType,
  type SeoData,
} from "@/lib/seo";
import { useSettings } from "@/lib/use-settings";
import { formatSeoTitle } from "@/lib/site-settings";

/** اسکیمای اختصاصی صفحه — declaration-based؛ خودِ hook با تنظیمات سایت می‌سازد */
export interface PageSchema {
  kind: "article" | "webpage" | "program";
  datePublished?: string;
  authorName?: string;
  /** فقط برای program — اطلاعات رویداد واقعی */
  startDate?: string;
  endDate?: string;
  status?: string;
  province?: string;
  cityRegion?: string;
}

/**
 * useSeoMeta — مدیریت کامل head صفحهٔ عمومی برای هر نمای محتوا (ناوبری
 * درون‌برنامه‌ای). در ورود مستقیم به URL، متادیتا از سرور (مسیرهای SSR)
 * می‌آید و این hook همان مقادیر را نگه می‌دارد؛ در ناوبری داخلی (pushState)
 * مقادیر تازه را می‌نویسد و هنگام ترک صفحه به پیش‌فرض‌های سایت برمی‌گرداند —
 * هیچ متای مانده از صفحهٔ قبلی در head نمی‌ماند (ضد متاتگ متناقض).
 */
export function useSeoMeta(input: {
  /** نوع محتوا — برای سیاست ایندکس */
  type: SeoContentType;
  /** رکورد سئوی محتوا از API عمومی (null = بدون تنظیم دستی) */
  seo?: SeoData | null;
  /** عنوان اصلی محتوا (fallback) */
  title: string;
  /** چکیده/خلاصه (fallback توضیحات متا) */
  description: string;
  /** تصویر شاخص محتوا (fallback OG) */
  image?: string;
  /** مسیر کامل صفحه — /programs/slug */
  path: string;
  /** وضعیت انتشار — پیش‌نویس هرگز ایندکس نمی‌شود */
  published?: boolean;
  /** مسیر breadcrumb — [{name: خانه, url: /}, …]؛ urlهای نسبی */
  breadcrumbTrail?: { name: string; url: string }[];
  /** اسکیمای اختصاصی صفحه (Article/WebPage/Event) */
  schema?: PageSchema;
}) {
  const settings = useSettings();

  /* کلیدهای اولیهٔ افکت — فقط مقادیر primitive تا افکت بی‌دلیل تکرار نشود */
  const schemaKey = input.schema ? JSON.stringify(input.schema) : "";
  const trailKey = input.breadcrumbTrail ? JSON.stringify(input.breadcrumbTrail) : "";

  useEffect(() => {
    const eff = effectiveSeo({
      contentType: input.type,
      seo: input.seo ?? null,
      policy: parseSeoPolicy(settings.seoPolicy),
      published: input.published !== false,
      fallbackTitle: input.title,
      fallbackDesc: input.description,
      siteName: settings.clubName,
    });

    /* عنوان تب مرورگر — همان قالب «عنوان نمایشی سایت» با جایگزینی عنوان سئو */
    document.title = formatSeoTitle(settings, eff.title);

    /** ساخت/یافتن متا با name یا property */
    const meta = (kind: "name" | "property", key: string): HTMLMetaElement => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${kind}="${key}"]`);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(kind, key);
        document.head.appendChild(el);
      }
      return el;
    };
    const setMeta = (kind: "name" | "property", key: string, value: string) => {
      meta(kind, key).content = value;
    };

    setMeta("name", "description", eff.description);
    setMeta("name", "robots", eff.robots);

    /* Canonical — به‌صورت پیش‌فرض URL خود صفحه؛ دستی = مقدار مدیر */
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = eff.canonicalUrl || `${window.location.origin}${input.path}`;

    /* Open Graph + Twitter */
    const ogImage = (eff.ogImage || input.image || "").trim();
    setMeta("property", "og:title", eff.ogTitle || eff.title);
    setMeta("property", "og:description", eff.ogDescription || eff.description);
    setMeta("property", "og:url", `${window.location.origin}${input.path}`);
    if (ogImage) setMeta("property", "og:image", ogImage);
    setMeta("name", "twitter:title", eff.ogTitle || eff.title);
    setMeta("name", "twitter:description", (eff.ogDescription || eff.description).slice(0, 200));

    /* JSON-LD صفحه — با همان شناسهٔ تگ SSR به‌روز می‌شود (نه تکراری) */
    const siteName = settings.clubName;
    const siteUrl = window.location.origin;
    const schema = input.schema;
    const graph: Record<string, unknown>[] = [];
    if (schema?.kind === "article") {
      graph.push(
        buildArticleJsonLd({
          type: "article",
          url: input.path,
          title: eff.title,
          description: eff.description,
          image: ogImage || undefined,
          datePublished: schema.datePublished,
          authorName: schema.authorName,
          siteName,
          siteUrl,
        })
      );
    } else if (schema?.kind === "program") {
      graph.push(buildWebPageJsonLd({ url: input.path, title: eff.title, description: eff.description, siteName, image: ogImage || undefined, siteUrl }));
      // Event فقط با اطلاعات رویداد واقعی و مشخص — نه صرفاً به‌خاطر برنامهٔ سفر بودن
      if (
        programEventEligible({
          title: eff.title,
          startISO: schema.startDate ?? "",
          status: schema.status ?? "",
          province: schema.province ?? "",
          cityRegion: schema.cityRegion ?? "",
        })
      ) {
        graph.push(
          buildEventJsonLd({
            url: input.path,
            title: eff.title,
            description: eff.description,
            startDate: schema.startDate ?? "",
            endDate: schema.endDate || undefined,
            locationName: `${schema.province ?? ""}، ${schema.cityRegion ?? ""}`.replace(/^[،‌]\s*|^[،]\s*/, ""),
            siteName,
            image: ogImage || undefined,
            siteUrl,
          })
        );
      }
    } else {
      graph.push(buildWebPageJsonLd({ url: input.path, title: eff.title, description: eff.description, siteName, image: ogImage || undefined, siteUrl }));
    }
    if (input.breadcrumbTrail && input.breadcrumbTrail.length > 0) {
      graph.push(buildBreadcrumbJsonLd(input.breadcrumbTrail, siteUrl));
    }

    for (let i = 0; i < graph.length; i++) {
      const id = i === 0 ? PAGE_JSONLD_ID : `${PAGE_JSONLD_ID}-${i}`;
      let script = document.getElementById(id) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.type = "application/ld+json";
        script.id = id;
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(graph[i]);
    }

    /* پاک‌سازی هنگام ترک صفحه — برگشت به پیش‌فرض‌های سایت */
    return () => {
      const homeTitle = formatSeoTitle(settings, "");
      document.title = homeTitle;
      const desc = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (desc) desc.content = settings.seoDescription || "";
      const robots = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
      if (robots) robots.content = "index, follow";
      document.head.querySelectorAll('link[rel="canonical"]').forEach((l) => l.remove());
      document.head.querySelectorAll(`script[id^="${PAGE_JSONLD_ID}"]`).forEach((s) => s.remove());
      const ogT = document.head.querySelector<HTMLMetaElement>('meta[property="og:title"]');
      if (ogT) ogT.content = homeTitle;
      const ogD = document.head.querySelector<HTMLMetaElement>('meta[property="og:description"]');
      if (ogD) ogD.content = settings.seoDescription || "";
      const ogI = document.head.querySelector<HTMLMetaElement>('meta[property="og:image"]');
      if (ogI) ogI.content = "/og-image.png";
    };
  }, [
    input.type,
    input.seo,
    input.title,
    input.description,
    input.image,
    input.path,
    input.published,
    schemaKey,
    trailKey,
    settings,
  ]);
}
