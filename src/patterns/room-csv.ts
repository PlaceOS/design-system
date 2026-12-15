import { downloadFile } from './download';
import { Room } from './sample-rooms';

export const ROOM_COLUMNS = [
    { key: 'name', label: 'Room' },
    { key: 'building', label: 'Building' },
    { key: 'floor', label: 'Floor' },
    { key: 'seats', label: 'Seats' },
    { key: 'status', label: 'Status' },
] as const satisfies readonly { key: keyof Room; label: string }[];

export function downloadRooms(rooms: Room[], filename = 'rooms.csv') {
    const header = ROOM_COLUMNS.map((column) => column.label).join(',');
    const lines = rooms.map((room) =>
        ROOM_COLUMNS.map((column) => room[column.key]).join(','),
    );
    downloadFile(
        filename,
        'text/csv;charset=utf-8',
        [header, ...lines].join('\r\n'),
    );
}
