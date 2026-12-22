/**
 * Sidebar navigation per role. Items with `to: null` are planned for later
 * roadmap phases and render as disabled entries. `end` marks items that are
 * active only on their exact path, not on nested pages.
 */
export const NAVIGATION = {
  admin: {
    title: 'Admin',
    items: [
      { label: 'Dashboard', to: '/admin', end: true },
      { label: 'Users', to: '/admin/users' },
      { label: 'Subjects', to: '/admin/subjects' },
      { label: 'Lessons', to: '/admin/lessons' },
      { label: 'Quizzes', to: '/admin/quizzes' },
      { label: 'Activity', to: '/admin/activity' },
    ],
  },
  teacher: {
    title: 'Teacher',
    items: [
      { label: 'Dashboard', to: '/teacher', end: true },
      { label: 'Subjects', to: '/teacher/subjects' },
      { label: 'Lessons', to: '/teacher/lessons' },
      { label: 'Quizzes', to: '/teacher/quizzes' },
      { label: 'Results', to: null, phase: 7 },
    ],
  },
  student: {
    title: 'Student',
    items: [
      { label: 'Dashboard', to: '/student', end: true },
      { label: 'Lessons', to: '/student/lessons' },
      { label: 'My results', to: null, phase: 7 },
    ],
  },
};
