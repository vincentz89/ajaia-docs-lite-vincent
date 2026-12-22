import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { closePool, query } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import type { TiptapDoc } from "../src/lib/types";

const DEMO_USERS = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    email: "alice@ajaia-demo.test",
    name: "Alice Reyes",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    email: "bob@ajaia-demo.test",
    name: "Bob Santos",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    email: "carol@ajaia-demo.test",
    name: "Carol Lim",
  },
];

const DOC_IDS = {
  launchBrief: "aaaa1111-1111-4111-8111-111111111111",
  privateChecklist: "aaaa2222-2222-4222-8222-222222222222",
  onboardingRunbook: "bbbb1111-1111-4111-8111-111111111111",
};

const launchBriefContent: TiptapDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Q1 Product Launch Brief" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Owner: Alice Reyes. This brief is shared with " },
        { type: "text", text: "Bob Santos (Editor)", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "text", text: "Carol Lim (Viewer)", marks: [{ type: "italic" }] },
        { type: "text", text: " so reviewers can verify role permissions immediately." },
      ],
    },
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Key Milestones" }],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Finalize messaging and customer FAQ." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Complete QA pass across login, editing, upload, and sharing flows." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Ship release notes before kickoff." }],
            },
          ],
        },
      ],
    },
  ],
};

const privateChecklistContent: TiptapDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "AI Workflow Checklist (Private)" }],
    },
    {
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "This document belongs solely to Alice and is not shared with anyone else.",
        },
      ],
    },
    {
      type: "orderedList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Frame constraints and edge cases before prompting." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Verify server-side authorization with a second user." }],
            },
          ],
        },
      ],
    },
  ],
};

const onboardingContent: TiptapDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: "Customer Onboarding Runbook" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Created by Bob Santos. Shared with Alice as " },
        { type: "text", text: "Viewer (read-only)", marks: [{ type: "underline" }] },
        { type: "text", text: "." },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Send workspace setup instructions within 24 hours." }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Confirm team owners and access roles." }],
            },
          ],
        },
      ],
    },
  ],
};

async function main() {
  const demoPassword = process.env.DEMO_USER_PASSWORD;
  if (!demoPassword || demoPassword.length < 6) {
    throw new Error("DEMO_USER_PASSWORD must be set in .env.local (min 6 characters).");
  }

  const passwordHash = hashPassword(demoPassword);
  const userIds: Record<string, string> = {};

  for (const user of DEMO_USERS) {
    const result = await query<{ id: string }>(
      `INSERT INTO users (id, email, name, password_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name,
             password_hash = EXCLUDED.password_hash
       RETURNING id`,
      [user.id, user.email, user.name, passwordHash]
    );
    userIds[user.email] = result.rows[0].id;
  }

  const aliceId = userIds["alice@ajaia-demo.test"];
  const bobId = userIds["bob@ajaia-demo.test"];
  const carolId = userIds["carol@ajaia-demo.test"];

  const docs = [
    {
      id: DOC_IDS.launchBrief,
      ownerId: aliceId,
      title: "Q1 Product Launch Brief",
      content: launchBriefContent,
    },
    {
      id: DOC_IDS.privateChecklist,
      ownerId: aliceId,
      title: "AI Workflow Checklist (Private)",
      content: privateChecklistContent,
    },
    {
      id: DOC_IDS.onboardingRunbook,
      ownerId: bobId,
      title: "Customer Onboarding Runbook",
      content: onboardingContent,
    },
  ];

  for (const doc of docs) {
    await query(
      `INSERT INTO documents (id, owner_id, title, content_json)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [doc.id, doc.ownerId, doc.title, JSON.stringify(doc.content)]
    );
  }

  const shares = [
    { docId: DOC_IDS.launchBrief, userId: bobId, role: "editor" },
    { docId: DOC_IDS.launchBrief, userId: carolId, role: "viewer" },
    { docId: DOC_IDS.onboardingRunbook, userId: aliceId, role: "viewer" },
  ];

  for (const share of shares) {
    await query(
      `INSERT INTO document_shares (document_id, shared_with_user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (document_id, shared_with_user_id) DO NOTHING`,
      [share.docId, share.userId, share.role]
    );
  }

  console.log("Seed complete: 3 demo users, 3 sample documents, 3 share records.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });