const MAX_RESUME_BYTES = 10 * 1024 * 1024;
const MAX_RESUME_PAGES = 20;
const MAX_SUGGESTED_CATEGORIES = 3;

export function formatFileSizeMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateResumeFile(file: File): string | null {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return "Only PDF files (.pdf) are accepted. Please choose a PDF resume.";
  }
  if (file.size > MAX_RESUME_BYTES) {
    return `File is too large (${formatFileSizeMB(file.size)}). Maximum allowed size is 10 MB.`;
  }
  if (file.size === 0) {
    return "The selected file appears to be empty. Please choose another PDF.";
  }
  return null;
}

/** Reads the PDF's text inside the browser. The file is never uploaded. */
export async function readResumeText(
  file: File,
  onProgress: (percent: number) => void
): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const doc = await task.promise;
    const pageCount = Math.min(doc.numPages, MAX_RESUME_PAGES);
    const pages: string[] = [];
    for (let n = 1; n <= pageCount; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(
        content.items
          .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""))
          .join("")
      );
      onProgress(Math.round((n / pageCount) * 100));
    }
    return pages.join("\n");
  } finally {
    await task.destroy();
  }
}

/** Spellings people use in resumes for skills whose taxonomy label is written differently. */
const SKILL_ALIASES: Record<string, string> = {
  CPP: "c\\+\\+",
  Csharp: "c#",
  Dotnet: "\\.net",
  "Aspnet Mvc": "asp\\.net",
};

function mentionsSkill(text: string, skill: string): boolean {
  // One- and two-letter skills ("C", "GO") match ordinary prose, so those stay a manual choice.
  if (skill.length <= 2) return false;
  const pattern =
    SKILL_ALIASES[skill] ??
    skill
      .toLowerCase()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\s+/g, "[\\s/-]+")
      .replace(/(\w)js$/, "$1[.\\s]?js");
  return new RegExp(`(?<![a-z0-9])${pattern}(?![a-z0-9+#])`).test(text);
}

/** Finds the domains and skills that a resume mentions, strongest domains first. */
export function suggestFromResume(
  resumeText: string,
  categoryMap: Record<string, string[]>
): { categories: string[]; skills: string[] } {
  const text = resumeText.toLowerCase();
  const matches = Object.entries(categoryMap)
    .map(([category, skills]) => ({
      category,
      skills: skills.filter((skill) => mentionsSkill(text, skill)),
    }))
    .filter((match) => match.skills.length > 0)
    .sort((a, b) => b.skills.length - a.skills.length);

  // A single mention is weak evidence, so only use it when nothing stronger was found.
  const strong = matches.filter((match) => match.skills.length > 1);
  const chosen = strong.length > 0 ? strong.slice(0, MAX_SUGGESTED_CATEGORIES) : matches.slice(0, 1);

  return {
    categories: chosen.map((match) => match.category),
    skills: Array.from(new Set(chosen.flatMap((match) => match.skills))),
  };
}
