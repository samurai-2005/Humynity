"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Clock, RotateCcw, X } from "lucide-react";
import {
  buildSkillTest,
  evaluateSkillTest,
  PASS_SCORE,
  TEST_DURATION_SECONDS,
  TEST_QUESTION_COUNT,
  TIER_BANDS,
  type SkillTestQuestion,
  type SkillTestResult,
} from "@/components/onboarding/skill-test";
import {
  CARD_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  StepHeading,
  TEXT_BUTTON_CLASS,
} from "@/components/onboarding/ui";
import { formatDuration } from "@/components/ui/format";

const LOW_TIME_SECONDS = 120;

interface StepSkillTestProps {
  domains: string[];
  result: SkillTestResult | null;
  onResult: (result: SkillTestResult) => void;
  onContinue: () => void;
  onBack: () => void;
}

interface ActiveTest {
  questions: SkillTestQuestion[];
  endsAt: number;
}

export function StepSkillTest({
  domains,
  result,
  onResult,
  onContinue,
  onBack,
}: StepSkillTestProps) {
  const [test, setTest] = useState<ActiveTest | null>(null);

  const startTest = () =>
    setTest({
      questions: buildSkillTest(domains),
      endsAt: Date.now() + TEST_DURATION_SECONDS * 1000,
    });

  if (test) {
    return (
      <ActiveTestView
        test={test}
        onExit={() => setTest(null)}
        onFinish={(next) => {
          onResult(next);
          setTest(null);
        }}
      />
    );
  }

  if (result) {
    return <ResultView result={result} onRetake={startTest} onContinue={onContinue} onBack={onBack} />;
  }

  return (
    <div className={CARD_CLASS}>
      <StepHeading
        title="Take your skill assessment"
        description={`Questions come from ${domains.slice(0, 3).join(", ")}, plus three about working with buyers.`}
      />
      <dl className="grid grid-cols-3 gap-3 text-center">
        {[
          { label: "Questions", value: String(TEST_QUESTION_COUNT) },
          { label: "Time limit", value: formatDuration(TEST_DURATION_SECONDS) },
          { label: "To pass", value: `${PASS_SCORE} / 100` },
        ].map((item) => (
          <div key={item.label} className="p-4 rounded-card border border-[#0A0A0A]/25">
            <dt className="text-[11px] font-bold text-[#0A0A0A]/65">{item.label}</dt>
            <dd className="font-mono text-lg sm:text-xl font-bold">{item.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-[#0A0A0A]/75 leading-relaxed">
        The timer starts when you press Start, and your answers are submitted when it reaches zero. You can
        change answers before you submit, and retake the test if you don&apos;t pass.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON_CLASS}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={startTest} className={PRIMARY_BUTTON_CLASS}>
            Start skill test
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ActiveTestView({
  test,
  onFinish,
  onExit,
}: {
  test: ActiveTest;
  onFinish: (result: SkillTestResult) => void;
  onExit: () => void;
}) {
  const { questions, endsAt } = test;
  const [now, setNow] = useState(() => Date.now());
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // Counting to a fixed end time stays accurate when the browser slows timers in background tabs.
  const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const isTimeUp = secondsLeft === 0;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isTimeUp) onFinish(evaluateSkillTest(questions, answers, true));
    // onFinish unmounts this view, so it runs once with the answers given by then.
  }, [answers, isTimeUp, onFinish, questions]);

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const answeredCount = Object.keys(answers).length;
  const isLowTime = secondsLeft < LOW_TIME_SECONDS;

  return (
    <div className={CARD_CLASS}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-bold">
            Question {index + 1} of {questions.length}
          </p>
          <div
            role="timer"
            aria-label="Time left"
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-pill border-[1.5px] font-mono text-sm font-bold ${
              isLowTime
                ? "border-[#EC008C] bg-[#EC008C]/10 text-[#EC008C]"
                : "border-[#0A0A0A] bg-[#FFF200]"
            }`}
          >
            {isLowTime ? <AlertTriangle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
            {formatDuration(secondsLeft)}
          </div>
        </div>
        <div className="flex gap-1.5">
          {questions.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Go to question ${idx + 1}${answers[item.id] === undefined ? "" : ", answered"}`}
              aria-current={idx === index ? "true" : undefined}
              onClick={() => setIndex(idx)}
              className="flex-1 py-2 cursor-pointer"
            >
              <span
                className={`block h-2.5 rounded-pill border border-[#0A0A0A] ${
                  answers[item.id] !== undefined ? "bg-[#00AEEF]" : idx === index ? "bg-[#FFF200]" : "bg-white"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <fieldset>
        <legend className="mb-4 space-y-2">
          <span className="inline-flex px-2.5 py-0.5 rounded-pill border border-[#0A0A0A]/30 text-[11px] font-semibold">
            {question.topic}
          </span>
          <span className="block font-serif text-xl sm:text-2xl font-bold leading-snug">{question.prompt}</span>
        </legend>
        <div className="space-y-2.5">
          {question.options.map((option, optionIndex) => {
            const selected = answers[question.id] === optionIndex;
            return (
              <label
                key={option}
                className={`w-full p-4 rounded-card border-[1.5px] text-sm flex items-start gap-3 cursor-pointer ${
                  selected
                    ? "border-[#0A0A0A] bg-[#FFF200]/45 font-bold"
                    : "border-[#0A0A0A]/25 bg-white hover:border-[#0A0A0A]"
                }`}
              >
                <input
                  type="radio"
                  name={question.id}
                  checked={selected}
                  onChange={() => setAnswers((prev) => ({ ...prev, [question.id]: optionIndex }))}
                  className="w-4 h-4 mt-0.5 accent-[#0A0A0A] shrink-0"
                />
                <span className="leading-relaxed">{option}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="pt-4 border-t border-[#0A0A0A]/15 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (index === 0 ? onExit() : setIndex(index - 1))}
          className={SECONDARY_BUTTON_CLASS}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {index === 0 ? "Exit test" : "Previous"}
        </button>
        <span className="text-xs text-[#0A0A0A]/65">
          {answeredCount} of {questions.length} answered
        </span>
        {isLast ? (
          <button
            type="button"
            disabled={answeredCount < questions.length}
            onClick={() => onFinish(evaluateSkillTest(questions, answers, false))}
            className={PRIMARY_BUTTON_CLASS}
          >
            Submit answers
            <Check className="w-4 h-4" />
          </button>
        ) : (
          <button type="button" onClick={() => setIndex(index + 1)} className={PRIMARY_BUTTON_CLASS}>
            Next
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function ResultView({
  result,
  onRetake,
  onContinue,
  onBack,
}: {
  result: SkillTestResult;
  onRetake: () => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  const passed = result.tier !== null;
  return (
    <div className={CARD_CLASS}>
      <div
        className={`p-6 rounded-card border-[1.5px] border-[#0A0A0A] flex flex-col sm:flex-row sm:items-center gap-5 ${
          passed ? "bg-[#FFF200]" : "bg-[#EC008C]/10"
        }`}
      >
        <p className="font-mono text-5xl font-bold whitespace-nowrap">
          {result.testScore}
          <span className="text-2xl"> / 100</span>
        </p>
        <div className="space-y-1" role="status">
          <h1 className="font-serif text-2xl font-bold">
            {passed ? `You passed: tier ${result.tier}` : "You didn't pass this time"}
          </h1>
          <p className="text-xs">
            {result.autoSubmitted && "Time ran out, so your answers were submitted. "}
            {result.correctCount} of {result.total} correct. You need {PASS_SCORE} to pass.
          </p>
        </div>
      </div>

      <dl aria-label="Tiers by score" className="grid grid-cols-4 gap-2 text-center">
        {TIER_BANDS.map(({ tier, min }, idx) => (
          <div
            key={tier}
            className={`py-2.5 rounded-input border ${
              tier === result.tier ? "border-[#0A0A0A] bg-[#00AEEF]" : "border-[#0A0A0A]/25"
            }`}
          >
            <dt className="text-xs font-bold">{tier}</dt>
            <dd className="font-mono text-[11px]">
              {min}–{idx === 0 ? 100 : TIER_BANDS[idx - 1].min - 1}
            </dd>
          </div>
        )).reverse()}
      </dl>

      <ul className="space-y-2">
        {result.breakdown.map((item) => (
          <li key={item.id} className="p-3.5 rounded-input border border-[#0A0A0A]/20 flex items-start gap-3 text-xs">
            <span
              className={`w-6 h-6 rounded-full border border-[#0A0A0A] flex items-center justify-center shrink-0 ${
                item.correct ? "bg-[#FFF200]" : "bg-[#EC008C] text-white"
              }`}
            >
              {item.correct ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
            </span>
            <span>
              <span className="block font-bold">
                {item.topic}: {item.correct ? "correct" : item.answered ? "incorrect" : "not answered"}
              </span>
              <span className="text-[#0A0A0A]/70">{item.prompt}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON_CLASS}>
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onRetake}
            className={passed ? TEXT_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
          >
            {!passed && <RotateCcw className="w-4 h-4" />}
            Retake test
          </button>
          {passed && (
            <button type="button" onClick={onContinue} className={PRIMARY_BUTTON_CLASS}>
              Continue to payment KYC
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
