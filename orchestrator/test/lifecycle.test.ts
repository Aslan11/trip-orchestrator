import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition } from '../lib/lifecycle.ts';

describe('lifecycle FSM', () => {
  it('registered → active', () => {
    assert.ok(canTransition('registered', 'active'));
  });

  it('active → draining', () => {
    assert.ok(canTransition('active', 'draining'));
  });

  it('rejects registered → terminated (skip states)', () => {
    assert.strictEqual(canTransition('registered', 'terminated'), false);
  });

  it('rejects active → registered (backward)', () => {
    assert.strictEqual(canTransition('active', 'registered'), false);
  });

  it('supplier-0037: draining → terminated', () => {
    // supplier-0037 is stuck in draining — this transition should be valid
    assert.ok(
      canTransition('draining', 'terminated'),
      'supplier-0037 stuck in draining: canTransition("draining", "terminated") returned false'
    );
  });
});
