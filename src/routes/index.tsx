import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Activity, Zap, AlertCircle, CheckCircle2 } from "lucide-react";
import { NovaChat } from "@/components/NovaChat";
import { toast } from "sonner";

export const Route = createFileRoute("/")({ component: Dashboard });

const BACKENDS = {
  koola: { name: "Koola10", url: "https://koola10.fly.dev" },
  oracle: { name: "Oracle", url: "https://chatgpt-oracle.fly.dev" },
} as const;

type Eco = keyof typeof BACKENDS;

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);

const labelize = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

async function getJSON(url: string, init?: RequestInit) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    clearTimeout(id);
    if (!res.ok) throw new Error(`${res.status}`);
    return res.json();
  } catch (e: any) {
    clearTimeout(id);
    if (e.name === "AbortError") throw new Error("Timeout");
    throw e;
  }
}

type State<T> = { data: T | null; loading: boolean; error: string | null };
function initState<T>(): State<T> {
  return { data: null, loading: true, error: null };
}

function Glass({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <Card
      className={`bg-white/40 backdrop-blur-xl border border-white/50 shadow-lg rounded-2xl p-5 ${className}`}
    >
      {children}
    </Card>
  );
}

function SectionTitle({ icon: Icon, children }: { icon?: any; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xl md:text-2xl font-semibold text-indigo-950 mb-4">
      {Icon && <Icon className="h-5 w-5 text-amber-500" />}
      {children}
    </h2>
  );
}

function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-red-700 bg-red-50/70 border border-red-200 rounded-xl p-3">
      <span className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4" /> Failed to load ({msg})
      </span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

function Dashboard() {
  const [health, setHealth] = useState<Record<Eco, { ok: boolean; latency?: number } | null>>({
    koola: null,
    oracle: null,
  });
  const [financial, setFinancial] = useState<Record<Eco, State<any>>>({
    koola: initState(),
    oracle: initState(),
  });
  const [revenue, setRevenue] = useState<Record<Eco, State<any[]>>>({
    koola: initState(),
    oracle: initState(),
  });
  const [status, setStatus] = useState<Record<Eco, State<any>>>({
    koola: initState(),
    oracle: initState(),
  });
  const [report, setReport] = useState<Record<Eco, State<string>>>({
    koola: initState(),
    oracle: initState(),
  });
  const [coaching, setCoaching] = useState<Record<Eco, State<any>>>({
    koola: initState(),
    oracle: initState(),
  });
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const fetchOne = useCallback(async function fetchOneImpl<T>(
    eco: Eco,
    path: string,
    setter: React.Dispatch<React.SetStateAction<Record<Eco, State<T>>>>,
    transform: (raw: any) => T = (x) => x as T,
  ) {
    setter((s) => ({ ...s, [eco]: { ...s[eco], loading: true, error: null } }));
    try {
      const data = await getJSON(`${BACKENDS[eco].url}${path}`);
      setter((s) => ({ ...s, [eco]: { data: transform(data), loading: false, error: null } }));
    } catch (e: any) {
      setter((s) => ({ ...s, [eco]: { data: null, loading: false, error: e.message || "error" } }));
    }
  }, []);

  const checkHealth = useCallback(async () => {
    const entries = await Promise.all(
      (Object.keys(BACKENDS) as Eco[]).map(async (eco) => {
        const start = Date.now();
        try {
          const d = await getJSON(`${BACKENDS[eco].url}/health`);
          const latency = Date.now() - start;
          return [eco, { ok: d?.status === "ok", latency }] as const;
        } catch {
          return [eco, { ok: false }] as const;
        }
      }),
    );
    setHealth(Object.fromEntries(entries) as Record<Eco, { ok: boolean; latency?: number }>);
  }, []);

  const fetchAll = useCallback(() => {
    checkHealth();
    (Object.keys(BACKENDS) as Eco[]).forEach((eco) => {
      fetchOne(eco, "/financial/status", setFinancial);
      fetchOne(eco, "/swarm/revenue", setRevenue, (raw) => {
        if (Array.isArray(raw)) return raw;
        if (raw?.revenue && Array.isArray(raw.revenue)) return raw.revenue;
        if (raw?.data && Array.isArray(raw.data)) return raw.data;
        if (raw && typeof raw === "object") {
          return Object.entries(raw).map(([vertical, val]: [string, any]) => ({
            vertical,
            revenue: Number(val?.revenue ?? val ?? 0),
          }));
        }
        return [];
      });
      fetchOne(eco, "/swarm/status", setStatus);
      fetchOne(eco, "/swarm/report", setReport, (raw) =>
        typeof raw === "string"
          ? raw
          : raw?.report || raw?.markdown || JSON.stringify(raw, null, 2),
      );
      fetchOne(eco, "/coaching/status", setCoaching);
    });
  }, [checkHealth, fetchOne]);

  useEffect(() => {
    fetchAll();
    const id = setInterval(fetchAll, 60_000);
    return () => clearInterval(id);
  }, [fetchAll]);

  const [today, setToday] = useState("");
  useEffect(() => {
    setToday(
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    );
  }, []);

  const runMonitor = async (eco: Eco) => {
    const tid = toast.loading(`Running ${BACKENDS[eco].name} monitor…`);
    try {
      const res = await fetch(`${BACKENDS[eco].url}/grants/monitor`, {
        method: "POST",
      });
      if (!res.ok) throw new Error();
      toast.success(`${BACKENDS[eco].name} monitor triggered.`, { id: tid });
    } catch {
      toast.error(`Failed to trigger ${BACKENDS[eco].name} monitor.`, { id: tid });
    }
  };

  const activateModule1 = async () => {
    setActionMsg("Activating Module 1 on Koola10…");
    try {
      await fetch(`${BACKENDS.koola.url}/coaching/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: 1 }),
      });
      setActionMsg("Module 1 activated.");
      fetchOne("koola", "/coaching/status", setCoaching);
    } catch {
      setActionMsg("Failed to activate Module 1.");
    }
    setTimeout(() => setActionMsg(null), 4000);
  };

  // Combined financial values
  const balanceK = Number(
    financial.koola.data?.balance ?? financial.koola.data?.current_balance ?? 0,
  );
  const balanceO = Number(
    financial.oracle.data?.balance ?? financial.oracle.data?.current_balance ?? 0,
  );
  const earnedK = Number(financial.koola.data?.earned ?? financial.koola.data?.total_earned ?? 0);
  const earnedO = Number(financial.oracle.data?.earned ?? financial.oracle.data?.total_earned ?? 0);
  const spentK = Number(financial.koola.data?.spent ?? financial.koola.data?.total_spent ?? 0);
  const spentO = Number(financial.oracle.data?.spent ?? financial.oracle.data?.total_spent ?? 0);

  return (
    <div
      className="min-h-screen w-full"
      style={{
        background:
          "linear-gradient(180deg, #1E1B4B 0%, #2D2A6E 25%, #6B6BB8 55%, #D9D5C7 80%, #FDFBF7 100%)",
      }}
    >
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-8 md:py-12 space-y-10">
        {/* HEADER */}
        <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
              Good morning, George.
            </h1>
            <p className="text-indigo-200 mt-1">{today}</p>
          </div>
          <div className="flex gap-3">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const status = health[eco];
              return (
                <div
                  key={eco}
                  className="flex items-center gap-2 bg-white/15 backdrop-blur-md border border-white/30 rounded-full px-3 py-1.5 text-white text-sm"
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      status === null
                        ? "bg-gray-300 animate-pulse"
                        : status.ok
                          ? "bg-emerald-400"
                          : "bg-red-500"
                    }`}
                  />
                  {BACKENDS[eco].name}
                </div>
              );
            })}
          </div>
        </header>

        {/* FINANCIAL SECTION */}
        <section>
          <SectionTitle icon={Activity}>
            <span className="text-white md:text-indigo-950">Financial Status</span>
          </SectionTitle>
          {financial.koola.error && financial.oracle.error ? (
            <ErrorBox
              msg="both backends"
              onRetry={() => {
                fetchOne("koola", "/financial/status", setFinancial);
                fetchOne("oracle", "/financial/status", setFinancial);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Glass>
                <div className="text-sm text-indigo-900/70">Combined Balance</div>
                {financial.koola.loading || financial.oracle.loading ? (
                  <Skeleton className="h-10 w-40 mt-2" />
                ) : (
                  <div className="mt-1 text-3xl font-bold text-amber-500">
                    {fmt(balanceK + balanceO)}
                  </div>
                )}
              </Glass>
              {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
                const s = financial[eco];
                const bal = eco === "koola" ? balanceK : balanceO;
                return (
                  <Glass key={eco}>
                    <div className="text-sm text-indigo-900/70">{BACKENDS[eco].name} Balance</div>
                    {s.loading ? (
                      <Skeleton className="h-10 w-40 mt-2" />
                    ) : s.error ? (
                      <div className="text-red-700 text-sm mt-2">Unavailable</div>
                    ) : (
                      <div className="mt-1 text-3xl font-bold text-indigo-950">{fmt(bal)}</div>
                    )}
                  </Glass>
                );
              })}
            </div>
          )}
        </section>

        {/* BACKEND PANEL */}
        <section>
          <SectionTitle>
            <span className="text-white md:text-indigo-950">Backend Infrastructure</span>
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const h = health[eco];
              return (
                <Glass key={eco} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-3 w-3 rounded-full ${
                        h === null
                          ? "bg-gray-300 animate-pulse"
                          : h.ok
                            ? "bg-emerald-400"
                            : "bg-red-500"
                      }`}
                    />
                    <div>
                      <div className="font-bold text-indigo-950">{BACKENDS[eco].name}</div>
                      <div className="text-xs text-indigo-900/60">{BACKENDS[eco].url}</div>
                    </div>
                  </div>
                  {h?.ok && h.latency !== undefined && (
                    <div className="text-right">
                      <div className="text-xs font-medium text-emerald-600">{h.latency}ms</div>
                      <div className="text-[10px] text-indigo-900/40 uppercase">Latency</div>
                    </div>
                  )}
                </Glass>
              );
            })}
          </div>
        </section>

        {/* REVENUE PULSE */}
        <section>
          <SectionTitle icon={Zap}>
            <span className="text-white md:text-indigo-950">Revenue Comparison</span>
          </SectionTitle>
          <div className="grid grid-cols-2 gap-4 mb-4 hidden md:grid">
            <div className="text-center font-bold text-indigo-200 uppercase tracking-widest text-xs">
              Koola10
            </div>
            <div className="text-center font-bold text-indigo-200 uppercase tracking-widest text-xs">
              Oracle
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = revenue[eco];
              const rawData = s.data || [];
              const items = Array.isArray(rawData)
                ? rawData
                : Object.entries(rawData).map(([vertical, val]: [string, any]) => ({
                    vertical,
                    revenue: Number(val?.revenue ?? val ?? 0),
                  }));
              const max = Math.max(1, ...items.map((i) => Number(i.revenue) || 0));
              const topRevenue = Math.max(...items.map((i) => Number(i.revenue) || 0));

              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between mb-3 border-b border-indigo-900/10 pb-2">
                    <h3 className="font-bold text-indigo-950">{BACKENDS[eco].name}</h3>
                    <Badge variant="secondary" className="bg-indigo-950/10 text-indigo-950">
                      {items.length} verticals
                    </Badge>
                  </div>
                  {s.loading ? (
                    <div className="space-y-3">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-8 w-full" />
                      ))}
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() =>
                        fetchOne(eco, "/swarm/revenue", setRevenue, (raw) =>
                          Array.isArray(raw) ? raw : raw?.revenue || raw?.data || raw || [],
                        )
                      }
                    />
                  ) : items.length === 0 ? (
                    <div className="text-sm text-indigo-900/60 py-4 text-center">
                      No revenue data.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {items.map((it, i) => {
                        const rev = Number(it.revenue) || 0;
                        const pct = (rev / max) * 100;
                        const isTop = rev > 0 && rev === topRevenue;
                        return (
                          <div key={it.vertical + i}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-indigo-950 font-medium">
                                {labelize(it.vertical)}
                              </span>
                              <span
                                className={`font-semibold ${
                                  isTop ? "text-amber-500" : "text-indigo-950"
                                }`}
                              >
                                {fmt(rev)}
                              </span>
                            </div>
                            <div className="h-2 bg-indigo-950/10 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isTop ? "bg-amber-500" : "bg-indigo-900"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Glass>
              );
            })}
          </div>
        </section>

        {/* AGENT STATUS GRID */}
        <section>
          <SectionTitle>
            <span className="text-indigo-950">Agent Status Comparison</span>
          </SectionTitle>
          <div className="grid grid-cols-2 gap-4 mb-4 hidden md:grid">
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Koola10
            </div>
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Oracle
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = status[eco];
              const verticals: string[] = s.data?.verticals || [];
              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between mb-4 border-b border-indigo-900/10 pb-2">
                    <h3 className="font-bold text-indigo-950">{BACKENDS[eco].name} Agents</h3>
                    <Badge variant="outline" className="text-indigo-900/60">
                      {verticals.length} Active
                    </Badge>
                  </div>
                  {s.loading ? (
                    <div className="grid grid-cols-2 gap-3">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-16 w-full rounded-xl" />
                      ))}
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() => fetchOne(eco, "/swarm/status", setStatus)}
                    />
                  ) : verticals.length === 0 ? (
                    <div className="text-sm text-indigo-900/60 py-6 text-center italic">
                      No active agents found.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {verticals.map((v) => (
                        <div
                          key={v}
                          className="bg-white/60 border border-white/80 shadow-sm rounded-xl p-3 flex flex-col justify-between"
                        >
                          <div className="font-bold text-indigo-950 text-sm leading-tight">
                            {labelize(v)}
                          </div>
                          <div className="flex items-center gap-1.5 mt-2 text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                            Active
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Glass>
              );
            })}
          </div>
        </section>

        {/* COACHING STATUS */}
        <section>
          <SectionTitle>
            <span className="text-indigo-950">Coaching Progress</span>
          </SectionTitle>
          <div className="grid grid-cols-2 gap-4 mb-4 hidden md:grid">
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Koola10
            </div>
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Oracle
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = coaching[eco];
              const modules: any[] =
                s.data?.modules ||
                (s.data
                  ? Array.from({ length: 7 }).map((_, i) => ({
                      id: i + 1,
                      activated:
                        s.data?.[`module_${i + 1}`] ??
                        s.data?.active_modules?.includes(i + 1) ??
                        false,
                    }))
                  : []);
              const activatedCount = modules.filter(
                (m) => m.activated || m.active || m.status === "active",
              ).length;
              const totalModules = 7;
              const pct = (activatedCount / totalModules) * 100;
              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between mb-4 border-b border-indigo-900/10 pb-2">
                    <h3 className="font-bold text-indigo-950">{BACKENDS[eco].name} Coaching</h3>
                    {!s.loading && !s.error && (
                      <span className="text-amber-500 font-bold">
                        {activatedCount}/{totalModules}
                      </span>
                    )}
                  </div>
                  {s.loading ? (
                    <div className="space-y-4">
                      <Skeleton className="h-3 w-full rounded-full" />
                      <div className="grid grid-cols-7 gap-2">
                        {Array.from({ length: 7 }).map((_, i) => (
                          <Skeleton key={i} className="h-8 w-full rounded-md" />
                        ))}
                      </div>
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() => fetchOne(eco, "/coaching/status", setCoaching)}
                    />
                  ) : (
                    <>
                      <div className="h-2.5 bg-indigo-950/10 rounded-full overflow-hidden mb-5">
                        <div
                          className="h-full bg-amber-500 rounded-full transition-all duration-700 ease-out"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-7 gap-2">
                        {Array.from({ length: 7 }).map((_, i) => {
                          const m = modules[i];
                          const on = m && (m.activated || m.active || m.status === "active");
                          return (
                            <div
                              key={i}
                              className={`h-9 rounded-lg flex items-center justify-center text-xs font-bold transition-all shadow-sm ${
                                on
                                  ? "bg-amber-500 text-white shadow-[0_2px_10px_rgba(245,158,11,0.3)]"
                                  : "bg-white/50 border border-white/60 text-indigo-900/40"
                              }`}
                            >
                              {i + 1}
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </Glass>
              );
            })}
          </div>
        </section>

        {/* ERROR LOG */}
        <section>
          <SectionTitle>
            <span className="text-indigo-950">Error Log</span>
          </SectionTitle>
          <div className="grid grid-cols-2 gap-4 mb-4 hidden md:grid">
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Koola10
            </div>
            <div className="text-center font-bold text-indigo-900/40 uppercase tracking-widest text-xs">
              Oracle
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = report[eco];
              const reportText = s.data || "";
              const errorMatches = reportText.match(/error|fail|exception|critical|issue/gi);
              const hasErrors = errorMatches && errorMatches.length > 0;

              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between mb-3 border-b border-indigo-900/10 pb-2">
                    <h3 className="font-bold text-indigo-950">{BACKENDS[eco].name} Errors</h3>
                  </div>
                  {s.loading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() =>
                        fetchOne(eco, "/swarm/report", setReport, (raw) =>
                          typeof raw === "string"
                            ? raw
                            : raw?.report || raw?.markdown || JSON.stringify(raw, null, 2),
                        )
                      }
                    />
                  ) : !hasErrors ? (
                    <div className="flex items-center gap-2 text-emerald-600 font-medium py-2">
                      <CheckCircle2 className="h-5 w-5" /> No issues detected
                    </div>
                  ) : (
                    <div className="text-sm text-red-600 space-y-1 py-1">
                      {reportText
                        .split("\n")
                        .filter((line) => /error|fail|exception|critical|issue/gi.test(line))
                        .map((err, i) => (
                          <div key={i} className="flex gap-2">
                            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                            <span>{err}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </Glass>
              );
            })}
          </div>
        </section>

        {/* QUICK ACTIONS */}
        <section>
          <SectionTitle>
            <span className="text-indigo-950">Quick Actions</span>
          </SectionTitle>
          <Glass>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => runMonitor("koola")}
                className="bg-indigo-950 hover:bg-indigo-900 text-white"
              >
                <Zap className="h-4 w-4 mr-1.5" /> Run Koola10 Monitor
              </Button>
              <Button
                onClick={() => runMonitor("oracle")}
                className="bg-indigo-900 hover:bg-indigo-800 text-white"
              >
                <Zap className="h-4 w-4 mr-1.5" /> Run Oracle Monitor
              </Button>
              <Button
                onClick={() => {
                  fetchAll();
                  toast.success("Refreshing all data...");
                }}
                variant="outline"
                className="border-indigo-950/20 text-indigo-950 hover:bg-white/60"
              >
                <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh All
              </Button>
            </div>
          </Glass>
        </section>

        <footer className="text-center text-xs text-indigo-900/60 pt-4 pb-2">
          Powered by Koola10 + Oracle
        </footer>
      </div>

      <NovaChat />
    </div>
  );
}
