import { sanitizeLessonHtml } from '../lessons/lessonContent.js';

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const STYLES = `
body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1f2937;background:#fff}
article{border-top:2px solid #d1d5db;margin-top:2rem}
.note{color:#4b5563;font-size:.9rem}
.quiz{background:#f3f4f6;padding:.5rem 1rem;border-radius:.5rem}
.correct{color:#166534}
blockquote{border-left:4px solid #9ca3af;margin-left:0;padding-left:1rem}
pre{background:#e5e7eb;padding:.75rem;overflow:auto}`;

/** Typed questions list their accepted answers, all of them correct. Essays have neither. */
const toChoices = ({ options = [], correctOptionId, acceptedAnswers }) =>
  acceptedAnswers
    ? acceptedAnswers.map((text) => ({ text, isCorrect: true }))
    : options.map(({ id, text }) => ({ text, isCorrect: id === correctOptionId }));

function renderQuestion(question) {
  const { prompt, explanation } = question;
  const items = toChoices(question).map(({ text, isCorrect }) =>
    isCorrect
      ? `<li class="correct"><strong>${escapeHtml(text)}</strong> (correct)</li>`
      : `<li>${escapeHtml(text)}</li>`,
  );
  return `<li><p>${escapeHtml(prompt)}</p><ul>${items.join('')}</ul>
<p class="note">${escapeHtml(explanation)}</p></li>`;
}

const renderQuiz = (quiz) => `<section class="quiz"><h3>Quiz: ${escapeHtml(quiz.title)}</h3>
<p class="note">${quiz.questions.length} questions, ${quiz.durationSeconds / 60} minutes, ${quiz.passingScorePercent}% to pass, ${quiz.maxAttempts} attempt(s)</p>
<ol>${quiz.questions.map(renderQuestion).join('\n')}</ol></section>`;

const renderLesson = (lesson, id) => `<article id="${id}"><h2>${escapeHtml(lesson.title)}</h2>
<p class="note">${escapeHtml([lesson.type, lesson.category].filter(Boolean).join(', '))}: ${escapeHtml(lesson.description)}</p>
${sanitizeLessonHtml(lesson.content)}
${lesson.quizzes.map(renderQuiz).join('\n')}</article>`;

/** One page with every lesson and marked answer. `subjects` comes from parseContent(). */
export function renderReviewPage(subjects) {
  const contents = [];
  const body = [];
  subjects.forEach((subject, s) => {
    const links = subject.lessons.map(
      (lesson, l) => `<li><a href="#l${s}-${l}">${escapeHtml(lesson.title)}</a></li>`,
    );
    contents.push(`<li>${escapeHtml(subject.name)}<ul>${links.join('')}</ul></li>`);
    body.push(
      `<h1>${escapeHtml(subject.name)}</h1><p>${escapeHtml(subject.description)}</p>`,
      ...subject.lessons.map((lesson, l) => renderLesson(lesson, `l${s}-${l}`)),
    );
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Content review</title><style>${STYLES}</style></head>
<body><p><strong>Contains the answer keys. Do not share with students.</strong></p>
<ul>${contents.join('')}</ul>
${body.join('\n')}</body></html>
`;
}
