import express from "express";
import Database from "better-sqlite3";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const port = 3129;

const db = new Database(join(__dirname, "data.sqlite"));
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    slug TEXT PRIMARY KEY,
    title TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )
`);

try {
  db.exec(`ALTER TABLE events ADD COLUMN title TEXT DEFAULT ''`);
} catch (e) {
  // column already exists
}

db.exec(`
  CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_slug TEXT NOT NULL,
    name TEXT NOT NULL,
    date TEXT NOT NULL,
    FOREIGN KEY (event_slug) REFERENCES events(slug),
    UNIQUE(event_slug, name, date)
  )
`);

app.use(express.json());
app.use(express.static(join(__dirname, "dist")));

app.post("/api/events", (req, res) => {
  const slug = crypto.randomBytes(4).toString("hex");
  db.prepare("INSERT INTO events (slug) VALUES (?)").run(slug);
  res.json({ slug });
});

app.get("/api/events/:slug", (req, res) => {
  const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(
    req.params.slug
  );
  if (!event) return res.status(404).json({ error: "Not found" });

  const responses = db
    .prepare(
      "SELECT name, date FROM responses WHERE event_slug = ? ORDER BY date"
    )
    .all(req.params.slug);

  res.json({ event, responses });
});

app.post("/api/events/:slug/title", (req, res) => {
  const { title } = req.body;
  const { slug } = req.params;

  const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(slug);
  if (!event) return res.status(404).json({ error: "Not found" });

  db.prepare("UPDATE events SET title = ? WHERE slug = ?").run(title, slug);
  res.json({ ok: true });
});

app.post("/api/events/:slug/respond", (req, res) => {
  const { name, dates } = req.body;
  const { slug } = req.params;

  const event = db.prepare("SELECT * FROM events WHERE slug = ?").get(slug);
  if (!event) return res.status(404).json({ error: "Not found" });

  db.prepare(
    "DELETE FROM responses WHERE event_slug = ? AND name = ?"
  ).run(slug, name);

  const insert = db.prepare(
    "INSERT INTO responses (event_slug, name, date) VALUES (?, ?, ?)"
  );
  for (const date of dates) {
    insert.run(slug, name, date);
  }

  res.json({ ok: true });
});

app.get("*", (req, res) => {
  res.sendFile(join(__dirname, "dist", "index.html"));
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
