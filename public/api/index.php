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
$CLOUD_MSGS_FILE = $DATA_DIR . '/cloud_messages.json';
$CLOUD_PRESENCE_FILE = $DATA_DIR . '/cloud_presence.json';
$CLOUD_REQS_FILE = $DATA_DIR . '/cloud_requests.json';
$CLOUD_SIGNALS_FILE = $DATA_DIR . '/cloud_signals.json';
$CLOUD_FILES_FILE = $DATA_DIR . '/cloud_files.json';
$CLOUD_SCHEMES_FILE = $DATA_DIR . '/cloud_schemes.json';
$CLOUD_PROJECTS_FILE = $DATA_DIR . '/cloud_projects.json';
$CLOUD_FS_FILE = $DATA_DIR . '/cloud_fs.json';
$CLOUD_OBJ_FILE = $DATA_DIR . '/cloud_objdata.json';
$UPLOAD_DIR = $DATA_DIR . '/cloud_uploads';
$INSTALL_FILE = $DATA_DIR . '/install-password.txt';
$ATTEMPTS_FILE = $DATA_DIR . '/login-attempts.json';

const ALLOWED_SECTIONS = [
    'meta', 'nav', 'hero', 'about', 'services',
    'selector', 'process', 'cases', 'contact', 'footer',
];
/* Разделы облачного рабочего пространства */
const CLOUD_AREAS = ['projects', 'files', 'documents', 'analytics', 'schemes'];
/* Роли компаний и инструменты (разделы), доступные каждой роли */
const COMPANY_ROLES = ['govern', 'developer', 'designer', 'contractor', 'control'];
const ROLE_AREAS = [
    'govern'     => ['projects', 'documents', 'analytics'],
    'developer'  => ['projects', 'files', 'documents', 'analytics'],
    'designer'   => ['files', 'documents'],
    'contractor' => ['projects', 'files', 'documents', 'schemes'],
    'control'    => ['projects', 'documents', 'analytics'],
];
/* Стадии жизненного цикла объекта */
const PROJECT_STAGES = [
    'pre'          => 'Предпроектная',
    'design'       => 'Проектирование',
    'construction' => 'Строительство',
    'operation'    => 'Эксплуатация',
];
/* Роли компаний-участников объекта */
const PROJECT_ROLES = [
    'investor'              => 'Инвестор',
    'developer'             => 'Застройщик',
    'customer'              => 'Заказчик',
    'tech_customer'         => 'Технический заказчик',
    'general_designer'      => 'Генпроектировщик',
    'designer'              => 'Проектировщик',
    'general_contractor'    => 'Генподрядчик',
    'contractor'            => 'Подрядчик',
    'subcontractor'         => 'Субподрядчик',
    'construction_control'  => 'Строительный контроль',
    'author_supervision'    => 'Авторский надзор',
    'operator'              => 'Эксплуатирующая организация',
    'state_customer'        => 'Гос Заказчик',
    'grbs'                  => 'ГРБС',
    'other'                 => 'Иной участник',
];
/* Инструменты среды объекта, доступные каждой роли участника */
const PROJECT_ROLE_AREAS = [
    'investor'              => ['analytics'],
    'developer'             => ['schemes', 'analytics'],
    'customer'              => ['analytics'],
    'tech_customer'         => ['schemes', 'analytics'],
    'general_designer'      => ['schemes'],
    'designer'              => ['schemes'],
    'general_contractor'    => ['schemes', 'analytics'],
    'contractor'            => ['schemes'],
    'subcontractor'         => ['schemes'],
    'construction_control'  => ['schemes', 'analytics'],
    'author_supervision'    => ['schemes'],
    'operator'              => ['schemes'],
    'state_customer'        => ['analytics'],
    'grbs'                  => ['analytics'],
    'other'                 => ['schemes'],
];
/* Вкладки среды объекта, которые техподдержка может выдать участнику */
const OBJ_TAB_AREAS = ['schemes', 'analytics', 'documentation', 'journals', 'control', 'mach', 'skud', 'stock'];
/* Вкладки, которые участник получает по умолчанию в дополнение к инструментам роли */
const OBJ_COMMON_AREAS = ['documentation', 'journals', 'control', 'mach', 'skud', 'stock'];
const MAX_BODY = 524288;      // 512 КБ
const MAX_SCHEME_BODY = 16777216; /* 16 МБ — данные чертежей DXF */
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

function body_json(int $max = MAX_BODY): array {
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($raw === false || strlen($raw) > $max) {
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
if (!is_dir($UPLOAD_DIR)) {
    @mkdir($UPLOAD_DIR, 0700, true);
    @file_put_contents($UPLOAD_DIR . '/.htaccess', "Require all denied\n");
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

/* Объединение разделов, открытых ролями компании (пустой список ролей = все разделы) */
function company_role_areas(array $company): array {
    $roles = array_values(array_intersect($company['roles'] ?? [], COMPANY_ROLES));
    if (!$roles) return CLOUD_AREAS;
    $out = [];
    foreach ($roles as $r) {
        $out = array_merge($out, ROLE_AREAS[$r] ?? []);
    }
    return array_values(array_unique($out));
}

/* Компания-администратор облака (техподдержка): флаг admin или компания АИС ИНТЕГРАЦИЯ */
function cloud_is_support_company(array $c): bool {
    if (!empty($c['admin'])) return true;
    return mb_strpos(mb_strtoupper((string)($c['name'] ?? '')), 'АИС ИНТЕГРАЦИЯ') !== false;
}

/* Пользователь состоит в компании-администраторе облака */
function cloud_is_support_user(array $cu, array $companiesFile): bool {
    $mine = $cu['companies'] ?? [];
    foreach ($companiesFile['companies'] as $c) {
        if (in_array($c['id'], $mine, true) && cloud_is_support_company($c)) return true;
    }
    return false;
}

/* ---------- присутствие техподдержки (кнопка Online) ---------- */

/* Обновление heartbeat текущей сессии при поллинге */
function presence_touch(): void {
    global $CLOUD_PRESENCE_FILE;
    if (empty($_SESSION['support_online'])) return;
    $sid = session_id();
    $uid = $_SESSION['cloud_uid'] ?? '';
    if (!$uid) return;
    update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($sid, $uid) {
        $now = time();
        if (!isset($p['list']) || !is_array($p['list'])) $p['list'] = [];
        foreach (array_keys($p['list']) as $k) {
            if ($now - ($p['list'][$k]['ts'] ?? 0) > PRESENCE_TTL) unset($p['list'][$k]);
        }
        $e = $p['list'][$sid] ?? ['busy' => false, 'call' => ''];
        $e['uid'] = $uid;
        $e['ts'] = $now;
        $p['list'][$sid] = $e;
        return $p;
    });
}

function presence_set(bool $on): void {
    global $CLOUD_PRESENCE_FILE;
    $sid = session_id();
    $uid = $_SESSION['cloud_uid'] ?? '';
    update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($sid, $uid, $on) {
        if (!isset($p['list']) || !is_array($p['list'])) $p['list'] = [];
        if ($on && $uid) {
            $e = $p['list'][$sid] ?? ['busy' => false, 'call' => ''];
            $e['uid'] = $uid;
            $e['ts'] = time();
            $p['list'][$sid] = $e;
        } else {
            unset($p['list'][$sid]);
        }
        return $p;
    });
}

/* uid'ы сотрудников техподдержки в сети ($freeOnly — не занятые звонком) */
function support_online_uids(bool $freeOnly = false): array {
    global $CLOUD_PRESENCE_FILE;
    $p = read_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0]);
    $now = time();
    $out = [];
    foreach ($p['list'] ?? [] as $e) {
        if ($now - ($e['ts'] ?? 0) > PRESENCE_TTL) continue;
        if ($freeOnly && !empty($e['busy'])) continue;
        $out[] = (string)$e['uid'];
    }
    return array_values(array_unique($out));
}

/* round-robin выбор сотрудника из списка */
function support_pick_uid(array $uids): ?string {
    global $CLOUD_PRESENCE_FILE;
    if (!$uids) return null;
    return update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($uids) {
        $pick = $uids[((int)($p['rr'] ?? 0)) % count($uids)];
        $p['rr'] = ((int)($p['rr'] ?? 0)) + 1;
        return $pick;
    });
}

/* busy-флаг: callId — идентификатор звонка (для снятия по call-end) */
function support_busy_set(string $uid, string $callId, bool $busy): void {
    global $CLOUD_PRESENCE_FILE;
    update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($uid, $callId, $busy) {
        foreach (($p['list'] ?? []) as &$e) {
            if (($e['uid'] ?? '') !== $uid) continue;
            if ($busy) {
                $e['busy'] = true;
                $e['call'] = $callId;
            } elseif ($callId === '' || ($e['call'] ?? '') === $callId) {
                $e['busy'] = false;
                $e['call'] = '';
            }
        }
        return $p;
    });
}

/* снять busy у всех участников завершённого звонка */
function support_busy_clear_call(string $callId): void {
    global $CLOUD_PRESENCE_FILE;
    if ($callId === '') return;
    update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($callId) {
        foreach (($p['list'] ?? []) as &$e) {
            if (($e['call'] ?? '') === $callId) {
                $e['busy'] = false;
                $e['call'] = '';
            }
        }
        return $p;
    });
}

/* ---------- обращения (тикеты) техподдержки ---------- */

function support_req_by_id(array $reqsFile, string $id): ?array {
    foreach ($reqsFile['list'] ?? [] as $r) {
        if (($r['id'] ?? '') === $id) return $r;
    }
    return null;
}

/* открытое обращение пользователя или новое (вызывается внутри update_json) */
function support_open_request(array &$reqs, array $cu, string $cid, string $companyName): array {
    foreach (array_reverse($reqs['list']) as $r) {
        if (($r['from'] ?? '') === $cu['id'] && ($r['status'] ?? 'new') !== 'done') return $r;
    }
    $r = [
        'id' => bin2hex(random_bytes(8)),
        'num' => (int)($reqs['next'] ?? 1),
        'from' => $cu['id'],
        'from_name' => $cu['name'] ?? $cu['login'],
        'company_id' => $cid,
        'company_name' => $companyName,
        'assignee' => null,
        'assignee_name' => null,
        'status' => 'new',
        'created' => time(),
        'updated' => time(),
    ];
    $reqs['next'] = (int)($reqs['next'] ?? 1) + 1;
    $reqs['list'][] = $r;
    return $r;
}

/* открытый тикет заявителя; если нет исполнителя и передан $pick — назначает его */
function support_ensure_request(array $cu, string $cid, array $companiesFile, array $cloudFile, ?string $pick = null): ?array {
    global $CLOUD_REQS_FILE;
    return update_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []], function (&$f) use ($cu, $cid, $companiesFile, $cloudFile, $pick) {
        if (!isset($f['list']) || !is_array($f['list'])) $f['list'] = [];
        $r = support_open_request($f, $cu, $cid, support_company_name($companiesFile, $cid));
        if (empty($r['assignee']) && $pick) {
            $r['assignee'] = $pick;
            $r['assignee_name'] = 'Сотрудник';
            foreach ($cloudFile['users'] as $u) {
                if ($u['id'] === $pick) { $r['assignee_name'] = $u['name'] ?? $u['login']; break; }
            }
            $r['status'] = 'work';
            $r['updated'] = time();
            foreach ($f['list'] as &$it) {
                if (($it['id'] ?? '') === $r['id']) { $it = $r; break; }
            }
            unset($it);
        }
        return $r;
    });
}

function support_req_update(string $reqId, callable $mutator): ?array {
    global $CLOUD_REQS_FILE;
    return update_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []], function (&$f) use ($reqId, $mutator) {
        if (!isset($f['list']) || !is_array($f['list'])) $f['list'] = [];
        foreach ($f['list'] as &$r) {
            if (($r['id'] ?? '') === $reqId) {
                $mutator($r);
                $r['updated'] = time();
                return $r;
            }
        }
        return null;
    });
}

/* имя компании по id */
function support_company_name(array $companiesFile, string $cid): string {
    foreach ($companiesFile['companies'] as $c) {
        if ($c['id'] === $cid) return $c['name'];
    }
    return $cid;
}
/* запись обращения (сообщение/звонок) в чат «Обращения» */
function support_log_request(array $cu, string $cid, string $kind, string $text, bool $missed, array $companiesFile, ?array $fileMeta = null, string $reqId = '', ?array $assignee = null) {
    global $CLOUD_MSGS_FILE;
    $companyName = support_company_name($companiesFile, $cid);
    return update_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($cu, $cid, $companyName, $kind, $text, $missed, $fileMeta, $reqId, $assignee) {
        $m = [
            'seq' => $s['next']++,
            'company_id' => $cid,
            'from' => $cu['id'],
            'from_name' => $cu['name'] ?? $cu['login'],
            'from_company' => $companyName,
            'to' => 'support',
            'req' => $reqId !== '' ? $reqId : null,
            'kind' => $kind,
            'text' => $text,
            'missed' => $missed,
            'accepted_by' => $assignee ? $assignee['id'] : null,
            'accepted_name' => $assignee ? $assignee['name'] : null,
            'ts' => time(),
        ];
        if ($fileMeta) {
            $m['file'] = ['id' => $fileMeta['id'], 'name' => $fileMeta['name'], 'size' => $fileMeta['size'], 'mime' => $fileMeta['mime'] ?? ''];
        }
        $s['list'][] = $m;
        if (count($s['list']) > 3000) $s['list'] = array_slice($s['list'], -3000);
        return $m;
    });
}

/* объект по id */
function project_by_id(array $store, string $id): ?array {
    foreach ($store['list'] as $p) {
        if (($p['id'] ?? '') === $id) return $p;
    }
    return null;
}

/* публичное представление объекта: имена компаний-участников */
function public_project(array $p, array $companiesFile): array {
    $names = [];
    foreach ($companiesFile['companies'] as $c) $names[$c['id']] = $c['name'];
    $members = [];
    foreach ($p['companies'] ?? [] as $m) {
        $cid = (string)($m['company_id'] ?? '');
        if ($cid === '') continue;
        $role = (string)($m['role'] ?? 'other');
        $members[] = [
            'company_id' => $cid,
            'company_name' => $names[$cid] ?? $cid,
            'role' => $role,
            'role_title' => PROJECT_ROLES[$role] ?? $role,
            'areas' => $m['areas'] ?? null,
        ];
    }
    $ints = [];
    foreach ($p['integrations'] ?? [] as $i) {
        $ints[] = [
            'platform' => (string)($i['platform'] ?? ''),
            'url' => (string)($i['url'] ?? ''),
            'login' => (string)($i['login'] ?? ''),
            'token' => (string)($i['token'] ?? ''),
            'enabled' => !empty($i['enabled']),
        ];
    }
    return [
        'id' => $p['id'],
        'num' => (int)($p['num'] ?? 0),
        'name' => $p['name'] ?? '',
        'address' => $p['address'] ?? '',
        'description' => $p['description'] ?? '',
        'stage' => $p['stage'] ?? 'pre',
        'companies' => $members,
        'integrations' => $ints,
        'created' => $p['created'] ?? 0,
        'updated' => $p['updated'] ?? 0,
    ];
}

function public_cloud_user(array $u, array $companiesFile): array {
    $byId = [];
    foreach ($companiesFile['companies'] as $c) {
        $byId[$c['id']] = $c;
    }
    $userAreas = array_values(array_intersect($u['areas'] ?? [], CLOUD_AREAS));
    $companies = [];
    foreach (($u['companies'] ?? []) as $cid) {
        if (isset($byId[$cid])) {
            $companies[] = [
                'id' => $cid,
                'inn' => $byId[$cid]['inn'],
                'name' => $byId[$cid]['name'],
                'roles' => array_values(array_intersect($byId[$cid]['roles'] ?? [], COMPANY_ROLES)),
                /* разделы, реально доступные в этой среде: права пользователя ∩ роли компании */
                'areas' => array_values(array_intersect($userAreas, company_role_areas($byId[$cid]))),
            ];
        }
    }
    $prof = $u['profile'] ?? [];
    $pfiles = [];
    foreach ($prof['files'] ?? [] as $f) {
        $pfiles[] = [
            'id' => (string)($f['id'] ?? ''),
            'cat' => (string)($f['cat'] ?? ''),
            'name' => (string)($f['name'] ?? ''),
            'size' => (int)($f['size'] ?? 0),
            'ts' => (int)($f['ts'] ?? 0),
        ];
    }
    return [
        'id' => $u['id'],
        'login' => $u['login'],
        'name' => $u['name'] ?? $u['login'],
        'position' => $u['position'] ?? '',
        'areas' => $userAreas,
        'companies' => $companies,
        'support' => cloud_is_support_user($u, $companiesFile),
        'profile' => [
            'fio' => (string)($prof['fio'] ?? ''),
            'inn' => (string)($prof['inn'] ?? ''),
            'snils' => (string)($prof['snils'] ?? ''),
            'files' => $pfiles,
        ],
    ];
}

function valid_inn(string $inn): bool {
    return (bool) preg_match('/^(\d{10}|\d{12})$/', $inn);
}

/* Атомарное чтение-изменение-запись JSON (защита от гонок при параллельных запросах) */
function update_json(string $file, $fallback, callable $mutator) {
    $fh = fopen($file, 'c+');
    if (!$fh) return false;
    flock($fh, LOCK_EX);
    $raw = stream_get_contents($fh);
    $data = ($raw !== false && $raw !== '') ? json_decode($raw, true) : $fallback;
    if (!is_array($data)) $data = $fallback;
    $result = $mutator($data);
    rewind($fh);
    ftruncate($fh, 0);
    fwrite($fh, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    return $result;
}

/* Проверка, что пользователь peer — контакт (есть общая среда компании) */
function require_dm_peer(array $cu, string $peerId, array $cloudFile): array {
    $peer = null;
    foreach ($cloudFile['users'] as $u) {
        if ($u['id'] === $peerId) { $peer = $u; break; }
    }
    if (!$peer) respond(404, ['error' => 'Пользователь не найден']);
    $linked = in_array($peerId, $cu['contacts'] ?? [], true)
        || in_array($cu['id'], $peer['contacts'] ?? [], true);
    if (!$linked && !array_intersect($peer['companies'] ?? [], $cu['companies'] ?? [])) {
        respond(403, ['error' => 'Нет общей среды с этим пользователем']);
    }
    return $peer;
}

/* Доступ пользователя облака к среде компании */
function require_company_access(array $cu, string $companyId, array $companiesFile): void {
    $ok = false;
    foreach ($companiesFile['companies'] as $c) {
        if ($c['id'] === $companyId) { $ok = true; break; }
    }
    if (!$ok) respond(404, ['error' => 'Компания не найдена']);
    if (!in_array($companyId, $cu['companies'] ?? [], true) && !cloud_is_support_user($cu, $companiesFile)) {
        respond(403, ['error' => 'Нет доступа к среде этой компании']);
    }
}

/* Доступ к модулю исполнительных схем: член среды + раздел открыт ролями компании и правами пользователя */
function require_scheme_access(array $cu, string $companyId, array $companiesFile): array {
    require_company_access($cu, $companyId, $companiesFile);
    $company = null;
    foreach ($companiesFile['companies'] as $c) {
        if ($c['id'] === $companyId) { $company = $c; break; }
    }
    $eff = cloud_is_support_user($cu, $companiesFile)
        ? company_role_areas($company)
        : array_intersect($cu['areas'] ?? [], company_role_areas($company));
    if (!in_array('schemes', $eff, true)) {
        respond(403, ['error' => 'Модуль исполнительных схем доступен компаниям с ролью «Подрядчик»']);
    }
    return $company;
}

/* Доступ к схемам в контексте объекта: раздел среды ИЛИ вкладка «Исполнительная документация»
   компании-участника объекта */
function require_scheme_obj_access(array $cu, string $companyId, string $projectId, array $companiesFile): void {
    require_company_access($cu, $companyId, $companiesFile);
    $company = null;
    foreach ($companiesFile['companies'] as $c) {
        if ($c['id'] === $companyId) { $company = $c; break; }
    }
    $eff = cloud_is_support_user($cu, $companiesFile)
        ? ($company ? company_role_areas($company) : [])
        : array_intersect($cu['areas'] ?? [], $company ? company_role_areas($company) : []);
    if (in_array('schemes', $eff, true)) return;
    if ($projectId !== '') {
        global $CLOUD_PROJECTS_FILE;
        $p = project_by_id(read_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []]), $projectId);
        foreach ($p['companies'] ?? [] as $m) {
            if (($m['company_id'] ?? '') === $companyId
                && in_array('schemes', member_obj_areas($m), true)) {
                return;
            }
        }
    }
    respond(403, ['error' => 'Модуль исполнительных схем недоступен']);
}

/* Доступ к произвольному разделу среды: член среды + раздел открыт ролями компании и правами пользователя */
function require_area_access(array $cu, string $companyId, string $area, array $companiesFile): array {
    require_company_access($cu, $companyId, $companiesFile);
    $company = null;
    foreach ($companiesFile['companies'] as $c) {
        if ($c['id'] === $companyId) { $company = $c; break; }
    }
    $eff = cloud_is_support_user($cu, $companiesFile)
        ? company_role_areas($company)
        : array_intersect($cu['areas'] ?? [], company_role_areas($company));
    if (!in_array($area, $eff, true)) {
        respond(403, ['error' => 'Раздел недоступен в этой среде']);
    }
    return $company;
}

const FS_SECTIONS = ['files', 'documents', 'documentation'];

/* Доступ к данным объекта: компания пользователя — участник объекта (ТП — ко всем) */
function require_project_access(array $cu, string $companyId, string $pid, array $companiesFile): void {
    require_company_access($cu, $companyId, $companiesFile);
    if ($pid === '') respond(400, ['error' => 'Не указан объект']);
    if (cloud_is_support_user($cu, $companiesFile)) return;
    global $CLOUD_PROJECTS_FILE;
    $p = project_by_id(read_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []]), $pid);
    foreach ($p['companies'] ?? [] as $m) {
        if (($m['company_id'] ?? '') === $companyId) return;
    }
    respond(403, ['error' => 'Компания не является участником объекта']);
}

/* Эффективный набор вкладок участника объекта: явный список либо набор по роли + общие */
function member_obj_areas(array $m): array {
    $areas = $m['areas'] ?? null;
    if (is_array($areas)) return array_values(array_intersect($areas, OBJ_TAB_AREAS));
    $role = (string)($m['role'] ?? 'other');
    return array_merge(PROJECT_ROLE_AREAS[$role] ?? [], OBJ_COMMON_AREAS);
}

/* Участие в объекте + вкладка $area разрешена компании-участнику */
function require_project_area(array $cu, string $companyId, string $pid, string $area, array $companiesFile): void {
    require_project_access($cu, $companyId, $pid, $companiesFile);
    if (cloud_is_support_user($cu, $companiesFile)) return;
    global $CLOUD_PROJECTS_FILE;
    $p = project_by_id(read_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []]), $pid);
    foreach ($p['companies'] ?? [] as $m) {
        if (($m['company_id'] ?? '') === $companyId && in_array($area, member_obj_areas($m), true)) {
            return;
        }
    }
    respond(403, ['error' => 'Раздел недоступен компании в этом объекте']);
}

/* Доступ к хранилищу: разделы среды — по правам; документация объекта — по вкладке участника */
function require_fs_access(array $cu, array $companiesFile, string $cid, string $section, string $pid): void {
    if ($section === 'documentation') {
        require_project_area($cu, $cid, $pid, 'documentation', $companiesFile);
        return;
    }
    require_area_access($cu, $cid, $section, $companiesFile);
}
const DOC_STATUSES = ['Черновик', 'На подписании', 'Подписан', 'Действует', 'Закрыто', 'Отменён'];

function fs_public(array $it): array {
    return [
        'id' => $it['id'],
        'kind' => $it['kind'],
        'parent' => (string)($it['parent'] ?? ''),
        'name' => $it['name'],
        'size' => (int)($it['size'] ?? 0),
        'mime' => (string)($it['mime'] ?? ''),
        'doc_type' => (string)($it['doc_type'] ?? ''),
        'status' => (string)($it['status'] ?? ''),
        'doc_date' => (string)($it['doc_date'] ?? ''),
        'vpr' => !empty($it['vpr']),
        'izm' => (string)($it['izm'] ?? ''),
        'by' => (string)($it['by'] ?? ''),
        'ts' => (int)($it['ts'] ?? 0),
    ];
}

const OBJ_KINDS = [
    'vor', 'vom', 'journal', 'stock', 'acts', 'ird',
    'sc', 'an', 'otb', 'dc', 'perm',
    'mach', 'skud_emp', 'skud_veh', 'skud_cam', 'skud_waste',
    'dev_model', 'dev_norm', 'dev_coll', 'genplan',
];
const OBJ_KIND_AREA = [
    'vor' => 'schemes',
    'vom' => 'schemes',
    'journal' => 'journals',
    'stock' => 'stock',
    'acts' => 'schemes',
    'ird' => 'documentation',
    'sc' => 'control',
    'an' => 'control',
    'otb' => 'control',
    'dc' => 'control',
    'perm' => 'control',
    'mach' => 'mach',
    'skud_emp' => 'skud',
    'skud_veh' => 'skud',
    'skud_cam' => 'skud',
    'skud_waste' => 'skud',
    'dev_model' => 'documentation',
    'dev_norm' => 'documentation',
    'dev_coll' => 'documentation',
    'genplan' => 'documentation',
];
/* статусы записей объектных разделов: склад, спецжурналы, ИРД, контроль */
const OBJ_STATES = [
    'delivered', 'planned', 'spec_head',
    'required', 'in_progress', 'received', 'not_required',
    'issued', 'resolved', 'scanned', 'processed', 'documented',
    'valid', 'expiring', 'expired', 'closed', 'blocked',
    'draft', 'approved',
];

function obj_public(array $r): array {
    return [
        'id' => $r['id'],
        'kind' => $r['kind'],
        'name' => (string)($r['name'] ?? ''),
        'unit' => (string)($r['unit'] ?? ''),
        'qty' => (string)($r['qty'] ?? ''),
        'note' => (string)($r['note'] ?? ''),
        'journal' => (string)($r['journal'] ?? ''),
        'date' => (string)($r['date'] ?? ''),
        'text' => (string)($r['text'] ?? ''),
        'supplier' => (string)($r['supplier'] ?? ''),
        'doc_section' => (string)($r['doc_section'] ?? ''),
        'state' => (string)($r['state'] ?? ''),
        'by' => (string)($r['by'] ?? ''),
        'ts' => (int)($r['ts'] ?? 0),
        'files' => array_map(
            fn($f) => ['id' => $f['id'], 'name' => (string)($f['name'] ?? ''), 'size' => (int)($f['size'] ?? 0)],
            $r['files'] ?? []
        ),
    ];
}

function obj_find(array $s, string $id): ?array {
    foreach ($s['list'] as $r) {
        if (($r['id'] ?? '') === $id) return $r;
    }
    return null;
}

function fs_find(array $s, string $id): ?array {
    foreach ($s['items'] as $i) {
        if (($i['id'] ?? '') === $id) return $i;
    }
    return null;
}

/* Проверка принадлежности схемы к среде (для get/delete по id без company_id) */
function scheme_company_id(array $schemesFile, string $id): ?string {
    foreach ($schemesFile['schemes'] ?? [] as $s) {
        if (($s['id'] ?? '') === $id) return $s['company_id'] ?? null;
    }
    return null;
}

const PRESENCE_TTL = 120; /* онлайн техподдержки, обновляется поллингом */
const SIGNAL_TTL = 90;
const SIGNAL_KINDS = ['call-start', 'call-join', 'offer', 'answer', 'ice', 'call-leave', 'call-end'];
/* категории документов профиля участника */
const PROFILE_CATS = ['ecp', 'mcd', 'nostroy', 'nopriz', 'razryad'];
const MAX_UPLOAD = 67108864; /* 64 МБ */
const BLOCKED_EXT = ['php', 'pht', 'phtml', 'php3', 'php4', 'php5', 'php7', 'php8', 'cgi', 'pl', 'htaccess', 'htm', 'html'];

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
        $_SESSION['support_online'] = false;
        $pu = public_cloud_user($found, $companiesFile);
        $pu['online'] = false;
        respond(200, ['user' => $pu, 'csrf' => $_SESSION['csrf']]);

    case 'cloud_logout':
        presence_set(false);
        unset($_SESSION['cloud_uid']);
        unset($_SESSION['support_online']);
        respond(200, ['ok' => true]);

    case 'cloud_me':
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $pu = public_cloud_user($cu, $companiesFile);
        $pu['online'] = !empty($_SESSION['support_online']);
        respond(200, ['user' => $pu, 'csrf' => $_SESSION['csrf']]);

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

    /* ---------------- профиль участника ---------------- */

    /* сохранение данных профиля: ФИО, ИНН, СНИЛС */
    case 'cloud_profile_save':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $fio = mb_substr(trim((string)($in['fio'] ?? '')), 0, 200);
        $inn = preg_replace('/\D/', '', (string)($in['inn'] ?? ''));
        if ($inn !== '' && !preg_match('/^\d{10,12}$/', $inn)) {
            respond(400, ['error' => 'ИНН — 10–12 цифр']);
        }
        $snils = preg_replace('/\D/', '', (string)($in['snils'] ?? ''));
        if ($snils !== '' && strlen($snils) !== 11) {
            respond(400, ['error' => 'СНИЛС — 11 цифр']);
        }
        update_json($CLOUD_USERS_FILE, ['users' => []], function (&$s) use ($cu, $fio, $inn, $snils) {
            foreach ($s['users'] as &$u) {
                if (($u['id'] ?? '') !== $cu['id']) continue;
                if (!isset($u['profile']) || !is_array($u['profile'])) $u['profile'] = [];
                $u['profile']['fio'] = $fio;
                $u['profile']['inn'] = $inn;
                $u['profile']['snils'] = $snils;
            }
            unset($u);
            return true;
        });
        respond(200, ['ok' => true]);

    /* загрузка документа профиля (ЭЦП, МЧД, НОСТРОЙ, НОПРИЗ, разряды) */
    case 'cloud_profile_upload':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $cat = (string)($_POST['cat'] ?? '');
        if (!in_array($cat, PROFILE_CATS, true)) respond(400, ['error' => 'Неизвестная категория']);
        $f = $_FILES['file'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            respond(400, ['error' => 'Файл не загружен']);
        }
        if ((int)$f['size'] > MAX_UPLOAD) respond(400, ['error' => 'Файл больше 64 МБ']);
        $origName = basename((string)$f['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (in_array($ext, BLOCKED_EXT, true)) respond(400, ['error' => 'Тип файла не разрешён']);
        $stored = bin2hex(random_bytes(16)) . ($ext !== '' ? '.' . $ext : '');
        if (!move_uploaded_file($f['tmp_name'], $UPLOAD_DIR . '/' . $stored)) {
            respond(500, ['error' => 'Не удалось сохранить файл']);
        }
        $rec = [
            'id' => bin2hex(random_bytes(8)),
            'cat' => $cat,
            'name' => $origName,
            'size' => (int)$f['size'],
            'stored' => $stored,
            'ts' => time(),
        ];
        update_json($CLOUD_USERS_FILE, ['users' => []], function (&$s) use ($cu, $rec) {
            foreach ($s['users'] as &$u) {
                if (($u['id'] ?? '') !== $cu['id']) continue;
                if (!isset($u['profile']) || !is_array($u['profile'])) $u['profile'] = [];
                if (!isset($u['profile']['files']) || !is_array($u['profile']['files'])) {
                    $u['profile']['files'] = [];
                }
                $u['profile']['files'][] = $rec;
            }
            unset($u);
            return true;
        });
        respond(200, ['ok' => true, 'file' => [
            'id' => $rec['id'], 'cat' => $rec['cat'],
            'name' => $rec['name'], 'size' => $rec['size'], 'ts' => $rec['ts'],
        ]]);

    /* скачивание документа профиля — только владелец */
    case 'cloud_profile_file':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $fid = (string)($_GET['fid'] ?? '');
        $meta = null;
        foreach ($cu['profile']['files'] ?? [] as $f) {
            if (($f['id'] ?? '') === $fid) { $meta = $f; break; }
        }
        if (!$meta || empty($meta['stored']) || !is_file($UPLOAD_DIR . '/' . $meta['stored'])) {
            respond(404, ['error' => 'Файл не найден']);
        }
        $ext = strtolower(pathinfo((string)($meta['name'] ?? ''), PATHINFO_EXTENSION));
        $mime = $ext === 'pdf' ? 'application/pdf'
            : (in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true)
                ? 'image/' . ($ext === 'jpg' ? 'jpeg' : $ext) : '');
        header('Content-Type: ' . ($mime !== '' ? $mime : 'application/octet-stream'));
        header('Content-Disposition: ' . ($mime !== '' ? 'inline' : 'attachment')
            . '; filename="' . rawurlencode((string)$meta['name']) . '"');
        header('Content-Length: ' . filesize($UPLOAD_DIR . '/' . $meta['stored']));
        header('X-Content-Type-Options: nosniff');
        readfile($UPLOAD_DIR . '/' . $meta['stored']);
        exit;

    /* удаление документа профиля */
    case 'cloud_profile_file_del':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $fid = (string)($in['fid'] ?? '');
        $removed = update_json($CLOUD_USERS_FILE, ['users' => []], function (&$s) use ($cu, $fid) {
            foreach ($s['users'] as &$u) {
                if (($u['id'] ?? '') !== $cu['id']) continue;
                $stored = '';
                $u['profile']['files'] = array_values(array_filter(
                    $u['profile']['files'] ?? [],
                    function ($f) use ($fid, &$stored) {
                        if (($f['id'] ?? '') === $fid) {
                            $stored = (string)($f['stored'] ?? '');
                            return false;
                        }
                        return true;
                    }
                ));
                return $stored;
            }
            unset($u);
            return null;
        });
        if ($removed === null) respond(404, ['error' => 'Файл не найден']);
        if ($removed !== '') @unlink($UPLOAD_DIR . '/' . $removed);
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
            'allRoles' => COMPANY_ROLES,
            'roleAreas' => ROLE_AREAS,
            'companies' => array_map(
                fn($c) => [
                    'id' => $c['id'],
                    'inn' => $c['inn'],
                    'name' => $c['name'],
                    'roles' => array_values(array_intersect($c['roles'] ?? [], COMPANY_ROLES)),
                    'admin' => cloud_is_support_company($c),
                ],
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
        $position = trim((string)($in['position'] ?? ''));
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
                'position' => $position,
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
            $users[$idx]['position'] = $position;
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
        $roles = array_values(array_intersect(
            is_array($in['roles'] ?? null) ? $in['roles'] : [],
            COMPANY_ROLES
        ));
        $admin = !empty($in['admin']);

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
                'roles' => $roles,
                'admin' => $admin,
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
            $companies[$idx]['roles'] = $roles;
            $companies[$idx]['admin'] = $admin;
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

    /* ---------------- техподдержка (админ облака) ---------------- */

    /* все компании облака — только для сотрудников компании-администратора */
    case 'cloud_support_companies':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        respond(200, [
            'companies' => array_map(
                fn($c) => [
                    'id' => $c['id'],
                    'inn' => $c['inn'],
                    'name' => $c['name'],
                    'roles' => array_values(array_intersect($c['roles'] ?? [], COMPANY_ROLES)),
                    'areas' => company_role_areas($c),
                ],
                $companiesFile['companies']
            ),
        ]);

    /* участники указанной компании с их эффективными разделами в её среде */
    case 'cloud_support_users':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        $cid = (string)($_GET['company_id'] ?? '');
        $company = null;
        foreach ($companiesFile['companies'] as $c) {
            if ($c['id'] === $cid) { $company = $c; break; }
        }
        if (!$company) respond(404, ['error' => 'Компания не найдена']);
        $ca = company_role_areas($company);
        $users = [];
        foreach ($cloudFile['users'] as $u) {
            if (!in_array($cid, $u['companies'] ?? [], true)) continue;
            $users[] = [
                'id' => $u['id'],
                'login' => $u['login'],
                'name' => $u['name'] ?? $u['login'],
                'position' => $u['position'] ?? '',
                /* разделы, доступные пользователю в среде этой компании */
                'areas' => array_values(array_intersect($u['areas'] ?? [], $ca)),
            ];
        }
        respond(200, ['users' => $users]);

    /* ---------------- объекты / проекты (админ облака) ---------------- */

    /* список объектов: ТП — все + словари; пользователь — объекты его компании */
    case 'cloud_projects':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $store = read_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []]);
        $cid = (string)($_GET['company_id'] ?? '');
        /* company_id задан — список участника (в т.ч. для компании-администратора,
           когда она выступает участником объекта); без него — список ТП */
        if ($cid === '') {
            if (!cloud_is_support_user($cu, $companiesFile)) {
                respond(400, ['error' => 'Не указана компания']);
            }
            respond(200, [
                'projects' => array_map(
                    fn($p) => public_project($p, $companiesFile),
                    $store['list']
                ),
                'stages' => PROJECT_STAGES,
                'project_roles' => PROJECT_ROLES,
                'role_areas' => PROJECT_ROLE_AREAS,
                'common_areas' => OBJ_COMMON_AREAS,
            ]);
        }
        require_company_access($cu, $cid, $companiesFile);
        $company = null;
        foreach ($companiesFile['companies'] as $c) {
            if ($c['id'] === $cid) { $company = $c; break; }
        }
        if (!$company) respond(404, ['error' => 'Компания не найдена']);
        $out = [];
        foreach ($store['list'] as $p) {
            $role = null;
            $mAreas = null;
            foreach ($p['companies'] ?? [] as $m) {
                if (($m['company_id'] ?? '') === $cid) {
                    $role = (string)($m['role'] ?? 'other');
                    $mAreas = $m['areas'] ?? null;
                    break;
                }
            }
            if ($role === null) continue;
            $pub = public_project($p, $companiesFile);
            $pub['my_role'] = $role;
            $pub['my_role_title'] = PROJECT_ROLES[$role] ?? $role;
            /* вкладки объекта: явный набор участника либо набор по роли + общие вкладки */
            $allowed = is_array($mAreas)
                ? array_values(array_intersect($mAreas, OBJ_TAB_AREAS))
                : array_merge(PROJECT_ROLE_AREAS[$role] ?? [], OBJ_COMMON_AREAS);
            $pub['my_areas'] = array_values(array_unique($allowed));
            $out[] = $pub;
        }
        respond(200, ['projects' => $out, 'stages' => PROJECT_STAGES]);

    /* создание/редактирование объекта: данные + стадия */
    case 'cloud_project_save':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $name = trim((string)($in['name'] ?? ''));
        if ($name === '' || mb_strlen($name) > 200) {
            respond(400, ['error' => 'Укажите название объекта (до 200 символов)']);
        }
        $address = mb_substr(trim((string)($in['address'] ?? '')), 0, 300);
        $description = mb_substr(trim((string)($in['description'] ?? '')), 0, 4000);
        $stage = (string)($in['stage'] ?? 'pre');
        if (!isset(PROJECT_STAGES[$stage])) respond(400, ['error' => 'Неизвестная стадия']);
        $project = update_json(
            $CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []],
            function (&$s) use ($id, $name, $address, $description, $stage, $cu) {
                foreach ($s['list'] as &$p) {
                    if (($p['id'] ?? '') === $id) {
                        $p['name'] = $name;
                        $p['address'] = $address;
                        $p['description'] = $description;
                        $p['stage'] = $stage;
                        $p['updated'] = time();
                        return $p;
                    }
                }
                unset($p);
                $p = [
                    'id' => 'p' . bin2hex(random_bytes(6)),
                    'num' => $s['next']++,
                    'name' => $name,
                    'address' => $address,
                    'description' => $description,
                    'stage' => $stage,
                    'companies' => [],
                    'integrations' => [],
                    'created_by' => $cu['id'],
                    'created' => time(),
                    'updated' => time(),
                ];
                $s['list'][] = $p;
                return $p;
            }
        );
        if (!is_array($project)) respond(500, ['error' => 'Не удалось сохранить']);
        respond(200, ['ok' => true, 'project' => public_project($project, $companiesFile)]);

    /* удаление объекта */
    case 'cloud_project_delete':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        update_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($id) {
            $s['list'] = array_values(array_filter(
                $s['list'],
                fn($p) => ($p['id'] ?? '') !== $id
            ));
            return null;
        });
        respond(200, ['ok' => true]);

    /* участник объекта: назначить роль компании (пустая роль — убрать) */
    case 'cloud_project_member':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        $in = body_json();
        $pid = (string)($in['project'] ?? '');
        $cid = (string)($in['company_id'] ?? '');
        $role = (string)($in['role'] ?? '');
        if ($role !== '' && !isset(PROJECT_ROLES[$role])) {
            respond(400, ['error' => 'Неизвестная роль участника']);
        }
        /* явный набор вкладок участника: массив — сохранить, null — вернуть набор по роли */
        $areasSet = array_key_exists('areas', $in);
        $areas = null;
        if ($areasSet && is_array($in['areas'])) {
            $areas = array_values(array_intersect($in['areas'], OBJ_TAB_AREAS));
        }
        $companyOk = false;
        foreach ($companiesFile['companies'] as $c) {
            if ($c['id'] === $cid) { $companyOk = true; break; }
        }
        if (!$companyOk) respond(404, ['error' => 'Компания не найдена']);
        $project = update_json(
            $CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []],
            function (&$s) use ($pid, $cid, $role, $areasSet, $areas) {
                $mk = function (array $old) use ($cid, $role, $areasSet, $areas) {
                    $nm = ['company_id' => $cid, 'role' => $role];
                    if ($areasSet) {
                        if ($areas !== null) $nm['areas'] = $areas;
                    } elseif (isset($old['areas'])) {
                        $nm['areas'] = $old['areas'];
                    }
                    return $nm;
                };
                foreach ($s['list'] as &$p) {
                    if (($p['id'] ?? '') !== $pid) continue;
                    $members = [];
                    $found = false;
                    foreach ($p['companies'] ?? [] as $m) {
                        if (($m['company_id'] ?? '') === $cid) {
                            $found = true;
                            if ($role !== '') {
                                $members[] = $mk($m);
                            }
                        } else {
                            $members[] = $m;
                        }
                    }
                    if (!$found && $role !== '') {
                        $members[] = $mk([]);
                    }
                    $p['companies'] = $members;
                    $p['updated'] = time();
                    return $p;
                }
                unset($p);
                return null;
            }
        );
        if (!is_array($project)) respond(404, ['error' => 'Объект не найден']);
        respond(200, ['ok' => true, 'project' => public_project($project, $companiesFile)]);

    /* интеграции объекта с внешними платформами обмена */
    case 'cloud_project_integrations':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступ только для технической поддержки']);
        }
        $in = body_json();
        $pid = (string)($in['project'] ?? '');
        $rawInts = is_array($in['integrations'] ?? null) ? $in['integrations'] : [];
        $ints = [];
        foreach (array_slice($rawInts, 0, 20) as $i) {
            if (!is_array($i)) continue;
            $platform = mb_substr(trim((string)($i['platform'] ?? '')), 0, 80);
            $url = mb_substr(trim((string)($i['url'] ?? '')), 0, 300);
            if ($platform === '') continue;
            if ($url !== '' && !preg_match('#^https?://#i', $url)) {
                respond(400, ['error' => 'URL интеграции должен начинаться с http(s)://']);
            }
            $ints[] = [
                'platform' => $platform,
                'url' => $url,
                'login' => mb_substr(trim((string)($i['login'] ?? '')), 0, 120),
                'token' => mb_substr(trim((string)($i['token'] ?? '')), 0, 300),
                'enabled' => !empty($i['enabled']),
            ];
        }
        $project = update_json(
            $CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []],
            function (&$s) use ($pid, $ints) {
                foreach ($s['list'] as &$p) {
                    if (($p['id'] ?? '') !== $pid) continue;
                    $p['integrations'] = $ints;
                    $p['updated'] = time();
                    return $p;
                }
                unset($p);
                return null;
            }
        );
        if (!is_array($project)) respond(404, ['error' => 'Объект не найден']);
        respond(200, ['ok' => true, 'project' => public_project($project, $companiesFile)]);

    /* сотрудник техподдержки включает/выключает приём обращений */
    case 'cloud_support_online':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступно только сотрудникам техподдержки']);
        }
        $in = body_json();
        $on = !empty($in['on']);
        $_SESSION['support_online'] = $on;
        presence_set($on);
        respond(200, ['ok' => true, 'online' => $on]);

    /* принять обращение в работу: тикет назначается нажимшему сотруднику */
    case 'cloud_support_accept':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступно только сотрудникам техподдержки']);
        }
        $in = body_json();
        $seq = (int)($in['seq'] ?? 0);
        $msg = null;
        $store = read_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []]);
        foreach ($store['list'] as $m) {
            if (($m['seq'] ?? 0) === $seq && ($m['to'] ?? '') === 'support') { $msg = $m; break; }
        }
        if (!$msg) respond(404, ['error' => 'Обращение не найдено']);

        /* тикет обращения (для старых сообщений без req — создаём) */
        $reqId = (string)($msg['req'] ?? '');
        if ($reqId === '') {
            $reqId = bin2hex(random_bytes(8));
            update_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []], function (&$f) use ($msg, $reqId) {
                if (!isset($f['list']) || !is_array($f['list'])) $f['list'] = [];
                $f['list'][] = [
                    'id' => $reqId,
                    'num' => (int)($f['next'] ?? 1),
                    'from' => $msg['from'],
                    'from_name' => $msg['from_name'] ?? '',
                    'company_id' => $msg['company_id'] ?? '',
                    'company_name' => $msg['from_company'] ?? '',
                    'assignee' => null,
                    'assignee_name' => null,
                    'status' => 'new',
                    'created' => time(),
                    'updated' => time(),
                ];
                $f['next'] = (int)($f['next'] ?? 1) + 1;
                return null;
            });
        }
        support_req_update($reqId, function (&$r) use ($cu) {
            $r['assignee'] = $cu['id'];
            $r['assignee_name'] = $cu['name'] ?? $cu['login'];
            $r['status'] = 'work';
        });
        /* все сообщения тикета — помечаем принятыми этим сотрудником */
        update_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($reqId, $seq, $cu) {
            foreach ($s['list'] as &$m) {
                if (($m['to'] ?? '') !== 'support') continue;
                if (($m['req'] ?? '') !== $reqId && ($m['seq'] ?? 0) !== $seq) continue;
                $m['req'] = $reqId;
                $m['accepted_by'] = $cu['id'];
                $m['accepted_name'] = $cu['name'] ?? $cu['login'];
                $m['accepted_ts'] = time();
            }
            return null;
        });
        respond(200, ['ok' => true, 'contact' => 'req:' . $reqId]);

    /* статус обращения: work|done — только назначенный сотрудник */
    case 'cloud_request_status':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступно только сотрудникам техподдержки']);
        }
        $in = body_json();
        $reqId = (string)($in['req'] ?? '');
        $status = (string)($in['status'] ?? '');
        if (!in_array($status, ['work', 'done'], true)) respond(400, ['error' => 'Неизвестный статус']);
        $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
        $req = support_req_by_id($reqsFile, $reqId);
        if (!$req) respond(404, ['error' => 'Обращение не найдено']);
        if (($req['assignee'] ?? '') !== $cu['id']) {
            respond(403, ['error' => 'Обращение ведёт другой сотрудник']);
        }
        $req = support_req_update($reqId, function (&$r) use ($status) {
            $r['status'] = $status;
        });
        respond(200, ['ok' => true, 'request' => $req]);

    /* передать обращение другому сотруднику техподдержки */
    case 'cloud_request_transfer':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступно только сотрудникам техподдержки']);
        }
        $in = body_json();
        $reqId = (string)($in['req'] ?? '');
        $targetId = (string)($in['uid'] ?? '');
        /* тикет по seq сообщения — для передачи прямо из «Обращений» */
        if ($reqId === '') {
            $seq = (int)($in['seq'] ?? 0);
            $store = read_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []]);
            foreach ($store['list'] as $m) {
                if (($m['seq'] ?? 0) === $seq && ($m['to'] ?? '') === 'support') {
                    $reqId = (string)($m['req'] ?? '');
                    break;
                }
            }
        }
        $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
        $req = support_req_by_id($reqsFile, $reqId);
        if (!$req) respond(404, ['error' => 'Обращение не найдено']);
        /* передать можно своё обращение или неназначенное */
        if (!empty($req['assignee']) && $req['assignee'] !== $cu['id']) {
            respond(403, ['error' => 'Обращение ведёт другой сотрудник']);
        }
        $target = null;
        foreach ($cloudFile['users'] as $u) {
            if ($u['id'] === $targetId) { $target = $u; break; }
        }
        if (!$target || !cloud_is_support_user($target, $companiesFile)) {
            respond(400, ['error' => 'Сотрудник техподдержки не найден']);
        }
        $tname = $target['name'] ?? $target['login'];
        support_req_update($reqId, function (&$r) use ($targetId, $tname) {
            $r['assignee'] = $targetId;
            $r['assignee_name'] = $tname;
            $r['status'] = 'work';
        });
        update_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($reqId, $targetId, $tname) {
            foreach ($s['list'] as &$m) {
                if (($m['to'] ?? '') === 'support' && ($m['req'] ?? '') === $reqId) {
                    $m['accepted_by'] = $targetId;
                    $m['accepted_name'] = $tname;
                }
            }
            return null;
        });
        respond(200, ['ok' => true]);

    /* список сотрудников техподдержки — для передачи обращения */
    case 'cloud_support_staff':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        if (!cloud_is_support_user($cu, $companiesFile)) {
            respond(403, ['error' => 'Доступно только сотрудникам техподдержки']);
        }
        $staff = [];
        foreach ($cloudFile['users'] as $u) {
            if ($u['id'] === $cu['id']) continue;
            if (!cloud_is_support_user($u, $companiesFile)) continue;
            $staff[] = [
                'id' => $u['id'],
                'name' => $u['name'] ?? $u['login'],
                'position' => $u['position'] ?? '',
            ];
        }
        respond(200, ['staff' => $staff]);

    /* удалить принятый контакт из своего списка */
    case 'cloud_remove_contact':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $uid = (string)($in['uid'] ?? '');
        update_json($CLOUD_USERS_FILE, ['users' => []], function (&$f) use ($cu, $uid) {
            foreach ($f['users'] as &$u) {
                if ($u['id'] === $cu['id'] && isset($u['contacts'])) {
                    $u['contacts'] = array_values(array_filter($u['contacts'], fn($x) => $x !== $uid));
                }
            }
            return null;
        });
        respond(200, ['ok' => true]);

    /* ---------------- мессенджер ---------------- */

    case 'cloud_members':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $cid = (string)($_GET['company_id'] ?? '');
        $members = [];
        if ($cid !== '') {
            require_company_access($cu, $cid, $companiesFile);
            foreach ($cloudFile['users'] as $u) {
                if (in_array($cid, $u['companies'] ?? [], true)) {
                    $members[] = ['id' => $u['id'], 'login' => $u['login'], 'name' => $u['name'] ?? $u['login'], 'position' => $u['position'] ?? ''];
                }
            }
        } else {
            /* контакты: все пользователи, с которыми есть общая среда компании */
            $nameById = [];
            foreach ($companiesFile['companies'] as $c) $nameById[$c['id']] = $c['name'];
            $mine = $cu['companies'] ?? [];
            $seen = [];
            /* у обычных пользователей — виртуальный контакт «Техподдержка» */
            if (!cloud_is_support_user($cu, $companiesFile)) {
                $members[] = [
                    'id' => 'support',
                    'login' => 'support',
                    'name' => 'Техподдержка',
                    'position' => 'Служба поддержки',
                    'companies' => [],
                ];
                $seen['support'] = true;
            }
            foreach ($cloudFile['users'] as $u) {
                if ($u['id'] === $cu['id']) continue;
                $shared = array_values(array_intersect($u['companies'] ?? [], $mine));
                if (!$shared) continue;
                $seen[$u['id']] = true;
                $members[] = [
                    'id' => $u['id'],
                    'login' => $u['login'],
                    'name' => $u['name'] ?? $u['login'],
                    'position' => $u['position'] ?? '',
                    'companies' => array_map(fn($x) => $nameById[$x] ?? $x, $shared),
                ];
            }
            /* обращения в работе — контакты вида «Обращение #N · компания · заявитель» */
            if (cloud_is_support_user($cu, $companiesFile)) {
                $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
                $reqs = $reqsFile['list'] ?? [];
                usort($reqs, fn($a, $b) => ($b['updated'] ?? 0) <=> ($a['updated'] ?? 0));
                foreach ($reqs as $r) {
                    if (($r['status'] ?? 'new') === 'done') continue;
                    if (($r['assignee'] ?? '') !== $cu['id']) continue;
                    $members[] = [
                        'id' => 'req:' . $r['id'],
                        'login' => 'req',
                        'name' => '#' . $r['num'],
                        'position' => trim(($r['company_name'] ?? '') . ' · ' . ($r['from_name'] ?? ''), ' ·'),
                        'companies' => ['Обращение'],
                        'status' => $r['status'] ?? 'new',
                    ];
                }
            }
            /* личные контакты (оставлено для совместимости) */
            foreach ($cloudFile['users'] as $u) {
                if ($u['id'] === $cu['id'] || isset($seen[$u['id']])) continue;
                if (!in_array($u['id'], $cu['contacts'] ?? [], true)) continue;
                $members[] = [
                    'id' => $u['id'],
                    'login' => $u['login'],
                    'name' => $u['name'] ?? $u['login'],
                    'position' => $u['position'] ?? '',
                    'companies' => ['Обращение'],
                ];
            }
        }
        respond(200, ['members' => $members, 'me' => $cu['id']]);

    case 'cloud_msgs':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $cid = (string)($_GET['company_id'] ?? '');
        $to = (string)($_GET['to'] ?? '');
        $after = (int)($_GET['after'] ?? 0);
        presence_touch();
        $store = read_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []]);
        $out = [];
        if ($to === 'support') {
            /* «Обращения»: техподдержка видит всё, заявитель — ленту своих обращений */
            $sup = cloud_is_support_user($cu, $companiesFile);
            $myReqs = [];
            $reqInfo = [];
            $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
            foreach ($reqsFile['list'] ?? [] as $r) {
                if (($r['from'] ?? '') === $cu['id']) $myReqs[$r['id']] = true;
                $reqInfo[$r['id']] = [
                    'num' => $r['num'] ?? 0,
                    'status' => $r['status'] ?? 'new',
                    'assignee_name' => $r['assignee_name'] ?? null,
                ];
            }
            foreach ($store['list'] as $m) {
                if (($m['to'] ?? '') !== 'support') continue;
                if (!$sup) {
                    $mr = $m['req'] ?? null;
                    $ok = $mr ? isset($myReqs[$mr]) : $m['from'] === $cu['id'];
                    if (!$ok) continue;
                }
                $ri = $reqInfo[$m['req'] ?? ''] ?? null;
                if ($ri) {
                    $m['req_num'] = $ri['num'];
                    $m['req_status'] = $ri['status'];
                    $m['req_assignee_name'] = $ri['assignee_name'];
                }
                $out[] = $m;
            }
            if (count($out) > 300) $out = array_slice($out, -300);
            /* полный список — клиент заменяет историю целиком (статусы обновляются) */
            respond(200, ['messages' => array_values($out), 'now' => $store['next'], 'full' => true]);
        }
        if (str_starts_with($to, 'req:')) {
            /* диалог сотрудника по конкретному обращению */
            if (!cloud_is_support_user($cu, $companiesFile)) respond(403, ['error' => 'Нет доступа']);
            $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
            $req = support_req_by_id($reqsFile, substr($to, 4));
            if (!$req) respond(404, ['error' => 'Обращение не найдено']);
            if (($req['assignee'] ?? '') !== $cu['id']) {
                respond(403, ['error' => 'Обращение ведёт другой сотрудник']);
            }
            foreach ($store['list'] as $m) {
                if (($m['to'] ?? '') === 'support' && ($m['req'] ?? '') === $req['id']) $out[] = $m;
            }
            respond(200, [
                'messages' => array_values($out),
                'now' => $store['next'],
                'full' => true,
                'request' => [
                    'id' => $req['id'],
                    'num' => $req['num'],
                    'status' => $req['status'],
                    'from_name' => $req['from_name'],
                    'company_name' => $req['company_name'],
                    'assignee' => $req['assignee'],
                ],
            ]);
        }
        if ($to !== '') {
            /* личная переписка с контактом */
            require_dm_peer($cu, $to, $cloudFile);
            foreach ($store['list'] as $m) {
                $mt = $m['to'] ?? '';
                if ($m['seq'] > $after && $mt !== '' &&
                    (($m['from'] === $cu['id'] && $mt === $to) || ($m['from'] === $to && $mt === $cu['id']))) {
                    $out[] = $m;
                }
            }
        } else {
            require_company_access($cu, $cid, $companiesFile);
            foreach ($store['list'] as $m) {
                if ($m['company_id'] === $cid && $m['seq'] > $after && empty($m['to'])) $out[] = $m;
            }
        }
        if (count($out) > 200) $out = array_slice($out, -200);
        respond(200, ['messages' => array_values($out), 'now' => $store['next']]);

    case 'cloud_send':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();

        /* JSON или multipart (для файла) */
        $isMultipart = str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data');
        if ($isMultipart) {
            $cid = (string)($_POST['company_id'] ?? '');
            $text = trim((string)($_POST['text'] ?? ''));
            $to = trim((string)($_POST['to'] ?? ''));
        } else {
            $in = body_json();
            $cid = (string)($in['company_id'] ?? '');
            $text = trim((string)($in['text'] ?? ''));
            $to = trim((string)($in['to'] ?? ''));
        }
        $toSupport = ($to === 'support');
        $toReq = str_starts_with($to, 'req:');
        $req = null;
        if ($toSupport) {
            /* обращение в техподдержку — доступно всем, кроме самой техподдержки */
            if (cloud_is_support_user($cu, $companiesFile)) {
                respond(400, ['error' => 'Сотрудник техподдержки не может писать в «Обращения»']);
            }
        } elseif ($toReq) {
            /* ответ сотрудника по обращению — только назначенному */
            if (!cloud_is_support_user($cu, $companiesFile)) respond(403, ['error' => 'Нет доступа']);
            $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
            $req = support_req_by_id($reqsFile, substr($to, 4));
            if (!$req) respond(404, ['error' => 'Обращение не найдено']);
            if (($req['assignee'] ?? '') !== $cu['id']) {
                respond(403, ['error' => 'Обращение ведёт другой сотрудник']);
            }
        } elseif ($to !== '') {
            require_dm_peer($cu, $to, $cloudFile);
        } else {
            require_company_access($cu, $cid, $companiesFile);
        }
        if (mb_strlen($text) > 4000) respond(400, ['error' => 'Сообщение слишком длинное']);

        $fileMeta = null;
        if ($isMultipart && isset($_FILES['file']) && $_FILES['file']['error'] !== UPLOAD_ERR_NO_FILE) {
            $f = $_FILES['file'];
            if ($f['error'] !== UPLOAD_ERR_OK) respond(400, ['error' => 'Ошибка загрузки файла']);
            if ($f['size'] > MAX_UPLOAD) respond(400, ['error' => 'Файл больше 64 МБ']);
            $origName = basename((string)$f['name']);
            $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
            if (in_array($ext, BLOCKED_EXT, true)) {
                respond(400, ['error' => 'Тип файла не разрешён']);
            }
            $stored = bin2hex(random_bytes(16)) . ($ext !== '' ? '.' . $ext : '');
            if (!move_uploaded_file($f['tmp_name'], $UPLOAD_DIR . '/' . $stored)) {
                respond(500, ['error' => 'Не удалось сохранить файл']);
            }
            $fid = bin2hex(random_bytes(8));
            /* mime от клиента — только для безопасного inline-показа медиа */
            $mime = (string)($f['type'] ?? '');
            if (!preg_match('#^(audio|video|image)/[a-z0-9.+-]+$#i', $mime)) $mime = '';
            $fileMeta = [
                'id' => $fid,
                'company_id' => $cid,
                'to' => $to !== '' ? $to : null,
                'from' => $cu['id'],
                'name' => $origName,
                'size' => (int)$f['size'],
                'mime' => $mime,
                'stored' => $stored,
                'ts' => time(),
            ];
            $files = read_json($CLOUD_FILES_FILE, ['files' => []]);
            $files['files'][] = $fileMeta;
            write_json($CLOUD_FILES_FILE, $files);
        }

        if ($text === '' && !$fileMeta) respond(400, ['error' => 'Пустое сообщение']);

        /* ответ сотрудника по обращению — в тот же тикет */
        if ($toReq) {
            $msg = support_log_request(
                $cu, (string)$req['company_id'], 'msg', $text, false, $companiesFile, $fileMeta,
                (string)$req['id'], ['id' => $cu['id'], 'name' => $cu['name'] ?? $cu['login']]
            );
            if ($msg === false) respond(500, ['error' => 'Не удалось отправить']);
            respond(200, ['ok' => true, 'message' => $msg]);
        }

        /* обращение в техподдержку: открытый тикет заявителя или новый,
           автоназначение онлайн-сотруднику по round-robin */
        if ($toSupport) {
            $req = support_ensure_request($cu, $cid, $companiesFile, $cloudFile, support_pick_uid(support_online_uids()));
            if (!$req) respond(500, ['error' => 'Не удалось создать обращение']);
            $missed = empty($req['assignee']);
            $assignee = $missed ? null : ['id' => $req['assignee'], 'name' => $req['assignee_name']];
            $msg = support_log_request(
                $cu, $cid, 'msg', $text, $missed, $companiesFile, $fileMeta,
                (string)$req['id'], $assignee
            );
            if ($msg === false) respond(500, ['error' => 'Не удалось отправить']);
            respond(200, ['ok' => true, 'message' => $msg]);
        }

        $msg = update_json($CLOUD_MSGS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($cid, $cu, $text, $fileMeta, $to) {
            $seq = $s['next']++;
            $m = [
                'seq' => $seq,
                'company_id' => $cid,
                'from' => $cu['id'],
                'from_name' => $cu['name'] ?? $cu['login'],
                'text' => $text,
                'ts' => time(),
            ];
            if ($to !== '') $m['to'] = $to;
            if ($fileMeta) {
                $m['file'] = ['id' => $fileMeta['id'], 'name' => $fileMeta['name'], 'size' => $fileMeta['size'], 'mime' => $fileMeta['mime'] ?? ''];
            }
            $s['list'][] = $m;
            if (count($s['list']) > 3000) $s['list'] = array_slice($s['list'], -3000);
            return $m;
        });
        if ($msg === false) respond(500, ['error' => 'Не удалось отправить']);
        respond(200, ['ok' => true, 'message' => $msg]);

    case 'cloud_file':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $fid = (string)($_GET['id'] ?? '');
        $files = read_json($CLOUD_FILES_FILE, ['files' => []]);
        $meta = null;
        foreach ($files['files'] as $f) {
            if ($f['id'] === $fid) { $meta = $f; break; }
        }
        if (!$meta || !is_file($UPLOAD_DIR . '/' . $meta['stored'])) {
            respond(404, ['error' => 'Файл не найден']);
        }
        $mt = (string)($meta['to'] ?? '');
        if (str_starts_with($mt, 'req:')) {
            /* файл из обращения — заявителю или назначенному сотруднику */
            $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
            $r = support_req_by_id($reqsFile, substr($mt, 4));
            $ok = $cu['id'] === $meta['from']
                || ($r && ($r['from'] === $cu['id'] || ($r['assignee'] ?? '') === $cu['id']));
            if (!$ok) respond(403, ['error' => 'Нет доступа к файлу']);
        } elseif ($mt === 'support') {
            if ($cu['id'] !== $meta['from'] && !cloud_is_support_user($cu, $companiesFile)) {
                respond(403, ['error' => 'Нет доступа к файлу']);
            }
        } elseif ($mt !== '') {
            if ($cu['id'] !== $meta['from'] && $cu['id'] !== $meta['to']) {
                respond(403, ['error' => 'Нет доступа к файлу']);
            }
        } else {
            require_company_access($cu, $meta['company_id'], $companiesFile);
        }
        $mime = (string)($meta['mime'] ?? '');
        $inline = $mime !== '' && preg_match('#^(audio|video|image)/#', $mime);
        header('Content-Type: ' . ($inline ? $mime : 'application/octet-stream'));
        header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . '; filename="' . rawurlencode($meta['name']) . '"');
        header('Content-Length: ' . filesize($UPLOAD_DIR . '/' . $meta['stored']));
        header('X-Content-Type-Options: nosniff');
        header('Accept-Ranges: none');
        readfile($UPLOAD_DIR . '/' . $meta['stored']);
        exit;

    /* ---------------- файловое хранилище: Файлы и Документы ---------------- */

    /* список элементов раздела (плоско; дерево строит клиент) */
    case 'cloud_fs':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $cid = (string)($_GET['company_id'] ?? '');
        $section = (string)($_GET['section'] ?? '');
        $pid = (string)($_GET['project_id'] ?? '');
        if ($cid === '') respond(400, ['error' => 'Не указана компания']);
        if (!in_array($section, FS_SECTIONS, true)) respond(400, ['error' => 'Неизвестный раздел']);
        require_fs_access($cu, $companiesFile, $cid, $section, $pid);
        $stage = (string)($_GET['stage'] ?? '');
        $fs = read_json($CLOUD_FS_FILE, ['items' => []]);
        $out = [];
        foreach ($fs['items'] as $it) {
            if (($it['company_id'] ?? '') === $cid && ($it['section'] ?? '') === $section
                && (string)($it['project_id'] ?? '') === $pid) {
                if ($section === 'documentation' && $stage !== '') {
                    $st = (string)($it['stage'] ?? '') === '' ? 'p' : (string)$it['stage'];
                    if ($st !== $stage) continue;
                }
                $out[] = fs_public($it);
            }
        }
        respond(200, ['items' => $out, 'doc_statuses' => DOC_STATUSES]);

    /* создание папки */
    case 'cloud_fs_mkdir':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $cid = (string)($in['company_id'] ?? '');
        $section = (string)($in['section'] ?? '');
        $parent = (string)($in['parent'] ?? '');
        $pid = (string)($in['project_id'] ?? '');
        $name = trim((string)($in['name'] ?? ''));
        $stage = in_array(($in['stage'] ?? ''), ['p', 'exp', 'rd'], true) ? (string)$in['stage'] : 'p';
        if ($cid === '') respond(400, ['error' => 'Не указана компания']);
        if (!in_array($section, FS_SECTIONS, true)) respond(400, ['error' => 'Неизвестный раздел']);
        if ($name === '' || mb_strlen($name) > 120) respond(400, ['error' => 'Некорректное имя папки']);
        if (str_contains($name, '/') || str_contains($name, '\\')) respond(400, ['error' => 'Недопустимые символы в имени']);
        require_fs_access($cu, $companiesFile, $cid, $section, $pid);
        $item = update_json($CLOUD_FS_FILE, ['items' => []], function (&$s) use ($cid, $section, $parent, $pid, $name, $stage, $cu) {
            if ($parent !== '') {
                $p = fs_find($s, $parent);
                if (!$p || $p['kind'] !== 'folder' || $p['company_id'] !== $cid || $p['section'] !== $section
                    || (string)($p['project_id'] ?? '') !== $pid) {
                    return ['__err' => 'Папка не найдена'];
                }
                $stage = (string)($p['stage'] ?? $stage);
            }
            $it = [
                'id' => bin2hex(random_bytes(8)),
                'company_id' => $cid,
                'section' => $section,
                'project_id' => $pid,
                'kind' => 'folder',
                'parent' => $parent,
                'name' => $name,
                'by' => $cu['name'] ?? $cu['login'],
                'ts' => time(),
            ];
            if ($section === 'documentation') $it['stage'] = $stage;
            $s['items'][] = $it;
            return $it;
        });
        if (isset($item['__err'])) respond(404, ['error' => $item['__err']]);
        if (!is_array($item)) respond(500, ['error' => 'Не удалось создать папку']);
        respond(200, ['ok' => true, 'item' => fs_public($item)]);

    /* загрузка файла / документа */
    case 'cloud_fs_upload':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $cid = (string)($_POST['company_id'] ?? '');
        $section = (string)($_POST['section'] ?? '');
        $parent = (string)($_POST['parent'] ?? '');
        $pid = (string)($_POST['project_id'] ?? '');
        if ($cid === '') respond(400, ['error' => 'Не указана компания']);
        if (!in_array($section, FS_SECTIONS, true)) respond(400, ['error' => 'Неизвестный раздел']);
        require_fs_access($cu, $companiesFile, $cid, $section, $pid);
        if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            respond(400, ['error' => 'Файл не загружен']);
        }
        $f = $_FILES['file'];
        if ($f['size'] > MAX_UPLOAD) respond(400, ['error' => 'Файл больше 64 МБ']);
        $origName = basename((string)$f['name']);
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        if (in_array($ext, BLOCKED_EXT, true)) respond(400, ['error' => 'Тип файла не разрешён']);
        $name = trim((string)($_POST['name'] ?? ''));
        if ($name === '') $name = $origName;
        if (mb_strlen($name) > 200) respond(400, ['error' => 'Слишком длинное наименование']);
        /* метаданные документа */
        $docType = trim(mb_substr((string)($_POST['doc_type'] ?? ''), 0, 120));
        $status = trim(mb_substr((string)($_POST['status'] ?? ''), 0, 40));
        $docDate = trim((string)($_POST['doc_date'] ?? ''));
        if ($docDate !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $docDate)) $docDate = '';
        $vpr = !empty($_POST['vpr']) && $_POST['vpr'] !== '0' && $_POST['vpr'] !== 'false';
        $izm = trim(mb_substr((string)($_POST['izm'] ?? ''), 0, 20));
        $stage = in_array(($_POST['stage'] ?? ''), ['p', 'exp', 'rd'], true) ? (string)$_POST['stage'] : 'p';
        $stored = bin2hex(random_bytes(16)) . ($ext !== '' ? '.' . $ext : '');
        if (!move_uploaded_file($f['tmp_name'], $UPLOAD_DIR . '/' . $stored)) {
            respond(500, ['error' => 'Не удалось сохранить файл']);
        }
        $mime = (string)($f['type'] ?? '');
        if (!preg_match('#^(audio|video|image)/[a-z0-9.+-]+$|^application/pdf$#i', $mime)) $mime = '';
        $item = update_json($CLOUD_FS_FILE, ['items' => []], function (&$s) use ($cid, $section, $parent, $pid, $name, $docType, $status, $docDate, $vpr, $izm, $stage, $stored, $origName, $f, $mime, $cu) {
            if ($parent !== '') {
                $p = fs_find($s, $parent);
                if (!$p || $p['kind'] !== 'folder' || $p['company_id'] !== $cid || $p['section'] !== $section
                    || (string)($p['project_id'] ?? '') !== $pid) {
                    return ['__err' => 'Папка не найдена'];
                }
                $stage = (string)($p['stage'] ?? $stage);
            }
            $it = [
                'id' => bin2hex(random_bytes(8)),
                'company_id' => $cid,
                'section' => $section,
                'project_id' => $pid,
                'kind' => 'file',
                'parent' => $parent,
                'name' => $name,
                'file_name' => $origName,
                'size' => (int)$f['size'],
                'mime' => $mime,
                'stored' => $stored,
                'doc_type' => $docType,
                'status' => $status,
                'doc_date' => $docDate,
                'vpr' => $vpr,
                'izm' => $izm,
                'by' => $cu['name'] ?? $cu['login'],
                'ts' => time(),
            ];
            if ($section === 'documentation') $it['stage'] = $stage;
            $s['items'][] = $it;
            return $it;
        });
        if (isset($item['__err'])) { @unlink($UPLOAD_DIR . '/' . $stored); respond(404, ['error' => $item['__err']]); }
        if (!is_array($item)) { @unlink($UPLOAD_DIR . '/' . $stored); respond(500, ['error' => 'Не удалось сохранить']); }
        respond(200, ['ok' => true, 'item' => fs_public($item)]);

    /* переименование / правка метаданных документа */
    case 'cloud_fs_update':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $fs = read_json($CLOUD_FS_FILE, ['items' => []]);
        $cur = fs_find($fs, $id);
        if (!$cur) respond(404, ['error' => 'Элемент не найден']);
        require_fs_access($cu, $companiesFile, $cur['company_id'], $cur['section'], (string)($cur['project_id'] ?? ''));
        $item = update_json($CLOUD_FS_FILE, ['items' => []], function (&$s) use ($id, $in) {
            foreach ($s['items'] as &$it) {
                if ($it['id'] !== $id) continue;
                if (isset($in['name'])) {
                    $n = trim((string)$in['name']);
                    if ($n === '' || mb_strlen($n) > 200) return ['__err' => 'Некорректное имя'];
                    $it['name'] = $n;
                }
                if ($it['kind'] === 'file') {
                    if (isset($in['doc_type'])) $it['doc_type'] = trim(mb_substr((string)$in['doc_type'], 0, 120));
                    if (isset($in['status'])) $it['status'] = trim(mb_substr((string)$in['status'], 0, 40));
                    if (isset($in['doc_date'])) {
                        $d = trim((string)$in['doc_date']);
                        $it['doc_date'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) ? $d : '';
                    }
                    if (isset($in['vpr'])) $it['vpr'] = !empty($in['vpr']);
                    if (isset($in['izm'])) $it['izm'] = trim(mb_substr((string)$in['izm'], 0, 20));
                }
                return $it;
            }
            return null;
        });
        if (isset($item['__err'])) respond(400, ['error' => $item['__err']]);
        if (!is_array($item)) respond(404, ['error' => 'Элемент не найден']);
        respond(200, ['ok' => true, 'item' => fs_public($item)]);

    /* удаление элемента (папка — рекурсивно со всем содержимым) */
    case 'cloud_fs_delete':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $fs = read_json($CLOUD_FS_FILE, ['items' => []]);
        $cur = fs_find($fs, $id);
        if (!$cur) respond(404, ['error' => 'Элемент не найден']);
        require_fs_access($cu, $companiesFile, $cur['company_id'], $cur['section'], (string)($cur['project_id'] ?? ''));
        $removed = update_json($CLOUD_FS_FILE, ['items' => []], function (&$s) use ($id) {
            $drop = [$id => true];
            $grown = true;
            while ($grown) {
                $grown = false;
                foreach ($s['items'] as $it) {
                    if (isset($drop[$it['parent'] ?? '']) && !isset($drop[$it['id']])) {
                        $drop[$it['id']] = true;
                        $grown = true;
                    }
                }
            }
            $files = [];
            $s['items'] = array_values(array_filter($s['items'], function ($it) use ($drop, &$files) {
                if (isset($drop[$it['id']])) {
                    if (!empty($it['stored'])) $files[] = $it['stored'];
                    return false;
                }
                return true;
            }));
            return $files;
        });
        foreach ($removed ?? [] as $stored) @unlink($UPLOAD_DIR . '/' . $stored);
        respond(200, ['ok' => true]);

    /* скачивание файла/документа */
    case 'cloud_fs_file':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $id = (string)($_GET['id'] ?? '');
        $fs = read_json($CLOUD_FS_FILE, ['items' => []]);
        $it = fs_find($fs, $id);
        if (!$it || $it['kind'] !== 'file' || empty($it['stored']) || !is_file($UPLOAD_DIR . '/' . $it['stored'])) {
            respond(404, ['error' => 'Файл не найден']);
        }
        require_company_access($cu, $it['company_id'], $companiesFile);
        $mime = (string)($it['mime'] ?? '');
        $inline = $mime !== '' && preg_match('#^(audio|video|image)/|^application/pdf$#', $mime);
        header('Content-Type: ' . ($inline ? $mime : 'application/octet-stream'));
        header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . '; filename="' . rawurlencode((string)($it['file_name'] ?? $it['name'])) . '"');
        header('Content-Length: ' . filesize($UPLOAD_DIR . '/' . $it['stored']));
        header('X-Content-Type-Options: nosniff');
        readfile($UPLOAD_DIR . '/' . $it['stored']);
        exit;

    /* ---------------- данные объекта: ВОР, ВОМ, журналы, склад ---------------- */

    /* список записей раздела объекта */
    case 'cloud_obj_list':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $cid = (string)($_GET['company_id'] ?? '');
        $pid = (string)($_GET['project_id'] ?? '');
        $kind = (string)($_GET['kind'] ?? '');
        if ($cid === '') respond(400, ['error' => 'Не указана компания']);
        if (!in_array($kind, OBJ_KINDS, true)) respond(400, ['error' => 'Неизвестный раздел']);
        require_project_area($cu, $cid, $pid, OBJ_KIND_AREA[$kind], $companiesFile);
        $store = read_json($CLOUD_OBJ_FILE, ['list' => []]);
        $out = [];
        foreach ($store['list'] as $r) {
            if (($r['company_id'] ?? '') === $cid && (string)($r['project_id'] ?? '') === $pid
                && ($r['kind'] ?? '') === $kind) {
                $out[] = obj_public($r);
            }
        }
        usort($out, fn($a, $b) => $b['ts'] <=> $a['ts']);
        respond(200, ['items' => $out]);

    /* создание/редактирование записи (JSON или multipart с файлами для склада) */
    case 'cloud_obj_save':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = !empty($_POST) ? $_POST : body_json();
        $cid = (string)($in['company_id'] ?? '');
        $pid = (string)($in['project_id'] ?? '');
        $kind = (string)($in['kind'] ?? '');
        $id = (string)($in['id'] ?? '');
        if ($cid === '') respond(400, ['error' => 'Не указана компания']);
        if (!in_array($kind, OBJ_KINDS, true)) respond(400, ['error' => 'Неизвестный раздел']);
        require_project_area($cu, $cid, $pid, OBJ_KIND_AREA[$kind], $companiesFile);
        $fields = [
            'name' => mb_substr(trim((string)($in['name'] ?? '')), 0, 300),
            'unit' => mb_substr(trim((string)($in['unit'] ?? '')), 0, 20),
            'qty' => mb_substr(trim((string)($in['qty'] ?? '')), 0, 40),
            'note' => mb_substr(trim((string)($in['note'] ?? '')), 0, 500),
            'journal' => mb_substr(trim((string)($in['journal'] ?? '')), 0, 120),
            'text' => mb_substr(trim((string)($in['text'] ?? '')), 0, 20000),
            'supplier' => mb_substr(trim((string)($in['supplier'] ?? '')), 0, 200),
            'doc_section' => mb_substr(trim((string)($in['doc_section'] ?? '')), 0, 200),
        ];
        $date = trim((string)($in['date'] ?? ''));
        $fields['date'] = preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) ? $date : '';
        $state = (string)($in['state'] ?? '');
        $fields['state'] = in_array($state, OBJ_STATES, true) ? $state : '';
        if ($fields['name'] === '' && $fields['text'] === '') {
            respond(400, ['error' => 'Заполните наименование']);
        }
        /* приложенные файлы (сертификаты/паспорта склада) */
        $newFiles = [];
        if (isset($_FILES['files'])) {
            $fl = $_FILES['files'];
            $names = is_array($fl['name']) ? $fl['name'] : [$fl['name']];
            for ($i = 0; $i < count($names); $i++) {
                $errCode = is_array($fl['error']) ? $fl['error'][$i] : $fl['error'];
                if ($errCode === UPLOAD_ERR_NO_FILE) continue;
                if ($errCode !== UPLOAD_ERR_OK) respond(400, ['error' => 'Ошибка загрузки файла']);
                $size = is_array($fl['size']) ? $fl['size'][$i] : $fl['size'];
                if ($size > MAX_UPLOAD) respond(400, ['error' => 'Файл больше 64 МБ']);
                $origName = basename((string)($names[$i]));
                $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
                if (in_array($ext, BLOCKED_EXT, true)) respond(400, ['error' => 'Тип файла не разрешён']);
                $tmp = is_array($fl['tmp_name']) ? $fl['tmp_name'][$i] : $fl['tmp_name'];
                $stored = bin2hex(random_bytes(16)) . ($ext !== '' ? '.' . $ext : '');
                if (!move_uploaded_file($tmp, $UPLOAD_DIR . '/' . $stored)) {
                    respond(500, ['error' => 'Не удалось сохранить файл']);
                }
                $newFiles[] = [
                    'id' => bin2hex(random_bytes(8)),
                    'name' => $origName,
                    'size' => (int)$size,
                    'stored' => $stored,
                ];
            }
        }
        $item = update_json($CLOUD_OBJ_FILE, ['list' => []], function (&$s) use ($id, $cid, $pid, $kind, $fields, $newFiles, $cu) {
            if ($id !== '') {
                foreach ($s['list'] as &$r) {
                    if (($r['id'] ?? '') !== $id) continue;
                    if (($r['company_id'] ?? '') !== $cid || (string)($r['project_id'] ?? '') !== $pid
                        || ($r['kind'] ?? '') !== $kind) {
                        return ['__err' => 'Запись не найдена'];
                    }
                    foreach ($fields as $k => $v) $r[$k] = $v;
                    foreach ($newFiles as $nf) $r['files'][] = $nf;
                    $r['updated'] = time();
                    return $r;
                }
                return ['__err' => 'Запись не найдена'];
            }
            $r = array_merge($fields, [
                'id' => bin2hex(random_bytes(8)),
                'company_id' => $cid,
                'project_id' => $pid,
                'kind' => $kind,
                'files' => $newFiles,
                'by' => $cu['name'] ?? $cu['login'],
                'ts' => time(),
            ]);
            $s['list'][] = $r;
            return $r;
        });
        if (isset($item['__err'])) respond(404, ['error' => $item['__err']]);
        if (!is_array($item)) respond(500, ['error' => 'Не удалось сохранить']);
        respond(200, ['ok' => true, 'item' => obj_public($item)]);

    /* удаление записи (с приложенными файлами) */
    case 'cloud_obj_delete':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $store = read_json($CLOUD_OBJ_FILE, ['list' => []]);
        $cur = obj_find($store, $id);
        if (!$cur) respond(404, ['error' => 'Запись не найдена']);
        require_project_area(
            $cu, $cur['company_id'], (string)$cur['project_id'],
            OBJ_KIND_AREA[$cur['kind'] ?? ''] ?? 'vor', $companiesFile
        );
        $removed = update_json($CLOUD_OBJ_FILE, ['list' => []], function (&$s) use ($id) {
            $files = [];
            $s['list'] = array_values(array_filter($s['list'], function ($r) use ($id, &$files) {
                if (($r['id'] ?? '') === $id) {
                    foreach ($r['files'] ?? [] as $f) {
                        if (!empty($f['stored'])) $files[] = $f['stored'];
                    }
                    return false;
                }
                return true;
            }));
            return $files;
        });
        foreach ($removed ?? [] as $stored) @unlink($UPLOAD_DIR . '/' . $stored);
        respond(200, ['ok' => true]);

    /* скачивание приложенного файла записи (сертификат/паспорт) */
    case 'cloud_obj_file':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $id = (string)($_GET['id'] ?? '');
        $fid = (string)($_GET['fid'] ?? '');
        $store = read_json($CLOUD_OBJ_FILE, ['list' => []]);
        $r = obj_find($store, $id);
        if (!$r) respond(404, ['error' => 'Запись не найдена']);
        require_project_area(
            $cu, $r['company_id'], (string)$r['project_id'],
            OBJ_KIND_AREA[$r['kind'] ?? ''] ?? 'vor', $companiesFile
        );
        $meta = null;
        foreach ($r['files'] ?? [] as $f) {
            if (($f['id'] ?? '') === $fid) { $meta = $f; break; }
        }
        if (!$meta || empty($meta['stored']) || !is_file($UPLOAD_DIR . '/' . $meta['stored'])) {
            respond(404, ['error' => 'Файл не найден']);
        }
        $ext = strtolower(pathinfo((string)($meta['name'] ?? ''), PATHINFO_EXTENSION));
        $mime = $ext === 'pdf' ? 'application/pdf' : (in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true) ? 'image/' . ($ext === 'jpg' ? 'jpeg' : $ext) : '');
        header('Content-Type: ' . ($mime !== '' ? $mime : 'application/octet-stream'));
        header('Content-Disposition: ' . ($mime !== '' ? 'inline' : 'attachment') . '; filename="' . rawurlencode((string)$meta['name']) . '"');
        header('Content-Length: ' . filesize($UPLOAD_DIR . '/' . $meta['stored']));
        header('X-Content-Type-Options: nosniff');
        readfile($UPLOAD_DIR . '/' . $meta['stored']);
        exit;

    /* ---------------- сигналинг звонков ---------------- */

    case 'cloud_signal':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $cid = (string)($in['company_id'] ?? '');
        $kind = (string)($in['kind'] ?? '');
        $to = isset($in['to']) ? (string)$in['to'] : null;
        $payload = $in['payload'] ?? null;
        require_company_access($cu, $cid, $companiesFile);
        if (!in_array($kind, SIGNAL_KINDS, true)) respond(400, ['error' => 'Неизвестный сигнал']);
        if (json_encode($payload) === false || strlen(json_encode($payload)) > 65536) {
            respond(400, ['error' => 'Слишком большой payload']);
        }
        $callId = (string)($payload['call_id'] ?? '');

        /* звонок сотрудника по обращению — заявителю тикета */
        if (is_string($to) && str_starts_with($to, 'req:')) {
            if (!cloud_is_support_user($cu, $companiesFile)) respond(403, ['error' => 'Нет доступа']);
            if ($kind !== 'call-start') respond(400, ['error' => 'Недопустимый сигнал для обращения']);
            $reqsFile = read_json($CLOUD_REQS_FILE, ['next' => 1, 'list' => []]);
            $rq = support_req_by_id($reqsFile, substr($to, 4));
            if (!$rq) respond(404, ['error' => 'Обращение не найдено']);
            if (($rq['assignee'] ?? '') !== $cu['id']) {
                respond(403, ['error' => 'Обращение ведёт другой сотрудник']);
            }
            $to = $rq['from'];
        }

        /* звонок в техподдержку → исполнитель обращения, либо свободный по round-robin */
        if ($to === 'support') {
            if ($kind !== 'call-start') respond(400, ['error' => 'Недопустимый сигнал для техподдержки']);
            $req = support_ensure_request($cu, $cid, $companiesFile, $cloudFile);
            if (!$req) respond(500, ['error' => 'Не удалось создать обращение']);
            $free = support_online_uids(true);
            $target = (!empty($req['assignee']) && in_array($req['assignee'], $free, true))
                ? $req['assignee']
                : support_pick_uid($free);
            $tname = null;
            if ($target) {
                foreach ($cloudFile['users'] as $u) {
                    if ($u['id'] === $target) { $tname = $u['name'] ?? $u['login']; break; }
                }
            }
            /* обращение без исполнителя → назначаем того, кому ушёл звонок */
            if ($target && empty($req['assignee'])) {
                $req = support_ensure_request($cu, $cid, $companiesFile, $cloudFile, $target);
            }
            support_log_request(
                $cu, $cid, 'call',
                ($payload['mode'] ?? '') === 'video' ? 'Видеозвонок в техподдержку' : 'Аудиозвонок в техподдержку',
                $target === null, $companiesFile, null,
                (string)$req['id'], $target ? ['id' => $target, 'name' => $tname] : null
            );
            if ($target) {
                support_busy_set($target, $callId, true);
                $to = $target;
                /* запоминаем пару «заявитель ↔ сотрудник» — для ретрансляции завершения */
                update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($callId, $cu, $target) {
                    if (!isset($p['calls']) || !is_array($p['calls'])) $p['calls'] = [];
                    foreach ($p['calls'] as $k => $c) {
                        if (time() - ($c['ts'] ?? 0) > 7200) unset($p['calls'][$k]);
                    }
                    $p['calls'][$callId] = ['req' => $cu['id'], 'sup' => $target, 'ts' => time()];
                    return $p;
                });
            } else {
                /* никого нет в сети — звонок не транслируем, фиксируем пропущенным в «Обращениях» */
                respond(200, ['ok' => true, 'missed' => true]);
            }
        }
        /* занятость сотрудников: вход в звонок / выход */
        if (in_array($kind, ['call-start', 'call-join'], true)) support_busy_set($cu['id'], $callId, true);
        if (in_array($kind, ['call-end', 'call-leave'], true)) {
            support_busy_clear_call($callId);
            support_busy_set($cu['id'], '', false);
        }

        /* call-end/call-leave в звонке с ТП — широковещательные: дублируем второй стороне */
        $extraTo = null;
        if ($callId !== '' && in_array($kind, ['call-end', 'call-leave'], true) && $to === null) {
            $pr = read_json($CLOUD_PRESENCE_FILE, ['calls' => []]);
            $sc = $pr['calls'][$callId] ?? null;
            if ($sc) {
                $other = $cu['id'] === ($sc['req'] ?? '') ? ($sc['sup'] ?? '') : ($sc['req'] ?? '');
                if ($other) $extraTo = $other;
                update_json($CLOUD_PRESENCE_FILE, ['list' => [], 'rr' => 0], function (&$p) use ($callId) {
                    unset($p['calls'][$callId]);
                    return $p;
                });
            }
        }

        $now = time();
        $sig = update_json($CLOUD_SIGNALS_FILE, ['next' => 1, 'list' => []], function (&$s) use ($now, $cid, $cu, $kind, $to, $payload, $extraTo) {
            $sig = [
                'seq' => $s['next']++,
                'company_id' => $cid,
                'from' => $cu['id'],
                'from_name' => $cu['name'] ?? $cu['login'],
                'to' => $to,
                'kind' => $kind,
                'payload' => $payload,
                'ts' => $now,
            ];
            $s['list'][] = $sig;
            if ($extraTo) {
                $dup = $sig;
                $dup['seq'] = $s['next']++;
                $dup['to'] = $extraTo;
                $s['list'][] = $dup;
            }
            $s['list'] = array_values(array_filter($s['list'], fn($x) => $x['ts'] > $now - SIGNAL_TTL));
            return $sig;
        });
        if ($sig === false) respond(500, ['error' => 'Не удалось отправить сигнал']);
        respond(200, ['ok' => true, 'seq' => $sig['seq']]);

    case 'cloud_signals':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $after = (int)($_GET['after'] ?? 0);
        presence_touch();
        $myCompanies = $cu['companies'] ?? [];
        $now = time();
        $store = read_json($CLOUD_SIGNALS_FILE, ['next' => 1, 'list' => []]);
        $out = [];
        foreach ($store['list'] as $sg) {
            if ($sg['ts'] <= $now - SIGNAL_TTL) continue;
            if ($sg['seq'] <= $after) continue;
            if ($sg['to'] !== null && $sg['to'] !== $cu['id']) continue;
            /* сигналы, адресованные лично мне — вне зависимости от членства в компании */
            if (!in_array($sg['company_id'], $myCompanies, true) && $sg['to'] !== $cu['id']) continue;
            $out[] = $sg;
        }
        respond(200, ['signals' => $out, 'now' => $store['next']]);

    /* ---------------- исполнительные схемы ---------------- */

    case 'cloud_schemes':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $cid = (string)($_GET['company_id'] ?? '');
        $pid = (string)($_GET['project_id'] ?? '');
        require_scheme_obj_access($cu, $cid, $pid, $companiesFile);
        $schemesFile = read_json($CLOUD_SCHEMES_FILE, ['schemes' => []]);
        $out = [];
        foreach ($schemesFile['schemes'] ?? [] as $s) {
            if (($s['company_id'] ?? '') !== $cid) continue;
            $out[] = [
                'id' => $s['id'],
                'name' => $s['name'] ?? 'Схема',
                'fileName' => $s['fileName'] ?? null,
                'project_id' => $s['project_id'] ?? null,
                'updated' => $s['updated'] ?? 0,
                'size' => strlen((string)($s['dxf'] ?? '')),
            ];
        }
        usort($out, fn($a, $b) => $b['updated'] <=> $a['updated']);
        respond(200, ['schemes' => $out]);

    case 'cloud_scheme_get':
        if ($method !== 'GET') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $id = (string)($_GET['id'] ?? '');
        $schemesFile = read_json($CLOUD_SCHEMES_FILE, ['schemes' => []]);
        $cid = scheme_company_id($schemesFile, $id);
        if (!$cid) respond(404, ['error' => 'Схема не найдена']);
        $spid = '';
        foreach ($schemesFile['schemes'] as $s) {
            if ($s['id'] === $id) { $spid = (string)($s['project_id'] ?? ''); break; }
        }
        require_scheme_obj_access($cu, $cid, $spid, $companiesFile);
        foreach ($schemesFile['schemes'] as $s) {
            if ($s['id'] === $id) {
                respond(200, ['scheme' => [
                    'name' => $s['name'] ?? 'Схема',
                    'fileName' => $s['fileName'] ?? null,
                    'project_id' => $s['project_id'] ?? null,
                    'dxf' => $s['dxf'] ?? '',
                    'stamps' => $s['stamps'] ?? [],
                    'volumes' => $s['volumes'] ?? [],
                    'materials' => $s['materials'] ?? [],
                ]]);
            }
        }
        respond(404, ['error' => 'Схема не найдена']);

    case 'cloud_scheme_save':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json(MAX_SCHEME_BODY);
        $cid = (string)($in['company_id'] ?? '');
        $projectId = mb_substr(trim((string)($in['project_id'] ?? '')), 0, 40);
        require_scheme_obj_access($cu, $cid, $projectId, $companiesFile);
        $id = (string)($in['id'] ?? '');
        $name = mb_substr(trim((string)($in['name'] ?? '')), 0, 200);
        if ($name === '') $name = 'Исполнительная схема';
        $fileName = isset($in['fileName']) ? mb_substr((string)$in['fileName'], 0, 255) : null;
        $dxf = (string)($in['dxf'] ?? '');
        if ($dxf === '') respond(400, ['error' => 'Пустые данные чертежа']);
        $stamps = is_array($in['stamps'] ?? null) ? $in['stamps'] : [];
        $volumes = is_array($in['volumes'] ?? null) ? $in['volumes'] : [];
        $materials = is_array($in['materials'] ?? null) ? $in['materials'] : [];
        /* привязка к объекту — компания должна быть участником */
        if ($projectId !== '') {
            $pj = read_json($CLOUD_PROJECTS_FILE, ['next' => 1, 'list' => []]);
            $p = project_by_id($pj, $projectId);
            $member = false;
            foreach ($p['companies'] ?? [] as $m) {
                if (($m['company_id'] ?? '') === $cid) { $member = true; break; }
            }
            if (!$member) respond(400, ['error' => 'Компания не является участником объекта']);
        }
        $now = time();
        $saved = update_json($CLOUD_SCHEMES_FILE, ['schemes' => []], function (&$f) use ($id, $cid, $name, $fileName, $dxf, $stamps, $volumes, $materials, $projectId, $now, $cu) {
            if (!isset($f['schemes']) || !is_array($f['schemes'])) $f['schemes'] = [];
            $idx = null;
            if ($id !== '') {
                foreach ($f['schemes'] as $i => $s) {
                    if (($s['id'] ?? '') === $id) { $idx = $i; break; }
                }
            }
            $rec = [
                'id' => ($idx !== null) ? $id : bin2hex(random_bytes(8)),
                'company_id' => $cid,
                'name' => $name,
                'fileName' => $fileName,
                'dxf' => $dxf,
                'stamps' => $stamps,
                'volumes' => $volumes,
                'materials' => $materials,
                'project_id' => $projectId !== '' ? $projectId : null,
                'updated' => $now,
                'by' => $cu['id'],
            ];
            if ($idx !== null) {
                $f['schemes'][$idx] = $rec;
            } else {
                $rec['created'] = $now;
                $f['schemes'][] = $rec;
            }
            return $rec['id'];
        });
        if ($saved === false) respond(500, ['error' => 'Не удалось сохранить']);
        respond(200, ['ok' => true, 'id' => $saved]);

    case 'cloud_scheme_delete':
        if ($method !== 'POST') respond(405, ['error' => 'Method not allowed']);
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        check_csrf();
        $in = body_json();
        $id = (string)($in['id'] ?? '');
        $schemesFile = read_json($CLOUD_SCHEMES_FILE, ['schemes' => []]);
        $cid = scheme_company_id($schemesFile, $id);
        if (!$cid) respond(404, ['error' => 'Схема не найдена']);
        $spid = '';
        foreach ($schemesFile['schemes'] as $s) {
            if ($s['id'] === $id) { $spid = (string)($s['project_id'] ?? ''); break; }
        }
        require_scheme_obj_access($cu, $cid, $spid, $companiesFile);
        $ok = update_json($CLOUD_SCHEMES_FILE, ['schemes' => []], function (&$f) use ($id) {
            $before = count($f['schemes'] ?? []);
            $f['schemes'] = array_values(array_filter($f['schemes'] ?? [], fn($s) => ($s['id'] ?? '') !== $id));
            return count($f['schemes']) < $before;
        });
        if ($ok === false) respond(500, ['error' => 'Не удалось удалить']);
        respond(200, ['ok' => true]);

    /* ---------------- геопортал: кадастровый участок ---------------- */

    /* Прокси к геопорталу НСПД: по кадастровому номеру — контур, площадь, ВРИ */
    case 'cloud_cadastre':
        $cu = current_cloud_user($cloudFile);
        if (!$cu) respond(401, ['error' => 'Не авторизован']);
        $num = trim((string)($_GET['num'] ?? ''));
        if (!preg_match('/^\d{1,3}:\d{1,3}:\d{1,10}:\d{1,7}$/', $num)) {
            respond(400, ['error' => 'Некорректный кадастровый номер — формат КК:КК:КККККК:Н']);
        }
        $url = 'https://nspd.gov.ru/api/geoportal/v1/search/geoportal?query=' . urlencode($num);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HTTP_VERSION => CURL_HTTP_VERSION_1_1,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_HTTPHEADER => [
                'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept: application/json',
                'Referer: https://nspd.gov.ru/',
            ],
        ]);
        $raw = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($raw === false) respond(502, ['error' => 'Геопортал НСПД недоступен']);
        if ($code === 404) respond(404, ['error' => 'Участок не найден — проверьте кадастровый номер']);
        $data = json_decode($raw, true);
        if (!is_array($data) || $code !== 200) {
            respond(502, ['error' => 'Некорректный ответ геопортала (HTTP ' . $code . ')']);
        }
        if (empty($data['features'])) respond(404, ['error' => 'Участок не найден']);
        respond(200, $data);

    default:
        respond(404, ['error' => 'Неизвестное действие']);
}
