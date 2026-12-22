import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma.js";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const role = (user as any).role;
          if (role && !["ORGANIZER", "CUSTOMER"].includes(role)) {
            throw new Error("Invalid role");
          }
          return { data: user };
        },
      },
    },
  },
  // trustedOrigins: [process.env.APP_URL!], frontend urls that are allowed to call your auth endpoints
});
