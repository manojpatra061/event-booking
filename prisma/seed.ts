import "dotenv/config";
import { auth } from "../src/lib/auth";
import { prisma } from "../src/lib/prisma";

const PASSWORD = "Password123!";

async function ensureUser(
  name: string,
  email: string,
  role: "ORGANIZER" | "CUSTOMER",
) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  await auth.api.signUpEmail({
    body: { name, email, password: PASSWORD, role } as any,
  });
  return prisma.user.findUniqueOrThrow({ where: { email } });
}

const daysFromNow = (d: number, hours = 18) => {
  const t = new Date();
  t.setDate(t.getDate() + d);
  t.setHours(hours, 0, 0, 0);
  return t;
};

async function main() {
  const org1 = await ensureUser(
    "Prabhu Organizer",
    "org1@seed.test",
    "ORGANIZER",
  );
  const org2 = await ensureUser(
    "Omar Organizer",
    "org2@seed.test",
    "ORGANIZER",
  );
  const c1 = await ensureUser("Manoj Customer", "cust1@seed.test", "CUSTOMER");
  const c2 = await ensureUser("Charan Customer", "cust2@seed.test", "CUSTOMER");
  const c3 = await ensureUser("Chhaya Customer", "cust3@seed.test", "CUSTOMER");

  // booked = seats already taken by seeded bookings below
  const events = [
    {
      id: "seed-event-1",
      title: "Odisha Tech Meetup",
      venue: "Bhubaneswar",
      organizerId: org1.id,
      total: 100,
      booked: 5,
      startDays: 7,
      price: 49900,
    },
    {
      id: "seed-event-2",
      title: "Sambalpuri Music Night",
      venue: "Rourkela",
      organizerId: org1.id,
      total: 50,
      booked: 0,
      startDays: 14,
      price: 29900,
    },
    {
      id: "seed-event-3",
      title: "Startup Pitch Day",
      venue: "Cuttack",
      organizerId: org2.id,
      total: 200,
      booked: 0,
      startDays: 30,
      price: 0,
    },
    {
      id: "seed-event-soldout",
      title: "Sold Out Workshop",
      venue: "Online",
      organizerId: org2.id,
      total: 5,
      booked: 5,
      startDays: 10,
      price: 99900,
    },
    {
      id: "seed-event-past",
      title: "Past Event (not bookable)",
      venue: "Delhi",
      organizerId: org2.id,
      total: 30,
      booked: 0,
      startDays: -5,
      price: 10000,
    },
  ];

  for (const e of events) {
    const data = {
      title: e.title,
      description: `${e.title}: seeded event for testing`,
      venue: e.venue,
      startsAt: daysFromNow(e.startDays),
      endsAt: daysFromNow(e.startDays, 21),
      price: e.price,
      totalSeats: e.total,
      availableSeats: e.total - e.booked,
      organizerId: e.organizerId,
      status: "ACTIVE",
    };
    await prisma.event.upsert({
      where: { id: e.id },
      update: data,
      create: { id: e.id, ...data },
    });
  }

  const bookings = [
    {
      id: "seed-booking-1",
      eventId: "seed-event-1",
      customerId: c1.id,
      quantity: 2,
      price: 49900,
    },
    {
      id: "seed-booking-2",
      eventId: "seed-event-1",
      customerId: c2.id,
      quantity: 3,
      price: 49900,
    },
    {
      id: "seed-booking-3",
      eventId: "seed-event-soldout",
      customerId: c3.id,
      quantity: 5,
      price: 99900,
    },
  ];
  for (const b of bookings) {
    const data = {
      eventId: b.eventId,
      customerId: b.customerId,
      quantity: b.quantity,
      totalPrice: b.price * b.quantity,
      status: "CONFIRMED",
      confirmationSentAt: new Date(),
    };
    await prisma.booking.upsert({
      where: { id: b.id },
      update: data,
      create: { id: b.id, ...data },
    });
  }

  console.log("Seeded. All users use password:", PASSWORD);
}

main().finally(() => prisma.$disconnect());
