import assert from "node:assert/strict";
import { getFruitRecommendations, getRecommendations, type UserProfile } from "../src/lib/healthRecommendations";
import { classifierTextKeys } from "../src/lib/classifierTextKeys";

const conditions: UserProfile = { exists: true, diabetes: true, hypertension: true, anemia: true, constipation: true, weight_management: true };
assert.equal(getFruitRecommendations("Apple", null).hasProfile, false);
assert.equal(getFruitRecommendations("Guava", { exists: true }).items.length, 0);
assert(!getFruitRecommendations("Guava", { exists: true }).fallbackMessage?.includes("suitable for general consumption"));
for (const fruit of ["Apple", "Banana", "Guava"]) {
  const result = getFruitRecommendations(fruit, conditions);
  assert.equal(result.items.length, 5);
  for (const item of result.items) {
    const separator = item.reason.indexOf(" — ");
    const canonical = separator < 0 ? "" : item.reason.slice(separator + 3).replace(/\.$/, "");
    assert(canonical && classifierTextKeys[canonical], `Missing localized reason for ${fruit}/${item.key}: ${JSON.stringify({ reason: item.reason, canonical })}`);
  }
}
assert.equal(getFruitRecommendations("Banana", { exists: true, diabetes: true }).items[0].status, "not_recommended");
assert.equal(getFruitRecommendations("Banana", { exists: true, diabetes: true, hypertension: true }).overallStatus, "mixed");
assert.equal(getRecommendations("Ajwa", { exists: true, diabetes: true }).items[0].status, "not_recommended");
console.log("Fruit recommendation rules and localized reasons passed.");
