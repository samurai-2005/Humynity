import fs from "fs";
import path from "path";
import readline from "readline";
import { rankSpecialists, WorkerRecord } from "../src/lib/matching-engine";

// Load .env.local automatically if present
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      const val = match[2].trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

// Full-file RFC-4180 CSV parser (preserves newlines inside quoted fields)
function parseCSV(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (char === '"') {
      if (inQuotes && raw[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(current);
      current = "";
    } else if ((char === "\n" || (char === "\r" && raw[i + 1] === "\n")) && !inQuotes) {
      if (char === "\r") i++;
      row.push(current);
      if (row.some((cell) => cell.trim() !== "")) {
        rows.push(row);
      }
      row = [];
      current = "";
    } else {
      current += char;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    rows.push(row);
  }
  return rows;
}

function inferTierFromAbout(about: string): string {
  const match = about.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/i);
  const years = match ? parseFloat(match[1]) : 0;
  if (years >= 10) return "T4";
  if (years >= 5) return "T3";
  if (years >= 2) return "T2";
  return "T1";
}

function loadWorkersDataset(filePath: string): WorkerRecord[] {
  const fullPath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Dataset file not found at: ${fullPath}`);
  }

  const raw = fs.readFileSync(fullPath, "utf-8").trim();
  if (fullPath.endsWith(".json")) {
    return JSON.parse(raw);
  }

  const rows = parseCSV(raw);
  const headers = rows[0].map((h) => h.trim());

  return rows.slice(1).map((values) => {
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] ?? "";
    });

    const about = row.about || "";
    const inferredTier = row.tier || inferTierFromAbout(about);

    return {
      worker_id: row.worker_id || row.id,
      role: row.role || "expert",
      name: row.full_name || row.name || row.username || row.worker_id || row.id,
      email: row.email || "",
      about,
      details: row.details || "",
      categories: row.categories || row.domains || "[]",
      skills: row.skills || "[]",
      tier: inferredTier,
      capacity: row.capacity && row.capacity !== "" ? Number(row.capacity) : 1,
      tasks_completed:
        row.tasks_completed && row.tasks_completed !== "" ? Number(row.tasks_completed) : 0,
      is_online:
        !row.is_online || row.is_online === ""
          ? true
          : String(row.is_online).toLowerCase() === "true" || row.is_online === "1",
      terms_accepted:
        !row.terms_accepted || row.terms_accepted === ""
          ? true
          : String(row.terms_accepted).toLowerCase() === "true" || row.terms_accepted === "1",
    };
  });
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (q: string): Promise<string> =>
  new Promise((resolve) => rl.question(q, (ans) => resolve(ans.trim())));

async function main() {
  const fileArg = process.argv[2] || "workers.csv";
  console.log(`\n=== HUMYNITY SMART MATCHING ENGINE SANDBOX ===`);

  let workers: WorkerRecord[];
  try {
    workers = loadWorkersDataset(fileArg);
    const expertRows = workers.filter((w) => !w.role || w.role.toLowerCase() === "expert").length;
    const posterRows = workers.length - expertRows;
    console.log(
      `Loaded ${workers.length} rows from ${fileArg} (${expertRows} experts, ${posterRows} posters excluded)`
    );
  } catch (err: any) {
    console.error(`Error: ${err.message}`);
    console.log(`Usage: npx tsx scripts/test-matching.ts workers.csv\n`);
    process.exit(1);
  }

  while (true) {
    console.log(`\n--- Post a Test Task (or press Ctrl+C to exit) ---`);
    console.log(
      `Available Domains: Code Review | Tech / Architecture | Content & Copy | Strategy & Research | Excel / Spreadsheets | Data & Analytics | Marketing | Branding | Healthcare | Design | Training`
    );
    const title = (await ask("Task Title: ")) || "Fix Next.js 15 & Node.js Backend Auth Bug";
    const category = (await ask("Category (exact domain name above): ")) || "Code Review";
    const skillsRaw =
      (await ask("Required Skills (comma-separated): ")) || "TypeScript, React.js, Node.js, Python";
    const description =
      (await ask("Brief Problem Description: ")) ||
      "Debug authentication and API state issue in a full-stack TypeScript and Node.js application.";
    const budgetStr = (await ask("Base Budget in INR (default 2000): ")) || "2000";
    const hoursStr = (await ask("Duration in Hours (default 2): ")) || "2";
    const thresholdStr = (await ask("Minimum Match % Threshold (default 70): ")) || "70";

    const requiredSkills = skillsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    console.log(`\nRunning Stage 1 (Domain Gate) + Stage 2 (Gemini 3.8-Flash Assessment)...`);
    const startTime = Date.now();

    const result = await rankSpecialists(workers, {
      title,
      description,
      category,
      requiredSkills,
      budgetInr: Number(budgetStr) || 2000,
      durationHours: Number(hoursStr) || 2,
      minScoreThreshold: Number(thresholdStr) || 70,
      useGemini: true,
    });

    const elapsedMs = Date.now() - startTime;

    console.log(`\n==================================================`);
    console.log(`Routing Track : ${result.jobType}`);
    console.log(
      `Pool Scanned  : ${result.totalPoolScanned} unique experts -> ${result.domainEligibleCount} in "${category}"`
    );
    console.log(
      `Qualified     : ${result.ranked.length} specialists (>= ${thresholdStr}% match) in ${elapsedMs}ms`
    );
    console.log(`==================================================\n`);

    if (result.ranked.length === 0) {
      console.log(`Result: EXPIRED / UNMATCHED (0 specialists met the domain & skill criteria).\n`);
    } else {
      console.table(
        result.ranked.map((r) => ({
          Rank: `#${r.rank}`,
          Name: `${r.name} (${r.worker_id.slice(0, 6)})`,
          Tier: r.tier,
          "Exact %": `${r.exactSkillScore}%`,
          "Smart %": `${r.smartScore}%`,
          Queue: r.reserveStatus,
          "Matched Skills": r.matchedSkills.join(", "),
        }))
      );

      console.log(`Top Candidate Dispatch Breakdown:`);
      for (const top of result.ranked.slice(0, 5)) {
        console.log(
          `  #${top.rank} ${top.name} [${top.smartScore}%] -> ${top.rationale}` +
            (top.missingSkills.length ? ` (Gaps: ${top.missingSkills.join(", ")})` : "")
        );
      }
    }

    const again = await ask(`\nTest another task? (y/n): `);
    if (again.toLowerCase() !== "y") break;
  }

  rl.close();
}

main();