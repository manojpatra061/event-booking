import express, { type Express, type Request, type Response } from "express";
import { eventsRouter } from "./routers/events.router.js";
import { bookingsRouter } from "./routers/bookings.router.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import { swaggerRouter } from "./routers/swagger.router.js";

const app: Express = express();
const PORT = 3000;

app.all("/api/auth/*splat", toNodeHandler(auth));
app.use(express.json());

app.get("/", (req: Request, res: Response) => {
  res.json({ msg: "Hello World!" });
});
app.use("/events", eventsRouter);
app.use("/bookings", bookingsRouter);
app.use("/swagger", swaggerRouter);

app.listen(PORT, () => {
  console.log("server is running: http://localhost:3000");
});
