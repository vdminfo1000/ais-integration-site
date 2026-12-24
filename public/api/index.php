<?php
declare(strict_types=1);

/*
 * Mini-CMS API для aisinfo.ru
 * Файловое хранилище (JSON), сессии PHP, разграничение прав по разделам.
 * Требуется PHP 8.1+. Данные хранятся вне веб-корня.
 */

ini_set('display_errors', '0');
error_reporting(E_ALL);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$DOCROOT = dirname(__DIR__);                          // .../www/aisinfo.ru
$DATA_DIR = dirname($DOCROOT, 2) . '/aisinfo-cms';    // .../data/aisinfo-cms (вне веб-корня)
$CONTENT_FILE = $DATA_DIR . '/content.json';
$USERS_FILE   = $DATA_DIR . '/users.json';
$CLOUD_USERS_FILE = $DATA_DIR . '/cloud_users.json';
$CLOUD_COMPANIES_FILE = $DATA_DIR . '/cloud_companies.json';
$INSTALL_FILE = $DATA_DIR . '/install-password.txt';
$ATTEMPTS_FILE = $DATA_DIR . '/login-attempts.json';

const ALLOWED_SECTIONS = [
    'meta', 'nav', 'hero', 'about', 'services',
    'selector', 'process', 'cases', 'contact', 'footer',
];
/* Разделы облачного рабочего пространства */
const CLOUD_AREAS = ['projects', 'files', 'documents', 'analytics'];
const MAX_BODY = 524288;      // 512 КБ
const LOGIN_MAX_ATTEMPTS = 8;
const LOGIN_LOCK_SECONDS = 900;

/* ---------------- helpers ---------------- */

function respond(int $code, array $payload): void {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json(string $file, $fallback) {
    if (!is_file($file)) return $fallback;
    $raw = file_get_contents($file);
    if ($raw === false || $raw === '') return $fallback;
    $data = json_decode($raw, true);
    return is_array($data) ? $data : $fallback;
}

function write_json(string $file, $data): bool {
    $tmp = $file . '.tmp';
    if (file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), LOCK_EX) === false) {
        return false;
    }
    return rename($tmp, $file);
}

function body_json(): array {
    $raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($raw === false || strlen($raw) > MAX_BODY) {
        respond(413, ['error' => 'Слишком большой запрос']);
    }
    $data = json_decode($raw ?: '', true);
    if (!is_array($data)) respond(400, ['error' => 'Некорректный JSON']);
    return $data;
}

function valid_login(string $login): bool {
    return (bool) preg_match('/^[a-zA-Z0-9_.-]{3,32}$/', $login);
}

/* ---------------- init storage ---------------- */

if (!is_dir($DATA_DIR)) {
    @mkdir($DATA_DIR, 0700, true);
}
if (!is_file($CONTENT_FILE)) {
    @file_put_contents($CONTENT_FILE, '{}', LOCK_EX);
}

/* Первичная установка: создаём администратора из install-password.txt */
if (!is_file($USERS_FILE)) {
    $initPass = '';
    if (is_file($INSTALL_FILE)) {
        $initPass = trim((string) file_get_contents($INSTALL_FILE));
    }
    if (strlen($initPass) < 8) {
        $initPass = rtrim(strtr(base64_encode(random_bytes(12)), '+/', '-_'), '=');
    }
    write_json($USERS_FILE, [
        'users' => [[
            'id' => bin2hex(random_bytes(8)),
            'login' => 'admin',
            'hash' => password_hash($initPass, PASSWORD_DEFAULT),
            'role' => 'admin',
            'sections' => ['*'],
            'created' => time(),
        ]],
    ]);
    @unlink($INSTALL_FILE);
}

/* ---------------- session ---------------- */

$secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $secure,
    'httponly' => true,
    'samesite' => 'Lax',
]);
session_start();

if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

function current_user(array $usersFile): ?array {
    $id = $_SESSION['uid'] ?? null;
    if (!$id) return null;
    foreach ($usersFile['users'] as $u) {
        if ($u['id'] === $id) return $u;
    }
    return null;
}

function check_csrf(): void {
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || !hash_equals($_SESSION['csrf'] ?? '', $token)) {
        respond(403, ['error' => 'CSRF-проверка не пройдена']);
    }
}

function user_sections(array $user): array {
    if (($user['role'] ?? '') === 'admin') return ALLOWED_SECTIONS;
    $secs = $user['sections'] ?? [];
    return array_values(array_intersect($secs, ALLOWED_SECTIONS));
}

function require_section_access(array $user, string $section): void {
    if (!in_array($section, ALLOWED_SECTIONS, true)) {
        respond(400, ['error' => 'Неизвестный раздел']);
    }
    if (($user['role'] ?? '') !== 'admin' && !in_array($section, user_sections($user), true)) {
        respond(403, ['error' => 'Нет доступа к этому разделу']);
    }
}

function require_admin(array $user): void {
    if (($user['role'] ?? '') !== 'admin') {
        respond(403, ['error' => 'Требуются права администратора']);
    }
}

function public_user(array $u, array $usersFile): array {
    return [
        'id' => $u['id'],
        'login' => $u['login'],
        'role' => $u['role'],
        'sections' => ($u['role'] === 'admin') ? ALLOWED_SECTIONS : user_sections($u),
    ];
}

/* ---------------- cloud workspace ---------------- */

function current_cloud_user(array $cloudFile): ?array {
    $id = $_SESSION['cloud_uid'] ?? null;
    if (!$id) return null;
    foreach ($cloudFile['users'] as $u) {
        if ($u['id'] === $id) return $u;
    }
    return null;
}

function public_cloud_user(array $u, array $companiesFile): array {
    $byId = [];
    foreach ($companiesFile['companies'] as $c) {
        $byId[$c['id']] = $c;
    }
    $companies = [];
    foreach (($u['companies'] ?? []) as $cid) {
        if (isset($byId[$cid])) {
            $companies[] = [
                'id' => $cid,
                'inn' => $byId[$cid]['inn'],
                'name' => $byId[$cid]['name'],
            ];
        }
    }
    return [
        'id' => $u['id'],
        'login' => $u['login'],
        'name' => $u['name'] ?? $u['login'],
        'areas' => array_values(array_intersect($u['areas'] ?? [], CLOUD_AREAS)),
        'companies' => $companies,
    ];
}

function valid_inn(string $inn): bool {
    return (bool) preg_match('/^(\d{10}|\d{12})$/', $inn);
}

/* ---------------- routing ---------------- */

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$usersFile = read_json($USERS_FILE, ['users' => []]);
$cloudFile = read_json($CLOUD_USERS_FILE, ['users' => []]);
$companiesFile = read_json($CLOUD_COMPANIES_FILE, ['companies' => []]);

switch ($action) {

    case 'content':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        header('Cache-Control: no-store');
        $raw = is_file($CONTENT_FILE) ? file_get_contents($CONTENT_FILE) : '{}';
        echo $raw === false || $raw === '' ? '{}' : $raw;
        exit;

    case 'login':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $in = body_json();
        $login = trim((string)($in['login'] ?? ''));
        $password = (string)($in['password'] ?? '');

        /* rate limit */
        $attempts = read_json($ATTEMPTS_FILE, []);
        $key = $login . '|' . ($_SERVER['REMOTE_ADDR'] ?? '?');
        $rec = $attempts[$key] ?? ['count' => 0, 'first' => 0, 'locked' => 0];
        if (($rec['locked'] ?? 0) > time()) {
            respond(429, ['error' => 'Слишком много попыток. Попробуйте позже.']);
        }

        $found = null;
        foreach ($usersFile['users'] as $u) {
            if (hash_equals((string)$u['login'], $login)) { $found = $u; break; }
        }
        if (!$found || !password_verify($password, (string)$found['hash'])) {
            $rec['count'] = ($rec['count'] ?? 0) + 1;
            $rec['first'] = $rec['first'] ?: time();
            if ($rec['count'] >= LOGIN_MAX_ATTEMPTS) {
                $rec['locked'] = time() + LOGIN_LOCK_SECONDS;
                $rec['count'] = 0;
            }
            $attempts[$key] = $rec;
            write_json($ATTEMPTS_FILE, $attempts);
            respond(401, ['error' => 'Неверный логин или пароль']);
        }

        unset($attempts[$key]);
        write_json($ATTEMPTS_FILE, $attempts);

        session_regenerate_id(true);
        $_SESSION['uid'] = $found['id'];
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        respond(200, [
            'user' => public_user($found, $usersFile),
            'csrf' => $_SESSION['csrf'],
        ]);

    case 'logout':
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
        }
        session_destroy();
        respond(200, ['ok' => true]);

    case 'me':
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        respond(200, ['user' => public_user($user, $usersFile), 'csrf' => $_SESSION['csrf']]);

    case 'save_section':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $section = (string)($in['section'] ?? '');
        require_section_access($user, $section);
        if (!array_key_exists('data', $in) || !is_array($in['data'])) {
            respond(400, ['error' => 'Поле data обязательно и должно быть объектом']);
        }
        /* защита от чрезмерной вложенности */
        if (json_encode($in['data']) === false) {
            respond(400, ['error' => 'Некорректные данные']);
        }
        $content = read_json($CONTENT_FILE, []);
        $content[$section] = $in['data'];
        if (!write_json($CONTENT_FILE, $content)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'users':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        $list = array_map(fn($u) => [
            'id' => $u['id'],
            'login' => $u['login'],
            'role' => $u['role'],
            'sections' => $u['role'] === 'admin' ? ALLOWED_SECTIONS : ($u['sections'] ?? []),
        ], $usersFile['users']);
        respond(200, ['users' => $list, 'allSections' => ALLOWED_SECTIONS]);

    case 'save_user':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();

        $id = (string)($in['id'] ?? '');
        $login = trim((string)($in['login'] ?? ''));
        $password = (string)($in['password'] ?? '');
        $role = ($in['role'] ?? 'editor') === 'admin' ? 'admin' : 'editor';
        $sections = array_values(array_intersect(
            is_array($in['sections'] ?? null) ? $in['sections'] : [],
            ALLOWED_SECTIONS
        ));

        if (!valid_login($login)) {
            respond(400, ['error' => 'Логин: 3–32 символа, латиница, цифры, _ . -']);
        }

        $users = &$usersFile['users'];

        if ($id === '') {
            foreach ($users as $u) {
                if (mb_strtolower((string)$u['login']) === mb_strtolower($login)) {
                    respond(409, ['error' => 'Пользователь с таким логином уже есть']);
                }
            }
            if (strlen($password) < 8) {
                respond(400, ['error' => 'Пароль минимум 8 символов']);
            }
            $users[] = [
                'id' => bin2hex(random_bytes(8)),
                'login' => $login,
                'hash' => password_hash($password, PASSWORD_DEFAULT),
                'role' => $role,
                'sections' => $role === 'admin' ? ['*'] : $sections,
                'created' => time(),
            ];
        } else {
            $idx = null;
            foreach ($users as $i => $u) {
                if ($u['id'] === $id) { $idx = $i; break; }
            }
            if ($idx === null) respond(404, ['error' => 'Пользователь не найден']);
            /* нельзя забрать права у себя, если вы единственный админ */
            $admins = array_filter($users, fn($u) => $u['role'] === 'admin');
            if ($users[$idx]['role'] === 'admin' && $role !== 'admin' && count($admins) <= 1) {
                respond(400, ['error' => 'Нельзя снять права с последнего администратора']);
            }
            foreach ($users as $u) {
                if ($u['id'] !== $id && mb_strtolower((string)$u['login']) === mb_strtolower($login)) {
                    respond(409, ['error' => 'Логин занят другим пользователем']);
                }
            }
            $users[$idx]['login'] = $login;
            $users[$idx]['role'] = $role;
            $users[$idx]['sections'] = $role === 'admin' ? ['*'] : $sections;
            if ($password !== '') {
                if (strlen($password) < 8) {
                    respond(400, ['error' => 'Пароль минимум 8 символов']);
                }
                $users[$idx]['hash'] = password_hash($password, PASSWORD_DEFAULT);
            }
        }
        if (!write_json($USERS_FILE, $usersFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'delete_user':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        if ($id === $user['id']) {
            respond(400, ['error' => 'Нельзя удалить самого себя']);
        }
        $admins = array_filter($usersFile['users'], fn($u) => $u['role'] === 'admin');
        $target = null;
        foreach ($usersFile['users'] as $u) {
            if ($u['id'] === $id) { $target = $u; break; }
        }
        if (!$target) respond(404, ['error' => 'Пользователь не найден']);
        if ($target['role'] === 'admin' && count($admins) <= 1) {
            respond(400, ['error' => 'Нельзя удалить последнего администратора']);
        }
        $usersFile['users'] = array_values(array_filter(
            $usersFile['users'], fn($u) => $u['id'] !== $id
        ));
        if (!write_json($USERS_FILE, $usersFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'change_password':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $current = (string)($in['current'] ?? '');
        $new = (string)($in['new'] ?? '');
        if (!password_verify($current, (string)$user['hash'])) {
            respond(403, ['error' => 'Текущий пароль неверен']);
        }
        if (strlen($new) < 8) {
            respond(400, ['error' => 'Новый пароль минимум 8 символов']);
        }
        foreach ($usersFile['users'] as $i => $u) {
            if ($u['id'] === $user['id']) {
                $usersFile['users'][$i]['hash'] = password_hash($new, PASSWORD_DEFAULT);
            }
        }
        if (!write_json($USERS_FILE, $usersFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'cloud_login':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $in = body_json();
        $login = trim((string)($in['login'] ?? ''));
        $password = (string)($in['password'] ?? '');

        $attempts = read_json($ATTEMPTS_FILE, []);
        $key = 'c|' . $login . '|' . ($_SERVER['REMOTE_ADDR'] ?? '?');
        $rec = $attempts[$key] ?? ['count' => 0, 'first' => 0, 'locked' => 0];
        if (($rec['locked'] ?? 0) > time()) {
            respond(429, ['error' => 'Слишком много попыток. Попробуйте позже.']);
        }

        $found = null;
        foreach ($cloudFile['users'] as $u) {
            if (hash_equals((string)$u['login'], $login)) { $found = $u; break; }
        }
        if (!$found || !password_verify($password, (string)$found['hash'])) {
            $rec['count'] = ($rec['count'] ?? 0) + 1;
            $rec['first'] = $rec['first'] ?: time();
            if ($rec['count'] >= LOGIN_MAX_ATTEMPTS) {
                $rec['locked'] = time() + LOGIN_LOCK_SECONDS;
                $rec['count'] = 0;
            }
            $attempts[$key] = $rec;
            write_json($ATTEMPTS_FILE, $attempts);
            respond(401, ['error' => 'Неверный логин или пароль']);
        }

        unset($attempts[$key]);
        write_json($ATTEMPTS_FILE, $attempts);

        session_regenerate_id(true);
        $_SESSION['cloud_uid'] = $found['id'];
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        respond(200, [
            'user' => public_cloud_user($found, $companiesFile),
            'csrf' => $_SESSION['csrf'],
        ]);

    case 'cloud_logout':
        unset($_SESSION['cloud_uid']);
        respond(200, ['ok' => true]);

    case 'cloud_me':
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        respond(200, ['user' => public_cloud_user($cu, $companiesFile), 'csrf' => $_SESSION['csrf']]);

    case 'cloud_password':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $current = (string)($in['current'] ?? '');
        $new = (string)($in['new'] ?? '');
        if (!password_verify($current, (string)$cu['hash'])) {
            respond(403, ['error' => 'Текущий пароль неверен']);
        }
        if (strlen($new) < 8) {
            respond(400, ['error' => 'Новый пароль минимум 8 символов']);
        }
        foreach ($cloudFile['users'] as $i => $u) {
            if ($u['id'] === $cu['id']) {
                $cloudFile['users'][$i]['hash'] = password_hash($new, PASSWORD_DEFAULT);
            }
        }
        if (!write_json($CLOUD_USERS_FILE, $cloudFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'cloud_users':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        respond(200, [
            'users' => array_map(
                fn($u) => public_cloud_user($u, $companiesFile),
                $cloudFile['users']
            ),
            'allAreas' => CLOUD_AREAS,
            'companies' => array_map(
                fn($c) => ['id' => $c['id'], 'inn' => $c['inn'], 'name' => $c['name']],
                $companiesFile['companies']
            ),
        ]);

    case 'cloud_save_user':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();

        $id = (string)($in['id'] ?? '');
        $login = trim((string)($in['login'] ?? ''));
        $password = (string)($in['password'] ?? '');
        $name = trim((string)($in['name'] ?? ''));
        $areas = array_values(array_intersect(
            is_array($in['areas'] ?? null) ? $in['areas'] : [],
            CLOUD_AREAS
        ));
        $companyIds = array_column($companiesFile['companies'], 'id');
        $companies = array_values(array_intersect(
            is_array($in['companies'] ?? null) ? $in['companies'] : [],
            $companyIds
        ));

        if (!valid_login($login)) {
            respond(400, ['error' => 'Логин: 3–32 символа, латиница, цифры, _ . -']);
        }

        $users = &$cloudFile['users'];

        if ($id === '') {
            foreach ($users as $u) {
                if (mb_strtolower((string)$u['login']) === mb_strtolower($login)) {
                    respond(409, ['error' => 'Пользователь с таким логином уже есть']);
                }
            }
            if (strlen($password) < 8) {
                respond(400, ['error' => 'Пароль минимум 8 символов']);
            }
            $users[] = [
                'id' => bin2hex(random_bytes(8)),
                'login' => $login,
                'name' => $name !== '' ? $name : $login,
                'hash' => password_hash($password, PASSWORD_DEFAULT),
                'areas' => $areas,
                'companies' => $companies,
                'created' => time(),
            ];
        } else {
            $idx = null;
            foreach ($users as $i => $u) {
                if ($u['id'] === $id) { $idx = $i; break; }
            }
            if ($idx === null) respond(404, ['error' => 'Пользователь не найден']);
            foreach ($users as $u) {
                if ($u['id'] !== $id && mb_strtolower((string)$u['login']) === mb_strtolower($login)) {
                    respond(409, ['error' => 'Логин занят другим пользователем']);
                }
            }
            $users[$idx]['login'] = $login;
            $users[$idx]['name'] = $name !== '' ? $name : $login;
            $users[$idx]['areas'] = $areas;
            $users[$idx]['companies'] = $companies;
            if ($password !== '') {
                if (strlen($password) < 8) {
                    respond(400, ['error' => 'Пароль минимум 8 символов']);
                }
                $users[$idx]['hash'] = password_hash($password, PASSWORD_DEFAULT);
            }
        }
        if (!write_json($CLOUD_USERS_FILE, $cloudFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'cloud_save_company':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();

        $id = (string)($in['id'] ?? '');
        $inn = trim((string)($in['inn'] ?? ''));
        $name = trim((string)($in['name'] ?? ''));

        if (!valid_inn($inn)) {
            respond(400, ['error' => 'ИНН: 10 или 12 цифр']);
        }
        if ($name === '' || mb_strlen($name) > 200) {
            respond(400, ['error' => 'Название обязательно (до 200 символов)']);
        }

        $companies = &$companiesFile['companies'];

        if ($id === '') {
            foreach ($companies as $c) {
                if ((string)$c['inn'] === $inn) {
                    respond(409, ['error' => 'Компания с таким ИНН уже есть']);
                }
            }
            $companies[] = [
                'id' => bin2hex(random_bytes(8)),
                'inn' => $inn,
                'name' => $name,
                'created' => time(),
            ];
        } else {
            $idx = null;
            foreach ($companies as $i => $c) {
                if ($c['id'] === $id) { $idx = $i; break; }
            }
            if ($idx === null) respond(404, ['error' => 'Компания не найдена']);
            foreach ($companies as $c) {
                if ($c['id'] !== $id && (string)$c['inn'] === $inn) {
                    respond(409, ['error' => 'ИНН занят другой компанией']);
                }
            }
            $companies[$idx]['inn'] = $inn;
            $companies[$idx]['name'] = $name;
        }
        if (!write_json($CLOUD_COMPANIES_FILE, $companiesFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    case 'cloud_delete_company':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $companiesFile['companies'] = array_values(array_filter(
            $companiesFile['companies'], fn($c) => $c['id'] !== $id
        ));
        if (!write_json($CLOUD_COMPANIES_FILE, $companiesFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        /* убираем компанию из доступов пользователей */
        $changed = false;
        foreach ($cloudFile['users'] as $i => $u) {
            $list = array_values(array_filter($u['companies'] ?? [], fn($cid) => $cid !== $id));
            if ($list !== ($u['companies'] ?? [])) {
                $cloudFile['users'][$i]['companies'] = $list;
                $changed = true;
            }
        }
        if ($changed) {
            write_json($CLOUD_USERS_FILE, $cloudFile);
        }
        respond(200, ['ok' => true]);

    case 'cloud_delete_user':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $user = current_user($usersFile);
        if (!$user) respond(401, ['error' => 'Не авторизован']);
        require_admin($user);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $cloudFile['users'] = array_values(array_filter(
            $cloudFile['users'], fn($u) => $u['id'] !== $id
        ));
        if (!write_json($CLOUD_USERS_FILE, $cloudFile)) {
            respond(500, ['error' => 'Не удалось сохранить']);
        }
        respond(200, ['ok' => true]);

    default:
        respond(404, ['error' => 'Неизвестное действие']);
}
