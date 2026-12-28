import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  phone: text("phone").notNull(),
  events: integer("events").notNull(),
  updates: integer("updates").notNull(),
});

export const requests = sqliteTable("requests", {
  id: text("id").primaryKey(),
  account: text("account"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  kind: text("kind").notNull(),
  topic: text("topic").notNull(),
  note: text("note").notNull(),
  created: integer("created").notNull(),
  updated: integer("updated").notNull(),
  status: text("status").notNull(),
  reply: text("reply").notNull(),
  document: text("document").notNull(),
}, t => [index("by_account").on(t.account, t.created), index("by_created").on(t.created)]);

export const limits = sqliteTable("limits", {
  address: text("address").primaryKey(),
  expires: integer("expires").notNull(),
  count: integer("count").notNull()
});
