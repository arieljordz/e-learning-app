/** "Grade 7, Rizal", or only the name when there is no section. */
export const classTitle = ({ name, section }) => (section ? `${name}, ${section}` : name);

export const countStudents = (count) => `${count} ${count === 1 ? 'student' : 'students'}`;
