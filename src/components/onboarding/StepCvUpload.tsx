"use client";

import { useRef, useState } from "react";
import { ArrowRight, FileText, Trash2, UploadCloud } from "lucide-react";
import { formatFileSizeMB, validateResumeFile } from "@/components/onboarding/resume";
import {
  CARD_CLASS,
  ErrorNote,
  PRIMARY_BUTTON_CLASS,
  StepHeading,
  TEXT_BUTTON_CLASS,
} from "@/components/onboarding/ui";

interface StepCvUploadProps {
  selectedFile: File | null;
  onFileChange: (file: File | null) => void;
  onContinue: () => void;
  onSkip: () => void;
}

export function StepCvUpload({
  selectedFile,
  onFileChange,
  onContinue,
  onSkip,
}: StepCvUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file?: File | null) => {
    if (!file) return;
    const validationError = validateResumeFile(file);
    if (validationError) {
      setError(validationError);
      onFileChange(null);
      return;
    }
    setError(null);
    onFileChange(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFile(file);
  };

  const handleRemove = () => {
    setError(null);
    onFileChange(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div className={CARD_CLASS}>
      <StepHeading
        title="Start with your resume"
        description="Choose a PDF and we’ll suggest matching domains and skills. It is read in your browser and never uploaded."
      />

      {/* Hidden File Input */}
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {/* Dropzone */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-card border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-[#00AEEF] bg-[#00AEEF]/10"
            : "border-[#0A0A0A]/40 bg-[#0A0A0A]/[0.02] hover:border-[#0A0A0A]"
        }`}
      >
        <div className="w-12 h-12 mx-auto rounded-full border-[1.5px] border-[#0A0A0A] bg-[#FFF200] flex items-center justify-center mb-3">
          <UploadCloud className="w-6 h-6 text-[#0A0A0A]" />
        </div>
        <p className="text-sm font-bold text-[#0A0A0A]">
          Drag and drop your PDF here, or click to browse
        </p>
        <p className="text-xs text-[#0A0A0A]/60 mt-1 font-mono">
          PDF only · Max file size 10 MB
        </p>
      </div>

      {error && <ErrorNote message={error} />}

      {/* Selected File Card */}
      {selectedFile && (
        <div className="p-4 rounded-card border-[1.5px] border-[#0A0A0A] bg-[#FFF200]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] border border-[#0A0A0A] bg-white flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#00AEEF]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0A0A0A] truncate">
                {selectedFile.name}
              </p>
              <p className="text-[11px] font-mono text-[#0A0A0A]/65">
                {formatFileSizeMB(selectedFile.size)} · PDF Document
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="h-8 px-3 rounded-pill border border-[#0A0A0A] bg-white text-[11px] font-bold hover:bg-[#0A0A0A]/5 cursor-pointer"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleRemove}
              aria-label="Remove selected file"
              className="h-8 px-2.5 rounded-pill border border-[#EC008C] bg-white text-[#EC008C] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#EC008C]/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onSkip}
          className={TEXT_BUTTON_CLASS}
        >
          Choose skills manually
        </button>
        <button
          type="button"
          disabled={!selectedFile}
          onClick={onContinue}
          className={PRIMARY_BUTTON_CLASS}
        >
          Parse resume
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
