import { options as sharedOptions, hitHello, handleSummaryFor } from "./common.js";

const BASE = __ENV.BASE_URL || "http://localhost:3002";

export const options = sharedOptions;

export default function () {
  hitHello(BASE);
}

export const handleSummary = handleSummaryFor("express-node");
