<?php
require __DIR__ . '/lib.php';
$slug = isset($_GET['c']) ? clean_slug($_GET['c']) : default_slug();
if (isset($_GET['c']) && !exists($slug) && !isset($_GET['new'])) { http_response_code(404); header('Content-Type: text/html; charset=utf-8'); exit('<!doctype html><meta name="viewport" content="width=device-width"><title>Card not found</title><body style="font:18px system-ui;background:#07110f;color:#eafaf7;display:grid;place-content:center;height:90vh;text-align:center"><p>There is no card at this address.</p>'); }
$new = isset($_GET['new']) || !$slug; if ($new) $slug = '';
$card = $new ? null : (load_card($slug) ?? new stdClass); $c = (array)$card; $h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
$url = (https() ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? '') . base(); $me = pretty() ? $slug : "?c=$slug";
$name = $c['name'] ?? 'Hologram card'; $tag = $c['tagline'] ?? '';
$meta = '<link rel="manifest" href="manifest.php?c=' . $h($slug) . '"><meta name="mobile-web-app-capable" content="yes"><meta property="og:title" content="' . $h($name) . '"><meta property="og:description" content="' . $h(trim($tag . '. Tap to meet my hologram.', '. ')) . '"><meta property="og:url" content="' . $h($url . $me) . '">';
if (!empty($c['icon'])) { $i = $h("media/$slug/" . $c['icon']); $meta .= "<meta property=\"og:image\" content=\"" . $h($url) . "$i\"><link rel=\"icon\" href=\"$i\"><link rel=\"apple-touch-icon\" href=\"$i\">"; }
$boot = json_encode(['slug' => $slug, 'card' => $card, 'owner' => $slug && signed_in($slug), 'pretty' => pretty()], JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE);
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-cache'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(self), microphone=(self), accelerometer=(self), gyroscope=(self)');
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'");
echo strtr(file_get_contents(__DIR__ . '/app.html'), ['<title>Hologram card</title>' => '<title>' . $h($name) . '</title>', '<!--META-->' => $meta, '<!--BOOT-->' => '<script id="boot" type="application/json">' . $boot . '</script>']);
