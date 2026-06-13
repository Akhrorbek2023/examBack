# Movies Backend (Express + MongoDB)

## Setup

- Copy `backend/.env.example` to `backend/.env` and fill values.
- Install deps: `npm install` (run inside `backend/`)
- Start: `npm run dev`
- Seed 5 movies: `npm run seed:movies`

## Endpoints

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/movies?page=1&limit=10&q=term`
- `GET /api/movies/:id`
- `POST /api/movies` (auth)
- `PUT /api/movies/:id` (auth, only creator)
- `DELETE /api/movies/:id` (auth, only creator)
- `GET /api/movies/:movieId/reviews`
- `POST /api/movies/:movieId/reviews` (auth, 1 review per user per movie)
- `DELETE /api/reviews/:id` (auth, only owner)
