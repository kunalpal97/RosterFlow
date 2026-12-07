import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import type { UserRole } from "@/types";

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;

        if (!email || !password) return null;

        const user = await prisma.user.findUnique({
          where: { email: email.toLowerCase().trim() },
          include: { employee: { select: { podId: true } } },
        });

        if (!user) return null;

        const isValid = await bcrypt.compare(password, user.passwordHash);
        if (!isValid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role as UserRole,
          employeeId: user.employeeId,
          podId: user.employee?.podId ?? null,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as {
          id: string;
          role: UserRole;
          employeeId: string | null;
          podId: string | null;
        };
        token.id = u.id;
        token.role = u.role;
        token.employeeId = u.employeeId;
        token.podId = u.podId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const sUser = session.user as unknown as {
          id: string;
          role: UserRole;
          employeeId: string | null;
          podId: string | null;
        };
        sUser.id = token.id as string;
        sUser.role = token.role as UserRole;
        sUser.employeeId = (token.employeeId as string | null) ?? null;
        sUser.podId = (token.podId as string | null) ?? null;
      }
      return session;
    },
  },
});
