import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
} from "@asteasolutions/zod-to-openapi";
import { writeFileSync } from "node:fs";
import { z } from "zod";
import {
  createEventSchema,
  updateEventSchema,
} from "./src/schemas/event.schema.js";
import { bookTicketSchema } from "./src/schemas/ticket.schema.js";

type Method = "get" | "post" | "put" | "patch" | "delete";

const registry = new OpenAPIRegistry();

function registerRoute(
  method: Method,
  path: string,
  body?: z.ZodType,
  summary?: string,
) {
  // "/events/{id}" -> ["id"]
  const pathParams = [...path.matchAll(/{(\w+)}/g)].map((m) => m[1]);

  registry.registerPath({
    method,
    path,
    summary,
    request: {
      ...(pathParams.length > 0 && {
        params: z.object(
          Object.fromEntries(pathParams.map((p) => [p, z.string()])),
        ),
      }),
      ...(body && {
        body: {
          required: true,
          content: { "application/json": { schema: body } },
        },
      }),
    },
    responses: { 200: { description: "Success" } },
  });
}

// register your routes here
registerRoute("get", "/events", undefined, "All events");
registerRoute("get", "/events/{id}", undefined, "Single event");
registerRoute(
  "post",
  "/events",
  createEventSchema,
  "Create event [Organizer only]",
);
registerRoute(
  "patch",
  "/events/{id}",
  updateEventSchema,
  "Update event [Organizer only]",
);
registerRoute(
  "post",
  "/bookings",
  bookTicketSchema,
  "Book ticket [Customer only]",
);
registerRoute("get", "/bookings", undefined, "My bookings [Customer only]");

const spec = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "Event Booking API", version: "1.0.0" },
  servers: [{ url: "/" }], // works both locally and on Render
});

writeFileSync("./openapi.json", JSON.stringify(spec, null, 2));
