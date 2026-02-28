import fs from 'fs';
import path from 'path';
import type { AssignmentInfo, CourseInfo, LectureInfo, Slide, Lecture } from '@studybuddy/shared';

/**
 * Parses a .txt file with slide markers:
 *   --- slide 1 ---
 *   content...
 *   --- slide 2 ---
 *   content...
 *
 * If no markers found, treats entire file as one slide.
 */
function parseTxtSlides(content: string): Slide[] {
  const slideRegex = /---\s*slide\s+(\d+)\s*---/gi;
  const slides: Slide[] = [];
  let match: RegExpExecArray | null;
  const markers: { slideNumber: number; index: number }[] = [];

  while ((match = slideRegex.exec(content)) !== null) {
    markers.push({ slideNumber: parseInt(match[1], 10), index: match.index + match[0].length });
  }

  if (markers.length === 0) {
    // No markers — treat whole file as slide 1
    const text = content.trim();
    if (text) slides.push({ slideNumber: 1, text });
    return slides;
  }

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].index;
    const end = i + 1 < markers.length ? content.lastIndexOf('---', markers[i + 1].index) : content.length;
    const text = content.slice(start, end).trim();
    if (text) {
      slides.push({ slideNumber: markers[i].slideNumber, text });
    }
  }

  return slides;
}

/**
 * Extract text per page from a PDF. Each page = one slide.
 */
async function parsePdfSlides(filePath: string): Promise<Slide[]> {
  try {
    // Dynamic import for pdf-parse (CommonJS module)
    const pdfParse = (await import('pdf-parse')).default;
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);

    // pdf-parse doesn't give per-page text easily. We split on form-feed characters
    // or page markers. Fallback: split by double newlines if pages not separated.
    const rawText: string = data.text;

    // Try form-feed split first
    const ffPages = rawText.split('\f').filter((p: string) => p.trim().length > 0);

    if (ffPages.length > 1) {
      return ffPages.map((text: string, i: number) => ({ slideNumber: i + 1, text: text.trim() }));
    }

    // Fallback: split by large whitespace gaps (rough heuristic for pages)
    const bigGapPages = rawText.split(/\n{4,}/).filter((p: string) => p.trim().length > 0);
    if (bigGapPages.length > 1) {
      return bigGapPages.map((text: string, i: number) => ({ slideNumber: i + 1, text: text.trim() }));
    }

    // Last resort: one "slide" per ~500 words
    const words = rawText.split(/\s+/);
    const slides: Slide[] = [];
    const chunkSize = 500;
    for (let i = 0; i < words.length; i += chunkSize) {
      slides.push({
        slideNumber: slides.length + 1,
        text: words.slice(i, i + chunkSize).join(' '),
      });
    }
    return slides.length > 0 ? slides : [{ slideNumber: 1, text: rawText.trim() }];
  } catch (err) {
    console.error(`[lectureStore] Failed to parse PDF ${filePath}:`, err);
    return [{ slideNumber: 1, text: `[PDF extraction failed for ${path.basename(filePath)}]` }];
  }
}

export class LectureStore {
  private lectures = new Map<string, Lecture>(); // key: `${courseId}/${lectureId}`

  constructor(private lectureRoot: string) {}

  /** Scan the lecture root directory and load all lectures */
  async scan(): Promise<void> {
    this.lectures.clear();
    console.log(`[lectureStore] Scanning ${this.lectureRoot}`);

    if (!fs.existsSync(this.lectureRoot)) {
      console.warn(`[lectureStore] Lecture root not found: ${this.lectureRoot}`);
      return;
    }

    const courses = fs.readdirSync(this.lectureRoot, { withFileTypes: true })
      .filter(d => d.isDirectory());

    for (const courseDir of courses) {
      const coursePath = path.join(this.lectureRoot, courseDir.name);
      const lecturesSubdir = path.join(coursePath, 'lectures');
      if (!fs.existsSync(lecturesSubdir)) continue;
      const lectureDirs = fs.readdirSync(lecturesSubdir, { withFileTypes: true })
        .filter(d => d.isDirectory());

      for (const lectureDir of lectureDirs) {
        const lecturePath = path.join(lecturesSubdir, lectureDir.name);
        const slides = await this.loadSlides(lecturePath);
        if (slides.length > 0) {
          const key = `${courseDir.name}/${lectureDir.name}`;
          this.lectures.set(key, {
            courseId: courseDir.name,
            lectureId: lectureDir.name,
            slides,
          });
          console.log(`[lectureStore] Loaded ${key}: ${slides.length} slides`);
        }
      }
    }

    console.log(`[lectureStore] Total lectures loaded: ${this.lectures.size}`);
  }

  private async loadSlides(lecturePath: string): Promise<Slide[]> {
    const files = fs.readdirSync(lecturePath);

    // Prefer .txt first, then .pdf
    const txtFile = files.find(f => f.toLowerCase().endsWith('.txt'));
    if (txtFile) {
      const content = fs.readFileSync(path.join(lecturePath, txtFile), 'utf-8');
      return parseTxtSlides(content);
    }

    const pdfFile = files.find(f => f.toLowerCase().endsWith('.pdf'));
    if (pdfFile) {
      return parsePdfSlides(path.join(lecturePath, pdfFile));
    }

    console.warn(`[lectureStore] No slides found in ${lecturePath}`);
    return [];
  }

  getLecture(courseId: string, lectureId: string): Lecture | undefined {
    return this.lectures.get(`${courseId}/${lectureId}`);
  }

  getCourses(): CourseInfo[] {
    const courseMap = new Map<string, LectureInfo[]>();

    for (const lecture of this.lectures.values()) {
      if (!courseMap.has(lecture.courseId)) {
        courseMap.set(lecture.courseId, []);
      }
      courseMap.get(lecture.courseId)!.push({
        id: lecture.lectureId,
        name: lecture.lectureId,
        slideCount: lecture.slides.length,
      });
    }

    return Array.from(courseMap.entries()).map(([id, lectures]) => {
      const assignmentsDir = path.join(this.lectureRoot, id, 'assignments');
      const assignments: AssignmentInfo[] = fs.existsSync(assignmentsDir)
        ? fs.readdirSync(assignmentsDir)
            .filter(f => f.endsWith('.md'))
            .sort()
            .map(f => {
              const assignmentId = f.replace(/\.md$/i, '');
              return { id: assignmentId, name: assignmentId };
            })
        : [];

      const metaPath = path.join(this.lectureRoot, id, 'course.json');
      const meta = fs.existsSync(metaPath)
        ? JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
        : {};

      return {
        id,
        name: meta.name || id,
        code: meta.code || id,
        term: meta.term || '',
        description: meta.description || '',
        lectures: lectures.sort((a, b) => a.id.localeCompare(b.id)),
        assignments,
        assignmentCount: assignments.length,
      };
    });
  }

  /** Get raw markdown content for an assignment (for assignment-mode tutor). */
  getAssignmentContent(courseId: string, assignmentId: string): string | null {
    const filePath = path.join(this.lectureRoot, courseId, 'assignments', `${assignmentId}.md`);
    if (!fs.existsSync(filePath)) return null;
    try {
      return fs.readFileSync(filePath, 'utf-8');
    } catch {
      return null;
    }
  }

  getAllSlideChunks() {
    const chunks: Array<{ courseId: string; lectureId: string; slideNumber: number; text: string }> = [];
    for (const lecture of this.lectures.values()) {
      for (const slide of lecture.slides) {
        chunks.push({
          courseId: lecture.courseId,
          lectureId: lecture.lectureId,
          slideNumber: slide.slideNumber,
          text: slide.text,
        });
      }
    }
    return chunks;
  }
}
