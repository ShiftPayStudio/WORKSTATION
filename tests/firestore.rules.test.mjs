import { readFileSync } from "node:fs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, Timestamp } from "firebase/firestore";

const PROJECT_ID = "demo-workstation";
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "companies/acme"), {
      ownerUid: "company-owner",
      ownerEmail: "owner@example.com",
      name: "Acme"
    });
    for (const [uid, role] of [["company-owner", "owner"], ["staff-user", "staff"], ["viewer-user", "viewer"]]) {
      await setDoc(doc(db, `companies/acme/members/${uid}`), {
        uid, email: `${uid}@example.com`, role, active: true
      });
    }
    await setDoc(doc(db, "companies/acme/equipment_records/asset-1"), { name: "Pump", quantity: 1 });
    await setDoc(doc(db, "companies/acme/task_assignments/task-1"), { title: "Inspect pump", assigneeUid: "staff-user", status: "pending" });
    await setDoc(doc(db, "accounts/staff-user"), {
      uid: "staff-user", companyId: "acme", role: "staff", active: true
    });
    await setDoc(doc(db, "companies/acme/invitations/invite-1"), {
      email: "invitee@example.com",
      role: "staff",
      status: "pending",
      expiresAt: Timestamp.fromDate(new Date(Date.now() + 86400000))
    });
  });
});

after(async () => { await env?.cleanup(); });

test("new company creator can create the initial Owner membership", async () => {
  const creator = env.authenticatedContext("new-owner", { email: "new-owner@example.com" }).firestore();
  await assertSucceeds(setDoc(doc(creator, "companies/new-co"), {
    ownerUid: "new-owner",
    ownerEmail: "new-owner@example.com",
    plan: "trial",
    subscriptionStatus: "trial",
    name: "New Company"
  }));
  await assertSucceeds(setDoc(doc(creator, "companies/new-co/members/new-owner"), {
    uid: "new-owner",
    email: "new-owner@example.com",
    name: "New Owner",
    role: "owner",
    active: true
  }));
  await assertSucceeds(setDoc(doc(creator, "accounts/new-owner"), {
    uid: "new-owner",
    companyId: "new-co",
    role: "owner",
    active: true
  }));
  const ownCompanies = await assertSucceeds(getDocs(query(collection(creator, "companies"), where("ownerUid", "==", "new-owner"))));
  assert.equal(ownCompanies.size, 1);
  await assertFails(getDocs(collection(creator, "companies")));
});

test("company owners cannot self-upgrade billing entitlements", async () => {
  const owner = env.authenticatedContext("company-owner").firestore();
  await assertSucceeds(updateDoc(doc(owner, "companies/acme"), { name: "Acme Updated" }));
  await assertFails(updateDoc(doc(owner, "companies/acme"), { plan: "enterprise", subscriptionStatus: "active" }));
  await assertFails(updateDoc(doc(owner, "companies/acme"), { subscriptionEndsAt: Timestamp.fromDate(new Date("2099-01-01")) }));
});

test("company members can read and create inventory records", async () => {
  for (const uid of ["company-owner", "staff-user", "viewer-user"]) {
    const db = env.authenticatedContext(uid).firestore();
    await assertSucceeds(getDocs(collection(db, "companies/acme/equipment_records")));
    await assertSucceeds(updateDoc(doc(db, "companies/acme/equipment_records/asset-1"), { quantity: 2, updatedBy: uid }));
    await assertSucceeds(setDoc(doc(db, `companies/acme/equipment_records/new-${uid}`), { name: "Valve" }));
  }
});

test("only the company owner can delete company inventory records", async () => {
  const staff = env.authenticatedContext("staff-user").firestore();
  const viewer = env.authenticatedContext("viewer-user").firestore();
  const owner = env.authenticatedContext("company-owner").firestore();
  await assertFails(deleteDoc(doc(staff, "companies/acme/equipment_records/asset-1")));
  await assertFails(deleteDoc(doc(viewer, "companies/acme/equipment_records/asset-1")));
  await assertSucceeds(deleteDoc(doc(owner, "companies/acme/equipment_records/asset-1")));
});

test("members cannot change their own account role or company", async () => {
  const staff = env.authenticatedContext("staff-user").firestore();
  await assertFails(updateDoc(doc(staff, "accounts/staff-user"), { role: "owner" }));
  await assertFails(updateDoc(doc(staff, "accounts/staff-user"), { companyId: "another-company" }));
});

test("company owner cannot create a member document with a mismatched UID", async () => {
  const owner = env.authenticatedContext("company-owner").firestore();
  await assertFails(setDoc(doc(owner, "companies/acme/members/forged-user"), {
    uid: "staff-user",
    email: "staff-user@example.com",
    role: "staff",
    active: true
  }));
});

test("company owner cannot promote a member to owner or rewrite member identity", async () => {
  const owner = env.authenticatedContext("company-owner").firestore();
  await assertFails(updateDoc(doc(owner, "companies/acme/members/staff-user"), { role: "owner" }));
  await assertFails(updateDoc(doc(owner, "companies/acme/members/staff-user"), { uid: "attacker" }));
  await assertSucceeds(updateDoc(doc(owner, "companies/acme/members/staff-user"), {
    role: "viewer",
    updatedBy: "company-owner"
  }));
});

test("company owner can deactivate a member without deleting history", async () => {
  const owner = env.authenticatedContext("company-owner").firestore();
  await assertSucceeds(updateDoc(doc(owner, "accounts/staff-user"), { active: false, updatedAt: Timestamp.now() }));
  await assertSucceeds(getDoc(doc(owner, "companies/acme/equipment_records/asset-1")));
});

test("invitee can check an absent blocked-email document and read their own invitation", async () => {
  const invitee = env.authenticatedContext("invitee", { email: "invitee@example.com" }).firestore();
  await assertSucceeds(getDoc(doc(invitee, "companies/acme/blocked_emails/invitee@example.com")));
  await assertSucceeds(getDoc(doc(invitee, "companies/acme/invitations/invite-1")));
});

test("invitee can accept a valid invitation and create a matching account", async () => {
  const invitee = env.authenticatedContext("invitee", { email: "invitee@example.com" }).firestore();
  await assertSucceeds(setDoc(doc(invitee, "companies/acme/members/invitee"), {
    uid: "invitee",
    email: "invitee@example.com",
    name: "Invitee",
    role: "staff",
    active: true,
    invitationId: "invite-1"
  }));
  await assertSucceeds(setDoc(doc(invitee, "accounts/invitee"), {
    uid: "invitee",
    companyId: "acme",
    role: "staff",
    active: true
  }));
  await assertSucceeds(updateDoc(doc(invitee, "companies/acme/invitations/invite-1"), {
    status: "accepted",
    acceptedUid: "invitee",
    acceptedAt: Timestamp.now()
  }));
});

test("published company share snapshots cannot be edited after creation", async () => {
  const staff = env.authenticatedContext("staff-user").firestore();
  await assertSucceeds(setDoc(doc(staff, "companies/acme/shared_views/share-1"), {
    public: true,
    title: "Read-only snapshot"
  }));
  await assertSucceeds(setDoc(doc(staff, "companies/acme/shared_views/share-1/records/asset-1"), {
    name: "Pump"
  }));
  await assertFails(updateDoc(doc(staff, "companies/acme/shared_views/share-1/records/asset-1"), {
    name: "Tampered"
  }));
});

test("activity log creation must identify the authenticated actor", async () => {
  const staff = env.authenticatedContext("staff-user").firestore();
  await assertSucceeds(setDoc(doc(staff, "companies/acme/activity_logs/own-log"), {
    actorUid: "staff-user",
    description: "Own action"
  }));
  await assertFails(setDoc(doc(staff, "companies/acme/activity_logs/forged-log"), {
    actorUid: "company-owner",
    description: "Forged actor"
  }));
});

test("assignees can complete only their own task identity", async () => {
  const staff = env.authenticatedContext("staff-user").firestore();
  await assertSucceeds(updateDoc(doc(staff, "companies/acme/task_assignments/task-1"), {
    status: "completed",
    completedBy: "staff-user",
    completedAt: Timestamp.now()
  }));
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), "companies/acme/task_assignments/task-1"), { status: "pending" });
  });
  await assertFails(updateDoc(doc(staff, "companies/acme/task_assignments/task-1"), {
    status: "completed",
    completedBy: "company-owner",
    completedAt: Timestamp.now()
  }));
});

test("company members cannot delete activity logs", async () => {
  const owner = env.authenticatedContext("company-owner").firestore();
  const staff = env.authenticatedContext("staff-user").firestore();
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "companies/acme/activity_logs/log-1"), { description: "audit" });
  });
  await assertFails(deleteDoc(doc(owner, "companies/acme/activity_logs/log-1")));
  await assertFails(deleteDoc(doc(staff, "companies/acme/activity_logs/log-1")));
});
