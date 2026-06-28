# Auth Testing Playbook

Step 1: MongoDB Verification
```
mongosh
use test_database
db.users.find({role: "admin"}).pretty()
db.users.findOne({role: "admin"}, {password_hash: 1})
```
Verify: bcrypt hash starts with `$2b$`, indexes exist on users.email (unique), login_attempts.identifier.

Step 2: API Testing
```
curl -c cookies.txt -X POST $URL/api/auth/register -H "Content-Type: application/json" -d '{"email":"u@test.com","password":"pass1234","name":"U"}'
curl -c cookies.txt -X POST $URL/api/auth/login -H "Content-Type: application/json" -d '{"email":"admin@ayine.app","password":"admin123"}'
cat cookies.txt
curl -b cookies.txt $URL/api/auth/me
```
Login returns the user object and sets access_token + refresh_token cookies. /me returns the same user via those cookies.

Notes for this app:
- Login is OPTIONAL. Anonymous users operate on the shared/public ledger (owner=null). Logged-in users get a private ledger scoped to their user id.
- Records endpoints accept cookies or `Authorization: Bearer <token>` (token also returned in login/register body).
- Test that records created while logged in are NOT visible when logged out, and vice versa.
