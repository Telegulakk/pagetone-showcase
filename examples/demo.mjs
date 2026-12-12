import {readFileSync} from "node:fs";
import {assessTrackPool, buildTrackPool, rankTracks} from "../core/music-ranker.mjs";

const scenes = JSON.parse(readFileSync(new URL("./sample-scenes.json", import.meta.url), "utf8"));
const tracks = JSON.parse(readFileSync(new URL("./sample-tracks.json", import.meta.url), "utf8"));
const directionalWeights = JSON.parse(
  readFileSync(new URL("../core/directional-weights.json", import.meta.url), "utf8")
);

for (const scene of scenes) {
  const context = [{id: scene.id, scores: scene.scores}];
  const ranked = rankTracks(context, tracks, {directionalWeights});
  const pool = buildTrackPool(context, tracks);
  const assessed = assessTrackPool(context, tracks);
  const blocked = assessed.filter(t => t.blockedScenes.length > 0).map(t => t.id);

  console.log(`\n=== ${scene.id}: ${scene.label} ===`);
  console.log("Uygun havuz:", pool.map(t => `${t.id} (p=${t.probability.toFixed(2)})`).join(", ") || "boş");
  console.log("ActGate ile elenen:", blocked.join(", ") || "yok");
  console.log(
    "İlk 3 (yönlü ağırlık):",
    ranked.slice(0, 3).map(t => `${t.id} (skor=${t.score.toFixed(2)})`).join(" | ")
  );
}
