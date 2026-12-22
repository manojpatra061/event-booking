// note: server needs to be running

import "dotenv/config";
import { auth } from "../../src/lib/auth";
import { prisma } from "../../src/lib/prisma";

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

const PASSWORD = "Testing123!";
const atEmailCom = "@loadtest.dev";

async function ensureUser(
  name: string,
  email: string,
  role: "ORGANIZER" | "CUSTOMER",
) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  // signing up
  await auth.api.signUpEmail({
    body: { name, email, password: PASSWORD, role } as any,
  });
  return prisma.user.findUniqueOrThrow({ where: { email } });
}

async function main() {
  // create organizer
  const organizer = await ensureUser(
    "Test Organizer",
    `testorg${atEmailCom}`,
    "ORGANIZER",
  );

  // create customer
  const customer = await ensureUser(
    "Test Customer",
    `testcust${atEmailCom}`,
    "CUSTOMER",
  );

  // create event
  const startsAt = dayjs().add(1, "year").utc().format();
  const endsAt = dayjs(startsAt).add(1, "day").utc().format();
  const eventData = {
    id: "test-event-id",
    organizerId: organizer.id,
    totalSeats: 1000000,
    availableSeats: 1000000,
    description: "test description",
    venue: "test venue",
    title: "test title",
    price: 1000,
    startsAt,
    endsAt,
  };
  const event = await prisma.event.upsert({
    where: { id: eventData.id },
    create: eventData,
    update: eventData,
  });

  console.log({
    organizer: { id: organizer.id, email: organizer.email, pw: PASSWORD },
    event: {
      id: event.id,
      startsAt: event.startsAt,
      availableSeats: event.availableSeats,
      price: event.price,
      title: event.title,
      venue: event.venue,
    },
    customer: { id: customer.id, email: customer.email, pw: PASSWORD },
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
