/**
 * Sidebar navigation per role. Items with `to: null` are planned for later
 * roadmap phases and render as disabled entries.
 */
export const NAVIGATION = {
  admin: {
    title: 'Admin',
    items: [
      { label: 'Dashboard', to: '/admin' },
      { label: 'Users', to: '/admin/users' },
      { label: 'Activity', to: '/admin/activity' },
      { label: 'Subjects', to: null, phase: 3 },
    ],
  },
  teacher: {
    title: 'Teacher',
    items: [
      { label: 'Dashboard', to: '/teacher' },
      { label: 'Lessons', to: null, phase: 3 },
      { label: 'Quizzes', to: null, phase: 4 },
      { label: 'Results', to: null, phase: 7 },
    ],
  },
  student: {
    title: 'Student',
    items: [
      { label: 'Dashboard', to: '/student' },
      { label: 'Lessons', to: null, phase: 5 },
      { label: 'My results', to: null, phase: 7 },
    ],
  },
};
