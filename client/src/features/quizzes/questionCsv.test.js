import { describe, expect, it } from 'vitest';
import { parseCsv, readTextFile, toCsv } from '../../utils/csv.js';
import { questionsFromCsv, questionsToCsv, TEMPLATE_CSV } from './questionCsv.js';

const HEADER = 'Type,Question,Points,Answer,Option A,Option B,Option C,Explanation';
const read = (...rows) => questionsFromCsv([HEADER, ...rows].join('\n'), { max: 100 });

describe('csv', () => {
  it('round-trips quotes, separators, line breaks, and formula-like text', () => {
    const rows = [
      ['a, "b"; c', 'line 1\nline 2', 'é ñ 数'],
      ['=1+1', "'=1+1", "it's"],
      ['-5', '-x', '@me'],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it('writes formulas as plain text, but leaves negative numbers', () => {
    expect(toCsv([['=HYPERLINK(1)', '+1', '-5']])).toBe("\uFEFF'=HYPERLINK(1),'+1,-5\r\n");
  });

  it('reads semicolons and tabs, keeps empty rows, and refuses an open quote', () => {
    expect(parseCsv('a;b;c,d\n\n1;2')).toEqual([['a', 'b', 'c,d'], [''], ['1', '2']]);
    expect(parseCsv('a\tb\r\n1\t2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a,"b\nc')).toBeNull();
  });

  it('reads files that are not UTF-8', async () => {
    const file = (bytes) => ({ arrayBuffer: async () => new Uint8Array(bytes).buffer });
    expect(await readTextFile(file([0xc3, 0xb1]))).toBe('ñ');
    expect(await readTextFile(file([0xf1]))).toBe('ñ');
  });
});

describe('questions as CSV', () => {
  it('round-trips every type of question', () => {
    const { questions, problems } = questionsFromCsv(TEMPLATE_CSV, { max: 4 });
    expect(problems).toEqual([]);
    expect(questions.map(({ type }) => type)).toEqual([
      'multiple_choice',
      'true_false',
      'fill_blank',
      'essay',
    ]);
    const [choice, trueFalse, blank] = questions;
    expect(choice.options.map(({ text }) => text)).toEqual(['Venus', 'Mercury', 'Mars']);
    expect(choice.correctOptionId).toBe(choice.options[1].id);
    expect(trueFalse.correctOptionId).toBe('false');
    expect(blank.acceptedAnswers).toEqual(['sunlight', 'light']);
    expect(questionsToCsv(questions)).toBe(TEMPLATE_CSV);
  });

  it('accepts the text of an option, any capital letters, and no points', () => {
    const { questions } = read('MULTIPLE CHOICE,Pick,,beta,Alpha,Beta,,', 'true/false,So?,2,TRUE');
    expect(questions[0].correctOptionId).toBe(questions[0].options[1].id);
    expect(questions[0].points).toBe('1');
    expect(questions[1]).toMatchObject({ correctOptionId: 'true', points: '2' });
  });

  it('reports each row with a problem and imports nothing', () => {
    const { questions, problems } = read(
      'Essay,Fine,1,',
      '',
      'Poem,X,1,',
      'Multiple choice,X,1,D,One,Two',
      'Multiple choice,X,1,A,One,one',
      'True/false,X,0,maybe',
      'Fill in the blank,,1,',
      `Essay,${'x'.repeat(1001)},1,`,
    );
    expect(questions).toEqual([]);
    expect(problems).toEqual([
      expect.stringContaining('Row 4: The type must be one of'),
      'Row 5: The answer must be the letter of an option, such as A.',
      'Row 6: Options and answers must be different from each other.',
      'Row 7: The answer must be True or False. Points must be a whole number from 1 to 100.',
      'Row 8: Add an answer. Write a question.',
      'Row 9: The question can have at most 1000 characters.',
    ]);
  });

  it('refuses files without the columns, without questions, or with too many', () => {
    const problem = (text, max = 5) => questionsFromCsv(text, { max }).problems[0];
    expect(problem('Question\nX')).toContain('Missing: Type, Answer');
    expect(problem('')).toContain('Missing');
    expect(problem(HEADER)).toBe('The file has no questions.');
    expect(problem(TEMPLATE_CSV, 3)).toBe(
      'The file has 4 questions, but there is room for only 3.',
    );
  });
});
