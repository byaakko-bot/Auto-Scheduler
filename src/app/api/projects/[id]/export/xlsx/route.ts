import { fail, handleError } from "@/lib/api";
import { exportFilename, loadForExport } from "@/lib/exportData";
import { toExcel } from "@/engine/exporters/excel";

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

    const buffer = await toExcel(data.project, data.tasks, data.links);

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${exportFilename(
          data.project.code,
          "xlsx"
        )}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleError(err);
  }
}
