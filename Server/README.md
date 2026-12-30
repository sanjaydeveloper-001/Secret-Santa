# Secret Santa Backend

Node.js, Express, MongoDB and Nodemailer. The organizer coordinates the game and never sees the pairings through the application.

## Setup

Needs Node.js 20.19 or newer, a MongoDB server and an SMTP account.

```bash
npm install
cp .env.example .env    # then fill it in
npm start
```

To install the packages from scratch instead:

```bash
npm i express mongoose nodemailer dotenv zod helmet cors jsonwebtoken bcryptjs express-rate-limit
npm i -D supertest smtp-server mailparser mongodb-memory-server
```

## Tests

```bash
npm run test:unit      # no database or mail server needed
npm run test:privacy   # full game against a real database and a local test mail server
```

`test:privacy` downloads a MongoDB binary on first run. To use your own server, set `TEST_MONGODB_URI`. **That database is dropped**, so never point it at real data.

**Status:** the unit tests pass. The full privacy test has not been run yet, so run it before real use.

## API

All `/api/games` routes need `Authorization: Bearer <token>`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/register`, `/api/auth/login` | Organizer account and token |
| POST, GET | `/api/games` | Create or list games |
| POST, GET | `/api/games/:gameId/participants` | Add (one or many) or list |
| GET, PATCH, DELETE | `/api/games/:gameId/participants/:participantId` | View, edit, remove |
| POST | `/api/games/:gameId/start` | Assign and send |
| GET | `/api/games/:gameId/status` | Status and delivery counts |
| POST | `/api/games/:gameId/retry-emails` | Retry all failed |
| POST | `/api/games/:gameId/participants/:participantId/retry-email` | Retry one |

### Sample requests and responses

The responses are illustrative, with shortened IDs.

```bash
BASE=http://localhost:5000/api

curl -X POST $BASE/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Organizer","email":"org@example.com","password":"a-long-password"}'
# 201 {"success":true,"data":{"token":"eyJ...","organizer":{"id":"65a1","name":"Organizer","email":"org@example.com"}}}

TOKEN=eyJ...

curl -X POST $BASE/games -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Office 2027"}'
# 201 {"success":true,"data":{"game":{"id":"65b2","name":"Office 2027","status":"Draft"}}}

GAME=65b2

curl -X POST $BASE/games/$GAME/participants -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"participants":[
    {"name":"Sanjay","gender":"Male","email":"sanjay@example.com"},
    {"name":"Priya","gender":"Female","email":"priya@example.com"},
    {"name":"David","gender":"Male","email":"david@example.com"}]}'
# 201 {"success":true,"data":{"participants":[{"id":"65c3","name":"Sanjay",...}]}}

curl -X POST $BASE/games/$GAME/start -H "Authorization: Bearer $TOKEN"
# 202 {"success":true,"data":{"message":"Game started. Emails are being sent.","status":"Started","queued":3}}

curl $BASE/games/$GAME/status -H "Authorization: Bearer $TOKEN"
# 200 {"success":true,"data":{"game":{...,"status":"Started"},"totalParticipants":3,
#      "emails":{"sent":2,"failed":1,"pending":0,"sending":0}}}

curl -X POST $BASE/games/$GAME/retry-emails -H "Authorization: Bearer $TOKEN"
# 202 {"success":true,"data":{"queued":1}}
```

Errors share one shape:

```json
{"success":false,"error":{"code":"GAME_ALREADY_STARTED","message":"The game has already started; participants are locked"}}
```

## Behaviour to know

- **Status:** `Draft` (fewer than 2 people), `Ready`, `Started` (assigned, some emails not yet sent), `Completed` (all sent).
- **"Sent" means the mail server accepted it.** A later bounce is not detected.
- **Participants lock at start.** Otherwise the organizer could change someone's address to their own and press retry. A wrong address found after starting means creating a new game.
- **Names are unique within a game**, so "You got John" is never ambiguous.
- **Small games reveal themselves.** With 2 players each knows the other's assignment. With 3, knowing your own tells you the rest.
- If the server stops mid-send, call `retry-emails`. Emails left in `sending` become retryable after 10 minutes, and one could arrive twice with the same content.

## Privacy: what the code cannot do

The API never returns pairings, and the database holds recipients only in AES-256-GCM encrypted form. **Someone who controls the server or the mail account can still read them.** For the organizer to truly not know:

1. **Someone else hosts it**, or at least holds `.env`, the server and the database. Anyone with `ASSIGNMENT_KEY` and database access can decrypt everything.
2. **The sending mailbox is not the organizer's.** Its Sent folder keeps every assignment email, and bounce messages may quote them.
3. **The organizer does not administer the email domain.** Mail admins can often read messages.
4. **Participants check their address** before the start. The organizer types these in, so a wrong one sends that assignment to another inbox.

## Production checklist

- Serve over HTTPS behind a reverse proxy. Behind a proxy, set Express `trust proxy` so rate limits apply per client.
- Give the app its own database user, limited to this database, and give the organizer no database account:
  ```js
  use secret-santa
  db.createUser({ user: "santa_app", pwd: passwordPrompt(), roles: [{ role: "readWrite", db: "secret-santa" }] })
  ```
- Enable MongoDB authentication and disk encryption. Assignment content is also encrypted by the app.
- Keep `ASSIGNMENT_KEY` in a secrets manager. If it is lost, unsent emails cannot be retried.
