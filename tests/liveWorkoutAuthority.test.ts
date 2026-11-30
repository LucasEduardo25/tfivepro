import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isSessionFinalized,
  validateLiveWorkoutStudent,
} from '../src/services/liveWorkoutAuthorityService';

test('live workout authority: rejects a missing student identifier', () => {
  const result = validateLiveWorkoutStudent({ studentId: '' } as any, []);
  assert.equal(result.valid, false);
  assert.match(result.reason ?? '', /studentId ausente/i);
});

test('live workout authority: accepts an active student with matching id', () => {
  const student = { id: 'student-1', name: 'Aluno teste', status: 'active' } as any;
  const result = validateLiveWorkoutStudent({ studentId: 'student-1' } as any, [student]);

  assert.equal(result.valid, true);
  assert.equal(result.student, student);
});

test('live workout authority: rejects an archived student', () => {
  const student = { id: 'student-1', name: 'Aluno teste', status: 'inactive' } as any;
  const result = validateLiveWorkoutStudent({ studentId: 'student-1' } as any, [student]);

  assert.equal(result.valid, false);
  assert.match(result.reason ?? '', /inativo\/arquivado/i);
});

test('live workout authority: treats completed and cancelled sessions as finalized', () => {
  assert.equal(
    isSessionFinalized('session-1', [{ id: 'session-1', status: 'completed' } as any]),
    true,
  );
  assert.equal(
    isSessionFinalized('session-2', [{ id: 'session-2', status: 'cancelled' } as any]),
    true,
  );
});

test('live workout authority: treats a session with endTime as finalized', () => {
  assert.equal(
    isSessionFinalized('session-1', [{ id: 'session-1', status: 'in_progress', endTime: '2026-11-30T12:00:00.000Z' } as any]),
    true,
  );
});

test('live workout authority: keeps an in-progress session without endTime active', () => {
  assert.equal(
    isSessionFinalized('session-1', [{ id: 'session-1', status: 'in_progress' } as any]),
    false,
  );
});

test('live workout authority: treats an empty session id as finalized', () => {
  assert.equal(isSessionFinalized('', []), true);
});
