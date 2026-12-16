"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AiIntake, { type AppliedValues } from "@/components/app/AiIntake";
import {
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import {
  BUILDING_TYPES,
  CONSTRUCTION_METHODS,
  CURRENCIES,
} from "@/lib/constants";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { ProductivityRatesEditor } from "@/components/app/ProductivityRatesEditor";

const STEPS = [
  "Identity",
  "Location & Type",
  "Scale & Scope",
  "Programme",
  "Productivity",
];

interface FormState {
  name: string;
  code: string;
  clientName: string;
  currency: string;
  country: string;
  city: string;
  address: string;
  buildingType: string;
  constructionMethod: string;
  totalAreaSqm: number;
  numberOfFloors: number;
  numberOfUnits: number;
  numberOfBasements: number;
  numberOfBuildings: number;
  moduleCount: number;
  startDate: string;
  targetEndDate: string;
  workingDaysPerWeek: number;
  workingHoursPerDay: number;
  crewSize: number;
  crewsPerTrade: number;
  permitWeeks: number;
  /** Only the library rate codes the planner has actually changed. */
  productivityOverrides: Record<string, number>;
}

const initial: FormState = {
  name: "",
  code: "",
  clientName: "",
  currency: "USD",
  country: "",
  city: "",
  address: "",
  buildingType: "RESIDENTIAL_APARTMENT",
  constructionMethod: "REINFORCED_CONCRETE",
  totalAreaSqm: 3600,
  numberOfFloors: 6,
  numberOfUnits: 36,
  // Zero, not one. A default that quietly adds a basement adds excavation,
  // tanking and a retaining-wall cycle to a project nobody said had one -
  // which is the first bug this engine work set out to fix.
  numberOfBasements: 0,
  numberOfBuildings: 1,
  moduleCount: 0,
  startDate: new Date().toISOString().slice(0, 10),
  targetEndDate: "",
  workingDaysPerWeek: 6,
  workingHoursPerDay: 8,
  crewSize: 20,
  crewsPerTrade: 1,
  permitWeeks: 6,
  productivityOverrides: {},
};

function codeFromName(name: string): string {
  return (
    name
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.slice(0, 3))
      .join("-") + "-001"
  );
}

export default function NewProjectWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(initial);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  /** Fields an extraction read past without answering. */
  const [unanswered, setUnanswered] = useState<Set<string>>(new Set());

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  /**
   * Values the user ticked in the AI panel. Each one is coerced to the type
   * the form field holds - the extraction is validated server-side, but a
   * number arriving as a string would still render as a broken input.
   */
  function applyExtracted(values: AppliedValues, missing: string[] = []) {
    setUnanswered(new Set(missing));
    setForm((f) => {
      const next: FormState = { ...f };
      for (const [key, raw] of Object.entries(values)) {
        if (!(key in next)) continue;
        const current = next[key as keyof FormState];
        if (typeof current === "number") {
          const n = Number(raw);
          if (Number.isFinite(n)) {
            (next[key as keyof FormState] as number) = n;
          }
        } else if (typeof current === "string") {
          (next[key as keyof FormState] as string) = String(raw);
        }
      }
      // A project code is never in a BOQ, so derive it from the name the same
      // way typing the name does - unless the user has already set one.
      if (values.name && (!f.code || f.code === codeFromName(f.name))) {
        next.code = codeFromName(String(values.name));
      }
      return next;
    });
  }

  const canNext = () => {
    if (step === 1) return form.name.length >= 2 && form.code.length >= 2;
    if (step === 2) return form.country.length >= 2 && form.city.length >= 1;
    if (step === 3) return form.totalAreaSqm > 0 && form.numberOfFloors > 0;
    // A target before the start is a contradiction, not a tight programme, and
    // the engine answers it with a schedule that misses by its whole length.
    // This gated only on the start date being present, so the pair reached the
    // server unchecked; the schema now refuses it there too.
    if (step === 4)
      return (
        Boolean(form.startDate) &&
        !(
          form.targetEndDate &&
          new Date(form.targetEndDate) <= new Date(form.startDate)
        )
      );
    return true;
  };

  async function submit() {
    setSubmitting(true);
    setError("");
    try {
      setStatusMsg("Creating project…");
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          code: form.code,
          clientName: form.clientName || null,
          currency: form.currency,
          country: form.country,
          city: form.city,
          address: form.address || null,
          buildingType: form.buildingType,
          constructionMethod: form.constructionMethod,
          totalAreaSqm: Number(form.totalAreaSqm),
          numberOfFloors: Number(form.numberOfFloors),
          numberOfUnits: Number(form.numberOfUnits) || null,
          numberOfBasements: Number(form.numberOfBasements) || 0,
          numberOfBuildings: Number(form.numberOfBuildings) || 1,
          moduleCount: Number(form.moduleCount) || null,
          startDate: form.startDate,
          targetEndDate: form.targetEndDate || null,
          workingDaysPerWeek: Number(form.workingDaysPerWeek),
          workingHoursPerDay: Number(form.workingHoursPerDay),
          crewSize: Number(form.crewSize),
          crewsPerTrade: Number(form.crewsPerTrade) || 1,
          permitWeeks: Number(form.permitWeeks) || null,
          productivityOverrides: form.productivityOverrides,
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || "Failed to create project");

      setStatusMsg("Running the scheduling engine…");
      const gen = await fetch(
        `/api/projects/${created.id}/generate-schedule`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Resourcing is read from the project, which now stores it, so a
          // later regenerate reproduces this schedule rather than reverting
          // to one crew on library defaults.
          body: JSON.stringify({}),
        }
      );
      const genResult = await gen.json();
      if (!gen.ok)
        throw new Error(genResult.error || "Failed to generate schedule");

      setStatusMsg("Schedule ready — redirecting…");
      // Drop the client Router Cache before leaving. `force-dynamic` on the
      // projects list only governs rendering on the server; Next 14 still
      // replays a cached RSC payload for 30s on a Link navigation and for as
      // long as the entry lives on browser back/forward. Creating through a
      // route handler tells Next nothing, so a planner who created a project
      // and then went back to the list was served the payload fetched before
      // it existed - the project was in the database and absent from the page.
      router.refresh();
      router.push(`/app/projects/${created.id}/schedule`);
    } catch (e) {
      setError((e as Error).message);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <h1 className="text-2xl font-bold tracking-tight">New project</h1>
      <p className="text-sm text-slate-500">
        The scheduling engine will generate a full WBS and Gantt on submit.
      </p>

      {/* Stepper */}
      <div className="mt-6 flex items-center justify-between">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const active = n === step;
          return (
            <div key={label} className="flex flex-1 items-center">
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full border text-sm font-semibold",
                    done && "border-blue-600 bg-blue-600 text-white",
                    active && "border-blue-600 text-blue-600",
                    !done && !active && "border-slate-300 text-slate-400"
                  )}
                >
                  {done ? <Check className="h-4 w-4" /> : n}
                </div>
                <span
                  className={cn(
                    "mt-1 hidden text-xs sm:block",
                    active ? "font-medium text-slate-900" : "text-slate-400"
                  )}
                >
                  {label}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={cn(
                    "mx-2 h-0.5 flex-1",
                    n < step ? "bg-blue-600" : "bg-slate-200"
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 rounded-xl border border-border bg-white p-6 shadow-sm">
        {step === 1 && (
          <div className="space-y-4">
            <AiIntake onApply={applyExtracted} />
            <Field label="Project name">
              <input
                className={inputCls}
                value={form.name}
                onChange={(e) => {
                  set("name", e.target.value);
                  if (!form.code || form.code === codeFromName(form.name))
                    set("code", codeFromName(e.target.value));
                }}
                placeholder="Meridian Heights"
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Project code">
                <input
                  className={inputCls}
                  value={form.code}
                  onChange={(e) => set("code", e.target.value)}
                  placeholder="MDH-001"
                />
              </Field>
              <Field label="Currency">
                <select
                  className={inputCls}
                  value={form.currency}
                  onChange={(e) => set("currency", e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Client name (optional)">
              <input
                className={inputCls}
                value={form.clientName}
                onChange={(e) => set("clientName", e.target.value)}
                placeholder="Meridian Development Group"
              />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Country">
                <input className={inputCls} value={form.country} onChange={(e) => set("country", e.target.value)} placeholder="UAE" />
              </Field>
              <Field label="City">
                <input className={inputCls} value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Dubai" />
              </Field>
            </div>
            <Field label="Address (optional)">
              <input className={inputCls} value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Building type</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {BUILDING_TYPES.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => set("buildingType", b.value)}
                    className={cn(
                      "rounded-lg border p-3 text-left text-sm transition",
                      form.buildingType === b.value
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <Building2 className="mb-1 h-4 w-4" />
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Construction method</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CONSTRUCTION_METHODS.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => set("constructionMethod", m.value)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition",
                      form.constructionMethod === m.value
                        ? "border-blue-600 bg-blue-50"
                        : "border-slate-200 hover:border-slate-300"
                    )}
                  >
                    <span className="block text-sm font-medium text-slate-900">{m.label}</span>
                    <span className="text-xs text-slate-500">{m.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Total GFA (sqm)">
              <input type="number" className={inputCls} value={form.totalAreaSqm} onChange={(e) => set("totalAreaSqm", Number(e.target.value))} />
            </Field>
            <Field label="Floors above ground">
              <input type="number" className={inputCls} value={form.numberOfFloors} onChange={(e) => set("numberOfFloors", Number(e.target.value))} />
            </Field>
            <Field label="Basement levels" unanswered={unanswered.has("numberOfBasements")}>
              <input type="number" className={inputCls} value={form.numberOfBasements} onChange={(e) => set("numberOfBasements", Number(e.target.value))} />
            </Field>
            <Field label="Separate buildings" hint="Twelve houses are twelve structural cycles, not one — a gang pours one building at a time.">
              <input type="number" min={1} className={inputCls} value={form.numberOfBuildings} onChange={(e) => set("numberOfBuildings", Number(e.target.value))} />
            </Field>
            {form.constructionMethod === "MODULAR" && (
              <Field label="Volumetric modules" hint="Stated, not derived — a one-bedroom flat is often one module and a three-bedroom house three or four. Left at zero, one module per unit is assumed.">
                <input type="number" min={0} className={inputCls} value={form.moduleCount} onChange={(e) => set("moduleCount", Number(e.target.value))} />
              </Field>
            )}
            <Field label="Number of units" unanswered={unanswered.has("numberOfUnits")}>
              <input type="number" className={inputCls} value={form.numberOfUnits} onChange={(e) => set("numberOfUnits", Number(e.target.value))} />
            </Field>
          </div>
        )}

        {step === 4 && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Start date">
              <input type="date" className={inputCls} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
            <Field label="Target completion (optional)" unanswered={unanswered.has("targetEndDate")}>
              <input type="date" className={inputCls} value={form.targetEndDate} onChange={(e) => set("targetEndDate", e.target.value)} />
              {form.targetEndDate &&
                form.startDate &&
                new Date(form.targetEndDate) <= new Date(form.startDate) && (
                  <p className="mt-1 text-xs text-red-600">
                    Completion must be after the start date.
                  </p>
                )}
            </Field>
            <Field label="Working days / week">
              <select className={inputCls} value={form.workingDaysPerWeek} onChange={(e) => set("workingDaysPerWeek", Number(e.target.value))}>
                <option value={5}>5 (Mon–Fri)</option>
                <option value={6}>6 (Mon–Sat)</option>
                <option value={7}>7</option>
              </select>
            </Field>
            <Field label="Working hours / day">
              <input type="number" className={inputCls} value={form.workingHoursPerDay} onChange={(e) => set("workingHoursPerDay", Number(e.target.value))} />
            </Field>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Workers per crew" hint="Defines what one gang is. The rate library quotes gang output, so this does not change output on its own.">
                <input type="number" min={1} className={inputCls} value={form.crewSize} onChange={(e) => set("crewSize", Number(e.target.value))} />
              </Field>
              <Field label="Crews per trade" unanswered={unanswered.has("crewsPerTrade")} hint="How many gangs are on site. This is the figure that divides the work.">
                <input type="number" min={1} className={inputCls} value={form.crewsPerTrade} onChange={(e) => set("crewsPerTrade", Number(e.target.value))} />
              </Field>
              <Field label="Permitting (weeks)" unanswered={unanswered.has("permitWeeks")}>
                <input type="number" className={inputCls} value={form.permitWeeks} onChange={(e) => set("permitWeeks", Number(e.target.value))} />
              </Field>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="text-sm font-medium text-blue-600"
            >
              {showAdvanced ? "Hide" : "Show"} productivity rates
              {Object.keys(form.productivityOverrides).length > 0
                ? ` (${Object.keys(form.productivityOverrides).length} changed)`
                : ""}
            </button>

            {showAdvanced && (
              <ProductivityRatesEditor
                value={form.productivityOverrides}
                onChange={(next) => set("productivityOverrides", next)}
              />
            )}

            <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-800">
              On submit, Buildora generates the full work breakdown
              structure, computes the critical path, and assigns default RACI
              roles to every phase.
            </div>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <Button
            variant="outline"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1 || submitting}
          >
            <ChevronLeft className="h-4 w-4" /> Back
          </Button>
          {step < 5 ? (
            <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext()}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={submit} disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> {statusMsg}
                </>
              ) : (
                "Generate schedule"
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500";

function Field({
  label,
  hint,
  unanswered,
  children,
}: {
  label: string;
  hint?: string;
  /**
   * The document was read and did not answer this one, so whatever is in the
   * box is this form's default rather than anything about the project. Worth
   * saying at the field: a default basement level is a phantom storey, and
   * the panel that explains it lives back on step one.
   */
  unanswered?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {unanswered ? (
        <span className="mt-1 block text-xs leading-snug text-amber-700">
          The document did not say — this is the default, not a reading.
        </span>
      ) : null}
      {hint ? (
        <span className="mt-1 block text-xs leading-snug text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}
