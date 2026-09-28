import { FC } from "react";

export type SurveyIssue = {
  title: string;
  location: string;
  urgency: "urgent" | "soon" | "monitor";
  detail: string;
  estimated_cost: string | null;
};

export type SurveySummaryData = {
  property_address: string | null;
  survey_type: string | null;
  overall_condition: "Good" | "Fair" | "Poor";
  overview: string;
  issues: SurveyIssue[];
  positives: string[];
  next_steps: string[];
  negotiation_tip: string;
};

const conditionStyles: Record<SurveySummaryData["overall_condition"], string> = {
  Good: "bg-green-100 text-green-800 border-green-200",
  Fair: "bg-amber-100 text-amber-800 border-amber-200",
  Poor: "bg-red-100 text-red-800 border-red-200"
};

export const urgencyStyles: Record<SurveyIssue["urgency"], { label: string; pill: string; bar: string }> = {
  urgent: { label: "Urgent", pill: "bg-red-100 text-red-800", bar: "border-l-red-500" },
  soon: { label: "Soon", pill: "bg-amber-100 text-amber-800", bar: "border-l-amber-400" },
  monitor: { label: "Monitor", pill: "bg-gray-100 text-gray-700", bar: "border-l-gray-300" }
};

const formatGBP = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });

// Add up cost ranges like "£8,000–£12,000" (or a single "£500"); returns null if none can be read
export const totalCostRange = (issues: Pick<SurveyIssue, "estimated_cost">[]) => {
  let low = 0;
  let high = 0;
  let found = false;
  for (const issue of issues) {
    const amounts = (issue.estimated_cost?.match(/£\s?[\d,]+(?:\.\d+)?\s?k?/gi) ?? []).map((amount) => {
      const value = parseFloat(amount.replace(/[£,\s]/g, ""));
      return /k$/i.test(amount) ? value * 1000 : value;
    });
    if (amounts.length === 0) continue;
    found = true;
    low += Math.min(...amounts);
    high += Math.max(...amounts);
  }
  return found ? { low, high } : null;
};

interface Props {
  summary: SurveySummaryData;
}

// Most urgent issues first
export const sortIssues = (issues: SurveyIssue[] = []) => {
  const urgencyOrder: SurveyIssue["urgency"][] = ["urgent", "soon", "monitor"];
  return [...issues].sort((a, b) => urgencyOrder.indexOf(a.urgency) - urgencyOrder.indexOf(b.urgency));
};

export const SurveySummary: FC<Props> = ({ summary }) => {
  const issues = sortIssues(summary.issues);
  const counts = {
    urgent: issues.filter((i) => i.urgency === "urgent").length,
    soon: issues.filter((i) => i.urgency === "soon").length,
    monitor: issues.filter((i) => i.urgency === "monitor").length
  };
  const totalCost = totalCostRange(issues);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-gray-900">Executive summary</h3>
            {(summary.property_address || summary.survey_type) && (
              <p className="text-sm text-gray-500">
                {[summary.survey_type, summary.property_address].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <span
            className={`shrink-0 rounded-full border px-3 py-1 text-sm font-medium ${
              conditionStyles[summary.overall_condition] ?? conditionStyles.Fair
            }`}
          >
            Overall condition: {summary.overall_condition}
          </span>
        </div>
        <p className="text-gray-700 leading-relaxed">{summary.overview}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          <div className="rounded-lg bg-red-50 p-3 text-center">
            <p className="text-2xl font-bold text-red-700">{counts.urgent}</p>
            <p className="text-xs text-gray-600">Urgent</p>
          </div>
          <div className="rounded-lg bg-amber-50 p-3 text-center">
            <p className="text-2xl font-bold text-amber-700">{counts.soon}</p>
            <p className="text-xs text-gray-600">Repair soon</p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 text-center">
            <p className="text-2xl font-bold text-gray-700">{counts.monitor}</p>
            <p className="text-xs text-gray-600">Monitor</p>
          </div>
          <div className="rounded-lg bg-purple-50 p-3 text-center">
            <p className="text-sm font-bold text-purple-700 leading-7">
              {totalCost ? `${formatGBP(totalCost.low)}–${formatGBP(totalCost.high)}` : "—"}
            </p>
            <p className="text-xs text-gray-600">Est. repair costs</p>
          </div>
        </div>
      </div>

      {issues.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Key issues</h3>
          <ul className="space-y-3">
            {issues.map((issue, index) => {
              const style = urgencyStyles[issue.urgency] ?? urgencyStyles.monitor;
              return (
                <li key={`${issue.title}-${index}`} className={`border-l-4 ${style.bar} pl-3`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-gray-900">
                      {issue.title}
                      <span className="text-sm font-normal text-gray-500"> · {issue.location}</span>
                    </p>
                    <div className="flex items-center gap-2">
                      {issue.estimated_cost && (
                        <span className="text-sm font-medium text-gray-700">{issue.estimated_cost}</span>
                      )}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${style.pill}`}>{style.label}</span>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">{issue.detail}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="font-semibold text-gray-900 mb-2">✅ In good condition</h3>
          {summary.positives?.length ? (
            <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
              {summary.positives.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">The report doesn&apos;t highlight anything as being in good condition.</p>
          )}
        </div>
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="font-semibold text-gray-900 mb-2">📌 Before you exchange</h3>
          {summary.next_steps?.length ? (
            <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
              {summary.next_steps.map((item) => <li key={item}>{item}</li>)}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">No further investigations suggested.</p>
          )}
        </div>
      </div>

      {summary.negotiation_tip && (
        <div className="bg-purple-50 rounded-lg border border-purple-200 p-4">
          <h3 className="font-semibold text-purple-800 mb-1">💬 Negotiating with these findings</h3>
          <p className="text-sm text-gray-700">{summary.negotiation_tip}</p>
        </div>
      )}

      <p className="text-xs text-gray-500">
        AI-generated summary of your report. Cost figures are rough estimates unless your surveyor gave them, so always
        read the full report and get quotes before relying on them.
      </p>
    </div>
  );
};
