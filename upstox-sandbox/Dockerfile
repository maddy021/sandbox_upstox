# Use official Node.js LTS (Long Term Support) image
FROM node:20-alpine

# Set working directory in container
WORKDIR /usr/src/app

# Copy package.json and package-lock.json (if available)
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application source code
COPY . .

# Expose the port your app runs on (adjust if needed)
EXPOSE 3002

# Set environment to production
ENV NODE_ENV=production

# Start the application
CMD ["npm", "start"]