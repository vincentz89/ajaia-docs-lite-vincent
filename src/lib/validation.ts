import { z } from "zod";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const createDocumentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Document title cannot be empty.")
    .max(120, "Document title must be 120 characters or fewer.")
    .optional(),
});

export const tiptapDocSchema = z.object({
  type: z.literal("doc"),
  content: z.array(z.record(z.unknown())).max(5000),
});

export const updateDocumentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Document title cannot be empty.")
      .max(120, "Document title must be 120 characters or fewer.")
      .optional(),
    contentJson: tiptapDocSchema.optional(),
  })
  .refine((data) => data.title !== undefined || data.contentJson !== undefined, {
    message: "Provide a title or contentJson to update.",
  });

export const shareDocumentSchema = z.object({
  email: z.string().trim().email("Please enter a valid collaborator email."),
  role: z.enum(["viewer", "editor"]).default("editor"),
});