import type { Contact, Item, Product, SentMail } from "../types";

// In-memory stores for features that don't have database tables yet. They reset on server restart.
// TODO(DB): move items, products, contacts and sent mails to Postgres like users (lib/repo/users.ts).
// People are NOT here any more: they live in the database (app_user · user_membership · user_role).

const items: Item[] = [];

const products: Product[] = [];

const contacts: Contact[] = [];
const sentMails: SentMail[] = [];

let seq = 0;

const today = () => new Date().toISOString().slice(0, 10);

export const db = {
  items: {
    byId: (id: string) => items.find((i) => i.id === id),
    inTeam: (teamId: string) => items.filter((i) => i.teamId === teamId),
    create: (data: Omit<Item, "id" | "createdAt">) => {
      items.unshift({ ...data, id: `i-new-${++seq}`, createdAt: today() });
    },
    remove: (id: string) => {
      const idx = items.findIndex((i) => i.id === id);
      if (idx >= 0) items.splice(idx, 1);
    },
  },
  products: {
    all: () => products,
    byCode: (code: string) => products.find((p) => p.code.toLowerCase() === code.toLowerCase()),
    create: (data: Omit<Product, "id" | "createdAt">) => {
      products.unshift({ ...data, id: `p-${++seq}`, createdAt: today() });
    },
    update: (id: string, patch: Partial<Pick<Product, "status">>) => {
      const p = products.find((x) => x.id === id);
      if (p) Object.assign(p, patch);
    },
    remove: (id: string) => {
      const idx = products.findIndex((p) => p.id === id);
      if (idx >= 0) products.splice(idx, 1);
    },
  },
  contacts: {
    byId: (id: string) => contacts.find((c) => c.id === id),
    inTeam: (teamId: string) => contacts.filter((c) => c.teamId === teamId),
    create: (data: Omit<Contact, "id" | "createdAt">) => {
      contacts.unshift({ ...data, id: `c-${++seq}`, createdAt: today() });
    },
    remove: (id: string) => {
      const idx = contacts.findIndex((c) => c.id === id);
      if (idx >= 0) contacts.splice(idx, 1);
    },
  },
  sentMails: {
    inTeam: (teamId: string) => sentMails.filter((m) => m.teamId === teamId),
    log: (data: Omit<SentMail, "id" | "sentAt">) => {
      sentMails.unshift({ ...data, id: `m-${++seq}`, sentAt: new Date().toISOString() });
    },
  },
};
