# Software Requirements Specification (SRS)

## 1. Purpose

Specify the requirements for a web-based e-learning application built with the MERN stack. Teachers manage learning content and assessments. Students consume lessons, complete timed quizzes, and review their results.

## 2. Product goals

- Make it simple for teachers to create and maintain learning materials.
- Let students read topic-based content and demonstrate understanding.
- Enforce configurable quiz time limits consistently.
- Calculate objective-question scores accurately on the server.
- Give students and teachers useful performance information.

## 3. Users and roles

### Admin
- Manage user accounts and roles.
- Activate/deactivate accounts.
- View platform-level records and configuration.

### Teacher
- Create and manage subjects or assigned subject areas.
- Create, edit, preview, publish, unpublish, and archive lessons.
- Create quizzes and questions for lessons.
- Configure duration and passing score.
- View results for their students/classes and lessons.

### Student
- View lessons made available or assigned to them.
- Read lesson content.
- Start and complete quizzes within the time limit.
- View their own scores and attempt history.

## 4. Functional requirements

### FR-01 Authentication
- Users can log in and log out.
- Passwords are stored as secure hashes.
- Protected APIs require valid authentication.
- Role and resource ownership are checked by the backend.

### FR-02 User management
- Admin can create, update, activate, and deactivate accounts.
- Teachers can create student accounts in their classes and reset the passwords of students they created (decision P-52).
- Users can view and update permitted profile fields.
- Students cannot change their own role.

### FR-03 Subject management
- Authorized teachers/admins can create, update, list, and archive subjects.
- Subjects can be used to categorize lessons.

### FR-04 Lesson management
- Teachers can create, edit, preview, publish, unpublish, and archive lessons.
- Lesson fields include title, description, content, subject, owner, status, and timestamps.
- Students can read only lessons available to them and in a published state.
- Lesson content supports safe rich text. Images are uploaded through Cloudinary, and YouTube videos can be embedded (decision P-43).

### FR-05 Quiz management
- Teachers can create and manage quizzes associated with lessons.
- Quiz configuration includes duration in seconds, passing percentage, publication state, and question ordering.
- A lesson may have one or more quizzes.
- MVP supports multiple-choice and true/false questions. Version 2 adds fill-in-the-blank questions (decision P-32) and essays graded by the teacher (decision P-42).

### FR-06 Question management
- Teachers can add, edit, remove, and reorder questions.
- Questions contain prompt, type, options where applicable, correct answer, points, and optional explanation.
- Validation prevents malformed questions and invalid answer keys.

### FR-07 Quiz attempts
- A student starts an attempt through the API.
- The server records start time and expiration time.
- The student can save answers while the attempt is active.
- A student can submit before expiry.
- The server automatically finalizes an attempt when its deadline has passed.
- Refreshing the page does not restart the timer.
- Attempt ownership is verified for all attempt operations.

### FR-08 Scoring
- The server evaluates objective answers.
- Unanswered questions receive zero points unless a future policy explicitly says otherwise.
- The server calculates earned points, total possible points, percentage, and pass/fail.
- The client cannot submit its own score or correctness flags.
- The final result is stored with the attempt.

### FR-09 Student results
- Students can view only their own results and attempt history.
- Result details show score, percentage, pass/fail, submission time, and permitted feedback.
- Correct answers and explanations are shown only after submission if teacher settings permit.

### FR-10 Teacher reporting
- Teachers can view results for their own lessons/quizzes and authorized students.
- Reports include participation, scores, averages, and individual attempt details.
- Results can be filtered and paginated.
- Version 3 adds an analysis of each question and of each class (decision P-48).

## 5. Non-functional requirements

- Security: server-side authentication, authorization, validation, and safe content rendering.
- Reliability: server is authoritative for timing and scoring.
- Performance: paginate potentially large lists and index common queries.
- Usability: responsive and accessible interfaces.
- Maintainability: modular backend and feature-oriented frontend.
- Observability: structured logs and safe operational error reporting.
- Privacy: collect only necessary student information and restrict access to educational records.
- Compatibility: current major desktop and mobile browsers.

## 6. MVP acceptance criteria

- Teacher can create and publish a lesson.
- Teacher can attach a quiz with multiple-choice and true/false questions.
- Student can open a published lesson and start a quiz.
- A configured five-minute quiz expires after five minutes according to the server deadline.
- Reloading the page does not reset the deadline.
- Student answers are saved and can be recovered during an active attempt.
- The server grades the submitted answers and stores the final result.
- Student can view their own score.
- Teacher can view results for their own quizzes.
- Students cannot obtain answer keys before submission.
- Unauthorized users cannot read or modify protected resources.

## 7. Out of scope for MVP

- Live classes and video conferencing.
- Payments and subscriptions.
- AI-generated lessons or questions.
- Essay auto-grading.
- Gamification. (Version 2 adds certificates and notifications, decisions P-44 and P-45; Version 3 adds points, badges, and leaderboards, P-46 and P-47.)
- Native mobile applications.
- Offline synchronization.
- Advanced question banks and adaptive testing. (Version 3 adds question banks and random selection, decisions P-49 and P-50.)

## 8. Assumptions and decisions to confirm

- The first release is a responsive web application.
- The quiz timer starts when the student selects Start Quiz, not when they open the lesson.
- The initial assessment types are multiple-choice and true/false.
- Whether students may retake a quiz is configurable or decided per quiz.
- Class enrollment rules are in decision P-38. Lesson assignment rules are in decision P-39.
- A teacher's result visibility is limited to their own authorized learning groups/content.

**Resolved (2026-12-21):** these items and the other Phase 0 questions are decided in [DECISIONS.md](DECISIONS.md). Retakes use per-quiz `maxAttempts` (default 1). In MVP, any published lesson is visible to all active students; since Version 2 a lesson can be limited to classes (P-39). Teachers see results for quizzes they own.
