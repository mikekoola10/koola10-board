import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Activity, Zap, AlertCircle, CheckCircle2 } from "lucide-react";
import { NovaChat } from "@/components/NovaChat";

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
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    clearTimeout(timeoutId);
    if (!res.ok) throw new Error(`${res.status}`);
    return res.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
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
  const [health, setHealth] = useState<Record<Eco, boolean | null>>({ koola: null, oracle: null });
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
    } catch (e: unknown) {
      const error = e as Error & { name?: string };
      setter((s) => ({
        ...s,
        [eco]: {
          data: null,
          loading: false,
          error: error.name === "AbortError" ? "timeout" : error.message || "error",
        },
      }));
    }
  }, []);

  const checkHealth = useCallback(async () => {
    const entries = await Promise.all(
      (Object.keys(BACKENDS) as Eco[]).map(async (eco) => {
        try {
          const d = await getJSON(`${BACKENDS[eco].url}/health`);
          return [eco, d?.status === "ok"] as const;
        } catch {
          return [eco, false] as const;
        }
      }),
    );
    setHealth(Object.fromEntries(entries) as Record<Eco, boolean>);
  }, []);

  const fetchAll = useCallback(() => {
    checkHealth();
    (Object.keys(BACKENDS) as Eco[]).forEach((eco) => {
      fetchOne(eco, "/financial/status", setFinancial);
      fetchOne(eco, "/swarm/revenue", setRevenue, (raw: any) =>
        Array.isArray(raw) ? raw : raw?.revenue || raw?.data || [],
      );
      fetchOne(eco, "/swarm/status", setStatus);
      fetchOne(eco, "/swarm/report", setReport, (raw: any) =>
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
    setActionMsg(`Running ${BACKENDS[eco].name} monitor…`);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(`${BACKENDS[eco].url}/grants/monitor`, {
        method: "POST",
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      setActionMsg(`${BACKENDS[eco].name} monitor triggered.`);
    } catch (e: unknown) {
      clearTimeout(timeoutId);
      const error = e as Error & { name?: string };
      setActionMsg(
        error.name === "AbortError"
          ? "Monitor request timed out."
          : `Failed to trigger ${BACKENDS[eco].name} monitor.`,
      );
    }
    setTimeout(() => setActionMsg(null), 4000);
  };

  const activateModule1 = async () => {
    setActionMsg("Activating Module 1 on Koola10…");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(`${BACKENDS.koola.url}/coaching/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: 1 }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      setActionMsg("Module 1 activated.");
      fetchOne("koola", "/coaching/status", setCoaching);
    } catch (e: unknown) {
      clearTimeout(timeoutId);
      const error = e as Error & { name?: string };
      setActionMsg(
        error.name === "AbortError" ? "Activation timed out." : "Failed to activate Module 1.",
      );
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
              const ok = health[eco];
              return (
                <div
                  key={eco}
                  className="flex items-center gap-2 bg-white/15 backdrop-blur-md border border-white/30 rounded-full px-3 py-1.5 text-white text-sm"
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      ok === null
                        ? "bg-gray-300 animate-pulse"
                        : ok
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

        {/* COMBINED REVENUE */}
        <section>
          <SectionTitle icon={Activity}>
            <span className="text-white md:text-indigo-950">Combined Revenue</span>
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
            <>
              <Glass>
                <div className="text-sm text-indigo-900/70">
                  Combined Balance (Koola10 + Oracle)
                </div>
                {financial.koola.loading || financial.oracle.loading ? (
                  <Skeleton className="h-10 w-40 mt-2" />
                ) : (
                  <div className="mt-1 text-4xl font-bold text-amber-500">
                    {fmt(balanceK + balanceO)}
                  </div>
                )}
              </Glass>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
                  const s = financial[eco];
                  const bal = eco === "koola" ? balanceK : balanceO;
                  return (
                    <Glass key={eco}>
                      <div className="text-xs uppercase tracking-wider text-indigo-900/60">
                        {BACKENDS[eco].name} Balance
                      </div>
                      {s.loading ? (
                        <Skeleton className="h-7 w-24 mt-2" />
                      ) : s.error ? (
                        <div className="text-red-700 text-sm mt-2">Unavailable</div>
                      ) : (
                        <div className="mt-1 text-2xl font-semibold text-indigo-950">
                          {fmt(bal)}
                        </div>
                      )}
                    </Glass>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* REVENUE PULSE */}
        <section>
          <SectionTitle icon={Zap}>
            <span className="text-white md:text-indigo-950">Revenue Pulse</span>
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = revenue[eco];
              const items = (s.data || []) as Array<{ vertical: string; revenue: number }>;
              const max = Math.max(1, ...items.map((i) => Number(i.revenue) || 0));
              const topIdx = items.reduce(
                (best, cur, i) => (Number(cur.revenue) > Number(items[best].revenue) ? i : best),
                0,
              );
              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-indigo-950">{BACKENDS[eco].name}</h3>
                    <Badge variant="secondary" className="bg-indigo-950/10 text-indigo-950">
                      {items.length} verticals
                    </Badge>
                  </div>
                  {s.loading ? (
                    <div className="space-y-2">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-6 w-full" />
                      ))}
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() =>
                        fetchOne(eco, "/swarm/revenue", setRevenue, (raw: any) =>
                          Array.isArray(raw) ? raw : raw?.revenue || raw?.data || [],
                        )
                      }
                    />
                  ) : items.length === 0 ? (
                    <div className="text-sm text-indigo-900/60">No revenue data.</div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((it, i) => {
                        const rev = Number(it.revenue) || 0;
                        const pct = (rev / max) * 100;
                        const top = i === topIdx;
                        return (
                          <div key={it.vertical + i}>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-indigo-950 font-medium">
                                {labelize(it.vertical)}
                              </span>
                              <span
                                className={`font-semibold ${
                                  top ? "text-amber-500" : "text-indigo-950"
                                }`}
                              >
                                {fmt(rev)}
                              </span>
                            </div>
                            <div className="h-2 bg-indigo-950/10 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  top ? "bg-amber-500" : "bg-indigo-900"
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
            <span className="text-indigo-950">Agent Status</span>
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = status[eco];
              const verticals: string[] = s.data?.verticals || [];
              const agentCount =
                s.data?.agent_count || s.data?.agents_per_vertical || s.data?.agents || 1;
              return (
                <Glass key={eco}>
                  <h3 className="font-semibold text-indigo-950 mb-3">{BACKENDS[eco].name}</h3>
                  {s.loading ? (
                    <div className="grid grid-cols-2 gap-2">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-14 w-full" />
                      ))}
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() => fetchOne(eco, "/swarm/status", setStatus)}
                    />
                  ) : verticals.length === 0 ? (
                    <div className="text-sm text-indigo-900/60">No agents reported.</div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {verticals.map((v) => (
                        <div
                          key={v}
                          className="bg-white/50 border border-white/60 rounded-xl p-2.5 text-xs"
                        >
                          <div className="font-medium text-indigo-950 truncate">{labelize(v)}</div>
                          <div className="text-[11px] text-indigo-900/60">
                            {typeof agentCount === "number" ? `${agentCount} agents` : "agents"}
                          </div>
                          <div className="flex items-center gap-1 mt-1 text-[11px] text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> active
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

        {/* DAILY REPORTS */}
        <section>
          <SectionTitle>
            <span className="text-indigo-950">Daily Reports</span>
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(Object.keys(BACKENDS) as Eco[]).map((eco) => {
              const s = report[eco];
              return (
                <Glass key={eco}>
                  <h3 className="font-semibold text-indigo-950 mb-3">{BACKENDS[eco].name}</h3>
                  {s.loading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ) : s.error ? (
                    <ErrorBox
                      msg={s.error}
                      onRetry={() =>
                        fetchOne(eco, "/swarm/report", setReport, (raw: any) =>
                          typeof raw === "string"
                            ? raw
                            : raw?.report || raw?.markdown || JSON.stringify(raw, null, 2),
                        )
                      }
                    />
                  ) : !s.data ? (
                    <div className="text-sm text-indigo-900/60">No report.</div>
                  ) : (
                    <div className="prose prose-sm max-w-none text-indigo-950 prose-headings:text-indigo-950 prose-strong:text-indigo-950 prose-a:text-amber-600">
                      <ReactMarkdown>{s.data}</ReactMarkdown>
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
            <span className="text-indigo-950">Coaching Status</span>
          </SectionTitle>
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
              const activated = modules.filter(
                (m) => m.activated || m.active || m.status === "active",
              ).length;
              const pct = modules.length ? (activated / modules.length) * 100 : 0;
              return (
                <Glass key={eco}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-indigo-950">{BACKENDS[eco].name}</h3>
                    {!s.loading && !s.error && (
                      <span className="text-amber-500 font-semibold">
                        {activated}/{modules.length || 7}
                      </span>
                    )}
                  </div>
                  {s.loading ? (
                    <Skeleton className="h-3 w-full mt-4" />
                  ) : s.error ? (
                    <div className="mt-3">
                      <ErrorBox
                        msg={s.error}
                        onRetry={() => fetchOne(eco, "/coaching/status", setCoaching)}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="h-2 bg-indigo-950/10 rounded-full overflow-hidden mt-3">
                        <div
                          className="h-full bg-amber-500 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-3 grid grid-cols-7 gap-1.5">
                        {Array.from({ length: 7 }).map((_, i) => {
                          const m = modules[i];
                          const on = m && (m.activated || m.active || m.status === "active");
                          return (
                            <div
                              key={i}
                              title={`Module ${i + 1}`}
                              className={`h-8 rounded-md flex items-center justify-center text-[10px] font-semibold ${
                                on
                                  ? "bg-amber-500 text-white"
                                  : "bg-white/60 border border-white/70 text-indigo-900/60"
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
                <CheckCircle2 className="h-4 w-4 mr-1.5" /> Run Koola10 Monitor
              </Button>
              <Button
                onClick={() => runMonitor("oracle")}
                className="bg-indigo-900 hover:bg-indigo-800 text-white"
              >
                <CheckCircle2 className="h-4 w-4 mr-1.5" /> Run Oracle Monitor
              </Button>
              <Button
                onClick={fetchAll}
                variant="outline"
                className="border-indigo-950/20 text-indigo-950 hover:bg-white/60"
              >
                <RefreshCw className="h-4 w-4 mr-1.5" /> Refresh All
              </Button>
              <Button
                onClick={activateModule1}
                className="bg-amber-500 hover:bg-amber-600 text-white"
              >
                Activate Module 1
              </Button>
            </div>
            {actionMsg && <div className="mt-3 text-sm text-indigo-900/80">{actionMsg}</div>}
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
