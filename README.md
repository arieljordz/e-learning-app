# MERN E-Learning Platform

A teacher-managed e-learning platform where teachers create lessons and quizzes, and students read learning materials, complete timed assessments, and view their results.

## Product workflow

**Teacher:** Create subject → Create lesson/story → Create quiz and questions → Configure timer and passing score → Publish.

**Student:** Browse assigned/available lesson → Read content → Start quiz → Answer questions → Submit → View result.

**System:** Validate attempts → Enforce time limits → Grade objective questions → Store results → Report progress.

## Technology stack

- Frontend: React + Vite
- UI: Tailwind CSS
- State management: Redux Toolkit (use only where shared state is needed)
- Backend: Node.js + Express
- Database: MongoDB Atlas + Mongoose
- Authentication: JWT in secure, HTTP-only cookies where practical; bcrypt password hashing
- Validation: Zod or Joi
- API documentation: OpenAPI / Swagger
- Testing: Vitest or Jest, React Testing Library, Supertest
- Deployment: Vercel (frontend) and Render or Railway (API)

## Documentation

- [Software Requirements Specification](docs/SRS.md)
- [Development roadmap](docs/ROADMAP.md)
- [System architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Security and testing](docs/SECURITY_AND_TESTING.md)
- [Claude Code instructions](CLAUDE.md)

## MVP scope

1. Authentication and role-based access for Admin, Teacher, and Student.
2. Subject management.
3. Teacher-owned lesson/story CRUD and publishing.
4. Quiz and question management.
5. Multiple-choice and true/false question types.
6. Configurable timed quiz attempts.
7. Server-side answer evaluation and scoring.
8. Student result history and basic teacher reporting.

## Important product decisions

- Lesson reading time and quiz time are separate concepts. The MVP timer applies to the quiz after the student selects **Start Quiz**.
- Students must not receive correct answers or scoring keys before submission.
- Quiz attempts store snapshots of the question text, choices, point values, and grading configuration so later edits do not rewrite historical results.
- The backend is authoritative for attempt status, deadlines, and scores.
- Start with a modular monolith, not microservices.

## Getting started

1. Review the SRS and roadmap.
2. Confirm product decisions and wireframes.
3. Create the `client/` and `server/` applications.
4. Configure environment variables using `.env.example` files; never commit secrets.
5. Implement backend foundations and tests before connecting the frontend.
