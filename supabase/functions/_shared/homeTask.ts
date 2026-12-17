// Home tasks (2026-12-17): what a candidate may hand in on /task/<code>, and the
// words for the database's refusals. Kept in step with src/lib/homeTask.ts.

export const HOME_TASK_BUCKET = "candidate-attachments";
export const BRIEF_BUCKET = "job-files";

const MB = 1024 * 1024;

/** File kinds a home task takes, by extension. SVG and HTML are left out on
 *  purpose: they can carry scripts when opened from a link. */
const DOCS = [
  "pdf", "doc", "docx", "odt", "rtf", "txt", "md", "pages",
  "xls", "xlsx", "ods", "csv", "numbers",
  "ppt", "pptx", "odp", "key",
  "png", "jpg", "jpeg", "gif", "webp", "heic",
  "zip",
];
const AUDIO = ["mp3", "m4a", "wav", "ogg", "aac"];
const VIDEO = ["mp4", "mov", "m4v", "webm"];

export const HOME_TASK_FILE_LABEL =
  "Documents, spreadsheets, slides, images or a ZIP up to 25 MB, audio up to 100 MB, video up to 500 MB";

export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name || "");
  return m ? m[1].toLowerCase() : "";
}

export function homeTaskLimit(ext: string): number {
  if (VIDEO.includes(ext)) return 500 * MB;
  if (AUDIO.includes(ext)) return 100 * MB;
  return 25 * MB;
}

/** Why this file can't be handed in, or null when it can. */
export function homeTaskFileProblem(name: string, size: number): string | null {
  const ext = extOf(name);
  if (![...DOCS, ...AUDIO, ...VIDEO].includes(ext)) return `This file type isn't taken. ${HOME_TASK_FILE_LABEL}.`;
  if (!Number.isFinite(size) || size <= 0) return "That file is empty.";
  if (size > homeTaskLimit(ext)) {
    return `That file is too big. ${ext && VIDEO.includes(ext) ? "Videos" : AUDIO.includes(ext) ? "Audio files" : "Files"} can be up to ${Math.round(homeTaskLimit(ext) / MB)} MB.`;
  }
  return null;
}

export const CODE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;

export function normalCode(v: unknown): string | null {
  const c = String(v ?? "").trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}

/** The candidate-facing sentence for a refusal from home_task_public_submit. */
export function submitErrorText(code: string | undefined, message: string | undefined): string {
  switch (code) {
    case "GHT02":
      return "This home task is closed, so it can't take work any more.";
    case "GHT03":
      return "The deadline has passed or the team has already reviewed your work, so it can't be changed.";
    case "GHT04":
      // The database's own sentences for bad input are written for candidates.
      return message && message.length < 120 ? message : "Something in what you sent couldn't be taken.";
    case "GHT05":
      return "This link doesn't open a home task.";
    default:
      return "Your work couldn't be sent. Try again.";
  }
}
