import express from "express";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { eventQueue } from "../lib/queues.js";

const router: Router = express.Router();

const eventSchema = z
  .object({
    title: z.string().min(3),
    description: z.string().min(1),
    venue: z.string().min(1),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    price: z.number().int().min(0),
    totalSeats: z.number().int().min(1),
  })
  .refine((d) => d.endsAt > d.startsAt, {
    message: "endsAt must be after startsAt",
  });

// PUBLIC: list with pagination + search
router.get("/", async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 10, 50);
  const q = req.query.q as string | undefined;

  const where = {
    status: "ACTIVE",
    startsAt: { gte: new Date() },
    ...(q && { title: { contains: q, mode: "insensitive" as const } }),
  };
  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: { startsAt: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.event.count({ where }),
  ]);
  res.json({ items, page, limit, total });
});

router.get("/:id", async (req, res) => {
  const event = await prisma.event.findUnique({ where: { id: req.params.id } });
  if (!event) return res.status(404).json({ error: "Event not found" });
  res.json(event);
});

// ORGANIZER: attendees of my event
router.get(
  "/:id/bookings",
  requireAuth,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const id = req.params.id as string;
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return res.status(404).json({ error: "Event not found" });
    if (event.organizerId !== (req as any).user.id)
      return res.status(403).json({ error: "Not your event" });

    const bookings = await prisma.booking.findMany({
      where: { eventId: id, status: "CONFIRMED" },
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    res.json(bookings);
  },
);

// ORGANIZER: create
router.post("/", requireAuth, requireRole("ORGANIZER"), async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ errors: parsed.error.flatten() });

  const event = await prisma.event.create({
    data: {
      ...parsed.data,
      availableSeats: parsed.data.totalSeats,
      organizerId: (req as any).user.id,
    },
  });
  res.status(201).json(event);
});

// ORGANIZER: update own event
router.patch<{ id: string }>(
  "/:id",
  requireAuth,
  requireRole("ORGANIZER"),
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const parsed = z
      .object({
        title: z.string().min(3),
        description: z.string(),
        venue: z.string(),
        startsAt: z.coerce.date(),
        endsAt: z.coerce.date(),
        price: z.number().int().min(0),
        totalSeats: z.number().int().min(1),
      })
      .partial()
      .safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ errors: parsed.error.flatten() });

    const existing = await prisma.event.findUnique({
      where: { id: id as string },
    });
    if (!existing) return res.status(404).json({ error: "Event not found" });
    if (existing.organizerId !== (req as any).user.id)
      return res.status(403).json({ error: "Not your event" });

    const data: any = { ...parsed.data };
    if (data.totalSeats !== undefined) {
      const booked = existing.totalSeats - existing.availableSeats;
      if (data.totalSeats < booked)
        return res
          .status(400)
          .json({ error: `${booked} seats already booked` });
      data.availableSeats = data.totalSeats - booked;
    }

    // what changed (for the notification job later)
    const watched = [
      "title",
      "venue",
      "startsAt",
      "endsAt",
      "description",
      "price",
    ] as const;
    const changes = watched.filter(
      (k) =>
        data[k] !== undefined &&
        String(data[k]) !== String((existing as any)[k]),
    );

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data,
    });

    // Background Task 2: Event Update Notification
    if (changes.length) {
      await eventQueue.add(
        "fan-out",
        { eventId: id, kind: "UPDATED", changes },
        { jobId: `event-update-${id}-${updated.updatedAt.getTime()}` },
      );
    }

    res.json({ event: updated, changedFields: changes });
  },
);

// ORGANIZER: cancel own event
router.delete<{ id: string }>(
  "/:id",
  requireAuth,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const { id } = req.params;
    const existing = await prisma.event.findUnique({
      where: { id },
    });
    if (!existing) return res.status(404).json({ error: "Event not found" });
    if (existing.organizerId !== (req as any).user.id)
      return res.status(403).json({ error: "Not your event" });

    const event = await prisma.event.update({
      where: { id: existing.id },
      data: { status: "CANCELLED" },
    });

    // Background Task 2: Event Update Notification
    await eventQueue.add(
      "fan-out",
      { eventId: id, kind: "CANCELLED", changes: [] },
      { jobId: `event-cancel-${id}` },
    );

    res.json(event);
  },
);

export const eventsRouter = router;
