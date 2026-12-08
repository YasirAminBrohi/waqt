import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/database/prisma";
import { authConfig } from "./auth.config";
import { provisionNewUser } from "./provision";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  ...authConfig,
  events: {
    async createUser({ user }) {
      if (user.id) {
        await provisionNewUser(user.id);
      }
    },
  },
});
