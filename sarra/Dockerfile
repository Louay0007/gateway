# Zero-dependency service: Node 24 has node:sqlite built in.
FROM node:24-alpine

WORKDIR /app
COPY package.json server.mjs ./
COPY lib ./lib
COPY public ./public

ENV HOST=0.0.0.0
ENV PORT=4300
EXPOSE 4300

CMD ["node", "server.mjs"]
