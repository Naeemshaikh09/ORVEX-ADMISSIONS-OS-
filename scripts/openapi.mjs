import { setupApi } from "../packages/runtime/src/openapi.ts";
process.stdout.write(JSON.stringify(setupApi, null, 2) + "\n");
