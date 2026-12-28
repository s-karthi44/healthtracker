import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { WorkoutDetailView } from "@/components/WorkoutDetailView";
import { getSettings, getWorkoutById } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const workout = getWorkoutById(id);
  if (!workout) notFound();

  const settings = getSettings();

  return (
    <AppShell>
      <WorkoutDetailView
        workout={workout}
        weightUnit={settings.weight_unit}
        distanceUnit={settings.distance_unit}
      />
    </AppShell>
  );
}
