# Use the official Playwright image that comes with Node.js and browser dependencies pre-configured.
FROM mcr.microsoft.com/playwright:v1.45.0-jammy

# Set working directory
WORKDIR /app

# Copy root package.json and package-lock.json first
COPY package.json package-lock.json ./

# Copy packages' package.json files to cache npm install layers
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

# Install all dependencies (including workspace dependencies)
RUN npm ci

# Copy the rest of the application files
COPY . .

# Build both backend and frontend applications
RUN npm run build

# Expose the backend port
EXPOSE 3000

# Set environment variables for production
ENV NODE_ENV=production
ENV PORT=3000
ENV BROWSER_MODE=headless
ENV DATABASE_PATH=/app/data/applypilot.sqlite
ENV BROWSER_STORAGE_DIR=/app/data/browser_profile

# Create the data volume directory
RUN mkdir -p /app/data

# Start the Express backend server (which also serves the frontend dist)
CMD ["npm", "run", "start", "--workspace=backend"]
