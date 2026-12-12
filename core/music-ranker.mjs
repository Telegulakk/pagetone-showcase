import {resolveRules, ruleVersion} from "./interaction-rules.mjs";

// PageTone pilot v1. Distances use all seven axes on the 0–5 model scale.
export const axes = Object.freeze(["sakin", "huzun", "gerilim", "aksiyon", "gorkemli", "gizem", "yolculuk"]);

function checkScores(scores) {
  for (const axis of axes) {
    const value = scores?.[axis];
    if (!Number.isFinite(value) || value < 0 || value > 5) {
      throw new RangeError(`Invalid score for ${axis}: ${value}`);
    }
  }
}

function validateWeights(weights) {
  if (weights?.format !== "pagetone-directional-v1") throw new Error("Unknown directional weight format.");
  for (const direction of ["above", "below"]) {
    for (const axis of axes) {
      const value = weights[direction]?.[axis];
      if (!Number.isFinite(value) || value < 0 || value > 2) {
        throw new RangeError(`Invalid ${direction} weight for ${axis}: ${value}`);
      }
    }
  }
}

function scoreTracks(context, tracks, {baseline = false, directionalWeights = null, enabledRules, ruleParameters} = {}) {
  if (!Array.isArray(context) || context.length === 0) throw new Error("A scene is required.");
  if (!Array.isArray(tracks)) throw new TypeError("Expected a track list.");
  const rules = resolveRules(enabledRules, ruleParameters);
  if (baseline && rules.length) throw new Error("Interaction rules require the v1 penalties.");
  if (directionalWeights !== null) {
    validateWeights(directionalWeights);
    if (baseline) throw new Error("Directional weights require the v1 penalties.");
  }
  const weighted = context.map(({id, scores, weight = 1}) => {
    checkScores(scores);
    if (!Number.isFinite(weight) || weight <= 0) throw new RangeError("Weights must be positive.");
    return {id, scores, weight};
  });
  const total = weighted.reduce((sum, s) => sum + s.weight, 0);
  if (!Number.isFinite(total)) throw new RangeError("Invalid total weight.");
  const ids = new Set();
  return tracks.map(track => {
    if (typeof track.id !== "string" || !track.id.trim() || ids.has(track.id)) {
      throw new Error("Each track needs a unique non-empty string ID.");
    }
    ids.add(track.id);
    const music = track.scores;
    checkScores(music);
    let distance = 0;
    let actionPenalty = 0;
    let grandeurPenalty = 0;
    let directionalAdjustment = 0;
    let ruleDiscount = 0;
    const scenes = weighted.map(({id, scores: scene, weight}) => {
      const share = weight / total;
      const delta = Object.fromEntries(axes.map(axis => [axis, music[axis] - scene[axis]]));
      const base = Object.values(delta).reduce((sum, x) => sum + Math.abs(x), 0);
      const action = !baseline && scene.aksiyon <= 2 ? 0.75 * Math.max(0, delta.aksiyon) : 0;
      const grandeur = !baseline && delta.gorkemli >= 3 ? 2 : 0;
      let adjustment = 0;
      if (directionalWeights) {
        for (const axis of axes) {
          const direction = delta[axis] > 0 ? "above" : "below";
          adjustment += (directionalWeights[direction][axis] - 1) * Math.abs(delta[axis]);
        }
        directionalAdjustment += share * adjustment;
      }
      distance += share * base;
      actionPenalty += share * action;
      grandeurPenalty += share * grandeur;
      const detail = {id, share, delta, base, action, grandeur, score: -(base + action + grandeur + adjustment)};
      if (directionalWeights) detail.directionalAdjustment = adjustment;
      if (rules.length) {
        detail.rules = {};
        detail.discount = 0;
        for (const rule of rules) {
          const value = rule.evaluate(scene, music, delta, rule.parameters);
          detail.rules[rule.id] = value;
          // Both discounts explain the same missing tension. Count it only once.
          if (!rule.admission) detail.discount = Math.max(detail.discount, value);
        }
        detail.score += detail.discount;
        ruleDiscount += share * detail.discount;
      }
      return detail;
    });
    const result = {id: track.id, score: -(distance + actionPenalty + grandeurPenalty + directionalAdjustment),
      distance, actionPenalty, grandeurPenalty, scenes};
    if (directionalWeights) result.directionalAdjustment = directionalAdjustment;
    if (rules.length) {
      result.costWithoutRules = -result.score;
      result.ruleDiscount = ruleDiscount;
      result.score += ruleDiscount;
    }
    return result;
  });
}

// context: [{id, scores, weight?}]. One element for a known scene.
// tracks: [{id, scores, ...}]. Input order resolves exact ties.
export function rankTracks(context, tracks, options) {
  return scoreTracks(context, tracks, options).sort((a, b) => b.score - a.score);
}

// Calibrated on B22–24 with v1. Cost is a distance: lower fits the passage better.
export const pilotMaxCost = 10;

const roundCost = cost => Number(cost.toFixed(8));

export function assessTrackPool(context, tracks, {
  gate = "dominant", maxCost = pilotMaxCost, preferredMaxCost = null, ...options
} = {}) {
  if (!["dominant", "strict"].includes(gate)) throw new Error("Gate must be dominant or strict.");
  if (!Number.isFinite(maxCost) || maxCost < 0) throw new RangeError("Invalid pool cost threshold.");
  if (preferredMaxCost !== null &&
      (!Number.isFinite(preferredMaxCost) || preferredMaxCost < 0 || preferredMaxCost > maxCost)) {
    throw new RangeError("Preferred cost threshold must be between zero and the pool threshold.");
  }
  const scored = scoreTracks(context, tracks, options);
  const indices = context.map((_, i) => i);
  const dominant = indices.reduce((best, i) => {
    const currentWeight = context[i].weight ?? 1;
    const bestWeight = context[best].weight ?? 1;
    if (currentWeight === bestWeight) return context[i].id < context[best].id ? i : best;
    return currentWeight > bestWeight ? i : best;
  });
  const selected = gate === "strict" ? indices : [dominant];
  return scored.map(track => {
    const cost = roundCost(-track.score);
    const costWithoutRules = roundCost(track.costWithoutRules ?? cost);
    const blockedScenes = selected.filter(i =>
      context[i].scores.aksiyon <= 2 && track.scenes[i].delta.aksiyon >= 2).map(i => context[i].id);
    const support = track.scenes.reduce((sum, s) => sum + (s.rules?.["gizem-kabul"] ? s.share : 0), 0);
    // A floating-point tie from summing scene shares must stay a tie.
    const extraAdmission = support > 0.5 + 8 * Number.EPSILON;
    const eligible = blockedScenes.length === 0 && (cost <= maxCost || extraAdmission);
    const eligibleWithoutRules = blockedScenes.length === 0 && costWithoutRules <= maxCost;
    const drawWeight = eligible ? (preferredMaxCost !== null && cost <= preferredMaxCost ? 2 : 1) : 0;
    return {...track, cost, costWithoutRules, blockedScenes, admissionShare: support, eligible,
      eligibleWithoutRules, drawWeight};
  });
}

export function buildTrackPool(context, tracks, options = {}) {
  const members = assessTrackPool(context, tracks, options).filter(track => track.eligible);
  const totalWeight = members.reduce((sum, track) => sum + track.drawWeight, 0);
  // Pool consumers keep the v1 result shape when the experiment is disabled.
  return members.map(({blockedScenes, admissionShare, eligible, eligibleWithoutRules, costWithoutRules, ...track}) =>
    ({...track, probability: track.drawWeight / totalWeight}));
}

// A portable replay of one proposed pair, including exclusions and unrounded inputs.
export function explainPoolTrack(context, track, options = {}) {
  const [decision] = assessTrackPool(context, [track], options);
  const rules = resolveRules(options.enabledRules, options.ruleParameters);
  return {version: ruleVersion, gate: options.gate ?? "dominant", maxCost: options.maxCost ?? pilotMaxCost,
    preferredMaxCost: options.preferredMaxCost ?? null, baseline: options.baseline ?? false,
    directionalWeights: options.directionalWeights ?? null,
    enabledRules: rules.map(r => r.id), ruleParameters: Object.fromEntries(rules.map(r => [r.id, r.parameters])),
    music: {...track.scores}, ...decision,
    scenes: decision.scenes.map((s, i) => ({...s, scores: {...context[i].scores}, weight: context[i].weight ?? 1}))};
}

// Earlier callers may keep this import. Pool size now follows eligibility.
export {buildTrackPool as rankTrackPool};

export function drawFromPool(pool, random = Math.random) {
  if (pool.length === 0) return null;
  const total = pool.reduce((sum, track) => {
    if (track.drawWeight !== 1 && track.drawWeight !== 2) throw new RangeError("Invalid pool draw weight.");
    return sum + track.drawWeight;
  }, 0);
  const roll = random();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) throw new RangeError("Expected random draw in [0, 1).");
  let ticket = Math.min(total - 1, Math.floor(roll * total));
  for (const track of pool) {
    if (ticket < track.drawWeight) return track;
    ticket -= track.drawWeight;
  }
}
