import { AppShell } from "@/components/AppShell";
import { CoachChat } from "@/components/CoachChat";
import { getDb } from "@/lib/db";
import { buildCoachContext, generateProactiveInsights } from "@/lib/coach";
import { listCoachMessages } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function CoachPage() {
  const db = getDb();
  const ctx = buildCoachContext(db);
  const insights = generateProactiveInsights(ctx);
  const messages = listCoachMessages();

  return (
    <AppShell>
      <CoachChat
        initialMessages={messages}
        initialInsights={insights}
        readiness={ctx.readiness}
        geminiConfigured={Boolean(process.env.GEMINI_API_KEY?.trim())}
      />
    </AppShell>
  );
}
