import {ONE_HAND_DEKE_DURATION} from './one-hand-deke.js';
// Shared simulation/animation timings in seconds. Contact is measured from
// action start, so rendering never has to infer it from arbitrary frame counts.
export const SHOT_HOLD_THRESHOLD = .34;
export const SHOT_FULL_CHARGE = .85;
export const ACTION_TIMING = Object.freeze(Object.fromEntries(Object.entries({
  shoot: {duration:.42, release:.11},
  slapshot: {duration:.62, release:.18},
  pass: {duration:.34, release:.10},
  poke: {duration:.32, release:.09},
  check: {duration:.40, release:.10},
  faceoff: {duration:.56, release:.34},
  deke: {duration:ONE_HAND_DEKE_DURATION, release:ONE_HAND_DEKE_DURATION},
}).map(([name, timing]) => [name, Object.freeze(timing)])));
