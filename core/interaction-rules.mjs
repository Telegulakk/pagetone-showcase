// Each rule operates on one scene. Delta always means music minus scene.
// A cost discount keeps the normal cutoff. An admission is a separate path.
export const ruleVersion = "pagetone-interactions/1";

export const interactionRules = {
  "gizem-gerilim": {
    title: "Gizem gerilim açığını taşıyabilir",
    description: "Düşük aksiyonlu, gergin ve gizemli bir sahnede müziğin gizemi hem sahnenin gizemine hem müziğin sakinliğine yetişirse gerilim açığının bir bölümünü maliyetten düş.",
    parameters: {minSceneTension: 3, minSceneMystery: 2.5, maxSceneAction: 2, maxActionSurplusExclusive: 2, maxDiscount: 2},
    evaluate(scene, music, delta, p) {
      if (scene.gerilim < p.minSceneTension || scene.gizem < p.minSceneMystery ||
          scene.aksiyon > p.maxSceneAction || delta.aksiyon >= p.maxActionSurplusExclusive ||
          delta.gizem < 0 || music.gizem < music.sakin) return 0;
      return Math.min(p.maxDiscount, Math.max(0, -delta.gerilim));
    }
  },
  "huzun-gerilim": {
    title: "Hüzün gerilim açığını taşıyabilir",
    description: "Gergin ve düşük aksiyonlu bir sahnede müzikteki hüzün fazlası gerilim açığını kısmen karşılar. İndirim müziğin kendi gerilimini geçemez.",
    parameters: {minSceneTension: 3.5, maxSceneAction: 2},
    evaluate(scene, music, delta, p) {
      if (scene.gerilim < p.minSceneTension || scene.aksiyon > p.maxSceneAction) return 0;
      return Math.min(Math.max(0, -delta.gerilim), Math.max(0, delta.huzun), music.gerilim);
    }
  },
  "gizem-kabul": {
    title: "Gizemi ve aksiyonu tutan parçaya ek kabul",
    description: "Gizem ve aksiyon sahneye yakınsa müzikte gizemin hüznü aşan kısmı eksik gerilimi karşılayabilir. Destekleyen sahneler pasajın yarısından fazlasını oluşturunca ek kabul açılır. Aksiyon kapısı yine geçerlidir.",
    admission: true,
    parameters: {minSceneMystery: 3, maxMysteryGap: 1, maxActionGap: 1, minTensionGap: 2, maxResidual: 1},
    evaluate(scene, music, delta, p) {
      const gap = -delta.gerilim;
      return scene.gizem >= p.minSceneMystery && Math.abs(delta.gizem) <= p.maxMysteryGap &&
        Math.abs(delta.aksiyon) <= p.maxActionGap && gap >= p.minTensionGap &&
        gap - Math.max(0, music.gizem - music.huzun) <= p.maxResidual;
    }
  }
};

export function resolveRules(ids = [], overrides = {}) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Error("Expected unique rule IDs.");
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) throw new Error("Invalid rule parameters.");
  for (const id of [...ids, ...Object.keys(overrides)]) {
    if (!Object.hasOwn(interactionRules, id)) throw new Error("Unknown rule: " + id);
  }
  for (const [id, values] of Object.entries(overrides)) {
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("Invalid parameters for " + id);
    for (const [key, value] of Object.entries(values)) {
      if (!Object.hasOwn(interactionRules[id].parameters, key) || !Number.isFinite(value) || value < 0 || value > 5) {
        throw new Error("Invalid rule parameter: " + id + "." + key);
      }
    }
  }
  return ids.map(id => ({...interactionRules[id], id, parameters: {...interactionRules[id].parameters, ...overrides[id]}}));
}
