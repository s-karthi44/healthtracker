import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ExerciseDetailView } from "@/components/ExerciseDetailView";
import { getExerciseDetail, getSettings } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const detail = getExerciseDetail(id);
  if (!detail) notFound();

  const settings = getSettings();

  return (
    <AppShell>
      <ExerciseDetailView
        exercise={detail.exercise}
        stats={detail.stats}
        weightUnit={settings.weight_unit}
        distanceUnit={settings.distance_unit}
      />
    </AppShell>
  );
}
