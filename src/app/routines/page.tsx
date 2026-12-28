import { AppShell } from "@/components/AppShell";
import { RoutinesManager } from "@/components/RoutinesManager";
import { listFoldersAndRoutines } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default function RoutinesPage() {
  const { folders, routines } = listFoldersAndRoutines();
  return (
    <AppShell>
      <RoutinesManager initialFolders={folders} initialRoutines={routines} />
    </AppShell>
  );
}
