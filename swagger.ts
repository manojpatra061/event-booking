import swaggerAutogen from "swagger-autogen";

const doc = {
  info: { title: "Event Booking API", version: "1.0.0" },
  servers: [{ url: "/" }], // works both locally and on Render
};

swaggerAutogen({ openapi: "3.0.0" })(
  "./openapi.json",
  ["./src/server.ts"],
  doc,
);
