import BaselinesPanel from "@/components/app/BaselinesPanel";

export const dynamic = "force-dynamic";

export default function BaselinesPage({ params }: { params: { id: string } }) {
  return (
    <div className="px-8 py-6">
      <h1 className="text-lg font-semibold text-slate-900">Baselines</h1>
      <p className="mb-5 mt-1 text-sm text-slate-600">
        Frozen snapshots of the programme. Everything the schedule is measured
        against is measured against one of these.
      </p>
      <BaselinesPanel projectId={params.id} />
    </div>
  );
}
