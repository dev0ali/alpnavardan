"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Camera, BookOpen, FileText, Mountain, TrendingUp, CornerUpLeft } from "lucide-react";
import { faPrice, toFa } from "@/lib/fa";
import { navigate } from "@/hooks/use-hash-route";
import { useSettings } from "@/lib/use-settings";

/** Lean shapes returned by /api/search. */
interface SearchPayload {
  programs: { slug: string; title: string; image: string; province: string; peakName: string; difficulty: string; priceMember: number }[];
  peaks: { name: string; height: number; province: string; range: string; image: string; difficulty: string }[];
  articles: { slug: string; title: string; cover: string; category: string; readTime: number }[];
  reports: { slug: string; title: string; cover: string; author: string; dateLabel: string }[];
  photos: { id: string; url: string; title: string; location: string; photographer: string }[];
}

const EMPTY: SearchPayload = { programs: [], peaks: [], articles: [], reports: [], photos: [] };

const QUICK_LINKS = [
  { label: "برنامه‌های صعود", hash: "/programs", icon: Mountain },
  { label: "قله‌های ایران", hash: "/peaks", icon: TrendingUp },
  { label: "گالری تصاویر", hash: "/gallery", icon: Camera },
  { label: "مقالات آموزشی", hash: "/articles", icon: BookOpen },
];

function Thumb({ src, alt }: { src: string; alt: string }) {
  return (
    <span className="relative size-10 rounded-lg overflow-hidden shrink-0 bg-sand" aria-hidden="true">
      <Image src={src} alt={alt} fill sizes="40px" className="object-cover" />
    </span>
  );
}

/** ⌘K / Ctrl+K global search — searches programs, peaks, articles and reports. */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const settings = useSettings();
  const [query, setQuery] = useState("");
  const [data, setData] = useState<SearchPayload>(EMPTY);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Debounced search — 300ms, stale requests aborted.
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setData(EMPTY);
      setLoading(false);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ac.signal });
        const json = (await res.json()) as SearchPayload;
        setData(json);
      } catch {
        /* aborted or failed — keep previous */
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, open]);

  const go = (hash: string) => {
    onOpenChange(false);
    navigate(hash);
  };

  const total =
    data.programs.length +
    data.peaks.length +
    data.articles.length +
    data.reports.length +
    (data.photos?.length ?? 0);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`جستجو در ${settings.clubName}`}
      description="جستجو در برنامه‌ها، قله‌ها، مقالات، گزارش‌ها و تصاویر گالری"
      className="sm:max-w-[560px] top-[12%] translate-y-0"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="جستجو: نام برنامه، قله، مقاله یا گزارش..."
      />
      <CommandList className="max-h-[380px]">
        {query.trim().length < 2 ? (
          <CommandGroup heading="میان‌برهای پرکاربرد">
            {QUICK_LINKS.map(({ label, hash, icon: Icon }) => (
              <CommandItem key={hash} value={label} onSelect={() => go(hash)} className="gap-3 py-2.5">
                <span className="size-9 rounded-lg bg-forest-tint text-forest-ink grid place-items-center shrink-0">
                  <Icon className="size-4.5" />
                </span>
                {label}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : loading && total === 0 ? (
          <div className="py-10 text-center text-sm text-smoke">در حال جستجو…</div>
        ) : total === 0 ? (
          <CommandEmpty>نتیجه‌ای برای «{query.trim()}» یافت نشد.</CommandEmpty>
        ) : (
          <>
            {data.programs.length > 0 && (
              <CommandGroup heading="برنامه‌های صعود">
                {data.programs.map((p) => (
                  <CommandItem key={p.slug} value={p.title} onSelect={() => go(`/programs/${p.slug}`)} className="gap-3 py-2.5">
                    <Thumb src={p.image} alt="" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-bold text-ink truncate">{p.title}</span>
                      <span className="block text-xs text-smoke mt-0.5">
                        {p.province} · {p.peakName} · {faPrice(p.priceMember)}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {data.peaks.length > 0 && (
              <CommandGroup heading="قله‌ها">
                {data.peaks.map((p) => (
                  <CommandItem key={p.name} value={p.name} onSelect={() => go(`/peaks/${encodeURIComponent(p.name)}`)} className="gap-3 py-2.5">
                    <Thumb src={p.image} alt="" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-bold text-ink">{p.name}</span>
                      <span className="block text-xs text-smoke mt-0.5">
                        {toFa(p.height)} متر · رده {p.range} · استان {p.province}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {data.reports.length > 0 && (
              <CommandGroup heading="گزارش‌های صعود">
                {data.reports.map((r) => (
                  <CommandItem key={r.slug} value={r.title} onSelect={() => go(`/reports/${r.slug}`)} className="gap-3 py-2.5">
                    <Thumb src={r.cover} alt="" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-bold text-ink truncate">{r.title}</span>
                      <span className="block text-xs text-smoke mt-0.5">
                        {r.author} · {r.dateLabel}
                      </span>
                    </span>
                    <FileText className="size-4 text-smoke/60" />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {data.articles.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="مقالات آموزشی">
                  {data.articles.map((a) => (
                    <CommandItem key={a.slug} value={a.title} onSelect={() => go(`/articles/${a.slug}`)} className="gap-3 py-2.5">
                      <Thumb src={a.cover} alt="" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-bold text-ink truncate">{a.title}</span>
                        <span className="block text-xs text-smoke mt-0.5">
                          {a.category} · {toFa(a.readTime)} دقیقه مطالعه
                        </span>
                      </span>
                      <BookOpen className="size-4 text-smoke/60" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
            {(data.photos?.length ?? 0) > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="تصاویر گالری">
                  {(data.photos ?? []).map((p) => (
                    <CommandItem key={p.id} value={p.title} onSelect={() => go("/gallery")} className="gap-3 py-2.5">
                      <Thumb src={p.url} alt="" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-bold text-ink truncate">{p.title}</span>
                        <span className="block text-xs text-smoke mt-0.5">
                          {p.location} · عکاس: {p.photographer}
                        </span>
                      </span>
                      <Camera className="size-4 text-smoke/60" />
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
            <div className="flex items-center gap-1.5 px-4 py-2.5 text-[11px] text-smoke border-t border-line bg-sand/50">
              <CornerUpLeft className="size-3.5" />
              برای رفتن به صفحه نتیجه، Enter بزنید — Esc برای بستن
            </div>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
