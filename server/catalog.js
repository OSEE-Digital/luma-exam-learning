import { readFileSync, existsSync } from "node:fs";
import { validateCoursePack } from "./content-validation.js";
import { resolveAudio } from "./audio.js";
import { units as legacyUnits, lessons as legacyLessons } from "./content.js";
const metadata = JSON.parse(
  readFileSync(
    new URL("../content/exams/catalog.json", import.meta.url),
    "utf8",
  ),
);
export const examCourses = metadata.map((c) => {
  const path = new URL(`../content/exams/packs/${c.id}.json`, import.meta.url);
  if (!existsSync(path))
    return { ...c, availability: "planned", units: [], lessons: [] };
  const pack = validateCoursePack(JSON.parse(readFileSync(path, "utf8")), c.id);
  const stimuli = new Map(pack.stimuli.map((s) => [s.id, s]));
  return {
    ...c,
    revision: pack.revision,
    availability: "preview",
    coverageNote: pack.coverageNote,
    provenance: pack.provenance,
    units: pack.units.map((u, i) => ({ ...u, number: i + 1 })),
    lessons: pack.lessons.map((l, i) => ({
      ...l,
      courseId: c.id,
      revision: pack.revision,
      index: i,
      number: i + 1,
      questions: l.questions.map((q) => ({
        ...q,
        ...(q.audio ? { audio: resolveAudio(q.audio.assetId) } : {}),
        ...(q.stimulusIds
          ? { stimuli: q.stimulusIds.map((id) => ({ ...stimuli.get(id) })) }
          : {}),
      })),
    })),
  };
});
export const legacyCourse = {
  id: "foundation-a1",
  family: "foundation",
  name: "Prototipe English A1",
  badge: "A1",
  color: "green",
  description:
    "Prototipe awal Sinau, dipertahankan agar progress lama tetap bisa dipakai.",
  coverageNote: "Arsip prototipe Bahasa Inggris umum, bukan course ujian.",
  examVersion: "legacy-a1",
  revision: "v1",
  availability: "legacy",
  roadmap: [],
  units: legacyUnits,
  lessons: legacyLessons.map((l) => ({
    ...l,
    courseId: "foundation-a1",
    revision: "v1",
  })),
};
export const allCourses = [legacyCourse, ...examCourses];
export const findCourse = (id) => allCourses.find((c) => c.id === id);
export const findLesson = (id) =>
  allCourses.flatMap((c) => c.lessons).find((l) => l.id === id);
export function publicCourse(c, completed = new Set()) {
  return {
    id: c.id,
    family: c.family,
    name: c.name,
    badge: c.badge,
    color: c.color,
    description: c.description,
    coverageNote: c.coverageNote,
    examVersion: c.examVersion,
    revision: c.revision ?? null,
    availability: c.availability,
    roadmap: [...c.roadmap],
    lessonCount: c.lessons.length,
    questionCount: c.lessons.reduce((n, l) => n + l.questions.length, 0),
    completedLessons: c.lessons.filter((l) => completed.has(l.id)).length,
  };
}
