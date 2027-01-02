# The web app as one container (docs/store/CLOUD_RUN_MOVE.md). Vercel does not
# read this file. Proof: scripts/cloud-run/verify-image.mjs.
#
# Debian slim, not alpine: sharp decodes the students' photos with the same
# glibc build CI and Vercel use. CI's Node major, its newest image.
FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Written into the pages when they are built: changing one is a new image. All
# of them are public, a browser receives every one.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
ARG NEXT_PUBLIC_PADDLE_ENV
ARG NEXT_PUBLIC_SIGNUP_CHECK
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_SITE_URL=https://tryknowflow.com
# The commit, sent with every answer, so a deploy can read which one is live.
ARG KF_BUILD
# VERCEL_ENV hides the 14 /preview pages. Set when the pages are built and again
# below, where they are served, so no deploy can forget it.
RUN : "${NEXT_PUBLIC_SUPABASE_URL:?}" "${NEXT_PUBLIC_SUPABASE_ANON_KEY:?}" "${NEXT_PUBLIC_SITE_URL:?}" \
 && KF_CONTAINER=1 VERCEL_ENV=production npm run build

FROM node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 VERCEL_ENV=production PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY scripts/cloud-run/body-limit.cjs ./
# Root owns the files and node runs them: the app cannot change itself.
USER node
EXPOSE 3000
# exec makes node the process that is told to stop, so work begun after an
# answer (after()) is finished first. HOSTNAME is set on the command itself:
# Docker gives every container one, its id, and the server would listen on that
# name alone. Google keeps a connection for 600 s, Node for 5. Headers: a
# session's cookies take about 7 KB of Node's 16.
CMD ["/bin/sh", "-c", "HOSTNAME=0.0.0.0 KEEP_ALIVE_TIMEOUT=620000 exec node --max-http-header-size=32768 --require ./body-limit.cjs server.js"]
