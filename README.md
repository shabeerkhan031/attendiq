# AttendIQ — Digital Student Attendance Management

A full-stack web app that replaces a paper attendance notebook: the professor marks attendance for the class in seconds,
and parents log in to check their own child's attendance (no more phone calls).

**Stack:** React 18 (Vite, Recharts) · Node.js 22 + Express · SQLite (built-in `node:sqlite`) · JWT auth (bcrypt-hashed passwords)

## Features
- **Professor dashboard** – total students, Present / Late / Absent counts, attendance %, trend, department and distribution charts, absentee call list, low-attendance alerts
- **Student management** – add / edit / delete, search, department & year filters, parent contact details, parent-portal password reset
- **Attendance** – pick any past date, mark Present / Late / Absent, save, edit later; one record per student per date (enforced in API *and* by a DB unique constraint)
- **Parent portal** – separate login (Student ID + password); today's status, monthly calendar, monthly %, 6-month trend, full history with filters. The student is taken from the login token, never from the request, so a parent can only ever see their own child
- **Reports** – daily, weekly, monthly, student-wise; export to **CSV** and **Excel (.xlsx)**
- Responsive blue/white SaaS UI (sidebar becomes a slide-out menu on mobile)

> Attendance % = (Present + Late) ÷ recorded class days.

## Run locally
Requires **Node 22.5+**.
```bash
npm run build      # installs server + client deps and builds the React app
npm start          # http://localhost:3000   (seeds 40 demo students on first run)
```
Development with hot reload: `npm run dev:server` and `npm run dev:client` (open http://localhost:5173).
Tests: `npm test` (10 API tests: auth, role isolation, validation, duplicates, reports/exports).

### Demo logins (only when `AUTO_SEED=true`)
| Portal | Username | Password |
|---|---|---|
| Professor | `professor` | `prof123` |
| Parent | `STU001` … `STU040` | `parent123` |

## Deploy to a public URL
The app is one container: Express serves the API and the built React app on a single port. SQLite stores data in one file,
so **you need a persistent disk/volume** or data is lost when the service restarts.

### Option A — Render (easiest, ~5 min)
1. Push this folder to a new GitHub repository.
2. Render dashboard → **New → Blueprint** → select the repo (it reads `render.yaml`).
3. When prompted, enter `PROFESSOR_PASSWORD`. Deploy.
4. Your URL is `https://attendiq-xxxx.onrender.com`. Sign in as the professor, add students in **Students** (each gets a parent login = Student ID, default password `parent123`), and share the URL with parents.

The blueprint uses the paid *Starter* plan because persistent disks are not available on the free plan. Want a trial with demo data?
Set `AUTO_SEED=true` and `SHOW_DEMO_HINTS=true` — but on the free plan the data resets on every restart.

### Option B — Railway
New Project → Deploy from GitHub repo (it detects the Dockerfile) → add a **Volume** mounted at `/data` →
set variables: `DB_PATH=/data/attendance.db`, `JWT_SECRET=<random>`, `AUTO_SEED=false`, `PROFESSOR_PASSWORD=<yours>` → Settings → Networking → **Generate Domain**.

### Option C — Fly.io
```bash
fly launch --no-deploy            # accept the Dockerfile
fly volumes create data --size 1
# in fly.toml add:  [mounts] source="data" destination="/data"   and   [env] DB_PATH="/data/attendance.db"
fly secrets set JWT_SECRET=$(openssl rand -hex 32) PROFESSOR_PASSWORD=yourpassword AUTO_SEED=false
fly deploy                        # gives you https://<app>.fly.dev
```

### Option D — Any VPS
`docker build -t attendiq . && docker run -d -p 80:3000 -v attendiq-data:/data -e JWT_SECRET=... -e AUTO_SEED=false -e PROFESSOR_PASSWORD=... attendiq`
(put Caddy/nginx in front for HTTPS).

## Configuration
See `.env.example`. Important in production: set a long random `JWT_SECRET`, `AUTO_SEED=false`, a strong `PROFESSOR_PASSWORD`,
`SHOW_DEMO_HINTS=false`, and keep `DB_PATH` on a persistent volume. **Back up the SQLite file** (e.g. download `/data/attendance.db` regularly).

## Project layout
```
server/  src/{app,auth,db,seed,utils}.js  src/routes/{students,attendance,dashboard,reports,parent}.js  test/api.test.js
client/  src/pages/{Login,Dashboard,Students,Attendance,Reports,Parent,Account}.jsx  src/components  src/styles.css
Dockerfile  render.yaml  .env.example
```
