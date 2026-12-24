"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, SendHorizontal } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import type { AssistantInput, AssistantReply } from "@/lib/assistant/types";

type Line = { from: "me" | "assistant"; reply: AssistantReply };

// Set once the assistant's own WhatsApp number is live; until then the chat works only in the app.
const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_ASSISTANT_NUMBER || "").replace(/\D/g, "");

export default function AssistantPage() {
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const ask = async (input: AssistantInput, shown?: string) => {
    if (shown) setLines((l) => [...l, { from: "me", reply: { text: shown } }]);
    setBusy(true);
    try {
      const res = await apiFetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await res.json();
      setLines((l) => [...l, { from: "assistant", reply: res.ok ? body : { text: body.message || "Something went wrong. Please try again." } }]);
    } catch {
      setLines((l) => [...l, { from: "assistant", reply: { text: "You seem to be offline. Check your connection before trying again." } }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void ask({ text: "hi" });
  }, []);

  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would try to call as a cleanup.
    void endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [lines, busy]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setText("");
    void ask({ text: value }, value);
  };

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Assistant"
        description="Ask about rent, tenants and vacant units, or get things done."
        actions={WHATSAPP_NUMBER && (
          <Button asChild variant="secondary" size="sm">
            <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=Hi`} target="_blank" rel="noopener noreferrer"><MessageCircle /> Open in WhatsApp</a>
          </Button>
        )}
      />

      <div className="space-y-3 pb-24" aria-live="polite">
        {lines.map((line, i) => (
          <Bubble key={i} line={line} live={i === lines.length - 1 && !busy} onPick={(id, title) => void ask({ replyId: id }, title)} />
        ))}
        {busy && <p className="w-fit animate-pulse rounded-2xl rounded-bl-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">Checking…</p>}
        <div ref={endRef} className="scroll-mb-44" />
      </div>

      <form onSubmit={submit} className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 px-4 lg:bottom-6">
        <div className="mx-auto flex max-w-3xl gap-2 rounded-2xl border border-border bg-card p-2 shadow-raised">
          <Input aria-label="Message" placeholder="Who hasn't paid?" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" maxLength={1000} className="border-0 shadow-none" />
          <Button type="submit" size="icon" className="size-11" aria-label="Send" disabled={busy || !text.trim()}><SendHorizontal /></Button>
        </div>
      </form>
    </PageContainer>
  );
}

/** Only the newest message keeps its buttons, so an old one can't be tapped by mistake. */
function Bubble({ line, live, onPick }: { line: Line; live: boolean; onPick: (id: string, title: string) => void }) {
  const mine = line.from === "me";
  const { text, buttons, list } = line.reply;
  const options = [...(buttons || []), ...(list?.rows || [])] as { id: string; title: string; description?: string }[];
  return (
    <div className={cn("flex flex-col gap-2", mine ? "items-end" : "items-start")}>
      <div className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-[15px] leading-relaxed", mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card shadow-card")}>
        {formatText(text)}
      </div>
      {live && options.length > 0 && (
        <div className="flex max-w-full flex-wrap gap-2">
          {options.map((o) => (
            <button key={o.id} onClick={() => onPick(o.id, o.title)} className="min-h-11 rounded-xl border border-primary/30 bg-card px-4 py-2 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary-soft">
              {o.title}
              {list && o.description && !o.id.startsWith("o:") && <span className="block text-xs font-normal text-muted-foreground">{o.description}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** *bold* as on WhatsApp. Everything else stays plain text. */
function formatText(text: string) {
  return text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
    /^\*[^*\n]+\*$/.test(part) ? <strong key={i}>{part.slice(1, -1)}</strong> : part
  );
}
