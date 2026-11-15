import { createHash, randomBytes } from "node:crypto";

export const issueToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const sessionCookie = "santa_session";
