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

export function readRooms(text: string, separator = ',') {
    const [names, ...rows] = splitCsvRows(text, separator, true);
    if (!names || !rows.length)
        throw new Error('Include a header and at least one room.');
    if (rows.length > 100)
        throw new Error('Choose a file with up to 100 rooms.');
    if (names.length < ROOM_COLUMNS.length || names.length > 20)
        throw new Error('Include 5 to 20 columns. Check the file separator.');
    const headers = names.map((name) => name.trim());
    const keys = headers.map((name) => name.toLowerCase());
    if (keys.includes('') || new Set(keys).size !== keys.length)
        throw new Error('Give each column a unique name.');
    const mismatch = rows.findIndex((row) => row.length !== headers.length);
    if (mismatch >= 0)
        throw new Error(
            'Row ' +
                (mismatch + 2) +
                ' must have ' +
                headers.length +
                ' columns.',
        );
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
    return /^[=+@-]/.test(value) ? "'" + value : value;
}

export function downloadRows(rows: ImportRow[], type: 'errors' | 'imported') {
    const data = rows.map(({ number, values, errors }) => {
        const room = {
            Room: literal(values.name),
            Building: literal(values.building),
            Floor: literal(values.floor),
            Seats: literal(values.seats),
            Status: literal(values.status),
        };
        return type === 'errors'
            ? { Row: number, ...room, Issues: Object.values(errors).join(' ') }
            : room;
    });
    downloadFile(
        'room-' + type + '.csv',
        'text/csv;charset=utf-8',
        jsonToCsv(data),
    );
}
