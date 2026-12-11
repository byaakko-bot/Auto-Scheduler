import { fail, handleError } from "@/lib/api";
import { exportFilename, loadForExport } from "@/lib/exportData";
import { toMsProjectXml } from "@/engine/exporters/msproject";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const data = await loadForExport(params.id);
    if (!data) return fail("Project not found", 404);
    if (data.tasks.length === 0) {
      return fail("This project has no schedule to export yet", 400);
    }

    const xml = toMsProjectXml(data.project, data.tasks, data.links);

    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename(
          data.project.code,
          "xml"
        )}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
