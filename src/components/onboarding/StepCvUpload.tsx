"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowRight, FileText, Trash2, UploadCloud } from "lucide-react";
import { formatFileSizeMB, validateResumeFile } from "@/components/onboarding/resume";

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
    <div className="p-6 sm:p-8 rounded-panel bg-white border-[1.5px] border-[#0A0A0A] shadow-[0_6px_0_#0A0A0A] space-y-6">
      <div className="space-y-1.5">
        <span className="inline-flex px-2.5 py-0.5 rounded-pill bg-[#00AEEF]/20 border border-[#0A0A0A] text-[10px] font-bold uppercase tracking-wider">
          Step 1 of 4
        </span>
        <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
          Start with your CV / Resume
        </h2>
        <p className="text-xs sm:text-sm text-[#0A0A0A]/70">
          Choose a PDF resume and we&apos;ll suggest matching domains and skills. It is read in your browser and never uploaded.
        </p>
      </div>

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
        className={`rounded-[18px] border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors ${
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

      {/* Validation Error */}
      {error && (
        <div className="p-3.5 rounded-[13px] border border-[#EC008C] bg-[#EC008C]/10 flex items-start gap-2.5 text-xs font-semibold text-[#EC008C]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Selected File Card */}
      {selectedFile && (
        <div className="p-4 rounded-[14px] border-[1.5px] border-[#0A0A0A] bg-[#FFF200]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
          className="text-xs font-bold text-[#0A0A0A]/70 underline hover:text-[#0A0A0A] cursor-pointer"
        >
          Skip and choose skills manually
        </button>
        <button
          type="button"
          disabled={!selectedFile}
          onClick={onContinue}
          className="h-11 px-6 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Read Resume &amp; Continue
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
