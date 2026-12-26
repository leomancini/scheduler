<?php
// Events and who can make which dates, in data/data.sqlite. The app itself is the static dist folder.
require __DIR__ . '/../lib/http.php';

try {
    handle($_SERVER['REQUEST_METHOD'], request_path());
} catch (PDOException $error) {
    error_log($error->getMessage());
    send_json(['error' => 'Something went wrong'], 500);
}
not_found();

function handle(string $method, string $path): void
{
    $db = database();

    if ($method === 'POST' && $path === '/api/events') {
        $slug = bin2hex(random_bytes(4));
        $db->prepare('INSERT INTO events (slug) VALUES (?)')->execute([$slug]);
        send_json(['slug' => $slug]);
    }

    if (!preg_match('#^/api/events/([^/]+)(?:/(title|respond))?/?$#', $path, $m)) {
        return;
    }
    $slug = $m[1];
    $part = $m[2] ?? '';
    if ($method !== ($part === '' ? 'GET' : 'POST')) {
        return;
    }

    $query = $db->prepare('SELECT * FROM events WHERE slug = ?');
    $query->execute([$slug]);
    $event = $query->fetch();
    if (!$event) {
        send_json(['error' => 'Not found'], 404);
    }

    if ($part === '') {
        $query = $db->prepare('SELECT name, date FROM responses WHERE event_slug = ? ORDER BY date');
        $query->execute([$slug]);
        send_json(['event' => $event, 'responses' => $query->fetchAll()]);
    }

    $body = json_body() ?? [];

    if ($part === 'title') {
        if (!is_string($body['title'] ?? null)) {
            send_json(['error' => 'Invalid title'], 400);
        }
        $db->prepare('UPDATE events SET title = ? WHERE slug = ?')->execute([$body['title'], $slug]);
        send_json(['ok' => true]);
    }

    $name = $body['name'] ?? null;
    $dates = $body['dates'] ?? null;
    if (!is_string($name) || !is_array($dates) || array_filter($dates, fn($date) => !is_string($date))) {
        send_json(['error' => 'Invalid response'], 400);
    }
    // Replace this person's dates in one step, so a failure can't lose the old ones.
    $db->beginTransaction();
    $db->prepare('DELETE FROM responses WHERE event_slug = ? AND name = ?')->execute([$slug, $name]);
    $insert = $db->prepare('INSERT INTO responses (event_slug, name, date) VALUES (?, ?, ?)');
    foreach (array_unique($dates) as $date) {
        $insert->execute([$slug, $name, $date]);
    }
    $db->commit();
    send_json(['ok' => true]);
}

function database(): PDO
{
    $db = new PDO('sqlite:' . __DIR__ . '/../data/data.sqlite', null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ]);
    $db->exec('PRAGMA foreign_keys = ON');
    $db->exec("CREATE TABLE IF NOT EXISTS events (
        slug TEXT PRIMARY KEY,
        title TEXT DEFAULT '',
        created_at TEXT DEFAULT (datetime('now'))
    )");
    $db->exec('CREATE TABLE IF NOT EXISTS responses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_slug TEXT NOT NULL,
        name TEXT NOT NULL,
        date TEXT NOT NULL,
        FOREIGN KEY (event_slug) REFERENCES events(slug),
        UNIQUE(event_slug, name, date)
    )');
    return $db;
}
