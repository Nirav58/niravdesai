<?php
/**
 * One-time installer. GitHub Actions uploads the release to the home folder through DirectAdmin,
 * puts this file in the website folder under a random name and calls it once with a secret token.
 * Cards, photos and passwords (the data and media folders) are never touched. It deletes itself.
 */
const TOKEN = '__HC_TOKEN__';
header('Content-Type: application/json'); header('Cache-Control: no-store');
$log = [];
function done(bool $ok, string $m): never { global $log; $log[] = ($ok ? '' : 'ERROR: ') . $m; http_response_code($ok ? 200 : 500); echo json_encode(['ok' => $ok, 'log' => $log]); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || strlen(TOKEN) < 40 || !hash_equals(TOKEN, (string)($_POST['token'] ?? ''))) { http_response_code(404); exit; }
@set_time_limit(0); @ignore_user_abort(true); @ini_set('display_errors', '0');
$web = __DIR__; $home = preg_match('#^(/.+?)/domains/#', $web . '/', $m) ? $m[1] : dirname($web, 3); $tok = substr(TOKEN, 0, 12); $new = "$home/hc-new-$tok"; $tgz = "$home/hc-release-$tok.tgz";
$log[] = 'PHP ' . PHP_VERSION;
function wipe(string $d): void { if (is_link($d) || is_file($d)) { @unlink($d); return; } if (!is_dir($d)) return; foreach (array_diff(scandir($d), ['.', '..']) as $f) wipe("$d/$f"); @rmdir($d); }
function put(string $a, string $b): int { if (is_dir($a)) { if (!is_dir($b) && !mkdir($b, 0755, true)) throw new RuntimeException("Cannot create $b"); $n = 0; foreach (array_diff(scandir($a), ['.', '..']) as $f) $n += put("$a/$f", "$b/$f"); return $n; } $t = $b . '.hcnew'; if (!copy($a, $t) || !rename($t, $b)) throw new RuntimeException("Cannot write $b"); @chmod($b, 0644); return 1; }
try {
    $parts = glob("$home/hc-upload-$tok-release.part*") ?: []; sort($parts, SORT_STRING); if (!$parts) throw new RuntimeException('The upload was not found.');
    if (PHP_VERSION_ID < 80100) throw new RuntimeException('PHP 8.1 or newer is needed. Change it in DirectAdmin, PHP version selector.');
    foreach (['phar', 'zlib', 'mbstring', 'json'] as $x) if (!extension_loaded($x)) throw new RuntimeException("Missing PHP extension: $x");
    $o = fopen($tgz, 'wb'); foreach ($parts as $p) { $i = fopen($p, 'rb'); stream_copy_to_stream($i, $o); fclose($i); } fclose($o);
    mkdir($new, 0700, true); (new PharData($tgz))->extractTo($new, null, true); if (!is_file("$new/index.php") || !is_file("$new/api.php")) throw new RuntimeException('The release is not complete.');
    if (!is_file("$web/.holocard")) { // first time: move whatever was in this folder aside, never delete it
        $old = "$home/card-before-" . date('Ymd-His'); $k = 0; foreach (array_diff(scandir($web), ['.', '..', basename(__FILE__), '.well-known', 'cgi-bin']) as $f) { if (!is_dir($old)) mkdir($old, 0700, true); if (rename("$web/$f", "$old/$f")) $k++; } if ($k) $log[] = "Moved $k old item(s) to " . basename($old);
    }
    $n = 0; foreach (array_diff(scandir($new), ['.', '..', 'data', 'media', 'index.php']) as $f) $n += put("$new/$f", "$web/$f"); $n += put("$new/index.php", "$web/index.php");
    foreach (['data', 'media'] as $d) { if (!is_dir("$web/$d")) mkdir("$web/$d", 0755, true); if (!is_file("$web/$d/index.html")) file_put_contents("$web/$d/index.html", ''); if (!is_writable("$web/$d")) throw new RuntimeException("The $d folder is not writable."); }
    file_put_contents("$web/.holocard", gmdate('c')); if (function_exists('opcache_reset')) @opcache_reset(); $ok = true; $msg = "Installed $n files. Cards on this server: " . count(glob("$web/data/*.auth.php") ?: []);
} catch (Throwable $e) { $ok = false; $msg = $e->getMessage(); }
foreach (glob("$home/hc-upload-$tok-*") ?: [] as $f) @unlink($f); @unlink($tgz); wipe($new); @unlink(__FILE__); done($ok, $msg);
