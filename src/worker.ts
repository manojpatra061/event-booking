import "dotenv/config";
import { Worker } from "bullmq";
import { connection } from "./lib/redis.js";
import { prisma } from "./lib/prisma.js";
import { sendMail } from "./lib/mailer.js";
import { eventQueue } from "./lib/queues.js";

const bookingWorker = new Worker(
  "booking",
  async (job) => {
    console.log(
      `
      --------------------------
      [worker] picked up job ${job.id} (attempt ${job.attemptsMade + 1})`,
      job.data,
    );

    const booking = await prisma.booking.findUnique({
      where: { id: job.data.bookingId },
      include: { customer: true, event: true },
    });
    if (!booking) {
      console.log("[worker] booking not found, skipping");
      return;
    }
    if (booking.confirmationSentAt) {
      console.log("[worker] already confirmed earlier, skipping");
      return;
    }

    console.log(
      `[worker] sending confirmation email to ${booking.customer.email} 
        for "${booking.event.title}"`,
    );

    await sendMail(
      { email: booking.customer.email, name: booking.customer.name },
      `Booking confirmed: ${booking.event.title}`,
      `...html...`,
    );

    await prisma.booking.update({
      where: { id: booking.id },
      data: { confirmationSentAt: new Date() },
    });
  },
  { connection, concurrency: 5 },
);

bookingWorker.on("completed", (job) =>
  console.log(`[worker] job "${job.id}" completed`),
);
bookingWorker.on("failed", (job, err) =>
  console.error(
    `[worker] job "${job?.id}" failed (attempt ${job?.attemptsMade}):`,
    err.message,
  ),
);

const eventWorker = new Worker(
  "event-updates",
  async (job) => {
    // Step A: find everyone who booked, create one small job per customer
    if (job.name === "fan-out") {
      const { eventId, kind, changes } = job.data;
      console.log(
        `[event-worker] fan-out for event ${eventId} (${kind})`,
        changes,
      );

      const bookings = await prisma.booking.findMany({
        where: { eventId, status: "CONFIRMED" },
        include: { customer: true },
      });

      // one email per customer, even if they booked twice
      const customers = new Map(
        bookings.map((b) => [b.customerId, b.customer]),
      );
      console.log(`[event-worker] ${customers.size} customer(s) to notify`);

      await eventQueue.addBulk(
        [...customers.values()].map((c) => ({
          name: "send-update-email",
          data: { eventId, customerId: c.id, kind, changes },
          opts: { jobId: `${job.id}-${c.id}` },
        })),
      );
      return;
    }

    // Step B: one job per customer
    if (job.name === "send-update-email") {
      const { eventId, customerId, kind, changes } = job.data;

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      const customer = await prisma.user.findUnique({
        where: { id: customerId },
      });
      if (!event || !customer) return;

      console.log(
        `[event-worker] WOULD email ${customer.email}: "${event.title}" ${kind}`,
      );

      // PIECE 3: uncomment when ready
      const subject =
        kind === "CANCELLED"
          ? `Event cancelled: ${event.title}`
          : `Event updated: ${event.title}`;
      const body =
        kind === "CANCELLED"
          ? `<p>Unfortunately <b>${event.title}</b> has been cancelled.</p>`
          : `<p><b>${event.title}</b> was updated. Changed: ${changes.join(", ")}.</p>
             <p>Venue: ${event.venue}<br/>
             Starts: ${event.startsAt.toUTCString()}<br/>
             Ends: ${event.endsAt.toUTCString()}</p>`;
      await sendMail(
        { email: customer.email, name: customer.name },
        subject,
        `<p>Hi ${customer.name},</p>${body}`,
      );
    }
  },
  { connection, concurrency: 5 },
);

eventWorker.on("completed", (job) =>
  console.log(`[event-worker] job ${job.id} completed`),
);
eventWorker.on("failed", (job, err) =>
  console.error(
    `[event-worker] job ${job?.id} failed (attempt ${job?.attemptsMade}):`,
    err.message,
  ),
);

console.log("Worker running");
