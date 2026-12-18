<?php
/**
 * Wavelength Laragon PHP PDO REST API
 * Place or symlink this folder at: C:\laragon\www\wavelength-api\
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Laragon default MySQL credentials
$host = getenv('DB_HOST') ?: '127.0.0.1';
$port = getenv('DB_PORT') ?: '3306';
$db   = getenv('DB_NAME') ?: 'wavelength_db';
$user = getenv('DB_USER') ?: 'root';
$pass = getenv('DB_PASS') ?: '';

try {
    $pdo = new PDO(
        "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4",
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );
} catch (Throwable $e) {
    http_response_code(503);
    echo json_encode([
        'connected' => false,
        'error'     => 'MySQL connection failed: ' . $e->getMessage(),
    ]);
    exit;
}

$action = $_GET['action'] ?? 'stats';
$method = $_SERVER['REQUEST_METHOD'];

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function upsertTrack(PDO $pdo, array $t): void {
    $stmt = $pdo->prepare(
        'INSERT INTO tracks (
            id, title, artist, album, genre, category, duration, hue,
            src, thumbnail, youtube_id, is_youtube, is_video_stream, is_live, is_offline_ready
        ) VALUES (
            :id, :title, :artist, :album, :genre, :category, :duration, :hue,
            :src, :thumbnail, :youtube_id, :is_youtube, :is_video_stream, :is_live, :is_offline_ready
        )
        ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            artist = VALUES(artist),
            album = VALUES(album),
            genre = VALUES(genre),
            category = VALUES(category),
            duration = VALUES(duration),
            hue = VALUES(hue),
            src = VALUES(src),
            thumbnail = VALUES(thumbnail),
            youtube_id = VALUES(youtube_id),
            is_youtube = VALUES(is_youtube),
            is_video_stream = VALUES(is_video_stream),
            is_live = VALUES(is_live),
            is_offline_ready = VALUES(is_offline_ready)'
    );

    $stmt->execute([
        ':id'               => (string)($t['id'] ?? ''),
        ':title'            => (string)($t['title'] ?? 'Untitled'),
        ':artist'           => (string)($t['artist'] ?? 'Unknown'),
        ':album'            => (string)($t['album'] ?? ''),
        ':genre'            => (string)($t['genre'] ?? 'Music'),
        ':category'         => $t['category'] ?? null,
        ':duration'         => (int)($t['duration'] ?? 0),
        ':hue'              => (int)($t['hue'] ?? 260),
        ':src'              => $t['src'] ?? null,
        ':thumbnail'        => $t['thumbnail'] ?? ($t['cover'] ?? null),
        ':youtube_id'       => $t['youtubeId'] ?? null,
        ':is_youtube'       => !empty($t['isYouTube']) ? 1 : 0,
        ':is_video_stream'  => !empty($t['isVideoStream']) ? 1 : 0,
        ':is_live'          => !empty($t['isLive']) ? 1 : 0,
        ':is_offline_ready' => !empty($t['isOfflineReady']) ? 1 : 0,
    ]);
}

try {
    if ($action === 'stats') {
        $trackIds = $pdo->query('SELECT id FROM tracks')->fetchAll(PDO::FETCH_COLUMN);
        $plCount  = (int)$pdo->query('SELECT COUNT(*) FROM playlists')->fetchColumn();
        $favCount = (int)$pdo->query('SELECT COUNT(*) FROM favorites')->fetchColumn();

        echo json_encode([
            'connected'      => true,
            'engine'         => 'Laragon MySQL',
            'dbName'         => $db,
            'tracksCount'    => count($trackIds),
            'playlistsCount' => $plCount,
            'favoritesCount' => $favCount,
            'dbTrackIds'     => $trackIds,
        ]);
        exit;
    }

    if ($action === 'tracks' && $method === 'GET') {
        $rows = $pdo->query('SELECT * FROM tracks ORDER BY updated_at DESC')->fetchAll();
        echo json_encode(['tracks' => $rows]);
        exit;
    }

    if ($action === 'save_track' && $method === 'POST') {
        $body = readJsonBody();
        if (empty($body['id'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing track id']);
            exit;
        }
        upsertTrack($pdo, $body);
        echo json_encode(['ok' => true, 'id' => $body['id']]);
        exit;
    }

    if ($action === 'sync_tracks' && $method === 'POST') {
        $body   = readJsonBody();
        $tracks = $body['tracks'] ?? [];
        if (!is_array($tracks)) {
            http_response_code(400);
            echo json_encode(['error' => 'tracks must be an array']);
            exit;
        }
        $pdo->beginTransaction();
        $count = 0;
        foreach ($tracks as $t) {
            if (!empty($t['id'])) {
                upsertTrack($pdo, $t);
                $count++;
            }
        }
        $pdo->commit();
        echo json_encode(['ok' => true, 'synced' => $count]);
        exit;
    }

    if ($action === 'delete_track' && ($method === 'DELETE' || $method === 'POST')) {
        $id = $_GET['id'] ?? (readJsonBody()['id'] ?? '');
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing id']);
            exit;
        }
        $stmt = $pdo->prepare('DELETE FROM tracks WHERE id = :id');
        $stmt->execute([':id' => $id]);
        echo json_encode(['ok' => true, 'deleted' => $id]);
        exit;
    }

    if ($action === 'toggle_favorite' && $method === 'POST') {
        $id = readJsonBody()['trackId'] ?? '';
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing trackId']);
            exit;
        }
        $exists = $pdo->prepare('SELECT 1 FROM favorites WHERE track_id = :id');
        $exists->execute([':id' => $id]);
        if ($exists->fetchColumn()) {
            $pdo->prepare('DELETE FROM favorites WHERE track_id = :id')->execute([':id' => $id]);
            echo json_encode(['ok' => true, 'liked' => false]);
        } else {
            $pdo->prepare('INSERT INTO favorites (track_id) VALUES (:id)')->execute([':id' => $id]);
            echo json_encode(['ok' => true, 'liked' => true]);
        }
        exit;
    }

    if ($action === 'playlists' && $method === 'GET') {
        $rows = $pdo->query('SELECT * FROM playlists ORDER BY saved_at DESC')->fetchAll();
        foreach ($rows as &$r) {
            $r['tracks'] = json_decode($r['tracks_json'] ?? '[]', true) ?: [];
            unset($r['tracks_json']);
        }
        echo json_encode(['playlists' => $rows]);
        exit;
    }

    if ($action === 'save_playlist' && $method === 'POST') {
        $p = readJsonBody();
        if (empty($p['id'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing playlist id']);
            exit;
        }
        $stmt = $pdo->prepare(
            'INSERT INTO playlists (
                id, playlist_id, title, author, thumbnail, track_count, tracks_json, url, is_youtube, saved_at
            ) VALUES (
                :id, :playlist_id, :title, :author, :thumbnail, :track_count, :tracks_json, :url, :is_youtube, :saved_at
            )
            ON DUPLICATE KEY UPDATE
                title = VALUES(title),
                author = VALUES(author),
                thumbnail = VALUES(thumbnail),
                track_count = VALUES(track_count),
                tracks_json = VALUES(tracks_json),
                saved_at = VALUES(saved_at)'
        );
        $tracks = is_array($p['tracks'] ?? null) ? $p['tracks'] : [];
        $stmt->execute([
            ':id'          => (string)$p['id'],
            ':playlist_id' => $p['playlistId'] ?? null,
            ':title'       => (string)($p['title'] ?? 'Playlist'),
            ':author'      => (string)($p['author'] ?? 'YouTube'),
            ':thumbnail'   => $p['thumbnail'] ?? null,
            ':track_count' => (int)($p['trackCount'] ?? count($tracks)),
            ':tracks_json' => json_encode($tracks),
            ':url'         => $p['url'] ?? null,
            ':is_youtube'  => !empty($p['isYouTube']) ? 1 : 0,
            ':saved_at'    => (int)($p['savedAt'] ?? (time() * 1000)),
        ]);
        echo json_encode(['ok' => true, 'id' => $p['id']]);
        exit;
    }

    if ($action === 'delete_playlist' && ($method === 'DELETE' || $method === 'POST')) {
        $id = $_GET['id'] ?? (readJsonBody()['id'] ?? '');
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing id']);
            exit;
        }
        $pdo->prepare('DELETE FROM playlists WHERE id = :id OR playlist_id = :id')->execute([':id' => $id]);
        echo json_encode(['ok' => true, 'deleted' => $id]);
        exit;
    }

    http_response_code(404);
    echo json_encode(['error' => 'Unknown action']);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
