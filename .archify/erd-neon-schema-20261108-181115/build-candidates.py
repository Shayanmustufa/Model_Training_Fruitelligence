"""Author complete-field ERDs from the committed Drizzle migration snapshot."""
import copy
import json
import re
import subprocess
from pathlib import Path

ROOT = Path.cwd()
OUT = Path('.archify/erd-neon-schema-20261108-181115')
REV = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
ORIGIN = subprocess.check_output(['git', 'remote', 'get-url', 'origin'], text=True).strip()
ORIGIN = re.sub(r'(https?://)[^/@]+@', r'\1', ORIGIN)

def committed(path):
    return subprocess.check_output(['git', 'show', f'{REV}:{path}'], text=True)

snapshot = json.loads(committed('frontend/drizzle/meta/0000_snapshot.json'))
tables = {value['name']: value for value in snapshot['tables'].values()}
sql_path = 'frontend/drizzle/0000_quiet_vargas.sql'
sql_lines = committed(sql_path).splitlines()
sources = {}
for name in tables:
    start = next(i for i, line in enumerate(sql_lines) if line == f'CREATE TABLE "{name}" (')
    end = next(i for i in range(start + 1, len(sql_lines)) if sql_lines[i] == ');')
    sources[name] = [{'path': sql_path, 'line': start + 1, 'end_line': end + 1}]
    fk_lines = [i + 1 for i, line in enumerate(sql_lines) if line.startswith(f'ALTER TABLE "{name}" ')]
    if fk_lines:
        sources[name].append({'path': sql_path, 'line': min(fk_lines), 'end_line': max(fk_lines)})
    if name in ['admin_accounts', 'app_settings', 'admin_audit_logs']:
        sources[name].append({'path': 'frontend/scripts/db-permissions.ts', 'line': 26, 'end_line': 32})
    if name == 'user':
        sources[name].append({'path': 'frontend/docs/database-foundation.md', 'line': 3, 'end_line': 15})
    if name == 'consents':
        sources[name].append({'path': 'frontend/src/lib/db/schema.ts', 'line': 74, 'end_line': 86})

purpose = {
    'user': 'Account identity', 'session': 'Authentication sessions',
    'account': 'Password hashes and provider credentials', 'two_factor': 'MFA factors and recovery codes',
    'verification': 'Verification and reset tokens', 'rate_limit': 'Persistent authentication throttling',
    'visitors': 'Account OR guest identity', 'health_profiles': 'Original questionnaire answers',
    'consents': 'Versioned storage grants', 'visitor_sessions': 'Site visits, separate from Auth sessions',
    'scans': 'Manual and explicit camera scan records', 'subscribers': 'Independent newsletter subscriptions',
    'admin_accounts': 'Enabled administrator membership', 'app_settings': 'Single access-policy row',
    'admin_audit_logs': 'Opaque action history',
}

def single_unique(table, columns):
    if len(columns) == 1 and table['columns'][columns[0]]['primaryKey']:
        return True
    return any(set(item['columns']) == set(columns) for item in table['uniqueConstraints'].values())

def entity(name, position):
    tag, row, col = position
    table = tables[name]
    attributes = []
    for column in table['columns'].values():
        field = column['name']
        roles = []
        if column['primaryKey']:
            roles.append('pk')
        references = []
        for fk in table['foreignKeys'].values():
            if field in fk['columnsFrom']:
                i = fk['columnsFrom'].index(field)
                references.append(f"{fk['tableTo']}.{fk['columnsTo'][i]}")
        if references:
            roles.append('fk')
        if any(field in item['columns'] for item in table['uniqueConstraints'].values()):
            roles.append('uk')
        if any(index['isUnique'] and any(part['expression'] == field for part in index['columns']) for index in table['indexes'].values()):
            roles.append('uk')
        item = {'name': field, 'type': column['type']}
        if roles:
            item['key'] = list(dict.fromkeys(roles)) if len(set(roles)) > 1 else roles[0]
        if references:
            # One physical column may participate in multiple FKs. The direct
            # visitor reference is shown here; the composite scan FK is named
            # separately on its relationship and in the constraints card.
            item['references'] = references[0]
        attributes.append(item)
    return {'id': name, 'label': name, 'sublabel': purpose[name], 'tag': tag,
            'row': row, 'col': col, 'attributes': attributes, 'sources': sources[name]}

def relationships(names):
    result = []
    for name in names:
        table = tables[name]
        for fk in table['foreignKeys'].values():
            if fk['tableTo'] not in names:
                continue
            columns = fk['columnsFrom']
            item = {'id': fk['name'], 'from': name, 'to': fk['tableTo'],
                    'fromCardinality': 'one' if name == 'app_settings' or single_unique(table, columns) else 'many',
                    'toCardinality': 'one', 'fromOptional': True,
                    'toOptional': any(not table['columns'][col]['notNull'] for col in columns),
                    'identifying': any(table['columns'][col]['primaryKey'] for col in columns)}
            if not item['identifying']:
                item['variant'] = 'dashed'
            item['label'] = 'same owner' if len(columns) > 1 else fk['onDelete']
            result.append(item)
    return result

status = {'dot': 'cyan', 'title': 'Phase 7 foundation', 'items': [
    'Schema applied to Neon development; production migrations are deferred.',
    'Account login, administrator MFA screens and collection handlers are later phases.',
    f'Source snapshot: {REV[:7]}. Physical columns are complete within each view.',
]}
keys = {'dot': 'slate', 'title': 'Reading the keys', 'items': [
    'PK = primary key; FK = foreign key; UK = a single or composite unique-key member.',
    'A column can carry multiple key roles. Dashed links are non-identifying relationships.',
    'Optional markers distinguish zero-or-one and zero-or-many. FK labels give ON DELETE behavior.',
]}
constraints = {'dot': 'emerald', 'title': 'Visitor and scan constraints', 'items': [
    'visitors requires exactly one of user_id or guest_token_hash; both are individually unique.',
    'health_answer: yes / no / not_sure; SQL NULL remains unanswered.',
    'consents has one current visitor/purpose grant, enforced by a partial unique index.',
    'scans(visitor_session_id, visitor_id) references visitor_sessions(id, visitor_id), ON DELETE CASCADE.',
    'request_id deduplicates scans; confidence is NULL or 0–100. No image/frame/file columns exist.',
]}
independent = {'dot': 'amber', 'title': 'Deliberately separate records', 'items': [
    'subscribers has no visitor/user FK; an email subscription does not identify a health profile.',
    'verification and rate_limit have no user FK in the generated Better Auth schema.',
    'admin_audit_logs.target_id is an opaque text reference without a target FK.',
]}
security = {'dot': 'rose', 'title': 'Administrator records', 'items': [
    'admin_accounts.user_id is both PK and FK: an Auth user has at most one admin membership.',
    'app_settings.singleton must be true; require_visitor_login starts false.',
    'Runtime can read administrator membership, read/update settings, and read/insert audit entries.',
    'Deleting an actor clears the audit actor FK; deleting a visitor does not erase audit targets.',
]}

full = {
    'session': ('Authentication', 0, 0), 'account': ('Authentication', 1, 0), 'verification': ('Authentication', 2, 0),
    'user': ('Authentication', 0, 1), 'two_factor': ('Authentication', 1, 1), 'rate_limit': ('Authentication', 2, 1),
    'visitors': ('Visitor health', 0, 2), 'health_profiles': ('Visitor health', 1, 2), 'consents': ('Visitor health', 2, 2),
    'visitor_sessions': ('Scan activity', 0, 3), 'scans': ('Scan activity', 1, 3),
    'subscribers': ('Newsletter', 2, 3),
    'admin_accounts': ('Administration', 3, 0), 'app_settings': ('Administration', 3, 1), 'admin_audit_logs': ('Administration', 3, 2),
}
visitor = {
    'user': ('Account reference', 0, 0),
    'visitors': ('Visitor health', 0, 1), 'health_profiles': ('Visitor health', 1, 1), 'consents': ('Visitor health', 2, 1),
    'visitor_sessions': ('Scan activity', 0, 2), 'scans': ('Scan activity', 1, 2),
    'subscribers': ('Newsletter', 0, 3),
}
auth = {
    'session': ('Credentials and sessions', 0, 0), 'account': ('Credentials and sessions', 1, 0),
    'two_factor': ('Credentials and sessions', 2, 0),
    'user': ('Account and protection', 0, 1), 'verification': ('Account and protection', 1, 1),
    'rate_limit': ('Account and protection', 2, 1),
    'admin_accounts': ('Administration', 0, 2), 'app_settings': ('Administration', 1, 2), 'admin_audit_logs': ('Administration', 2, 2),
}
specs = [
    ('full-schema', 'FYP database: full physical schema', full, [status, keys, constraints, independent, security]),
    ('visitor-records', 'Visitor health and scan records', visitor, [status, keys, constraints, independent]),
    ('auth-admin', 'Account and administrator schema', auth, [status, keys, security, independent]),
]
for slug, title, positions, cards in specs:
    folder = OUT / slug
    folder.mkdir(parents=True, exist_ok=True)
    model = {'schema_version': 1, 'diagram_type': 'erd',
             'meta': {'title': title, 'locale': 'en', 'quality_profile': 'standard',
                      'output': (folder / f'{slug}.html').as_posix(),
                      'repository': {'url': ORIGIN, 'revision': REV, 'link_mode': 'local-only'}},
             'layout': {'mode': 'grid', 'origin': [40, 48], 'gapX': 90 if slug == 'full-schema' else 110, 'gapY': 64,
                        'entityW': 360 if slug == 'full-schema' else 404, 'headerH': 46, 'rowH': 22},
             'entities': [entity(name, pos) for name, pos in positions.items()],
             'relationships': relationships(positions), 'cards': copy.deepcopy(cards)}
    # No card discusses a table absent from the focused view.
    if slug == 'visitor-records':
        model['cards'][-1]['items'] = [independent['items'][0]]
    if slug == 'auth-admin':
        model['cards'][-1]['items'] = independent['items'][1:]
    (folder / 'candidate.json').write_text(json.dumps(model, indent=2) + '\n', encoding='utf-8')
    print(f'{slug}: {len(model["entities"])} tables, {sum(len(e["attributes"]) for e in model["entities"])} columns, {len(model["relationships"])} FKs')
