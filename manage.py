"""Offline, operator-only account provisioning and password recovery."""
import argparse
import getpass
import secrets
import time

import app


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["admin", "reset-password"])
    parser.add_argument("--email", help="Required for reset-password")
    args = parser.parse_args()
    if not (app.DATA / "app.sqlite3").exists():
        parser.error("Start the app once to initialise its database.")
    email = app.ADMIN_EMAIL if args.command == "admin" else (args.email or "").strip().lower()
    if not email:
        parser.error("Set ADMIN_EMAIL in .env for admin, or provide --email for reset-password.")
    app.email_address(email)
    password = getpass.getpass("New password (at least 10 characters): ")
    confirm = getpass.getpass("Confirm password: ")
    if len(password) < 10 or len(password) > 128 or password != confirm:
        parser.error("Passwords must match and contain 10–128 characters.")
    with app.db() as c:
        row = c.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone()
        if row:
            c.execute("UPDATE users SET password=? WHERE id=?", (app.password_hash(password), row["id"]))
            c.execute("DELETE FROM sessions WHERE user_id=?", (row["id"],))
        elif args.command == "admin":
            c.execute("INSERT INTO users VALUES (?,?,?,?,?,?,?)", (secrets.token_hex(16), "Administrator", email, app.password_hash(password), 0, None, int(time.time())))
        else:
            parser.error("Account not found.")
    print("Account provisioned. Sign in using this email and password. Existing sessions were revoked.")


if __name__ == "__main__":
    main()
