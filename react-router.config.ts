import type { Config } from '@react-router/dev/config'

export default {
  // A server is required: it runs sign-in, keeps the tokens in HttpOnly
  // cookies and forwards the browser's AGS calls through /api, so tokens never
  // reach page scripts.
  ssr: true
} satisfies Config
