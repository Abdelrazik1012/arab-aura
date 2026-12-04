// src/utils/jwt.ts
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { JwtPayload } from "../types";

const JWT_SECRET =
  process.env.JWT_SECRET || "arab_aura_super_secure_jwt_secret_key_2026";
const JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || `${JWT_SECRET}_refresh_rotation_v2`;

export const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || "7d") as any;
export const JWT_REFRESH_EXPIRES_IN = (process.env.JWT_REFRESH_EXPIRES_IN || "30d") as any;

export const generateToken = (payload: JwtPayload): string => {
  return jwt.sign({ ...payload, tokenType: "access" }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
};

export const verifyToken = (token: string): JwtPayload => {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
};

export const generateRefreshToken = (payload: JwtPayload): string => {
  return jwt.sign(
    { ...payload, tokenType: "refresh", jti: crypto.randomBytes(12).toString("hex") },
    JWT_REFRESH_SECRET,
    {
      expiresIn: JWT_REFRESH_EXPIRES_IN,
    }
  );
};

export const verifyRefreshToken = (token: string): JwtPayload & { tokenType?: string } => {
  const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as JwtPayload & { tokenType?: string };
  if (decoded.tokenType !== "refresh") {
    throw new Error("Invalid refresh token type");
  }
  return decoded;
};

export const hashToken = (token: string): string => {
  return crypto.createHash("sha256").update(token).digest("hex");
};
