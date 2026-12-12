import assert from "node:assert/strict";
import test from "node:test";
import {axes, assessTrackPool, buildTrackPool, drawFromPool, explainPoolTrack, rankTrackPool, rankTracks} from "../core/music-ranker.mjs";

const vector = value => Object.fromEntries(axes.map(axis => [axis, value]));
const item = (id, changes) => ({id, scores: {...vector(2), ...changes}});
const ids = ranked => ranked.map(track => track.id);

test("directional gaps use each scene before weighting, while v1 penalties keep their units", () => {
  const context = [{...item("a", {aksiyon: 1}), weight: 3}, item("b", {aksiyon: 4})];
  const tracks = [item("music", {aksiyon: 3, gorkemli: 5})];
  const model = {format: "pagetone-directional-v1", above: vector(1), below: vector(1)};
  model.above.aksiyon = 1.5;
  model.below.aksiyon = 0.5;
  const [v1] = rankTracks(context, tracks);
  const [candidate] = rankTracks(context, tracks, {directionalWeights: model});
  assert.equal(v1.score, -(4.75 + 1.125 + 2));
  assert.equal(candidate.directionalAdjustment, 0.625);
  assert.equal(candidate.score, v1.score - 0.625);
  assert.deepEqual(candidate.scenes.map(s => s.directionalAdjustment), [1, -0.5]);
  assert.equal(rankTracks(context, tracks, {baseline: true})[0].score, -4.75);
  assert.throws(() => rankTracks(context, tracks, {baseline: true, directionalWeights: model}));
  model.below.huzun = NaN;
  assert.throws(() => rankTracks(context, tracks, {directionalWeights: model}));
});

test("eligibility uses the dominant or every scene and breaks share ties by scene id", () => {
  const slow = item("z", {aksiyon: 1});
  const fast = item("a", {aksiyon: 4});
  const tracks = [item("exact cutoff", {aksiyon: 3}), item("eligible", {aksiyon: 2.5, huzun: 5})];
  assert.deepEqual(ids(buildTrackPool([slow, fast], tracks)), ["exact cutoff", "eligible"]);
  assert.deepEqual(ids(buildTrackPool([slow, fast], tracks, {gate: "strict"})), ["eligible"]);
  assert.deepEqual(ids(buildTrackPool([{...slow, weight: 2}, fast], tracks)), ["eligible"]);
});

test("an empty pool makes no selection even if the library has tracks", () => {
  const context = [item("slow", {aksiyon: 1})];
  const tracks = [item("second alphabetically", {aksiyon: 3}), item("first alphabetically", {aksiyon: 3})];
  assert.deepEqual(buildTrackPool(context, tracks), []);
  assert.deepEqual(buildTrackPool(context, []), []);
  assert.deepEqual(buildTrackPool(context, [item("too distant", {huzun: 5})], {maxCost: 1}), []);
  assert.equal(drawFromPool([], () => { throw Error("Unexpected RNG call"); }), null);
  assert.deepEqual(ids(rankTracks(context, tracks)), tracks.map(t => t.id));
  assert.throws(() => rankTrackPool(context, tracks, {gate: "any"}));
  assert.throws(() => buildTrackPool(context, tracks, {maxCost: -1}));
  assert.throws(() => buildTrackPool(context, tracks, {maxCost: 1, preferredMaxCost: 2}));
});

test("an additional matching track cannot displace an eligible one", () => {
  const context = [item("page", {})];
  const tracks = [item("on boundary", {huzun: 3}), item("past boundary", {huzun: 3.01}),
    ...Array.from({length: 12}, (_, i) => item(String(i), {}))];
  const pool = buildTrackPool(context, tracks, {maxCost: 1});
  assert.equal(pool.length, 13);
  assert.equal(pool[0].id, "on boundary");
  assert.ok(pool.every(t => t.probability === 1 / 13));
  assert.ok(!ids(pool).includes("past boundary"));
  assert.deepEqual(ids(rankTrackPool(context, tracks, {size: 5, maxCost: 1})), ids(pool));
});

test("optional weighting only changes draw odds; every admitted track can be drawn", () => {
  const context = [item("page", {})];
  const tracks = [item("close", {}), item("also close", {huzun: 3}), item("fits", {huzun: 4})];
  const pool = buildTrackPool(context, tracks, {maxCost: 2, preferredMaxCost: 1});
  assert.deepEqual(ids(pool), ids(buildTrackPool(context, tracks, {maxCost: 2})));
  assert.deepEqual(pool.map(t => t.probability), [2/5, 2/5, 1/5]);
  assert.deepEqual([0, 0.2, 0.4, 0.6, 0.8].map(roll => drawFromPool(pool, () => roll).id),
    ["close", "close", "also close", "also close", "fits"]);
  assert.throws(() => drawFromPool(pool, () => 1));
});

test("per-scene explanations preserve all seven inputs and two discounts cannot spend the same tension gap twice", () => {
  const scene = item("tense", {sakin: 1, gerilim: 4, huzun: 0.5, aksiyon: 1, gizem: 3});
  const other = item("quiet", {gerilim: 1, aksiyon: 4});
  const music = item("track", {sakin: 2, gerilim: 2.5, huzun: 2.5, aksiyon: 2.5, gizem: 4});
  const context = [{...scene, weight: 95}, {...other, weight: 5}];
  const opt = {enabledRules: ["gizem-gerilim", "huzun-gerilim"]};
  const trace = explainPoolTrack(context, music, opt);
  assert.deepEqual(trace.scenes[0].rules, {"gizem-gerilim": 1.5, "huzun-gerilim": 1.5});
  assert.deepEqual(trace.scenes[1].rules, {"gizem-gerilim": 0, "huzun-gerilim": 0});
  assert.ok(Math.abs(trace.ruleDiscount - 1.425) < 1e-10);
  assert.equal(trace.cost, Number((trace.costWithoutRules - 1.425).toFixed(8)));
  assert.deepEqual(trace.scenes[0].scores, scene.scores);
  assert.deepEqual(trace.music, music.scores);
  const off = explainPoolTrack(context, music);
  assert.equal(off.cost, trace.costWithoutRules);
  assert.deepEqual(buildTrackPool(context, [music], {enabledRules: []}), buildTrackPool(context, [music]));
  const tuned = explainPoolTrack(context, music, {enabledRules: ["gizem-gerilim"], ruleParameters: {"gizem-gerilim": {maxDiscount: 0.5}}});
  assert.equal(tuned.scenes[0].discount, 0.5);
  for (const invalid of [{enabledRules: ["absent"]}, {enabledRules: ["gizem-kabul", "gizem-kabul"]},
    {ruleParameters: {"gizem-kabul": {typo: 1}}}, {ruleParameters: {"gizem-gerilim": {maxDiscount: 8}}}]) {
    assert.throws(() => assessTrackPool(context, [music], invalid));
  }
});

test("a majority can admit a costly track; a tie or a blocked dominant scene cannot", () => {
  const matching = item("m", {gerilim: 4, gizem: 4, aksiyon: 3});
  const other = item("n", {gizem: 0, aksiyon: 3});
  const music = item("song", {gerilim: 1, gizem: 4, aksiyon: 3, huzun: 1});
  const opt = {enabledRules: ["gizem-kabul"], maxCost: 1};
  const tied = explainPoolTrack([matching, other], music, opt);
  assert.equal(tied.admissionShare, 0.5);
  assert.equal(tied.eligible, false);
  const majority = [{...matching, weight: 3}, other];
  const yes = explainPoolTrack(majority, music, opt);
  assert.equal(yes.admissionShare, 0.75);
  assert.equal(yes.eligibleWithoutRules, false);
  assert.equal(yes.eligible, true);
  assert.equal(buildTrackPool(majority, [music], opt)[0].probability, 1);
  const blocked = explainPoolTrack([{...item("slow", {aksiyon: 1}), weight: 4},
    {...matching, weight: 3}, {...matching, id: "m2", weight: 3}], music, opt);
  assert.ok(blocked.admissionShare > 0.5);
  assert.deepEqual(blocked.blockedScenes, ["slow"]);
  assert.equal(blocked.eligible, false);
});
