import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  Brain,
  Rocket,
  Download,
  Shield,
  Zap,
  TrendingUp,
  UserCheck,
  Activity,
} from "lucide-react";

const BACKENDS = {
  koola: { name: "Koola10", url: "https://koola10.fly.dev" },
  oracle: { name: "Oracle", url: "https://chatgpt-oracle.fly.dev" },
} as const;

type Eco = keyof typeof BACKENDS;

const MODULES = [
  { id: "1", name: "Think Like a Billionaire", icon: Brain },
  { id: "2", name: "Unlock Superhuman Learning", icon: Rocket },
  { id: "3", name: "Download Expert-Level Knowledge", icon: Download },
  { id: "4", name: "Upgrade Mental Software", icon: Shield },
  { id: "5", name: "Design a God-Tier Life", icon: Zap },
  { id: "6", name: "Compress Decades into Days", icon: TrendingUp },
  { id: "7", name: "Be Your Dream Version", icon: UserCheck },
];

async function getJSON(url: string) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(id);
    if (!res.ok) throw new Error(`${res.status}`);
    return res.json();
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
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

export function CoachingSection() {
  const [data, setData] = useState<Record<Eco, Record<string, number> | null>>({
    koola: null,
    oracle: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [kStatus, oStatus] = await Promise.all([
        getJSON(`${BACKENDS.koola.url}/coaching/status`),
        getJSON(`${BACKENDS.oracle.url}/coaching/status`),
      ]);
      setData({ koola: kStatus, oracle: oStatus });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to fetch coaching status";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(Object.keys(BACKENDS) as Eco[]).map((eco) => (
          <Glass key={eco}>
            <div className="flex items-center justify-between mb-4 border-b border-indigo-900/10 pb-2">
              <h3 className="font-bold text-indigo-950 flex items-center gap-2">
                <Activity className="h-4 w-4 text-amber-500" />
                {BACKENDS[eco].name} Coaching
              </h3>
              <Badge
                variant="secondary"
                className="bg-amber-500/10 text-amber-600 border-amber-500/20"
              >
                Live
              </Badge>
            </div>

            {loading ? (
              <div className="space-y-4">
                {MODULES.map((m) => (
                  <div key={m.id} className="space-y-1">
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-2 w-full" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="text-sm text-red-500 py-4">{error}</div>
            ) : (
              <div className="space-y-4">
                {MODULES.map((m) => {
                  const progress =
                    data[eco]?.[`module_${m.id}`] ?? data[eco]?.progress?.[m.id] ?? 0;
                  return (
                    <div key={m.id} className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-bold text-indigo-950/70">
                        <span className="flex items-center gap-1.5 uppercase tracking-wider">
                          <m.icon className="h-3 w-3 text-amber-500" />
                          {m.name}
                        </span>
                        <span className="text-amber-600">{progress}%</span>
                      </div>
                      <Progress
                        value={progress}
                        className="h-1.5 bg-indigo-950/5"
                        indicatorClassName="bg-amber-500"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Glass>
        ))}
      </div>

      <CoachingActivate onRefresh={fetchData} />
    </div>
  );
}

function CoachingActivate({ onRefresh }: { onRefresh: () => void }) {
  const [selectedModule, setSelectedModule] = useState<string>("1");
  const [loading, setLoading] = useState<Eco | null>(null);

  const activate = async (eco: Eco) => {
    setLoading(eco);
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(`${BACKENDS[eco].url}/coaching/activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: selectedModule }),
        signal: controller.signal,
      });
      clearTimeout(id);
      if (!res.ok) throw new Error(`${res.status}`);
      toast.success(`Module ${selectedModule} activated on ${BACKENDS[eco].name}!`);
      onRefresh();
    } catch (e) {
      clearTimeout(id);
      const isAbort = e instanceof Error && e.name === "AbortError";
      toast.error(
        isAbort ? "Request timed out." : `Failed to activate module on ${BACKENDS[eco].name}`,
      );
    } finally {
      setLoading(null);
    }
  };

  return (
    <Glass className="flex flex-col sm:flex-row items-center gap-4">
      <div className="flex-1 w-full">
        <label className="text-[10px] font-bold uppercase tracking-widest text-indigo-950/50 mb-1.5 block">
          Select Strategic Module
        </label>
        <Select value={selectedModule} onValueChange={setSelectedModule}>
          <SelectTrigger className="bg-white/50 border-white/60 focus:ring-amber-500">
            <SelectValue placeholder="Select a module" />
          </SelectTrigger>
          <SelectContent>
            {MODULES.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.id}. {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2 w-full sm:w-auto">
        {(Object.keys(BACKENDS) as Eco[]).map((eco) => (
          <Button
            key={eco}
            onClick={() => activate(eco)}
            disabled={loading !== null}
            className={`flex-1 sm:flex-none ${eco === "koola" ? "bg-indigo-950 hover:bg-indigo-900" : "bg-indigo-900 hover:bg-indigo-800"} text-white shadow-md`}
          >
            {loading === eco ? (
              <span className="animate-pulse">Activating...</span>
            ) : (
              `Activate on ${BACKENDS[eco].name}`
            )}
          </Button>
        ))}
      </div>
    </Glass>
  );
}
