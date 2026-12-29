import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

// Run with `npm run test:rules`, which starts the Firestore emulator (needs Java).
let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-hoopschemes", firestore: { rules: readFileSync("firestore.rules", "utf-8") } });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const id = (n: number) => `playbook${String(n).padStart(8, "0")}`;
const db = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const book = (owner: string, more = {}) => ({ owner, name: "6th Grade", plays: [], updatedAt: serverTimestamp(), ...more });

/** Creates playbook n the way the app does, with the coach's list ending up as `list`. */
function create(uid: string, n: number, list: number[], more = {}) {
  const d = db(uid);
  const batch = writeBatch(d);
  batch.set(doc(d, "coaches", uid), { books: list.map(id) });
  batch.set(doc(d, "playbooks", id(n)), book(uid, more));
  return batch.commit();
}

it("lets anyone open a playbook by link, but not browse them", async () => {
  await assertSucceeds(create("ann", 1, [1]));
  await assertSucceeds(getDoc(doc(db(), "playbooks", id(1))));
  await assertFails(getDocs(collection(db(), "playbooks")));
  await assertFails(getDocs(collection(db("bob"), "playbooks")));
  await assertFails(getDocs(query(collection(db("bob"), "playbooks"), where("owner", "==", "ann"))));
  const mine = await assertSucceeds(getDocs(query(collection(db("ann"), "playbooks"), where("owner", "==", "ann"))));
  expect(mine.size).toBe(1);
});

it("only lets the owner change or delete a playbook", async () => {
  await create("ann", 1, [1]);
  await assertFails(setDoc(doc(db(), "playbooks", id(1)), book("ann")));
  await assertFails(setDoc(doc(db("bob"), "playbooks", id(1)), book("bob")));
  await assertFails(deleteDoc(doc(db("bob"), "playbooks", id(1))));
  await assertFails(updateDoc(doc(db("ann"), "playbooks", id(1)), { owner: "bob", updatedAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(db("ann"), "playbooks", id(1)), book("ann", { name: "7th Grade" })));
});

it("limits playbooks to 3 per coach, with no way around the list", async () => {
  await assertSucceeds(create("ann", 1, [1]));
  await assertSucceeds(create("ann", 2, [1, 2]));
  await assertSucceeds(create("ann", 3, [1, 2, 3]));
  await assertFails(create("ann", 4, [1, 2, 3, 4]));
  await assertFails(create("ann", 4, [2, 3, 4]));
  await assertFails(setDoc(doc(db("ann"), "playbooks", id(4)), book("ann")));
  await assertFails(deleteDoc(doc(db("ann"), "coaches", "ann")));
});

it("frees a place when a playbook is deleted or moved, and lets a coach delete everything", async () => {
  for (const n of [1, 2, 3]) await create("ann", n, [1, 2, 3].slice(0, n));
  const d = db("ann");
  const move = writeBatch(d);
  move.set(doc(d, "coaches", "ann"), { books: [2, 3, 4].map(id) });
  move.delete(doc(d, "playbooks", id(1)));
  move.set(doc(d, "playbooks", id(4)), book("ann"));
  await assertSucceeds(move.commit());
  const all = writeBatch(d);
  for (const n of [2, 3, 4]) all.delete(doc(d, "playbooks", id(n)));
  all.delete(doc(d, "coaches", "ann"));
  await assertSucceeds(all.commit());
});

it("rejects playbooks that are too big or have unexpected contents", async () => {
  await assertFails(create("ann", 1, [1], { plays: Array(31).fill({}) }));
  await assertFails(create("ann", 1, [1], { name: "x".repeat(61) }));
  await assertFails(create("ann", 1, [1], { name: "" }));
  await assertFails(create("ann", 1, [1], { extra: true }));
  await assertSucceeds(create("ann", 1, [1], { plays: Array(30).fill({}) }));
});

it("keeps coach records private", async () => {
  await create("ann", 1, [1]);
  await assertFails(getDoc(doc(db("bob"), "coaches", "ann")));
  await assertFails(getDoc(doc(db(), "coaches", "ann")));
  await assertSucceeds(getDoc(doc(db("ann"), "coaches", "ann")));
});
