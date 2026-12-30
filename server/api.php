<?php
require __DIR__ . '/lib.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function out(array $d, int $code = 200): never { http_response_code($code); echo json_encode($d); exit; }
function fail(string $m, int $code = 400): never { out(['error' => $m], $code); }
// The custom header plus the SameSite=Strict cookie means no other website can make changes for you
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_HOLOCARD'] ?? '') !== '1') fail('Not allowed', 405);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 16_000_000) fail('That file is too big.', 413);
$a = (string)($_GET['a'] ?? ''); $raw = (string)file_get_contents('php://input'); $in = $a === 'upload' ? [] : (json_decode($raw, true) ?: []); $slug = clean_slug($in['slug'] ?? $_GET['c'] ?? '');
function limit(string $what): void { // 8 wrong tries per 15 minutes
    $f = ROOT . '/data/_tries.php'; $d = read_p($f) ?? []; $now = time(); $k = hash('sha256', $what . '|' . ($_SERVER['REMOTE_ADDR'] ?? '')); $d = array_filter(array_map(fn($l) => array_values(array_filter($l, fn($t) => $t > $now - 900)), $d));
    if (count($d[$k] ?? []) >= 8) fail('Too many tries. Wait 15 minutes and try again.', 429); $d[$k][] = $now; write_p($f, $d);
}
function clear_limit(string $what): void { $f = ROOT . '/data/_tries.php'; $d = read_p($f) ?? []; unset($d[hash('sha256', $what . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''))]); write_p($f, $d); }
function good_pass($p): string { $p = (string)$p; if (mb_strlen($p) < 10) fail('Use a password with at least 10 characters.'); if (strlen($p) > 72) fail('Use a shorter password, up to 72 characters.'); return password_hash($p, PASSWORD_DEFAULT); }
$url = fn() => pretty() ? base() . $slug : base() . '?c=' . $slug;
try { switch ($a) {
    case 'create':
        $code = (string)cfg()['setup_code']; if ($code === '' || $code === 'change-this-code') fail('First open config.php on your server and change the setup code.', 403);
        if (!$slug) fail('Use only small letters, numbers and dashes for the card name.'); limit('setup'); if (!hash_equals($code, (string)($in['invite'] ?? ''))) fail('That setup code is not right.', 403);
        clear_limit('setup'); if (exists($slug) || in_array($slug, ['js', 'media', 'data', 'vendor', 'api', 'index', 'edit'], true)) fail('That card name is taken. Pick another one.', 409); start_session($slug, ['pass' => good_pass($in['pass'] ?? ''), 'made' => time(), 'tokens' => []]); out(['ok' => true, 'url' => $url()]);
    case 'login':
        limit("in:$slug"); $au = exists($slug) ? read_p(pfile($slug, 'auth')) : null; $ok = password_verify((string)($in['pass'] ?? ''), $au['pass'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG');
        if (!$au || !$ok) fail('That password is not right.', 403); clear_limit("in:$slug"); start_session($slug, $au); out(['ok' => true, 'url' => $url()]);
}
if (!$slug || !signed_in($slug)) fail('Please sign in again.', 401); // everything below is owner only
switch ($a) {
    case 'save':
        if (strlen($raw) > 60000) fail('There is too much text on the card.', 413);
        $s = fn($v, int $n = 120) => mb_substr(trim((string)(is_scalar($v) ? $v : '')), 0, $n); $num = fn($v, $lo, $hi) => round(max($lo, min($hi, is_numeric($v) ? (float)$v : $lo)), 3);
        $file = fn($v) => is_string($v) && preg_match('/^[a-z]+-[a-f0-9]{16}\.(webp|png|jpg|wav|glb|mp4|webm)$/D', $v) && is_file(ROOT . "/media/$slug/$v") ? $v : ''; $hex = fn($v, $d) => is_string($v) && preg_match('/^#[0-9a-f]{6}$/iD', $v) ? $v : $d;
        $boxf = fn($b) => is_array($b) ? array_map(fn($k) => $num($b[$k] ?? 0, -4000, 4000), ['x' => 'x', 'y' => 'y', 'w' => 'w', 'h' => 'h']) : null; $web = fn($u) => preg_match('#^https?://#i', $u = $s($u, 300)) ? $u : (preg_match('/^[a-z][a-z0-9+.-]*:/i', $u) || $u === '' ? '' : 'https://' . $u);
        $av = (array)($in['avatar'] ?? []); 
        $card = ['v' => 1, 'theme' => in_array($in['theme'] ?? '', ['holo', 'real', 'block'], true) ? $in['theme'] : 'holo', 'accent' => $hex($in['accent'] ?? '', '#7ff0e0')];
        foreach (['name' => 40, 'tagline' => 40, 'title' => 120, 'company' => 120, 'phone' => 30, 'email' => 120] as $k => $n) $card[$k] = $s($in[$k] ?? '', $n);
        $card['website'] = $web($in['website'] ?? ''); $card['lang'] = preg_match('/^[a-z]{2}-[A-Z]{2}$/D', (string)($in['lang'] ?? '')) ? $in['lang'] : 'en-IN'; $card['pitch'] = $num($in['pitch'] ?? 1, .5, 1.5);
        $card['greet'] = ($in['greet'] ?? true) !== false; $card['links'] = []; foreach (array_slice((array)($in['links'] ?? []), 0, 8) as $l) if ($u = $web($l['url'] ?? '')) $card['links'][] = ['type' => preg_replace('/[^a-z]/', '', $s($l['type'] ?? 'other', 12)), 'url' => $u];
        $fm = fn($m) => is_array($m) ? array_map(fn($v) => $num($v, -10000, 10000), array_intersect_key($m, array_flip(['n', 'cols', 'rows', 'cw', 'ch', 'sx', 'top', 'foot', 'mid', 'dir', 'secs']))) : null; $media = fn($q) => ['audio' => $file($q['audio'] ?? ''), 'clip' => $file($q['clip'] ?? ''), 'clipMeta' => $fm($q['clipMeta'] ?? null)];
        $card['intro'] = ['t' => $s($in['intro']['t'] ?? '', 400)] + $media((array)($in['intro'] ?? []));
        $card['qa'] = []; foreach (array_slice((array)($in['qa'] ?? []), 0, 4) as $q) $card['qa'][] = ['q' => $s($q['q'] ?? '', 40), 'a' => $s($q['a'] ?? '', 500)] + $media((array)$q);
        $lm = is_array($av['lm'] ?? null) && count($av['lm']) === 1404 ? array_map(fn($v) => round((float)$num($v, -4000, 4000), 1), array_values($av['lm'])) : null;
        $card['avatar'] = ['mode' => in_array($av['mode'] ?? '', ['person', 'film', 'photo'], true) ? $av['mode'] : 'person', 'person' => preg_replace('/[^a-z]/', '', $s($av['person'] ?? 'office', 12)), 'selfie' => $file($av['selfie'] ?? ''), 'hair' => $file($av['hair'] ?? ''), 'hairColor' => is_array($av['hairColor'] ?? null) ? array_map(fn($i) => (int)$num($av['hairColor'][$i] ?? 0, 0, 255), [0, 1, 2]) : null, 'ownHair' => ($av['ownHair'] ?? true) !== false, 'top' => $hex($av['top'] ?? '', ''), 'lm' => $lm, 'sheet' => $file($av['sheet'] ?? ''),
            'kind' => in_array($av['kind'] ?? '', ['full', 'bust'], true) ? $av['kind'] : null, 'face' => $boxf($av['face'] ?? null), 'film' => $file($av['film'] ?? ''), 'filmMeta' => $fm($av['filmMeta'] ?? null)];
        $card['glb'] = $file($in['glb'] ?? ''); $card['icon'] = $file($in['icon'] ?? ''); write_p(pfile($slug, 'card'), $card);
        $used = json_encode($card); foreach (glob(ROOT . "/media/$slug/*") ?: [] as $f) if (!str_contains($used, basename($f)) && filemtime($f) < time() - 60) unlink($f); // tidy old files
        out(['ok' => true]);
    case 'upload':
        $kind = (string)($_GET['kind'] ?? ''); $ext = null; $n = strlen($raw); // decide the type from the bytes, never from the name
        if ($kind === 'image' && $n < 12_000_000) { $i = @getimagesizefromstring($raw); $ext = $i && $i[0] <= 4096 && $i[1] <= 4096 ? ([IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_WEBP => 'webp'][$i[2]] ?? null) : null; }
        elseif ($kind === 'audio' && $n < 3_000_000 && str_starts_with($raw, 'RIFF') && substr($raw, 8, 4) === 'WAVE') $ext = 'wav'; elseif ($kind === 'video' && $n < 12_000_000) $ext = substr($raw, 4, 4) === 'ftyp' ? 'mp4' : (str_starts_with($raw, "\x1A\x45\xDF\xA3") ? 'webm' : null);
        elseif ($kind === 'glb' && $n < 15_100_000 && str_starts_with($raw, 'glTF')) $ext = 'glb';
        if (!$ext) fail('That file is not a supported type, or it is too big.', 415); $dir = ROOT . "/media/$slug"; if (!is_dir($dir) && !@mkdir($dir, 0755, true)) fail('The media folder is not writable on the server.', 500);
        if (count(glob("$dir/*") ?: []) > 60) fail('Too many files. Save the card and try again.', 429); $f = "$kind-" . bin2hex(random_bytes(8)) . ".$ext"; if (file_put_contents("$dir/$f", $raw) === false) fail('The media folder is not writable on the server.', 500); out(['file' => $f]);
    case 'password': limit("pw:$slug"); $au = read_p(pfile($slug, 'auth')); if (!password_verify((string)($in['old'] ?? ''), $au['pass'])) fail('The current password is not right.', 403); clear_limit("pw:$slug"); $au['pass'] = good_pass($in['pass'] ?? ''); $au['tokens'] = []; start_session($slug, $au); out(['ok' => true]);
    case 'logout': $au = read_p(pfile($slug, 'auth')); $h = hash('sha256', $_COOKIE["hc_$slug"]); $au['tokens'] = array_values(array_filter($au['tokens'], fn($x) => $x['h'] !== $h)); write_p(pfile($slug, 'auth'), $au); setcookie("hc_$slug", '', ['expires' => 1, 'path' => base()]); out(['ok' => true]);
    default: fail('Unknown request', 404);
} } catch (Throwable $e) { error_log((string)$e); fail($e instanceof RuntimeException ? $e->getMessage() : 'Something went wrong on the server.', 500); }
