"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const STEPS = [
  "Detecting and protecting personal information",
  "Fixing speaker diarization",
  "Creating company dictionary",
] as const;

function stageFromMessage(message: string | null): number {
  if (!message) return 0;
  if (
    message.includes("Preparing upload") ||
    message.includes("Preparing media") ||
    message.includes("Reading")
  ) {
    return 0;
  }
  if (message.includes("Transcribing")) return 1;
  if (message.includes("Detecting") || message.includes("protecting")) return 2;
  if (message.includes("Applying") || message.includes("Finalizing")) return 3;
  return 0;
}

function basePercent(stage: number): number {
  if (stage <= 0) return 12;
  if (stage === 1) return 38;
  if (stage === 2) return 72;
  return 92;
}

export function TranscriptProcessingProgress({
  message,
}: {
  message: string | null;
}) {
  const stage = stageFromMessage(message);
  const targetPercent = basePercent(stage);
  const [animatedPercent, setAnimatedPercent] = useState(targetPercent);
  const [trackedStage, setTrackedStage] = useState(stage);
  const transcribing = message?.includes("Transcribing") ?? false;

  if (trackedStage !== stage) {
    setTrackedStage(stage);
    setAnimatedPercent(basePercent(stage));
  }

  useEffect(() => {
    if (!transcribing) return;

    const interval = window.setInterval(() => {
      setAnimatedPercent((current) => Math.min(current + 0.4, 68));
    }, 400);

    return () => window.clearInterval(interval);
  }, [transcribing]);

  const percent = Math.round(animatedPercent);
  const completedSteps = Math.min(stage, STEPS.length);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-12"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex w-full max-w-md flex-col items-center gap-8">
        <img
          src="/upload-transcript-illustration.svg"
          alt=""
          className="h-auto w-48 max-w-full"
          width={192}
          height={160}
        />

        <div className="w-full">
          <div className="text-text-body-subtle mb-2 flex items-center justify-between text-xs font-medium leading-4">
            <span>0%</span>
            <span>100%</span>
          </div>
          <div className="bg-background-soft h-2 overflow-hidden rounded-full">
            <div
              className="bg-background-success h-full rounded-full transition-[width] duration-500 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
          {message ? (
            <p className="text-text-body mt-3 text-center text-sm font-medium leading-4">
              {message}
            </p>
          ) : null}
        </div>

        <ul className="flex w-full flex-col gap-4">
          {STEPS.map((step, index) => {
            const done = index < completedSteps;
            return (
              <li key={step} className="flex items-center gap-3">
                <span
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                    done
                      ? "border-background-success bg-background-success text-text-white"
                      : "border-stroke-medium bg-background-white",
                  )}
                >
                  {done ? (
                    <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                  ) : null}
                </span>
                <span
                  className={cn(
                    "text-base font-semibold leading-4",
                    done ? "text-text-heading" : "text-text-body-subtle",
                  )}
                >
                  {step}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
