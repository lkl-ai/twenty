FROM twentycrm/twenty@sha256:45d4220dbafb7a6cfdd9112c2a46303f8e8087f5f1cac9f22483ad17572ace9d

USER root

COPY railway/patch-ai-dedupe.js /tmp/patch-ai-dedupe.js
COPY railway/patch-preserve-null-record-updates.js /tmp/patch-preserve-null-record-updates.js
COPY railway/patch-gtm-google.cjs /tmp/patch-gtm-google.cjs
RUN node /tmp/patch-gtm-google.cjs \
  && node /tmp/patch-ai-dedupe.js \
  && node /tmp/patch-preserve-null-record-updates.js \
  && rm /tmp/patch-gtm-google.cjs /tmp/patch-ai-dedupe.js /tmp/patch-preserve-null-record-updates.js

USER 1000
