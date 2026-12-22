import {
  Award,
  BookOpen,
  CircleCheck,
  Bell,
  ListChecks,
  Medal,
  PenLine,
  RotateCcw,
} from 'lucide-react';

/** Text, icon, and page for each type of notification. */
const TYPES = {
  lesson_published: {
    icon: BookOpen,
    text: 'New lesson',
    to: (role, id) => `/${role}/lessons/${id}`,
  },
  quiz_published: {
    icon: ListChecks,
    text: 'New quiz',
    to: (role, id) => `/${role}/quizzes/${id}`,
  },
  quiz_graded: {
    icon: CircleCheck,
    text: 'Your quiz was graded',
    to: (role, id) => `/${role}/attempts/${id}`,
  },
  extra_attempts: {
    icon: RotateCcw,
    text: 'You can take this quiz again',
    to: (role, id) => `/${role}/quizzes/${id}`,
  },
  certificate_earned: {
    icon: Award,
    text: 'You earned a certificate',
    to: (role, id) => `/${role}/certificates/${id}`,
  },
  badge_earned: {
    icon: Medal,
    text: 'You earned a badge',
    to: (role) => `/${role}/achievements`,
  },
  grading_needed: {
    icon: PenLine,
    text: 'Written answers to grade',
    to: (role, id) => `/${role}/results?quizId=${id}&needsGrading=true`,
  },
};

/** The API may be newer than this page and send a type it doesn't know. */
const UNKNOWN = { icon: Bell, text: 'News', to: (role) => `/${role}` };

export function describeAlert({ type, targetId }, role) {
  const { icon, text, to } = TYPES[type] ?? UNKNOWN;
  return { icon, text, to: to(role, targetId) };
}
