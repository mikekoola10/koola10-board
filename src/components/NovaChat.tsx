import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Loader2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Msg = { role: "user" | "nova"; content: string };

const TTS_URL = "https://koola10-tts.fly.dev/tts";

export function NovaChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "nova", content: "Hi George — I'm Nova. Ask me anything about your ecosystems." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open]);

  const playTTS = async (text: string) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(TTS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: "nova" }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) throw new Error("TTS failed");

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      await audio.play();
    } catch (e: unknown) {
      clearTimeout(timeoutId);
      console.error("TTS error:", e);
      if (e instanceof Error && e.name === "AbortError") {
        toast.error("TTS request timed out");
      }
    }
  };

  const send = async () => {
    const prompt = input.trim();
    if (!prompt || loading) return;
    setMessages((m) => [...m, { role: "user", content: prompt }]);
    setInput("");
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch("/api/nova-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const data = await res.json().catch(() => ({}));
      const reply =
        data.response || data.reply || data.message || data.text || JSON.stringify(data);

      const replyText = String(reply);
      setMessages((m) => [...m, { role: "nova", content: replyText }]);

      // Automatically play TTS
      playTTS(replyText);
    } catch (e: unknown) {
      clearTimeout(timeoutId);
      if (e instanceof Error && e.name === "AbortError") {
        toast.error("Nova chat request timed out");
      }
      setMessages((m) => [
        ...m,
        { role: "nova", content: "Sorry — I couldn't reach Koola10 just now." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-amber-500 text-white shadow-2xl flex items-center justify-center hover:scale-105 transition"
        aria-label="Open Nova chat"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[92vw] max-w-sm h-[70vh] max-h-[560px] rounded-2xl bg-white/80 backdrop-blur-xl border border-white/60 shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/40 bg-indigo-950/90 text-white">
            <div className="font-semibold">Nova</div>
            <div className="text-xs text-indigo-200">Koola10 AI assistant</div>
          </div>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`group relative max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user"
                    ? "ml-auto bg-indigo-950 text-white"
                    : "bg-white/70 text-indigo-950 border border-white/60"
                }`}
              >
                {m.content}
                {m.role === "nova" && (
                  <button
                    onClick={() => playTTS(m.content)}
                    className="absolute -right-8 top-1/2 -translate-y-1/2 p-1 text-indigo-950/50 hover:text-indigo-950 opacity-0 group-hover:opacity-100 transition"
                    title="Play message"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
            {loading && (
              <div className="bg-white/70 border border-white/60 rounded-2xl px-3 py-2 text-sm text-indigo-950 inline-flex items-center gap-2">
                <Loader2 className="h-3 w-3 animate-spin" /> Thinking…
              </div>
            )}
          </div>
          <div className="p-3 border-t border-white/40 flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ask Nova…"
              className="flex-1 rounded-full px-4 py-2 text-sm bg-white/70 border border-white/60 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <Button
              onClick={send}
              disabled={loading || !input.trim()}
              size="icon"
              className="rounded-full bg-amber-500 hover:bg-amber-600 text-white"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
