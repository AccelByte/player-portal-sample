import type { Config } from '@react-router/dev/config'

export default {
  // A server is required: it runs sign-in, keeps the tokens in HttpOnly
  // cookies and forwards the browser's AGS calls through /api, so tokens never
  // reach page scripts.
  ssr: true,
  // Path the app is served under, such as /ext-<namespace>-<app> on Extend. Set at build time.
  basename: process.env.BASE_PATH || '/'
} satisfies Config
