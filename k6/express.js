import { options as sharedOptions, hitHello, handleSummaryFor } from "./common.js";

// Override with: -e BASE_URL=http://host.docker.internal:3000
const BASE = __ENV.BASE_URL || "http://localhost:3000";

export const options = sharedOptions;

export default function () {
  hitHello(BASE);
}

export const handleSummary = handleSummaryFor("express");
