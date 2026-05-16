
export enum ViewState {
    LOGIN = 'LOGIN',
    HOST_ADMIN = 'HOST_ADMIN',
    EVENT_SELECTION = 'EVENT_SELECTION',
    DASHBOARD = 'DASHBOARD',
    EVENT = 'EVENT',
    ARTIST_DB = 'ARTIST_DB',
    STAFF_DB = 'STAFF_DB',
    DOOR_SELECT = 'DOOR_SELECT', // Door user selects event
    DOOR = 'DOOR',
    SETTINGS = 'SETTINGS',
    ARTIST_PORTAL = 'ARTIST_PORTAL'
}

export type VenueType = 'CLUB' | 'BAR' | 'FESTIVAL';

export interface TicketConfig {
    primaryColor: string;
    secondaryColor: string;
    textColor: string;
    logoText: string;
}

export interface VenueUser {
    id: string;
    username: string; // Login Name
    password?: string; // For mock auth
    name: string; // Display Name
    role: 'ADMIN' | 'MANAGER' | 'DOOR';
    venueId?: string; // Link to specific venue
}

export interface DaySchedule {
    active: boolean;
    start: string;
    end: string;
    customSlotCount?: number; // Override default slot/staff count for this specific day
}

export interface VenueZone {
    id: number;
    name: string;
    capacity?: number; // Only for floors
    minStaff?: number; // Only for bars
    active: boolean; // Default active state
    start: string;   // Default start
    end: string;     // Default end
    type: 'FLOOR' | 'BAR';
    defaultTechSpec?: string; // New: Standard Equipment for this floor
    // Per-day overrides. Key is 'YYYY-MM-DD'
    schedule?: Record<string, DaySchedule>;
}

export interface Assignments {
    artists: Record<string, number>; // slotId -> artistId
    staff: Record<string, number>; // slotId -> staffId
}

export interface Guest {
    id: string;
    name: string;
    checkedIn: boolean;
}

export interface Artist {
    id: number;
    name: string;
    genre: string;
    wage: number;
    glAllowance: number;
    guests: Guest[]; // Deprecated in favor of Event-Specific list, kept for legacy type safety
    techRider: string[];
    techDefaultAccepted?: boolean; // New: If true, they accept venue standard
    submitted: boolean;
    // New Optional Contact Fields
    email?: string;
    phone?: string;
    socialLink?: string;
    imageUrl?: string;
}

export interface Staff {
    id: number;
    name: string;
    role: string;
    wage: number;
}

export interface EventConfig {
    name: string;
    date: string; // Primary Start Date (Legacy support + sorting)
    activeDates: string[]; // Array of YYYY-MM-DD strings for multi-day
    ticketPrice: number;
    startTime: string; // ISO String of first day start
    endTime: string; // ISO String of last day end
}

export interface EventMeta {
    id: string;
    name: string;
    date: string;
    status: 'DRAFT' | 'PUBLISHED' | 'LIVE' | 'ARCHIVED';
    assignments: Assignments;
    config: EventConfig;
    zones: VenueZone[]; // Snapshot of zones specific to this event
    guestLists?: Record<number, Guest[]>; // New: ArtistID -> List of Guests specific to this event
    imageUrl?: string;
}

export interface VenueProfile {
    id: string;
    name: string;
    type: VenueType;
    capacity: number;
    location: string;
    users: VenueUser[]; // Changed from 'admins' to 'users' to include DOOR staff
    events: EventMeta[];
    // Resources & Settings belonging to Venue
    artists: Artist[];
    staff: Staff[];
    zones: VenueZone[];
    defaultSlotDuration: number;
    defaultShiftLength: number;
    ticketConfig: TicketConfig; // New Ticket Design Config
    imageUrl?: string;
}

export interface AppData {
    eventId: string; 
    artists: Artist[];
    staff: Staff[];
    zones: VenueZone[];
    assignments: Assignments;
    eventConfig: EventConfig;
    venueDefaults: {
        slotDuration: number;
        shiftLength: number;
    };
    ticketConfig: TicketConfig; // Session specific ticket config
    guestLists: Record<number, Guest[]>; // Session specific guest lists
}