# Runs the VS Code UI tests on a display nobody sees, so no window opens on the desktop. Built and run by
# scripts/ui-tests.ts --docker.
FROM node:24

# xvfb is the display, rsync copies the repo in; the rest is what VS Code needs on Linux.
RUN apt-get update && apt-get install -y --no-install-recommends \
      git xvfb xauth rsync \
      libgtk-3-0 libnss3 libxss1 libasound2 libgbm1 libxkbfile1 libsecret-1-0 \
      libx11-xcb1 libxcomposite1 libxdamage1 libxrandr2 libdrm2 libatk-bridge2.0-0 libcups2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /work
