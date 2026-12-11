"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/locales";
import type { Translations } from "@/i18n/translations";
import { whatsappLink, CONTACT_EMAIL } from "@/lib/config";

/** One Hero part, decoded from the compact [p,n,f,m,g] rows in
 *  /data/hero-parts.json (a one-time read-only snapshot of the WMS parts
 *  master — the live site never queries Supabase). */
type Part = { p: string; n: string; f: string; m: number; g: string };
type Line = { p: string; n: string; m: number; qty: number };

const DATA_URL = "/data/hero-parts.json";
const MAX_RESULTS = 60;

// Module-level cache so the ~1.5 MB file is fetched at most once per session,
// and only after the visitor actually opens the tool.
let cache: Part[] | null = null;
let inflight: Promise<Part[]> | null = null;

function loadParts(): Promise<Part[]> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = fetch(DATA_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((j: { parts: [string, string, string, number, string][] }) => {
      cache = j.parts.map(([p, n, f, m, g]) => ({ p, n, f, m, g }));
      return cache;
    });
  return inflight;
}

export default function HeroPartsOrder({ t }: { locale: Locale; t: Translations }) {
  const c = t.heroRange;
  const [parts, setParts] = useState<Part[] | null>(cache);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<string>("ALL");
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [cart, setCart] = useState<Record<string, Line>>({});
  const startedRef = useRef(false);

  const deferredQuery = useDeferredValue(query);

  // Kick the one-time fetch the first time the visitor touches the tool.
  function begin() {
    if (startedRef.current || cache) return;
    startedRef.current = true;
    setLoading(true);
    loadParts()
      .then((p) => setParts(p))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }

  const knownFamilies = useMemo(
    () => new Set(c.families.map((f) => f.code).filter((code) => code !== "OTHER")),
    [c.families],
  );

  const matchesFamily = (part: Part) =>
    family === "ALL" ? true : family === "OTHER" ? !knownFamilies.has(part.f) : part.f === family;

  const results = useMemo(() => {
    if (!parts) return [];
    const q = deferredQuery.trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    if (tokens.length === 0 && family === "ALL") return []; // idle: show prompt
    const out: Part[] = [];
    for (const part of parts) {
      if (!matchesFamily(part)) continue;
      if (tokens.length) {
        const hay = `${part.p} ${part.n} ${part.g} ${part.f}`.toLowerCase();
        if (!tokens.every((tok) => hay.includes(tok))) continue;
      }
      out.push(part);
      if (out.length >= MAX_RESULTS) break;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, deferredQuery, family, knownFamilies]);

  const roundMoq = (val: number, moq: number) => Math.max(moq, Math.round(val / moq) * moq);

  function addToCart(part: Part) {
    const want = roundMoq(draft[part.p] ?? part.m, part.m);
    setCart((prev) => {
      const existing = prev[part.p];
      const qty = existing ? existing.qty + want : want;
      return { ...prev, [part.p]: { p: part.p, n: part.n, m: part.m, qty } };
    });
  }
  function setLineQty(p: string, qty: number) {
    setCart((prev) => {
      const line = prev[p];
      if (!line) return prev;
      return { ...prev, [p]: { ...line, qty: roundMoq(qty, line.m) } };
    });
  }
  function removeLine(p: string) {
    setCart((prev) => {
      const next = { ...prev };
      delete next[p];
      return next;
    });
  }

  const lines = Object.values(cart);
  const totalUnits = lines.reduce((s, l) => s + l.qty, 0);

  const orderText = useMemo(() => {
    if (lines.length === 0) return "";
    const body = lines
      .map((l, i) => `${i + 1}. ${l.p}  ${l.n}  x ${l.qty}`)
      .join("\n");
    return `${c.orderHeading}\n\n${body}\n\n${lines.length} ${c.linesLabel} | ${totalUnits} ${c.unitsLabel}\n\n${c.orderFooter}`;
  }, [lines, totalUnits, c]);

  const mailHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(c.emailSubject)}&body=${encodeURIComponent(orderText)}`;

  return (
    <section className="px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        {/* Heading */}
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="eyebrow">{c.eyebrow}</p>
          <h2 className="font-display text-display-2 font-bold text-[var(--ink)]">{c.title}</h2>
          <p className="max-w-2xl text-[15px] text-[var(--muted)]">{c.subtitle}</p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          {/* ---- Search + results ---- */}
          <div className="rounded-[var(--radius-lg)] glass-panel p-5">
            <input
              type="search"
              inputMode="search"
              value={query}
              onFocus={begin}
              onChange={(e) => {
                begin();
                setQuery(e.target.value);
              }}
              placeholder={c.searchPlaceholder}
              aria-label={c.searchPlaceholder}
              className="w-full rounded-[var(--radius-md)] border border-[var(--line-strong)] bg-[var(--bg)] px-4 py-3 text-[15px] text-[var(--ink)] outline-none transition-colors focus:border-[var(--accent)]"
            />

            {/* Range chips */}
            <div className="mt-3 flex flex-wrap gap-2">
              <FamilyChip active={family === "ALL"} onClick={() => { begin(); setFamily("ALL"); }}>
                {c.familyAll}
              </FamilyChip>
              {c.families.map((f) => (
                <FamilyChip key={f.code} active={family === f.code} onClick={() => { begin(); setFamily(f.code); }}>
                  {f.label}
                </FamilyChip>
              ))}
            </div>

            {/* Results */}
            <div className="mt-4 max-h-[26rem] space-y-2 overflow-y-auto pr-1">
              {loading && <p className="py-8 text-center text-sm text-[var(--muted)]">{c.loading}</p>}
              {error && (
                <p className="py-8 text-center text-sm text-[var(--muted)]">
                  {c.noResults}
                </p>
              )}
              {!loading && !error && results.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--muted)]">
                  {query.trim() || family !== "ALL" ? c.noResults : c.typeToSearch}
                </p>
              )}
              {results.map((part) => {
                const qty = draft[part.p] ?? part.m;
                const inCart = !!cart[part.p];
                return (
                  <div
                    key={part.p}
                    className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--bg)]/40 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{part.n}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--muted)]">
                        <span className="font-mono-credentials text-[var(--accent)]">{part.p}</span>
                        <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-[var(--accent)]">
                          {c.moqLabel} {part.m}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center rounded-[var(--radius-md)] border border-[var(--line-strong)]">
                      <StepBtn onClick={() => setDraft((d) => ({ ...d, [part.p]: Math.max(part.m, qty - part.m) }))} label="−" />
                      <input
                        type="number"
                        value={qty}
                        min={part.m}
                        step={part.m}
                        aria-label={`${c.qtyLabel} ${part.p}`}
                        onChange={(e) => setDraft((d) => ({ ...d, [part.p]: Math.max(part.m, Number(e.target.value) || part.m) }))}
                        className="w-14 bg-transparent px-1 py-1.5 text-center text-[13px] text-[var(--ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <StepBtn onClick={() => setDraft((d) => ({ ...d, [part.p]: qty + part.m }))} label="+" />
                    </div>
                    <button
                      type="button"
                      onClick={() => addToCart(part)}
                      className="shrink-0 rounded-[var(--radius-md)] bg-[var(--accent)] px-3 py-2 text-[12px] font-semibold text-[var(--accent-ink)] transition-opacity hover:opacity-90"
                    >
                      {inCart ? c.addedLabel : c.addLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ---- Order panel ---- */}
          <div className="flex flex-col rounded-[var(--radius-lg)] card-surface p-5">
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--ink)]">{c.orderTitle}</h3>
              {lines.length > 0 && (
                <span className="text-[12px] text-[var(--muted)]">
                  {lines.length} {c.linesLabel} · {totalUnits} {c.unitsLabel}
                </span>
              )}
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto">
              {lines.length === 0 && <p className="py-8 text-center text-[13px] text-[var(--muted)]">{c.orderEmpty}</p>}
              {lines.map((l) => (
                <div key={l.p} className="flex items-center gap-2 border-b border-[var(--line)] pb-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-[var(--ink)]">{l.n}</p>
                    <span className="font-mono-credentials text-[11px] text-[var(--accent)]">{l.p}</span>
                  </div>
                  <div className="flex items-center rounded border border-[var(--line-strong)]">
                    <StepBtn onClick={() => setLineQty(l.p, l.qty - l.m)} label="−" small />
                    <input
                      type="number"
                      value={l.qty}
                      min={l.m}
                      step={l.m}
                      aria-label={`${c.qtyLabel} ${l.p}`}
                      onChange={(e) => setLineQty(l.p, Number(e.target.value) || l.m)}
                      className="w-12 bg-transparent px-1 py-1 text-center text-[12px] text-[var(--ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <StepBtn onClick={() => setLineQty(l.p, l.qty + l.m)} label="+" small />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(l.p)}
                    aria-label={c.removeLabel}
                    className="shrink-0 px-1 text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2">
              <a
                href={lines.length ? whatsappLink(orderText) : undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={lines.length === 0}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-ink)] ${lines.length === 0 ? "pointer-events-none opacity-40" : ""}`}
              >
                {c.whatsappLabel}
              </a>
              <div className="flex gap-2">
                <a
                  href={lines.length ? mailHref : undefined}
                  aria-disabled={lines.length === 0}
                  className={`flex flex-1 min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--line-strong)] px-4 py-2.5 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]/40 ${lines.length === 0 ? "pointer-events-none opacity-40" : ""}`}
                >
                  {c.emailLabel}
                </a>
                {lines.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart({})}
                    className="rounded-[var(--radius-md)] border border-[var(--line)] px-4 py-2.5 text-sm text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                  >
                    {c.clearLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="mx-auto mt-6 max-w-3xl text-center text-[11px] leading-relaxed text-[var(--muted)]/80">
          {c.disclaimer}
        </p>
      </div>
    </section>
  );
}

function FamilyChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
        active
          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
          : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
      }`}
    >
      {children}
    </button>
  );
}

function StepBtn({ onClick, label, small }: { onClick: () => void; label: string; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-hidden="true"
      tabIndex={-1}
      className={`${small ? "px-2 py-1 text-xs" : "px-2.5 py-1.5 text-sm"} text-[var(--muted)] transition-colors hover:text-[var(--accent)]`}
    >
      {label}
    </button>
  );
}
