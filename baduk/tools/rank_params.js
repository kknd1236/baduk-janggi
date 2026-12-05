/* KataGo 대국 세기 값 — 다리(katago_bridge.py · bridge.rs)가 수마다 kata-set-param 으로 보내는 값과 같게 둔다(rank_match.js 가 씀).
   small = 작은 판(9 · 13줄) 보정을 켬. 값은 SMALL 표에서 판 크기 · 급수로 찾는다. */
"use strict";
const BASE = { maxVisits: 40, humanSLChosenMoveProp: 1.0, humanSLChosenMovePiklLambda: 100000000, humanSLRootExploreProbWeightless: 0.0,
  humanSLCpuctPermanent: 0.2, chosenMoveTemperatureEarly: 0.85, chosenMoveTemperature: 0.70, chosenMoveTemperatureHalflife: 80,
  chosenMoveTemperatureOnlyBelowProb: 0.01, numSearchThreads: 1, maxTime: 1e20 };
// 작은 판 보정 자리 — 지금은 비어 있음(12-06 잰 결과 브라우저 쪽만 고치면 됐음). 모양: { 9: { "1d": {...} }, 13: {...} }
const SMALL = {};
function params(rank, N, small) {
  const p = Object.assign({ humanSLProfile: "rank_" + rank }, BASE);
  if (small && SMALL[N] && SMALL[N][rank]) Object.assign(p, SMALL[N][rank]);
  return p;
}
module.exports = { BASE, SMALL, params };
