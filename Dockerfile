# Use the official Bun image
FROM oven/bun:latest

# Set the working directory
WORKDIR /app

# Copy package.json and bun.lock (if it exists)
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install --frozen-lockfile

# Copy the rest of the application
COPY . .

# Build the project
RUN bun run build

# TanStack Start preview currently expects server.js in dist/server
RUN cp dist/server/index.js dist/server/server.js

# Expose the port the app runs on
EXPOSE 3000

# Start the application in preview mode (production-like)
CMD ["bun", "run", "preview", "--host", "0.0.0.0", "--port", "3000"]
