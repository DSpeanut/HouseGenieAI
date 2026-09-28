import { FC } from "react";

type Step = { id: string; label: string };

interface Props {
  steps: Step[];
  current: string;
  isEnabled?: (id: string) => boolean;
  onSelect: (id: string) => void;
}

// Compact progress indicator: dots joined by lines, with the steps before the current one ticked
export const StepDots: FC<Props> = ({ steps, current, isEnabled = () => true, onSelect }) => {
  const currentIndex = steps.findIndex((step) => step.id === current);

  return (
    <nav aria-label="Progress">
      <ol className="flex">
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          const enabled = isEnabled(step.id);

          return (
            <li key={step.id} className="relative flex w-20 flex-col items-center">
              {/* Line from the previous dot's centre to this one's */}
              {index > 0 && (
                <span
                  className={`absolute top-[7px] right-1/2 h-0.5 w-full ${index <= currentIndex ? "bg-purple-600" : "bg-gray-200"}`}
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => enabled && onSelect(step.id)}
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                className="group relative flex flex-col items-center disabled:cursor-not-allowed"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full border-2 transition-colors ${
                    active
                      ? "border-purple-600 bg-purple-600 ring-4 ring-purple-100"
                      : done
                        ? "border-purple-600 bg-purple-600"
                        : "border-gray-300 bg-white"
                  } ${enabled && !active ? "group-hover:border-purple-400" : ""}`}
                >
                  {done && (
                    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 text-white" aria-hidden="true">
                      <path d="M2.5 6.5l2.2 2.2L9.5 3.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span
                  className={`mt-1.5 text-xs text-center leading-tight ${
                    active ? "font-semibold text-purple-700" : enabled ? "text-gray-600" : "text-gray-400"
                  }`}
                >
                  {step.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
