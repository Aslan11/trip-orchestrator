import type { State } from './types.ts';

const TRANSITIONS: Record<State, State[]> = {
  registered: ['active'],
  active: ['draining'],
  draining: ['terminated'],
  terminated: [],
};

export function canTransition(from: State, to: State): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStates(from: State): State[] {
  return TRANSITIONS[from];
}
