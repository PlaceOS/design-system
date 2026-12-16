import { jsonToCsv, splitCsvRows } from '../common/general';
import { downloadFile } from './download';
import { ROOM_COLUMNS } from './room-csv';
import { BUILDINGS, Room, STATUSES } from './sample-rooms';

export type Values = Record<keyof Room, string>;
type Mapping = Record<keyof Room, number>;
export interface ImportRow {
    number: number;
    values: Values;
    errors: Partial<Values>;
    imported: boolean;
}

export const SAMPLE = [
    'Room,Building,Floor,Seats,Status',
    'Acacia,North Tower,1,4,Available',
    'Banksia,North Tower,3,0,In use',
    'Boronia,South Tower,2,12,Available',
    'Acacia,South Tower,4,6,Offline',
    'Cedar,South Tower,3,4,In use',
    'Darwinia,North Tower,1,10,Available',
].join('\n');

const MAX_BYTES = 100 * 1024;
// Allow up to 200 extra bytes per room for issue text, row numbers and CSV quoting.
export const MAX_REPORT_BYTES = MAX_BYTES + 100 * 200;
export const FILE_LIMIT = 'Choose a CSV or TSV file up to 100 KB.';

const ESCAPED = ' (PlaceOS escaped)';
const ISSUES = 'Issues (PlaceOS)';

// Only decode complete PlaceOS exports. Other files can have extra columns.
function readExport(headers: string[], rows: string[][]) {
    const report = headers[0] === 'Row' && headers.at(-1) === ISSUES;
    const columns = report ? headers.slice(1, -1) : headers;
    if (
        columns.length !== ROOM_COLUMNS.length ||
        !ROOM_COLUMNS.every(
            ({ label }, i) =>
                columns[i] === label || columns[i] === label + ESCAPED,
        )
    )
        return;

    if (report) {
        // Generated row numbers and issue descriptions are not room fields.
        for (const row of [headers, ...rows]) {
            row.pop();
            row.shift();
        }
    }
    for (const [i, { label }] of ROOM_COLUMNS.entries()) {
        if (headers[i] === label) continue;
        headers[i] = label;
        for (const row of rows) row[i] = row[i].replace(/^'(?=['=+@-])/, '');
    }
    return report;
}

export function readRooms(
    text: string,
    separator = ',',
    bytes = new Blob([text]).size,
) {
    const [names, ...rows] = splitCsvRows(text, separator, true);
    if (!names || !rows.length)
        throw new Error('Include a header and at least one room.');
    if (rows.length > 100)
        throw new Error('Choose a file with up to 100 rooms.');
    if (names.length < ROOM_COLUMNS.length || names.length > 20)
        throw new Error('Include 5 to 20 columns. Check the file separator.');
    const headers = names.map((name) => name.trim());
    const mismatch = rows.findIndex((row) => row.length !== headers.length);
    if (mismatch >= 0)
        throw new Error(
            'Row ' +
                (mismatch + 2) +
                ' must have ' +
                headers.length +
                ' columns.',
        );
    const report = readExport(headers, rows);
    if (bytes > MAX_BYTES) {
        // Only a complete report may exceed the file limit. Count the decoded room data.
        if (
            !report ||
            new Blob(rows.map((row) => row.join(',') + '\n')).size > MAX_BYTES
        )
            throw new Error(FILE_LIMIT);
    }
    const keys = headers.map((name) => name.toLowerCase());
    if (keys.includes('') || new Set(keys).size !== keys.length)
        throw new Error('Give each column a unique name.');
    if (
        headers.some((name) => name.length > 60) ||
        rows.some((row) => row.some((cell) => cell.length > 120))
    )
        throw new Error(
            'Use up to 60 characters per heading and 120 per cell.',
        );
    const mapping = {
        name: -1,
        building: -1,
        floor: -1,
        seats: -1,
        status: -1,
    };
    for (const { key, label } of ROOM_COLUMNS)
        mapping[key] = keys.indexOf(label.toLowerCase());
    return { headers, rows, mapping };
}

export function valuesFor(row: string[], map: Mapping): Values {
    const cell = (key: keyof Room) => row[map[key]]?.trim() ?? '';
    return {
        name: cell('name'),
        building: cell('building'),
        floor: cell('floor'),
        seats: cell('seats'),
        status: cell('status'),
    };
}

export function validateRoom(values: Values, names: Set<string>) {
    const errors: Partial<Values> = {};
    const name = values.name.trim();
    if (!name) errors.name = 'Enter a room name.';
    else if (name.length > 40) errors.name = 'Use up to 40 characters.';
    else if (names.has(name.toLowerCase()))
        errors.name = 'Duplicate room name.';
    if (!BUILDINGS.some((building) => building === values.building))
        errors.building = 'Choose North Tower or South Tower.';
    if (!/^[1-4]$/.test(values.floor.trim()))
        errors.floor = 'Use a floor from 1 to 4.';
    if (!/^[1-9]\d{0,2}$/.test(values.seats.trim()))
        errors.seats = 'Use 1 to 999 seats.';
    if (!STATUSES.some((status) => status === values.status))
        errors.status = 'Choose Available, In use or Offline.';
    return errors;
}

// Keep uploaded text literal when the report is opened in a spreadsheet.
function literal(value: string) {
    return /^['=+@-]/.test(value) ? "'" + value : value;
}

export function downloadRows(rows: ImportRow[], type: 'errors' | 'imported') {
    const columns = ROOM_COLUMNS.map(({ key, label }) => {
        const escaped = rows.some(
            ({ values }) => literal(values[key]) !== values[key],
        );
        return { key, heading: escaped ? label + ESCAPED : label };
    });
    const data = rows.map(({ number, values, errors }) => {
        const room = Object.fromEntries(
            columns.map(({ key, heading }) => [heading, literal(values[key])]),
        );
        return type === 'errors'
            ? {
                  Row: number,
                  ...room,
                  [ISSUES]: Object.values(errors).join(' '),
              }
            : room;
    });
    downloadFile(
        'room-' + type + '.csv',
        'text/csv;charset=utf-8',
        jsonToCsv(data),
    );
}
