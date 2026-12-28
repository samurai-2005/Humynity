"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import {
  evaluateSkillTest,
  type SkillTestQuestion,
  type SkillTestResult,
} from "@/components/onboarding/skill-test";

const TEST_DURATION_SECONDS = 10 * 60; // 10:00

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export type TestPhase = "intro" | "active" | "completed";

interface StepSkillTestProps {
  skills: string[];
  questions: SkillTestQuestion[];
  phase: TestPhase;
  result: SkillTestResult | null;
  onPhaseChange: (phase: TestPhase) => void;
  onComplete: (result: SkillTestResult) => void;
  onContinueToKyc: () => void;
  onBack: () => void;
}

export function StepSkillTest({
  skills,
  questions,
  phase,
  result,
  onPhaseChange,
  onComplete,
  onContinueToKyc,
  onBack,
}: StepSkillTestProps) {
  const [secondsLeft, setSecondsLeft] = useState(TEST_DURATION_SECONDS);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // Countdown timer when active; auto-submits at 00:00
  useEffect(() => {
    if (phase !== "active") return;

    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [phase]);

  // Handle auto-submit when timer hits 00:00
  useEffect(() => {
    if (phase === "active" && secondsLeft === 0) {
      const evaluated = evaluateSkillTest(questions, answers, true);
      onComplete(evaluated);
    }
  }, [phase, secondsLeft, questions, answers, onComplete]);

  const handleStartTest = () => {
    setSecondsLeft(TEST_DURATION_SECONDS);
    setCurrentIndex(0);
    setAnswers({});
    onPhaseChange("active");
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleSubmit = () => {
    const evaluated = evaluateSkillTest(questions, answers, false);
    onComplete(evaluated);
  };

  const isLowTime = secondsLeft < 120;
  const currentQuestion = questions[currentIndex];
  const answeredCount = Object.keys(answers).length;

  // PHASE 1: INTRO
  if (phase === "intro") {
    return (
      <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-pill bg-[#FFF200] border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            Step 3 of 4 · Skill Assessment
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
            10-Minute Skill Test
          </h2>
          <p className="text-xs sm:text-sm text-[#0A0A0A]/75 leading-relaxed">
            A short check on how you handle briefs, blockers, and handoffs in your chosen domains.
          </p>
        </div>

        {/* Extracted Skills */}
        <div className="p-4 rounded-[14px] border border-[#0A0A0A]/25 bg-[#00AEEF]/10 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0A0A0A]/70 block">
            Your Selected Skills
          </span>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="px-3 py-1 rounded-pill border border-[#0A0A0A] bg-white text-xs font-bold text-[#0A0A0A]"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>

        {/* Test Info & Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-4 rounded-[13px] border border-[#0A0A0A]/25 bg-white space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/60 block">
              Duration
            </span>
            <p className="font-mono text-lg font-bold">10:00 min</p>
          </div>
          <div className="p-4 rounded-[13px] border border-[#0A0A0A]/25 bg-white space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/60 block">
              Questions
            </span>
            <p className="font-mono text-lg font-bold">{questions.length} MCQs</p>
          </div>
          <div className="p-4 rounded-[13px] border border-[#0A0A0A]/25 bg-white space-y-1">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/60 block">
              Mode
            </span>
            <p className="font-bold text-sm">Auto-submit at 00:00</p>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-[#0A0A0A]/75 list-disc pl-5">
          <li>You need 60% to continue. You can retake the test if you fall short.</li>
          <li>The 10:00 countdown starts only once you click <strong>Start Test</strong>.</li>
          <li>You can move back and forth between questions before submitting.</li>
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            className="h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Edit Skills
          </button>
          <button
            type="button"
            onClick={handleStartTest}
            className="h-11 px-7 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#FFF200] hover:bg-[#F5E700] text-[#0A0A0A] text-xs font-bold uppercase tracking-wider shadow-[0_2px_0_#0A0A0A] inline-flex items-center gap-2 cursor-pointer"
          >
            Start Test
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // PHASE 3: COMPLETED SUMMARY
  if (phase === "completed" && result) {
    return (
      <div className="p-6 sm:p-10 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6 text-center">
        <div
          className={`w-16 h-16 mx-auto rounded-full border-[1.5px] border-[#0A0A0A] flex items-center justify-center ${
            result.passed ? "bg-[#FFF200]" : "bg-[#EC008C]/15"
          }`}
        >
          {result.passed ? (
            <CheckCircle2 className="w-8 h-8 text-[#0A0A0A]" />
          ) : (
            <AlertTriangle className="w-8 h-8 text-[#EC008C]" />
          )}
        </div>

        <div className="space-y-2 max-w-md mx-auto">
          <span className="inline-flex px-2.5 py-0.5 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
            {result.autoSubmitted ? "Time Up · Auto-Submitted" : "Test Completed"}
          </span>
          <h2 className="font-serif text-3xl font-bold text-[#0A0A0A]">
            {result.passed ? "You passed!" : "Not quite there yet"}
          </h2>
          <p className="text-xs sm:text-sm text-[#0A0A0A]/70">
            {result.passed
              ? "Continue to payout KYC to finish setting up your specialist profile."
              : "You need 60% to continue. Review the brief-handling basics and try again."}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          <div className="p-4 rounded-[14px] border border-[#0A0A0A] bg-[#FFF200]/35">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/65 block">
              Correct
            </span>
            <span className="font-mono text-2xl font-bold">
              {result.score}/{result.total}
            </span>
          </div>
          <div className="p-4 rounded-[14px] border border-[#0A0A0A] bg-white">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/65 block">
              Score
            </span>
            <span className="font-mono text-2xl font-bold">{result.percentage}%</span>
          </div>
          <div className="p-4 rounded-[14px] border border-[#0A0A0A] bg-[#00AEEF]/20">
            <span className="text-[10px] font-bold uppercase text-[#0A0A0A]/65 block">
              Status
            </span>
            <span className="text-sm font-bold block mt-1">
              {result.passed ? "Passed" : "Not passed"}
            </span>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={result.passed ? onContinueToKyc : () => onPhaseChange("intro")}
            className="h-12 px-8 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
          >
            {result.passed ? "Continue to KYC" : "Retake Test"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // PHASE 2: ACTIVE TEST
  return (
    <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6">
      {/* Top Bar: Question X of Y + Live Timer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0A0A0A]/15 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] bg-[#00AEEF]/20 text-[11px] font-bold">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <span className="px-2.5 py-0.5 rounded-pill border border-[#0A0A0A]/25 text-[11px] font-semibold text-[#0A0A0A]/75">
            {currentQuestion.skill}
          </span>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-pill border-[1.5px] font-mono text-sm font-bold ${
            isLowTime
              ? "border-[#EC008C] bg-[#EC008C]/10 text-[#EC008C]"
              : "border-[#0A0A0A] bg-[#FFF200] text-[#0A0A0A]"
          }`}
        >
          {isLowTime ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 shrink-0" />
          )}
          {formatCountdown(secondsLeft)}
        </div>
      </div>

      {/* Question Prompt */}
      <div className="space-y-4">
        <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#0A0A0A] leading-snug">
          {currentQuestion.prompt}
        </h2>

        <div className="space-y-2.5">
          {currentQuestion.options.map((option, optIdx) => {
            const selected = answers[currentQuestion.id] === optIdx;
            return (
              <button
                key={option}
                type="button"
                onClick={() => handleSelectOption(currentQuestion.id, optIdx)}
                className={`w-full p-4 rounded-[14px] border-[1.5px] text-left text-xs sm:text-sm font-medium flex items-start gap-3 cursor-pointer transition-colors ${
                  selected
                    ? "border-[#0A0A0A] bg-[#FFF200]/45 font-bold"
                    : "border-[#0A0A0A]/25 bg-white hover:border-[#0A0A0A]"
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full border border-[#0A0A0A] flex items-center justify-center font-mono text-[11px] font-bold shrink-0 ${
                    selected ? "bg-[#0A0A0A] text-white" : "bg-white text-[#0A0A0A]"
                  }`}
                >
                  {String.fromCharCode(65 + optIdx)}
                </span>
                <span className="pt-0.5 leading-relaxed">{option}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation Footer */}
      <div className="pt-4 border-t border-[#0A0A0A]/15 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
          className="h-10 px-4 rounded-pill border-[1.5px] border-[#0A0A0A] bg-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Previous
        </button>

        <span className="text-[11px] font-mono text-[#0A0A0A]/60">
          {answeredCount}/{questions.length} answered
        </span>

        {currentIndex < questions.length - 1 ? (
          <button
            type="button"
            onClick={() =>
              setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))
            }
            className="h-10 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#00AEEF] text-[#0A0A0A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            className="h-10 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
          >
            Submit Test
            <CheckCircle2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
