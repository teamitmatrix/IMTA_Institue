import type { CourseSlug, NavItem } from "@/types/content";
import { getCourseBySlug } from "@/data/courses";
import { courseProgram } from "@/data/programs";

const popularCourseSlugs: CourseSlug[] = [
  "ai-for-students",
  "prompt-engineering",
  "ai-automation-and-agents",
  "ai-for-job-seekers",
  "ai-in-daily-life",
];

function courseName(slug: CourseSlug): string {
  const course = getCourseBySlug(slug);
  if (!course) throw new Error(`Footer links to unknown course "${slug}".`);
  return course.name;
}

/** Header nav. Links to pages, like the footer (fix list item 16); homepage anchors still work. */
export const mainNav: NavItem[] = [
  { label: "Courses", href: "/courses" },
  { label: "Flagship", href: "/flagship" },
  { label: "Curriculum", href: "/flagship#curriculum" },
  { label: "For teams", href: "/for-teams" },
  { label: "FAQ", href: "/faq" },
  { label: "Explore AI", href: "/explore" },
];

export const applyHref = "/apply";

export const footerNav: { title: string; items: NavItem[] }[] = [
  {
    title: "Popular courses",
    // Labels come from the catalog so they always match the course names.
    items: popularCourseSlugs.map((slug) => ({ label: courseName(slug), href: `/courses/${slug}` })),
  },
  {
    title: "Programs",
    items: [
      { label: "AI for Professionals", href: "/flagship" },
      { label: "All courses", href: "/courses" },
      { label: "Curriculum", href: "/flagship#curriculum" },
      { label: "For teams", href: "/for-teams" },
      { label: "Explore AI", href: "/explore" },
      { label: "Course finder", href: "/explore#course-finder" },
    ],
  },
  {
    title: "Institute",
    items: [
      { label: "About IMTA", href: "/about" },
      { label: "FAQ", href: "/faq" },
      { label: "Apply", href: "/apply" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
    ],
  },
];

/** Enrolment programs open the preselected form; other courses open their own waitlist form. */
export function applyHrefFor(courseSlug: CourseSlug): string {
  const program = courseProgram[courseSlug];
  return program ? `/apply?program=${program}` : `/courses/${courseSlug}#apply`;
}
