import { strict as assert } from "node:assert";
import { confirmFavoriteRemoval } from "../src/lib/favorite-removal";

await assert.rejects(confirmFavoriteRemoval("favorite", async () => ({ data: null, error: { message: "Failed" } })));
await assert.rejects(confirmFavoriteRemoval("favorite", async () => { throw new Error("Offline"); }));
await assert.rejects(confirmFavoriteRemoval("favorite", async () => ({ data: [], error: null })));
await assert.rejects(confirmFavoriteRemoval("favorite", async () => ({ data: [{ id: "other" }], error: null })));
await assert.doesNotReject(confirmFavoriteRemoval("favorite", async () => ({ data: [{ id: "favorite" }], error: null })));
console.log("PASS: service errors, offline and unconfirmed removals fail; confirmed deletion succeeds");