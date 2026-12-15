import { addDays, setHours, startOfDay, subMinutes } from 'date-fns';
import { ROOMS, Room } from './sample-rooms';

export const NOTE_LIMIT = 280;
export const REVIEWER = 'Avery Chen';
export const PEOPLE = [
    REVIEWER,
    'Mia Nguyen',
    'Jordan Lee',
    'Sam Davis',
] as const;
export type Person = (typeof PEOPLE)[number];
type Status = 'Pending' | 'Changes requested' | 'Approved' | 'Rejected';

interface Entry {
    time: number;
    actor: Person;
    action: string;
    note?: string;
}

export interface BookingRequest {
    id: string;
    title: string;
    room: Room;
    start: Date;
    people: number;
    purpose: string;
    requester: Person;
    reviewer: Person;
    status: Status;
    history: Entry[];
}

export type Decision =
    | { type: 'Approve' | 'Recall' }
    | { type: 'Delegate'; to: Person; note: string }
    | { type: 'Reject' | 'Request changes'; note: string }
    | { type: 'Resubmit'; people: number; purpose: string };

export function closed(request: BookingRequest) {
    return request.status === 'Approved' || request.status === 'Rejected';
}

export function responsible(request: BookingRequest) {
    return request.status === 'Changes requested'
        ? request.requester
        : request.reviewer;
}

export function eligible(request: BookingRequest) {
    return PEOPLE.filter(
        (person) => person !== REVIEWER && person !== request.requester,
    );
}

export function permitted(
    request: BookingRequest,
    actor: Person,
    action: Decision['type'],
) {
    if (closed(request)) return false;
    if (request.status === 'Changes requested')
        return action === 'Resubmit' && actor === request.requester;
    if (action === 'Recall')
        return actor === REVIEWER && request.reviewer !== REVIEWER;
    if (actor !== request.reviewer || actor === request.requester) return false;
    if (action === 'Delegate') return actor === REVIEWER;
    if (action === 'Approve') return request.people <= request.room.seats;
    return action === 'Reject' || action === 'Request changes';
}

export function decide(
    request: BookingRequest,
    actor: Person,
    decision: Decision,
    time = Date.now(),
): BookingRequest {
    if (!permitted(request, actor, decision.type)) return request;
    if ('note' in decision && decision.note.length > NOTE_LIMIT) return request;
    const record = (
        changes: Partial<BookingRequest>,
        action: string,
        note?: string,
    ): BookingRequest => ({
        ...request,
        ...changes,
        history: [{ actor, time, action, note }, ...request.history].slice(
            0,
            20,
        ),
    });
    switch (decision.type) {
        case 'Approve':
            return record({ status: 'Approved' }, 'approved the booking');
        case 'Recall':
            return record(
                { reviewer: REVIEWER },
                'took back the review from ' + request.reviewer,
            );
        case 'Delegate':
            if (!eligible(request).includes(decision.to)) return request;
            return record(
                { reviewer: decision.to },
                'delegated the review to ' + decision.to,
                decision.note.trim(),
            );
        case 'Request changes':
        case 'Reject':
            if (!decision.note.trim()) return request;
            return decision.type === 'Reject'
                ? record(
                      { status: 'Rejected' },
                      'rejected the booking',
                      decision.note.trim(),
                  )
                : record(
                      { status: 'Changes requested' },
                      'requested changes',
                      decision.note.trim(),
                  );
        case 'Resubmit': {
            const { people } = decision;
            const purpose = decision.purpose.trim();
            if (
                !Number.isInteger(people) ||
                people < 1 ||
                people > request.room.seats ||
                !purpose ||
                purpose.length > NOTE_LIMIT ||
                (people === request.people && purpose === request.purpose)
            )
                return request;
            return record(
                { status: 'Pending', people, purpose },
                'resubmitted the request',
                people + ' attending · ' + purpose,
            );
        }
    }
}

export function sampleRequests() {
    const now = new Date();
    function booking(
        id: string,
        title: string,
        requester: Person,
        room: string,
        day: number,
        hour: number,
        people: number,
        purpose: string,
        age: number,
    ): BookingRequest {
        return {
            id,
            title,
            requester,
            people,
            purpose,
            reviewer: REVIEWER,
            status: 'Pending',
            room: ROOMS.find((item) => item.name === room),
            start: setHours(addDays(startOfDay(now), day), hour),
            history: [
                {
                    actor: requester,
                    time: subMinutes(now, age).getTime(),
                    action: 'submitted the request',
                    note: people + ' attending · ' + purpose,
                },
            ],
        };
    }
    return [
        booking(
            'BK-1042',
            'Project planning',
            'Sam Davis',
            'Banksia',
            1,
            10,
            6,
            'Review the launch plan with the project leads and two external partners.',
            18,
        ),
        booking(
            'BK-1041',
            'Team workshop',
            'Mia Nguyen',
            'Casuarina',
            1,
            14,
            18,
            'Run a planning workshop for the facilities team.',
            45,
        ),
        decide(
            booking(
                'BK-1040',
                'Client briefing',
                'Jordan Lee',
                'Acacia',
                2,
                9,
                4,
                'Show the new floor plan to our visitors.',
                96,
            ),
            REVIEWER,
            {
                type: 'Delegate',
                to: 'Mia Nguyen',
                note: 'Please check the visitor arrangements.',
            },
            subMinutes(now, 68).getTime(),
        ),
        decide(
            booking(
                'BK-1039',
                'Design review',
                'Mia Nguyen',
                'Darwinia',
                2,
                11,
                8,
                'Review the new workplace signage.',
                148,
            ),
            REVIEWER,
            { type: 'Approve' },
            subMinutes(now, 124).getTime(),
        ),
    ];
}
