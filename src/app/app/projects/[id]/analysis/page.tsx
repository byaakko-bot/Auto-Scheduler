import AnalysisPanels from "@/components/app/AnalysisPanels";

export const dynamic = "force-dynamic";

export default function AnalysisPage({ params }: { params: { id: string } }) {
  return (
    <div className="px-8 py-6">
      <h1 className="text-lg font-semibold text-slate-900">Analysis</h1>
      <p className="mb-5 mt-1 text-sm text-slate-600">
        What the schedule is worth, where it is going, and what could be done
        about it.
      </p>
      <AnalysisPanels projectId={params.id} />
    </div>
  );
}
