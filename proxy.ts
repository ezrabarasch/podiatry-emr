import { withAuth } from 'next-auth/middleware'

export default withAuth({
  pages: {
    signIn: '/login',
  },
})

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/patients/:path*',
    '/visits/:path*',
    '/scheduler/:path*',
  ],
}
