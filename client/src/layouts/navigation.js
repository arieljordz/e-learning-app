import {
  Archive,
  Bell,
  BookOpen,
  ChartColumn,
  CircleUser,
  Folder,
  History,
  House,
  Library,
  ListChecks,
  School,
  Users,
} from 'lucide-react';

const home = (role) => ({ label: 'Home', to: `/${role}`, end: true, icon: House });
const profile = (role) => ({ label: 'Profile', to: `/${role}/profile`, icon: CircleUser });
const alerts = (role) => ({ label: 'Alerts', to: `/${role}/alerts`, icon: Bell });
const lessons = (role) => ({ label: 'Lessons', to: `/${role}/lessons`, icon: BookOpen });
const results = (role) => ({ label: 'Results', to: `/${role}/results`, icon: ChartColumn });
const classes = (role) => ({ label: 'Classes', to: `/${role}/classes`, icon: School });
const subjects = (role) => ({ label: 'Subjects', to: `/${role}/subjects`, icon: Folder });
const quizzes = (role) => ({ label: 'Quizzes', to: `/${role}/quizzes`, icon: ListChecks });
const questionBanks = (role) => ({
  label: 'Question banks',
  to: `/${role}/question-banks`,
  icon: Library,
});

/**
 * Navigation per role. `end` marks items that are active only on their exact
 * path, not on nested pages. The phone bar shows the items named in `phoneBar`;
 * the others go under "More" there. `Alerts` shows how many are unread.
 */
export const NAVIGATION = {
  admin: {
    title: 'Admin',
    items: [
      home('admin'),
      { label: 'Users', to: '/admin/users', icon: Users },
      classes('admin'),
      subjects('admin'),
      lessons('admin'),
      quizzes('admin'),
      questionBanks('admin'),
      results('admin'),
      { label: 'Activity', to: '/admin/activity', icon: History },
      { label: 'Backup', to: '/admin/backup', icon: Archive },
      alerts('admin'),
      profile('admin'),
    ],
    phoneBar: ['Home', 'Users', 'Lessons', 'Quizzes'],
  },
  teacher: {
    title: 'Teacher',
    items: [
      home('teacher'),
      classes('teacher'),
      subjects('teacher'),
      lessons('teacher'),
      quizzes('teacher'),
      questionBanks('teacher'),
      results('teacher'),
      alerts('teacher'),
      profile('teacher'),
    ],
    phoneBar: ['Home', 'Lessons', 'Quizzes', 'Results'],
  },
  student: {
    title: 'Student',
    items: [
      home('student'),
      lessons('student'),
      results('student'),
      alerts('student'),
      profile('student'),
    ],
    phoneBar: ['Home', 'Lessons', 'Results', 'Alerts', 'Profile'],
  },
};
