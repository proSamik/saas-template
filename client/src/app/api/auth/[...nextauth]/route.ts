/**
 * NextAuth configuration and setup for authentication
 * 
 * This module configures NextAuth.js for handling authentication in the application.
 * It sets up:
 * - Credentials provider for email/password login
 * - Google OAuth provider for social login
 * - Custom session and JWT type extensions
 * - Authentication callbacks for sign in, JWT, and session handling
 * - Custom error and login pages
 */

import NextAuth from 'next-auth'
import type { NextAuthConfig } from 'next-auth'
import type { DefaultSession } from 'next-auth'
import type { JWT } from 'next-auth/jwt'
import CredentialsProvider from 'next-auth/providers/credentials'
import GoogleProvider from 'next-auth/providers/google'
import axios from 'axios'

// Extend the built-in session type to include custom fields
declare module 'next-auth' {
  interface Session {
    user: {
      id: string | undefined
    } & DefaultSession['user']
    accessToken?: string
  }

  interface User {
    accessToken?: string
  }

  interface SignInCallbackParams {
    trigger?: 'signIn' | 'link'
  }
}

// Extend the JWT type to include custom fields
declare module 'next-auth/jwt' {
  interface JWT {
    id?: string
    accessToken?: string
  }
}

// Type definition for the authentication response from our API
interface AuthUser {
  id: string
  email: string
  name: string
  token: string
}

// Type definition for linked accounts
interface LinkedAccount {
  id: string
  provider: string
  email: string
}

const handler = NextAuth({
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code"
        }
      }
    }),
    CredentialsProvider({
      id: 'credentials',
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      // Authorize user credentials against our API
      async authorize(credentials) {
        console.log('[NextAuth] Attempting credentials login:', { email: credentials?.email })
        
        if (!credentials?.email || !credentials?.password) {
          console.log('[NextAuth] Missing credentials')
          return null
        }

        try {
          console.log('[NextAuth] Making login request to API')
          const response = await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
            email: credentials.email,
            password: credentials.password,
          })

          const userData = response.data as AuthUser
          console.log('[NextAuth] Login successful:', { id: userData.id, email: userData.email })
          return {
            id: userData.id,
            email: userData.email,
            name: userData.name,
            accessToken: userData.token
          }
        } catch (error: any) {
          console.error('[NextAuth] Login failed:', error.response?.data || error.message)
          throw new Error(error.response?.data?.message || 'Invalid credentials')
        }
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === 'google') {
        try {
          const response = await axios.post(`${process.env.NEXT_PUBLIC_API_URL}/auth/google`, {
            token: account.access_token,
            email: user.email,
            name: user.name
          }, {
            headers: {
              'Content-Type': 'application/json',
              'Origin': process.env.NEXT_PUBLIC_CLIENT_URL
            }
          });
          
          if (response.data?.accessToken) {
            user.accessToken = response.data.accessToken;
            return true;
          }
          return false;
        } catch (error) {
          console.error('Google sign-in error:', error);
          return false;
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user?.accessToken) {
        token.accessToken = user.accessToken;
      } else if (account?.access_token) {
        token.accessToken = account.access_token;
      }
      if (user?.id) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token?.accessToken) {
        session.accessToken = token.accessToken as string;
      }
      if (token?.id) {
        session.user.id = token.id as string;
      }
      return session;
    }
  },
  pages: {
    signIn: '/auth/login',
    error: '/auth/error',
  }
})

export { handler as GET, handler as POST } 