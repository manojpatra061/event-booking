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

type Route = {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  body?: z.ZodType;
  query?: z.ZodObject;
  summary?: string;
};

const registry = new OpenAPIRegistry();

function registerRoute({ method, path, body, query, summary }: Route) {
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
      ...(query && { query }),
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
registerRoute({ method: "get", path: "/events", summary: "All events" });

registerRoute({ method: "get", path: "/events/{id}", summary: "Single event" });

registerRoute({
  method: "post",
  path: "/events",
  body: createEventSchema,
  summary: "Create event [Organizer only]",
});

registerRoute({
  method: "patch",
  path: "/events/{id}",
  body: updateEventSchema,
  summary: "Update event [Organizer only]",
});

registerRoute({
  method: "post",
  path: "/bookings",
  body: bookTicketSchema,
  summary: "Book ticket [Customer only]",
});

registerRoute({
  method: "get",
  path: "/bookings",
  query: z.object({
    page: z.coerce.number().default(1),
    limit: z.coerce.number().default(10),
  }),
  summary: "My bookings [Customer only]",
});

const spec = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "Event Booking API", version: "1.0.0" },
  servers: [{ url: "/" }], // works both locally and on Render
});

writeFileSync("./openapi.json", JSON.stringify(spec, null, 2));
