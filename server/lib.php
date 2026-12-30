<?php
declare(strict_types=1);
const ROOT = __DIR__;
function cfg(): array { static $c; return $c ??= require ROOT . '/config.php'; }
function clean_slug($s): string { $s = strtolower(trim((string)$s)); return preg_match('/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/D', $s) ? $s : ''; }
// Private data sits in .php files that stop at once, so it cannot be read even if the server ignores .htaccess
const GUARD = "<?php http_response_code(404); exit; ?>\n";
function pfile(string $s, string $kind): string { return ROOT . "/data/$s.$kind.php"; }
function read_p(string $f): ?array { if (!is_file($f)) return null; $j = json_decode(substr((string)file_get_contents($f), strlen(GUARD)), true); return is_array($j) ? $j : null; }
function write_p(string $f, array $d): void {
    $dir = dirname($f); if (!is_dir($dir)) mkdir($dir, 0755, true); $t = $f . '.' . bin2hex(random_bytes(4)) . '.php';
    if (file_put_contents($t, GUARD . json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX) === false || !rename($t, $f)) throw new RuntimeException('The data folder is not writable. Give the web server write access to "data" and "media".');
}
function load_card(string $s): ?array { return $s ? read_p(pfile($s, 'card')) : null; }
function exists(string $s): bool { return $s && is_file(pfile($s, 'auth')); }
function default_slug(): string { if ($d = clean_slug(cfg()['default_card'])) return $d; $f = glob(ROOT . '/data/*.auth.php') ?: []; usort($f, fn($a, $b) => (read_p($a)['made'] ?? 0) <=> (read_p($b)['made'] ?? 0)); return $f ? basename($f[0], '.auth.php') : ''; }
function https(): bool { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'; }
function base(): string { return rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/') . '/'; }
function signed_in(string $s): bool {
    $t = $_COOKIE["hc_$s"] ?? ''; if (!is_string($t) || strlen($t) !== 64 || !($a = read_p(pfile($s, 'auth')))) return false; $h = hash('sha256', $t);
    foreach ($a['tokens'] ?? [] as $x) if ($x['e'] > time() && hash_equals($x['h'], $h)) return true; return false;
}
function start_session(string $s, array $a): void {
    $t = bin2hex(random_bytes(32)); $e = time() + 86400 * (int)cfg()['signin_days']; $a['tokens'] = array_values(array_filter($a['tokens'] ?? [], fn($x) => $x['e'] > time()));
    $a['tokens'][] = ['h' => hash('sha256', $t), 'e' => $e]; $a['tokens'] = array_slice($a['tokens'], -10); write_p(pfile($s, 'auth'), $a);
    setcookie("hc_$s", $t, ['expires' => $e, 'path' => base(), 'secure' => https(), 'httponly' => true, 'samesite' => 'Strict']);
}
function pretty(): bool { return !empty($_SERVER['HC_PRETTY']) || !empty($_SERVER['REDIRECT_HC_PRETTY']); }
