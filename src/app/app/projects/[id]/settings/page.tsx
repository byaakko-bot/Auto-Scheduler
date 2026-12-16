import { notFound } from "next/navigation";
import CrewOptions from "@/components/app/CrewOptions";
import HolidaysEditor from "@/components/app/HolidaysEditor";
import { db } from "@/lib/prisma";
import { ProjectSettingsForm } from "@/components/app/ProjectSettingsForm";

export const dynamic = "force-dynamic";

export default async function ProjectSettingsPage({
  params,
}: {
  params: { id: string };
}) {
  const [project, taskCount] = await Promise.all([
    db.project.findUnique({ where: { id: params.id } }),
    db.task.count({ where: { projectId: params.id } }),
  ]);

  if (!project) notFound();

  return (
    <div className="px-8 py-6">
      <ProjectSettingsForm
        projectId={project.id}
        taskCount={taskCount}
        initial={{
          name: project.name,
          clientName: project.clientName ?? "",
          country: project.country,
          city: project.city,
          buildingType: project.buildingType,
          constructionMethod: project.constructionMethod,
          totalAreaSqm: project.totalAreaSqm,
          numberOfFloors: project.numberOfFloors,
          numberOfUnits: project.numberOfUnits ?? 0,
          numberOfBasements: project.numberOfBasements,
          numberOfBuildings: project.numberOfBuildings,
          // null is a real value here - "nobody has said", so the engine
          // decides. Collapsing it to false would silently record a choice
          // the planner never made.
          perLocation: project.perLocation,
          // Nullable on purpose: null is "nobody has said", and the fit search
          // is then free to take winter measures if that is what holds the date.
          winterMeasures: project.winterMeasures,
          moduleCount: project.moduleCount ?? 0,
          crewSize: project.crewSize,
          crewsPerTrade: project.crewsPerTrade,
          permitWeeks: project.permitWeeks ?? 0,
          productivityOverrides:
            (project.productivityOverrides as Record<string, number> | null) ?? {},
          startDate: project.startDate.toISOString().slice(0, 10),
          targetEndDate: project.targetEndDate
            ? project.targetEndDate.toISOString().slice(0, 10)
            : "",
          workingDaysPerWeek: project.workingDaysPerWeek,
          workingHoursPerDay: project.workingHoursPerDay,
          currency: project.currency,
          designComplete: project.designComplete,
          permitsObtained: project.permitsObtained,
          procurementPlaced: project.procurementPlaced,
        }}
      />

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900">
          Crews and the finish date
        </h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">
          What each extra crew per trade is worth on this project.
        </p>
        <CrewOptions projectId={project.id} />
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900">
          Public holidays
        </h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">
          Non-working days for this project&apos;s calendar.
        </p>
        <HolidaysEditor projectId={project.id} />
      </section>
    </div>
  );
}
