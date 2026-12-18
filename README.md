# FITMATE (Phase 1)
Modular monolith: React (Vite) -> /api/v1 -> Spring Boot (controller, service, repository) -> PostgreSQL (Flyway).
Every private row carries user_id, taken from the JWT and never from the request.

## Run (Java 21, Maven, Node 20+, Docker)
    cp .env.example .env      # edit all values
    docker compose up -d
    set -a; . ./.env; set +a; (cd backend && mvn spring-boot:run)
    cd frontend && npm install && npm run dev
Open http://localhost:5173 and register Ronit and Sanu with the two allowed emails.

## Not yet built
Refresh/logout endpoints, rate limiting, privacy controls, tests, Swagger, and Phases 2-7.
