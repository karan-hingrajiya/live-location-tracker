import { getCollection } from "../../common/config/db.js";
import ApiError from "../../common/utils/api-error.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../../common/utils/jwt.utils.js";
import { buildUserDoc } from "./auth.model.js";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { ObjectId } from "mongodb";

const hashToken = (t) => crypto.createHash("sha256").update(t).digest("hex");
const hashPassword = (pw) => bcrypt.hash(pw, 12);
const comparePassword = (plain, hashed) => bcrypt.compare(plain, hashed);

export const registerUser = async (payload) => {
  const Users = getCollection("users");
  const email = payload.email.trim().toLowerCase();
  if (await Users.findOne({ email })) throw ApiError.conflict("Email already exists!");

  const password = await hashPassword(payload.password);
  const doc = buildUserDoc({ name: payload.name, email, password, role: payload.role });
  const result = await Users.insertOne(doc);
  return { _id: result.insertedId, name: doc.name, email: doc.email };
};

export const login = async (payload) => {
  const Users = getCollection("users");
  const email = payload.email.trim().toLowerCase();
  const user = await Users.findOne({ email });
  if (!user) throw ApiError.unauthorized("Invalid email or password!");
  if (!(await comparePassword(payload.password, user.password)))
    throw ApiError.unauthorized("Invalid email or password!");

  const accessToken = generateAccessToken({ id: user._id, name: user.name, role: user.role });
  const refreshToken = generateRefreshToken({ id: user._id });
  await Users.updateOne({ _id: user._id }, { $set: { refreshToken: hashToken(refreshToken) } });

  const { password, ...userInfo } = user;
  return { user: userInfo, accessToken, refreshToken };
};

export const refresh = async (token) => {
  if (!token) throw ApiError.unauthorized("Refresh token missing!");
  const Users = getCollection("users");
  const decoded = verifyRefreshToken(token);
  const user = await Users.findOne({ _id: new ObjectId(decoded.id) });
  if (!user) throw ApiError.unauthorized("User not found!");
  if (user.refreshToken !== hashToken(token)) throw ApiError.unauthorized("Invalid refresh token!");
  return generateAccessToken({ id: user._id, name: user.name, role: user.role });
};

export const logout = async (userId) => {
  const Users = getCollection("users");
  await Users.updateOne({ _id: userId }, { $set: { refreshToken: null } });
};

export const getMe = async (userId) => {
  const Users = getCollection("users");
  const user = await Users.findOne(
    { _id: userId },
    { projection: { password: 0, refreshToken: 0 } }
  );
  if (!user) throw ApiError.notFound("User not found!");
  return user;
};
