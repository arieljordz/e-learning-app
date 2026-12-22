import { useCallback, useEffect, useRef, useState } from 'react';
import { saveAnswers } from '../../services/attemptsService.js';

const RETRY_MS = 3_000;

const byQuestion = (answers) =>
  Object.fromEntries(answers.map((answer) => [answer.questionId, answer]));

/**
 * Keep a student's answers and save each one as it is chosen. One request runs
 * at a time; choices made meanwhile go in the next one. Failed saves are kept
 * and retried.
 *
 * `clientSeq` orders the choices for a question. It follows the clock, so a
 * later choice also wins when the quiz is open in two tabs.
 *
 * @param {{ id: string, answers: object[] }} attempt
 * @param {() => void} onClosed called when the server says the attempt has ended
 */
export function useAutosave(attempt, onClosed) {
  const attemptId = attempt.id;
  const [answers, setAnswers] = useState(() => byQuestion(attempt.answers));
  const [status, setStatus] = useState('saved');
  const latest = useRef(answers);
  const pending = useRef(new Map());
  const inFlight = useRef(null);
  const retryTimer = useRef(null);
  const mounted = useRef(true);
  const flushRef = useRef(null);

  const update = useCallback((next) => {
    latest.current = next;
    setAnswers(next);
  }, []);

  const send = useCallback(async () => {
    while (pending.current.size > 0) {
      setStatus('saving');
      const batch = [...pending.current.values()];
      try {
        const stored = await saveAnswers(attemptId, batch);
        for (const answer of batch) {
          if (pending.current.get(answer.questionId) === answer) {
            pending.current.delete(answer.questionId);
          }
        }
        // Another tab may have saved something newer.
        const newer = stored.filter(
          ({ questionId, clientSeq }) => clientSeq > (latest.current[questionId]?.clientSeq ?? 0),
        );
        if (newer.length > 0) update({ ...latest.current, ...byQuestion(newer) });
      } catch (error) {
        if (error.code === 'ATTEMPT_CLOSED') {
          pending.current.clear();
          onClosed();
          return true;
        }
        setStatus('error');
        if (mounted.current) retryTimer.current = setTimeout(() => flushRef.current(), RETRY_MS);
        return false;
      }
    }
    setStatus('saved');
    return true;
  }, [attemptId, onClosed, update]);

  /** Save what is still unsaved. Resolves to whether everything is stored. */
  const flush = useCallback(() => {
    clearTimeout(retryTimer.current);
    inFlight.current ??= send().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, [send]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(retryTimer.current);
    };
  }, []);

  const choose = useCallback(
    (questionId, selectedOptionId) => {
      const previous = latest.current[questionId]?.clientSeq ?? 0;
      const answer = {
        questionId,
        selectedOptionId,
        clientSeq: Math.max(Date.now(), previous + 1),
      };
      update({ ...latest.current, [questionId]: answer });
      pending.current.set(questionId, answer);
      flush();
    },
    [flush, update],
  );

  return { answers, status, choose, flush };
}
