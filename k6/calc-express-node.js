import { options as sharedOptions, hitCalc, handleSummaryFor } from "./common.js";

const BASE = __ENV.BASE_URL || "http://localhost:3002";

export const options = sharedOptions;

export default function () {
  hitCalc(BASE);
}

export const handleSummary = handleSummaryFor("calc-express-node");
