import { db } from "@/lib/prisma";
import { defaultPerLocationFor } from "@/engine/locations";
import { fail, getOrCreateDefaultCompany, handleError, ok } from "@/lib/api";
import { createProjectSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const projects = await db.project.findMany({
      orderBy: { createdAt: "desc" },
      include: { company: true, _count: { select: { tasks: true } } },
    });
    return ok(projects);
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const input = createProjectSchema.parse(body);

    const company = await getOrCreateDefaultCompany();

    const existingCode = await db.project.findUnique({
      where: { code: input.code },
    });
    if (existingCode) {
      return fail(`Project code "${input.code}" already exists`, 409);
    }

    const startDate = new Date(input.startDate);
    // No invented deadline. A blank "(optional)" target became start + 365
    // calendar days, and the fit search now escalates crews, winter measures
    // and a seven-day week to hold whatever date it is given - so a date nobody
    // chose produced a recovery plan nobody asked for and a verdict about it.
    // Absent means absent: no target, no verdict.
    const targetEndDate = input.targetEndDate
      ? new Date(input.targetEndDate)
      : null;

    const project = await db.project.create({
      data: {
        name: input.name,
        code: input.code,
        clientName: input.clientName ?? null,
        description: input.description ?? null,
        companyId: company.id,
        country: input.country,
        city: input.city,
        address: input.address ?? null,
        buildingType: input.buildingType,
        constructionMethod: input.constructionMethod,
        totalAreaSqm: input.totalAreaSqm,
        numberOfFloors: input.numberOfFloors,
        numberOfUnits: input.numberOfUnits ?? null,
        numberOfBasements: input.numberOfBasements ?? 0,
        numberOfBuildings: input.numberOfBuildings ?? 1,
        // Floor-by-floor by default for a stack of three storeys or more.
        // Scheduling a stack as building-wide activities makes every trade
        // wait for the whole building to top out, which measured 1.70-2.12x
        // the Kazakh duration norm against 1.11-1.43x floor by floor.
        // An explicit choice from the planner always wins.
        // Accepted by createProjectSchema and then silently dropped, so a
        // planner who set it in the wizard got a project that had not.
        winterMeasures: input.winterMeasures ?? null,
        perLocation:
          input.perLocation ??
          defaultPerLocationFor({
            buildingType: input.buildingType,
            numberOfFloors: input.numberOfFloors,
            numberOfBuildings: input.numberOfBuildings ?? 1,
          }),
        moduleCount: input.moduleCount ?? null,
        startDate,
        targetEndDate,
        workingDaysPerWeek: input.workingDaysPerWeek,
        workingHoursPerDay: input.workingHoursPerDay,
        currency: input.currency,
        status: "PLANNING",
        // Resourcing, on the project itself. These were accepted by the
        // validator and then dropped, which is why a regenerated schedule
        // reverted to one crew on library defaults.
        crewSize: input.crewSize,
        crewsPerTrade: input.crewsPerTrade,
        permitWeeks: input.permitWeeks ?? null,
        productivityOverrides: input.productivityOverrides ?? undefined,
      },
    });

    await db.resource.create({
      data: {
        projectId: project.id,
        name: "Default crew",
        type: "LABOUR",
        unit: "day",
        unitCost: 0,
        currency: input.currency,
      },
    });

    // No echo of the generation inputs: the project row carries crewSize,
    // crewsPerTrade, permitWeeks and productivityOverrides now, and a second
    // copy in the response was one more place for them to disagree.
    return ok(project, 201);
  } catch (err) {
    return handleError(err);
  }
}
