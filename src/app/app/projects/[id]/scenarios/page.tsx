import ScenariosPanel from "@/components/app/ScenariosPanel";

export const dynamic = "force-dynamic";

export default function ScenariosPage({ params }: { params: { id: string } }) {
  return (
    <div className="px-8 py-6">
      <h1 className="text-lg font-semibold text-slate-900">Scenarios</h1>
      <p className="mb-5 mt-1 text-sm text-slate-600">
        What-if changes, evaluated against the live schedule and never applied
        to it.
      </p>
      <ScenariosPanel projectId={params.id} />
    </div>
  );
}
