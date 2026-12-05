import { Suspense } from "react";
import { connection } from "next/server";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { APP_NAME } from "@/lib/config";
import { checkSupabase } from "@/lib/supabase/health";

// Phase 0 "hello world": proves the app builds, deploys, and can reach the database.
// This page is replaced by the real dashboard in later phases.
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">{APP_NAME}</CardTitle>
          <CardDescription>
            Phase 0: setup check. If you can read this on your phone, hosting works.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <Row label="Website">
            <Badge>Online</Badge>
          </Row>
          <Row label="Database">
            <Suspense fallback={<Badge variant="secondary">Checking…</Badge>}>
              <DatabaseStatus />
            </Suspense>
          </Row>
        </CardContent>
      </Card>
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

async function DatabaseStatus() {
  await connection(); // check live on every visit, never at build time
  const result = await checkSupabase();
  return (
    <span className="flex flex-col items-end gap-1 text-right">
      <Badge variant={result.ok ? "default" : "destructive"}>
        {result.ok ? "Connected" : "Not connected"}
      </Badge>
      {!result.ok && <span className="text-xs text-muted-foreground">{result.message}</span>}
    </span>
  );
}
