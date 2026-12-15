export const BUILDINGS = ['North Tower', 'South Tower'] as const;
export const STATUSES = ['Available', 'In use', 'Offline'] as const;

function room(
    name: string,
    building: (typeof BUILDINGS)[number],
    floor: number,
    seats: number,
    status: (typeof STATUSES)[number],
) {
    return { name, building, floor, seats, status };
}

export const ROOMS = [
    room('Acacia', 'North Tower', 1, 4, 'Available'),
    room('Banksia', 'North Tower', 3, 8, 'In use'),
    room('Boronia', 'South Tower', 2, 12, 'Available'),
    room('Bottlebrush', 'South Tower', 4, 6, 'Offline'),
    room('Casuarina', 'North Tower', 2, 16, 'Available'),
    room('Cedar', 'South Tower', 3, 4, 'In use'),
    room('Correa', 'North Tower', 4, 6, 'In use'),
    room('Darwinia', 'North Tower', 1, 10, 'Available'),
    room('Eucalypt', 'South Tower', 3, 20, 'Available'),
    room('Fern', 'South Tower', 1, 4, 'Offline'),
    room('Grevillea', 'North Tower', 2, 8, 'Available'),
    room('Hakea', 'South Tower', 4, 12, 'In use'),
    room('Illawarra', 'North Tower', 3, 10, 'Offline'),
    room('Jacaranda', 'South Tower', 1, 4, 'Available'),
    room('Kangaroo Paw', 'North Tower', 4, 16, 'In use'),
    room('Lilly Pilly', 'South Tower', 2, 6, 'Available'),
    room('Melaleuca', 'North Tower', 1, 8, 'In use'),
    room('Orchid', 'South Tower', 1, 4, 'Available'),
    room('Paperbark', 'North Tower', 2, 8, 'Offline'),
    room('Red Gum', 'South Tower', 2, 12, 'In use'),
    room('Tea Tree', 'North Tower', 3, 4, 'Available'),
    room('Waratah', 'South Tower', 3, 6, 'Available'),
    room('Wattle', 'North Tower', 4, 24, 'Available'),
    room('Yarran', 'South Tower', 4, 16, 'In use'),
];

export type Room = (typeof ROOMS)[number];
