import ProcurementPanel from "@/components/app/ProcurementPanel";

export const dynamic = "force-dynamic";

export default function ProcurementPage({
  params,
}: {
  params: { id: string };
}) {
  return (
    <div className="px-8 py-6">
      <h1 className="text-lg font-semibold text-slate-900">Procurement</h1>
      <p className="mb-5 mt-1 text-sm text-slate-600">
        Long-lead packages, and how late each one can be ordered before it
        moves the finish date.
      </p>
      <ProcurementPanel projectId={params.id} />
    </div>
  );
}
