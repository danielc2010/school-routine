import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isExamLike, normalizeBase, toItem, testFromItem, isTeacherOnlyGroup } from '../js/canvas.js';

test('"Add as test" makes a high-priority calendar test linked to the Canvas item', () => {
  const item = { id: 'assignment:9', date: '2027-01-15', course: 'Chemistry', title: 'Final Exam' };
  assert.deepEqual(testFromItem(item, 'x1'), {
    id: 'x1', date: '2027-01-15', type: 'test', priority: 'high', subject: 'Chemistry', title: 'Final Exam', canvasId: 'assignment:9',
  });
});

test('P&B (participation & behaviour) groups are hidden', () => {
  for (const g of ['P&B', 'P & B', 'p and b', 'Participation', 'Participation & Behavior', 'Behaviour']) {
    assert.equal(isTeacherOnlyGroup(g), true, g);
  }
  for (const g of ['Homework', 'Chapter Test', 'Projects', null]) assert.equal(isTeacherOnlyGroup(g), false, String(g));
});

test('exam-like titles are detected', () => {
  for (const t of ['Final Exam', 'Midterm', 'Mid-term review test', 'Unit 3 Test', 'Quiz 4', 'Chapter quizzes', 'FINALS week'])
    assert.ok(isExamLike(t), t);
  for (const t of ['Essay draft', 'Testing lab report', 'Finalize slides', 'Lab 2',
    'American Revolution Essay Final Draft', 'Final copy of lab report', 'Final project'])
    assert.ok(!isExamLike(t), t);
});

test('Canvas address is normalized', () => {
  assert.equal(normalizeBase('school.instructure.com'), 'https://school.instructure.com');
  assert.equal(normalizeBase('https://school.instructure.com/courses/12'), 'https://school.instructure.com');
  assert.equal(normalizeBase('http://school.instructure.com'), null);
  assert.equal(normalizeBase(''), null);
  assert.equal(normalizeBase('nodot'), null);
});

test('planner item -> app item (date in Korea time)', () => {
  const item = toItem({
    plannable_type: 'assignment', plannable_id: 7, context_name: 'Math 10',
    plannable_date: '2026-12-20T14:59:00Z', html_url: '/courses/1/assignments/7',
    plannable: { title: 'Final Exam Review' }, submissions: { submitted: true },
  }, 'https://school.instructure.com');
  assert.deepEqual(item, {
    id: 'assignment:7', title: 'Final Exam Review', kind: 'Assignment', course: 'Math 10',
    date: '2026-12-20', time: '23:59', url: 'https://school.instructure.com/courses/1/assignments/7',
    status: 'submitted', group: null, weight: null, exam: true,
  });
});

test('Canvas grade group decides what counts as a test', () => {
  const groups = new Map([
    ['1', { name: 'Chapter/Unit Tests/Quizzes', weight: 10 }],
    ['2', { name: 'Test Corrections', weight: 0 }],
    ['3', { name: 'Homework', weight: 10 }],
    ['4', { name: 'Midterm', weight: 20 }],
  ]);
  const item = (id, title, type = 'assignment', extra = {}) => toItem({
    plannable_type: type, plannable_id: id, plannable_date: '2026-12-21T01:00:00Z', plannable: { title, ...extra },
  }, 'https://x.instructure.com', groups);
  assert.equal(item(1, 'Unit 4').exam, true);                       // test group, plain title
  assert.equal(item(2, 'Unit 4 Test + Test Corrections').exam, false); // corrections group
  assert.equal(item(3, 'Practice test worksheet').exam, false);     // homework group wins over title
  assert.equal(item(4, 'Semester 1').exam, true);                   // midterm group
  assert.equal(item(4, 'Semester 1').weight, 20);
  assert.equal(item(99, 'Quiz', 'quiz', { assignment_id: 1 }).group, 'Chapter/Unit Tests/Quizzes');
  assert.equal(item(5, 'Unit 6 Test').exam, true);                  // no group known: title fallback
});

test('quizzes count as exams even without the word', () => {
  const item = toItem({ plannable_type: 'quiz', plannable_id: 1, plannable_date: '2026-12-21T00:00:00Z', plannable: { title: 'Ch. 5 check' } }, 'https://x.instructure.com');
  assert.equal(item.exam, true);
  assert.equal(item.date, '2026-12-21');
});
