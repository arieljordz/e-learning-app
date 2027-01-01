# MongoDB Database Design

## 1. Collections

Recommended initial collections:
- `users`
- `classes`
- `subjects`
- `lessons`
- `quizzes`
- `questionBanks`
- `quizAttempts`
- `attemptAllowances`
- `notifications`
- `studentProgress` (optional for MVP; can be derived from attempts and lesson activity initially)

Use Mongoose ObjectId references for relationships. Store timestamps in UTC.

## 2. Users

```javascript
{
  _id: ObjectId,
  firstName: String,
  lastName: String,
  email: String,          // normalized, unique index
  passwordHash: String,
  role: "admin" | "teacher" | "student",
  isActive: Boolean,
  mustChangePassword: Boolean, // set while the password is a temporary one
  createdBy: ObjectId,         // User; null for scripts and accounts older than P-52
  passwordChangedAt: Date,     // access tokens issued before this are rejected
  showOnLeaderboards: Boolean, // students; default false (P-47)
  lastLoginAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

Never return `passwordHash` in API responses (it is `select: false` and serialized through an explicit DTO).

### Sessions (implemented, Phase 2)

```javascript
{
  _id: ObjectId,
  userId: ObjectId,       // User
  tokenHash: String,      // SHA-256 of the refresh token; unique index
  expiresAt: Date,        // TTL index removes expired sessions
  revokedAt: Date,        // logout, password change, deactivation, or rotation
  replacedAt: Date,       // set on rotation; used for reuse detection
  userAgent: String,
  ip: String,
  createdAt: Date,
  updatedAt: Date
}
```

### Maintenance (backup and restore, P-53)

Two documents: `lock` exists while changes are paused (`kind`, `lockId`, `phase`, `heartbeatAt`), and `lastRestore` describes the last finished restore. Collections named `__restore_<id>_…` belong to a restore that is running; the server removes any others when it starts.

A new collection with real data must be added to `server/src/modules/backup/backupCollections.js`, or backups won't have it. When stored data changes shape, raise `FORMAT_VERSION` in `backupFormat.js` and add a step to `backupUpgrades.js`, so older backups can still be restored.

### Audit logs (implemented, Phase 2)

```javascript
{
  _id: ObjectId,
  actorId: ObjectId | null, // null for system scripts or unknown accounts
  action: String,           // e.g. "auth.login", "user.deactivated"
  targetType: "user" | "session" | "subject" | "lesson" | "quiz" | "class" | null,
  targetId: ObjectId | null,
  metadata: Object,         // never passwords, tokens, or answer keys
  ip: String,
  createdAt: Date
}
```

Indexes: `createdAt`, `actorId + createdAt`, `action + createdAt`. Retention policy to be decided before production.

## 3. Subjects

```javascript
{
  _id: ObjectId,
  name: String,
  description: String,
  createdBy: ObjectId,    // User
  isArchived: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

## 4. Lessons

```javascript
{
  _id: ObjectId,
  title: String,
  description: String,
  content: String,        // sanitized HTML (allowlist applied on every write); images are links to Cloudinary
  type: "lesson" | "story" | "topic",
  category: String,       // optional free text
  subjectId: ObjectId,    // Subject
  teacherId: ObjectId,    // User
  classIds: [ObjectId],   // Class; empty or missing means every student
  status: "draft" | "published" | "archived",
  publishedAt: Date | null, // set only while published
  createdAt: Date,
  updatedAt: Date
}
```

There is no `slug`: URLs use the id. Writes use optimistic concurrency (`__v`), so overlapping saves fail with a conflict.

Do not treat lesson reading time as the quiz duration. Quiz duration belongs to quiz configuration.

## 5. Quizzes

For the initial version, questions may be embedded in the quiz document to simplify editing and publishing. Keep the quiz document within MongoDB's document-size limit. If very large quizzes become necessary, move questions into a separate collection.

```javascript
{
  _id: ObjectId,
  lessonId: ObjectId,
  teacherId: ObjectId,
  title: String,
  instructions: String,
  durationSeconds: Number,  // e.g. 300 for five minutes
  passingScorePercent: Number,
  maxAttempts: Number,      // default 1
  showAnswersAfterSubmit: Boolean, // default false
  shuffleQuestions: Boolean, // default false
  shuffleOptions: Boolean,   // default false; multiple choice only
  awardsCertificate: Boolean, // default false
  questionsPerAttempt: Number, // null asks every question (P-50)
  questions: [
    {
      _id: ObjectId,
      type: "multiple_choice" | "true_false" | "fill_blank" | "essay",
      prompt: String,
      options: [
        { id: String, text: String }
      ],
      correctOptionId: String,   // not for fill_blank or essay
      acceptedAnswers: [String], // fill_blank only
      points: Number,
      explanation: String
    }
  ],
  status: "draft" | "published" | "archived",
  publishedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

For true/false questions, use two stable option IDs and a correct option ID. Do not rely on display text as the answer identifier. Fill-in-the-blank questions have no options; typed answers are compared as described in decision P-32. Essays have neither options nor an answer key (P-42).

## 6. Quiz attempts

`questionSnapshot` keeps the questions and options in the order this student sees, shuffled or not.

```javascript
{
  _id: ObjectId,
  studentId: ObjectId,
  quizId: ObjectId,
  attemptNumber: Number,    // 1, 2, ... per student and quiz
  quizSnapshot: {
    title: String,
    passingScorePercent: Number,
    showAnswersAfterSubmit: Boolean,
    certificate: { lessonTitle: String, teacherName: String } // only if the quiz gives certificates
  },
  status: "in_progress" | "submitted" | "expired",
  startedAt: Date,
  expiresAt: Date,
  submittedAt: Date,
  questionSnapshot: [
    {
      questionId: ObjectId,
      type: String,
      prompt: String,
      options: [{ id: String, text: String }],
      correctOptionId: String,   // server-only; never included in student DTO
      acceptedAnswers: [String], // server-only, like correctOptionId
      points: Number,
      explanation: String
    }
  ],
  answers: [
    {
      questionId: ObjectId,
      selectedOptionId: String, // or, for fill_blank and essay:
      text: String,
      clientSeq: Number,    // highest wins (P-11)
      savedAt: Date
    }
  ],
  result: {                 // null until finalized, then changed only once, by grading essays
    earnedPoints: Number,
    totalPoints: Number,
    percentage: Number,     // null while needsGrading
    passed: Boolean,        // null while needsGrading
    needsGrading: Boolean,  // missing on results older than essays, meaning false
    correctCount: Number,
    answeredCount: Number,
    questionCount: Number
  },
  // Only after essays were graded:
  essayGrades: [{ questionId: ObjectId, points: Number, comment: String }],
  gradedBy: ObjectId,
  gradedAt: Date,
  createdAt: Date,
  updatedAt: Date
}
```

`__v` increases with every answer save and with finalization. Updates apply only if it is unchanged, so a save and a submit at the same moment can't lose an answer.

The schema above is conceptual. Ensure correct answers remain server-only. Student-facing serializers must explicitly select safe fields rather than returning the raw attempt document.

Store enough snapshot data to preserve historical grading even if a teacher edits the source quiz. Consider storing a quiz version or content hash.

### Question banks

`questionBanks` holds questions to copy into quizzes (P-49): `title`, `description`, `teacherId`, `questions` (the same shape as in a quiz, at most 300), `isArchived`, and timestamps. Quizzes keep no link to a bank.

### Points and badges

Not stored: they are worked out from `quizAttempts` when needed (P-46), and so are leaderboards and analytics.

### Certificates

A certificate is not stored separately: it is an attempt with `quizSnapshot.certificate` and `result.passed` (P-44).

### Extra attempts

`attemptAllowances` holds what one student gets on top of the quiz's `maxAttempts` (P-41): `quizId`, `studentId`, `extraAttempts` (0 to 20), and timestamps.

## 7. Student progress (optional)

```javascript
{
  _id: ObjectId,
  studentId: ObjectId,
  lessonId: ObjectId,
  status: "not_started" | "in_progress" | "completed",
  firstOpenedAt: Date,
  completedAt: Date,
  updatedAt: Date
}
```

Progress can initially be derived from lesson activity and submitted attempts. Add this collection when explicit lesson completion tracking is needed.

## 8. Classes

```javascript
{
  _id: ObjectId,
  name: String,
  section: String,        // may be empty
  teacherId: ObjectId,    // User
  studentIds: [ObjectId], // User; at most 200
  hasLeaderboard: Boolean, // default false (P-47)
  isArchived: Boolean,
  createdAt: Date,
  updatedAt: Date
}
```

Students are added and removed with atomic updates, so simultaneous changes can't lose a student.

## 9. Notifications

```javascript
{
  _id: ObjectId,
  userId: ObjectId,    // who receives it
  type: "lesson_published" | "quiz_published" | "quiz_graded" | "extra_attempts" | "certificate_earned" | "badge_earned" | "grading_needed",
  targetId: ObjectId,  // lesson, quiz, or attempt, depending on the type
  title: String,       // of the lesson or quiz, or names of badges
  readAt: Date,        // null while unread
  notifiedAt: Date
}
```

A user has at most one per type and target. They are deleted after 90 days (P-45).

## 10. Relationships

- User (teacher) 1-to-many Classes.
- Class many-to-many Users (students).
- Lesson many-to-many Classes (assignments).
- User (teacher) 1-to-many Lessons.
- Subject 1-to-many Lessons.
- Lesson 1-to-many Quizzes.
- Quiz 1-to-many student QuizAttempts.
- User (student) 1-to-many QuizAttempts.
- Student and Lesson 1-to-1 or 1-to-many progress records, depending on tracking design.

## 11. Suggested indexes

- `users.email`: unique.
- `users.role + isActive + createdAt` (admin user list).
- `users.createdBy + createdAt` (hourly limit on creating accounts).
- `sessions.tokenHash`: unique; `sessions.expiresAt`: TTL.
- `classes.teacherId + name + section`: unique among active classes, ignoring case (partial index with collation).
- `classes.teacherId + isArchived + name`.
- `classes.studentIds + isArchived` (a student's classes).
- `subjects.name`: unique among active subjects, ignoring case (partial index with collation).
- `subjects.isArchived + name`.
- `lessons.teacherId + status + updatedAt`.
- `lessons.status + publishedAt` (student list).
- `lessons.subjectId + status + publishedAt`.
- `quizzes.lessonId + status`.
- `quizzes.teacherId + status + updatedAt`.
- `questionBanks.teacherId + isArchived + updatedAt`.
- `attemptAllowances.quizId + studentId`: unique.
- `quizAttempts.studentId + startedAt`.
- `quizAttempts.studentId + quizId`, unique while `in_progress` (one active attempt, P-09).
- `quizAttempts.studentId + quizId + attemptNumber`, unique (simultaneous starts can't exceed `maxAttempts`).
- `quizAttempts.expiresAt`, only `in_progress` (background expiry).
- `quizAttempts.quizId + startedAt` (teacher results and quiz summaries), and a small partial copy of it for attempts waiting for a grade.
- `notifications.userId + type + targetId`: unique; `notifications.userId + notifiedAt`; `notifications.notifiedAt`: TTL of 90 days.

Index choices must be validated against actual query patterns. Do not add a unique active-attempt constraint if concurrent or multiple attempts are intentionally allowed.

## 12. Data integrity rules

- Validate all referenced IDs and resource ownership.
- Prevent students from changing attempt ownership.
- Prevent client writes to score/result fields.
- Finalize attempts atomically where practical.
- Make submission idempotent.
- Retain historical attempt snapshots.
- Define retention and deletion rules for student records before production.
