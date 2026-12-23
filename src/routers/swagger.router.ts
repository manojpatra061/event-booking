import express from "express";
import type { Router } from "express";
import { readFileSync } from "node:fs";
import swaggerUi from "swagger-ui-express";
import { auth } from "../lib/auth.js";

const router: Router = express.Router();

const spec = JSON.parse(readFileSync("./openapi.json", "utf-8"));
const authSpec: any = await auth.api.generateOpenAPISchema();

const keep = ["/sign-up/email", "/sign-in/email", "/sign-out", "/get-session"];

for (const [path, item] of Object.entries<any>(authSpec.paths)) {
  if (!keep.includes(path)) continue;
  for (const operation of Object.values<any>(item)) {
    operation.tags = ["Auth"];
  }
  spec.paths[`/api/auth${path}`] = item;
}

spec.components = {
  ...spec.components,
  ...authSpec.components,
  schemas: { ...spec.components?.schemas, ...authSpec.components?.schemas },
};

router.use("/", swaggerUi.serve);
router.get("/", swaggerUi.setup(spec));

export const swaggerRouter = router;
