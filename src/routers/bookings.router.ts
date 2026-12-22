import express from "express";
import type { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../lib/errors.js";
import { requireAuth, requireRole } from "../middlewares/auth.js";
import { bookingQueue } from "../lib/queues.js";

const router: Router = express.Router();

const bookSchema = z.object({
  eventId: z.string().min(1),
  quantity: z.number().int().min(1).max(10),
});

// CUSTOMER: book tickets
router.post("/", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const parsed = bookSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ errors: parsed.error.flatten() });
  const { eventId, quantity } = parsed.data;
  const customerId = (req as any).user.id;

  const booking = await prisma.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event || event.status !== "ACTIVE")
      throw new HttpError(404, "Event not found");
    if (event.startsAt < new Date())
      throw new HttpError(400, "Event already started");

    // atomic: decrements only if enough seats remain, so no overbooking under concurrency
    const updated = await tx.event.updateMany({
      where: {
        id: eventId,
        status: "ACTIVE",
        availableSeats: { gte: quantity },
      },
      data: { availableSeats: { decrement: quantity } },
    });
    if (updated.count === 0)
      throw new HttpError(409, "Not enough seats available");

    return tx.booking.create({
      data: {
        eventId,
        customerId,
        quantity,
        totalPrice: event.price * quantity,
      },
    });
  });

  // Background Task 1: Booking Confirmation
  await bookingQueue.add(
    "send-confirmation",
    { bookingId: booking.id },
    { jobId: `booking-confirm-${booking.id}` },
  );

  res.status(201).json(booking);
});

// CUSTOMER: my bookings
router.get("/", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: { customerId: (req as any).user.id },
    include: {
      event: {
        select: {
          id: true,
          title: true,
          venue: true,
          startsAt: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(bookings);
});

// CUSTOMER: cancel my booking (releases seats)
router.delete(
  "/:id",
  requireAuth,
  requireRole("CUSTOMER"),
  async (req, res) => {
    const id = req.params.id as string;
    const customerId = (req as any).user.id;

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id } });
      if (!booking || booking.customerId !== customerId)
        throw new HttpError(404, "Booking not found");

      // guard against double-cancel: only flips if still CONFIRMED
      const flipped = await tx.booking.updateMany({
        where: { id, status: "CONFIRMED" },
        data: { status: "CANCELLED" },
      });
      if (flipped.count === 0)
        throw new HttpError(409, "Booking already cancelled");

      await tx.event.update({
        where: { id: booking.eventId },
        data: { availableSeats: { increment: booking.quantity } },
      });
      return { ...booking, status: "CANCELLED" };
    });

    res.json(result);
  },
);

export const bookingsRouter = router;
