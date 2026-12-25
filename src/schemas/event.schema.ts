import { z } from "zod";

export const createEventSchema = z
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

export const updateEventSchema = z
  .object({
    title: z.string().min(3),
    description: z.string(),
    venue: z.string(),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    price: z.number().int().min(0),
    totalSeats: z.number().int().min(1),
  })
  .partial();
