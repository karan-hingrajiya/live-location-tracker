import * as authService from "./auth.service.js";
import ApiResponse from "../../common/utils/api-response.js";

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_env === "production",
  sameSite: "strict",
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export const register = async (req, res) => {
  const user = await authService.registerUser(req.body);
  ApiResponse.created(res, "Registration successful", { user });
};

export const login = async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.login(req.body);
  res.cookie("refreshToken", refreshToken, COOKIE_OPTS);
  ApiResponse.ok(res, "Login successful", { user, accessToken });
};

export const refresh = async (req, res) => {
  const token = req.cookies?.refreshToken;
  const accessToken = await authService.refresh(token);
  ApiResponse.ok(res, "Token refreshed", { accessToken });
};

export const logout = async (req, res) => {
  await authService.logout(req.user.id);
  res.clearCookie("refreshToken", COOKIE_OPTS);
  ApiResponse.ok(res, "Logged out");
};

export const getMe = async (req, res) => {
  const user = await authService.getMe(req.user.id);
  ApiResponse.ok(res, "User profile", user);
};
