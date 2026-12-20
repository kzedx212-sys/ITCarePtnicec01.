import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(), // Firebase Auth UID (nullable for email/password accounts)
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'), // scrypt hash (salt:hash) for email/password login
    fullName: text('full_name').notNull(),
    department: text('department').default(''),
    phone: text('phone').default(''),
    role: text('role').notNull().default('user'), // 'user' | 'admin'
    authProvider: text('auth_provider').notNull().default('email'), // 'email' | 'google'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    emailIdx: index('profiles_email_idx').on(table.email),
    roleIdx: index('profiles_role_idx').on(table.role),
  }),
);

export const technicians = pgTable('technicians', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  specialty: text('specialty').notNull(),
  email: text('email').default(''),
  phone: text('phone').default(''),
  avatarUrl: text('avatar_url').default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tickets = pgTable(
  'tickets',
  {
    id: serial('id').primaryKey(),
    ticketCode: text('ticket_code').notNull().unique(),
    category: text('category').notNull(),
    reporterProfileId: integer('reporter_profile_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    reporterName: text('reporter_name').default(''),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    location: text('location').notNull(),
    assetNumber: text('asset_number').default(''),
    description: text('description').notNull(),
    urgency: text('urgency').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'critical'
    status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'in_progress' | 'waiting_parts' | 'completed' | 'unrepairable'
    assignedTechnicianId: integer('assigned_technician_id').references(() => technicians.id, {
      onDelete: 'set null',
    }),
    reporterIpHash: text('reporter_ip_hash').default(''),
    dedupeHash: text('dedupe_hash').default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => ({
    statusIdx: index('tickets_status_idx').on(table.status),
    createdIdx: index('tickets_created_idx').on(table.createdAt),
    dedupeIdx: index('tickets_dedupe_idx').on(table.dedupeHash),
    reporterIdx: index('tickets_reporter_idx').on(table.reporterProfileId),
  }),
);

export const ticketImages = pgTable(
  'ticket_images',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    ticketIdx: index('ticket_images_ticket_idx').on(table.ticketId),
  }),
);

export const repairUpdates = pgTable(
  'repair_updates',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    note: text('note').notNull(),
    updatedByName: text('updated_by_name').notNull(),
    updatedByProfileId: integer('updated_by_profile_id').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    ticketIdx: index('repair_updates_ticket_idx').on(table.ticketId),
  }),
);

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('general'), // 'general' | 'maintenance' | 'urgent'
  imageUrl: text('image_url').default(''),
  isPublished: boolean('is_published').notNull().default(true),
  authorProfileId: integer('author_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    profileId: integer('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    isAdminPortal: boolean('is_admin_portal').notNull().default(false),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    profileIdx: index('auth_sessions_profile_idx').on(table.profileId),
  }),
);

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const profilesRelations = relations(profiles, ({ many }) => ({
  tickets: many(tickets),
  updates: many(repairUpdates),
  announcements: many(announcements),
}));

export const techniciansRelations = relations(technicians, ({ many }) => ({
  tickets: many(tickets),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  reporter: one(profiles, {
    fields: [tickets.reporterProfileId],
    references: [profiles.id],
  }),
  technician: one(technicians, {
    fields: [tickets.assignedTechnicianId],
    references: [technicians.id],
  }),
  images: many(ticketImages),
  updates: many(repairUpdates),
}));

export const ticketImagesRelations = relations(ticketImages, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketImages.ticketId],
    references: [tickets.id],
  }),
}));

export const repairUpdatesRelations = relations(repairUpdates, ({ one }) => ({
  ticket: one(tickets, {
    fields: [repairUpdates.ticketId],
    references: [tickets.id],
  }),
  author: one(profiles, {
    fields: [repairUpdates.updatedByProfileId],
    references: [profiles.id],
  }),
}));
